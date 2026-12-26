const { DatabaseSync } = require("node:sqlite"),
  { randomUUID: uuid } = require("node:crypto"),
  day = require("dayjs");
const now = () =>
  day(Date.now() + 28800000 + new Date().getTimezoneOffset() * 60000).format(
    "YYYY-MM-DDTHH:mm:ss",
  );
const fail = (m) => {
  throw Error(m);
};
const shared =
  "students teachers guardians subjects teacher_availability message_templates user_preferences ai_usage operation_logs backup_records".split(
    " ",
  );
const linked =
  "student_guardians enrollments courses course_schedules student_availability lesson_transactions exam_scores communication_records student_memories memory_versions student_summaries ai_conversations ai_messages tasks renewal_records attachments".split(
    " ",
  );
const tables = [...shared, ...linked];
const editable =
  "students teachers guardians student_guardians message_templates exam_scores student_memories student_summaries tasks renewal_records course_schedules attachments communication_records".split(
    " ",
  );
const money = (x) => Math.round(x * 100) / 100;
function open(file) {
  const db = new DatabaseSync(file);
  db.exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;");
  function tx(fn) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const r = fn();
      db.exec("COMMIT");
      return r;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  if (!db.prepare("pragma user_version").get().user_version)
    tx(() => {
      for (const t of tables)
        db.exec(
          `CREATE TABLE ${t}(id TEXT PRIMARY KEY, student_id TEXT REFERENCES students(id) ON DELETE CASCADE ${linked.includes(t) && t !== "tasks" ? "NOT NULL" : ""},data TEXT NOT NULL CHECK(json_valid(data)),updated TEXT NOT NULL); CREATE INDEX idx_${t} ON ${t}(student_id,updated);`,
        );
      db.exec(`CREATE UNIQUE INDEX uniq_chat ON communication_records(student_id,json_extract(data,'$.日期'),json_extract(data,'$.发送人'),json_extract(data,'$.内容'));
CREATE UNIQUE INDEX uniq_number ON students(json_extract(data,'$.学号')) WHERE json_extract(data,'$.学号')<>'';
CREATE UNIQUE INDEX uniq_link ON student_guardians(student_id,json_extract(data,'$.家长'));
PRAGMA user_version=1`);
    });
  if(db.prepare("pragma user_version").get().user_version===1)tx(()=>db.exec(`
    DROP INDEX IF EXISTS uniq_chat;
    CREATE UNIQUE INDEX uniq_chat ON communication_records(student_id,coalesce(json_extract(data,'$.渠道'),'个人微信'),json_extract(data,'$.日期'),json_extract(data,'$.发送人'),json_extract(data,'$.内容'));
    PRAGMA user_version=2;
  `))
  const check = (t) => tables.includes(t) || fail("类型不支持");
  const unpack = (r) =>
    r && {
      ...JSON.parse(r.data),
      id: r.id,
      sid: r.student_id,
      updated: r.updated,
    };
  function rows(t, sid) {
    check(t);
    return db
      .prepare(
        "SELECT * FROM " +
          t +
          (sid ? " WHERE student_id=?" : "") +
          " ORDER BY rowid DESC",
      )
      .all(...(sid ? [sid] : []))
      .map(unpack);
  }
  function get(t, id) {
    check(t);
    return unpack(db.prepare("SELECT * FROM " + t + " WHERE id=?").get(id));
  }
  function put(t, x) {
    check(t);
    let { id, sid, ...v } = x;
    id ||= uuid();
    delete v.updated;
    db.prepare(
      "INSERT INTO " +
        t +
        " VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,updated=excluded.updated",
    ).run(id, sid || null, JSON.stringify(v), now());
    return id;
  }
  function del(t, id) {
    check(t);
    db.prepare("DELETE FROM " + t + " WHERE id=?").run(id);
  }
  const log = (操作, 表, 对象) => put("operation_logs", { 操作, 表, 对象 });
  function balance(sid) {
    return rows("lesson_transactions", sid)[0]?.结余 || 0;
  }
  function ledger(x, internal = false) {
    let { sid, 类型, 原因, 课程 } = x,
      n = Number(x.变动),
      before = balance(sid);
    if (
      !get("students", sid) ||
      !原因?.trim() ||
      !Number.isFinite(n) ||
      Math.abs(n) > 1e6 ||
      money(n) !== n
    )
      fail("请检查学生、原因及课时（最多两位小数）");
    let hist = rows("lesson_transactions", sid);
    if (!internal) {
      if (x.冲正) {
        const orig = hist.find((a) => a.id === x.冲正);
        if (!orig || orig.冲正 || hist.some((a) => a.冲正 === orig.id))
          fail("不能重复冲正");
        n = -orig.变动;
        类型 = "冲正";
        课程 = orig.课程;
        if (课程) {
          let c = get("course_schedules", 课程);
          if (c) put("course_schedules", { ...c, 状态: "待确认" });
        }
      } else {
        if (
          !["购买", "赠送", "退课", "冻结", "恢复", "调整"].includes(类型) ||
          !n
        )
          fail("变动类型或数量无效");
        课程 = null;
        if (类型 !== "调整")
          n = Math.abs(n) * (["退课", "冻结"].includes(类型) ? -1 : 1);
      }
    }
    let frozen = hist.reduce((s, h) => s + (h.冻结量 || 0), 0),
      冻结量 = x.冲正
        ? -(hist.find((h) => h.id === x.冲正).冻结量 || 0)
        : ["冻结", "恢复"].includes(类型)
          ? -n
          : 0;
    if (money(frozen + 冻结量) < 0 || money(before + n) < 0)
      fail("可用或冻结课时不足");
    return put("lesson_transactions", {
      sid,
      类型,
      原因,
      课程,
      变动: n,
      原有: before,
      结余: money(before + n),
      冻结量,
      冲正: x.冲正,
      日期: now(),
    });
  }
  function conflicts(x) {
    let { 日期, 开始, 结束, 教师, sid, 教室 } = x;
    if (
      !get("students", sid) ||
      !get("teachers", 教师) ||
      !日期 ||
      !开始 ||
      !结束 ||
      开始 >= 结束 ||
      !(+x.课时 > 0) ||
      !x.科目?.trim()
    )
      return "请检查学生、教师、科目、时间和课时";
    if (x.状态 === "请假") return "";
    let s = get("students", sid),
      t = get("teachers", 教师);
    if (s.有效期 && 日期 > s.有效期) return "超出课程有效期";
    if (get("user_preferences", "prefs")?.节假日?.includes(日期))
      return "节假日";
    for (let a of [s, t])
      if (
        a.可用时间 &&
        !a.可用时间.split(/[,，\s]+/).some((r) => {
          let [b, e] = r.split("-");
          return b <= 开始 && e >= 结束;
        })
      )
        return a.姓名 + " 不在可用时段";
    let reserved = 0;
    for (const a of rows("course_schedules")) {
      if (a.id === x.id || a.状态 === "请假") continue;
      if (a.sid === sid && a.状态 !== "已完成") reserved += +a.课时;
      if (a.日期 === 日期 && 开始 < a.结束 && 结束 > a.开始) {
        let err = [
          a.sid === sid ? "学生" : "",
          教师 === a.教师 ? "教师" : "",
          教室 && a.教室 === 教室 ? "教室" : "",
        ].filter(Boolean);
        if (err.length) return err.join("、") + "时间冲突";
      }
    }
    return money(reserved + Number(x.课时)) > balance(sid)
      ? "剩余课时不足（含已排课程）"
      : "";
  }
  function save(t, x) {
    if (
      !editable.includes(t) ||
      !x ||
      Array.isArray(x) ||
      typeof x !== "object" ||
      Object.entries(x).some(
        ([k, v]) =>
          k.length > 80 ||
          (typeof v !== "string" &&
            typeof v !== "boolean" &&
            typeof v !== "number" &&
            v !== null),
      )
    )
      fail("记录格式有误");
    if (x.id !== undefined && x.id !== null && typeof x.id !== "string")
      fail("记录编号无效");
    let old = x.id ? get(t, x.id) : null;
    if (x.id && (!old || old.sid !== (x.sid || null)))
      fail("记录不存在或归属不匹配");
    if (shared.includes(t) && x.sid) fail("无效关联");
    if (
      linked.includes(t) &&
      (t !== "tasks" || x.sid) &&
      !get("students", x.sid)
    )
      fail("请先选择学生");
    for (const k of {
      students: ["姓名"],
      guardians: ["称呼"],
      teachers: ["姓名"],
      tasks: ["内容"],
      student_memories: ["内容"],
      student_summaries: ["内容"],
      message_templates: ["标题", "内容"],
      communication_records: ["发送人", "内容"],
      exam_scores: ["科目", "日期", "分数"],
      renewal_records: ["阶段"],
      attachments: ["名称", "文件"],
    }[t] || [])
      if (!String(x[k] ?? "").trim()) fail(k + "不能为空");
    if(t==='students'&&old&&old.任课老师!==x.任课老师)delete x.教师编号
    if(t==='teachers'&&old&&old.姓名!==x.姓名){
      for(const student of rows('students').filter(r=>r.教师编号===x.id))put('students',{...student,任课老师:x.姓名})
    }
    if (t === "students" && !old) {
      x.在读状态 ||= "在读";
      x.学号 ||= "S" + uuid().slice(0, 8);
      x.创建 = now();
    }
    if (t === "student_guardians" && !get("guardians", x.家长))
      fail("请选择家长");
    if (t === "course_schedules") {
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(x.日期) ||
        ![x.开始, x.结束].every((h) => /^([01]\d|2[0-3]):[0-5]\d$/.test(h)) ||
        !Number.isFinite(+x.课时) ||
        money(+x.课时) !== +x.课时
      )
        fail("请检查日期时间和课时精度");
      if (old?.状态 === "已完成" || x.状态 === "已完成")
        fail("已完成课程须通过课时流水冲正");
      const err = conflicts(x);
      if (err) fail(err);
      if (x.状态 === "请假" && old?.状态 !== "请假")
        ledger({ sid: x.sid, 类型: "请假", 原因: "请假不消课", 变动: 0 }, true);
    }
    if (t === "student_memories" && old)
      put("memory_versions", {
        ...old,
        id: undefined,
        记忆: old.id,
        版本时间: old.updated,
      });
    if (
      t === "tasks" &&
      old?.任务状态 === "已完成" &&
      x.任务状态 === "已完成" &&
      x.updated !== old.updated
    )
      fail("任务已变更");
    let initial = t === "students" && !old ? Number(x.初始课时 || 0) : 0;
    delete x.初始课时;
    let id = put(t, x);
    if (initial)
      ledger({ sid: id, 类型: "购买", 变动: initial, 原因: "建档期初余额" });
    log(old ? "编辑" : "新增", t, id);
    return id;
  }
  function act({ op, t, x, id, sid, list }) {
    return tx(() => {
      if (op === "save") return save(t, x);
      if (op === "batch" && Array.isArray(list) && list.length <= 10000)
        return list.map((v) => save(t, v));
      if (op === "ledger") {
        let i = ledger(x);
        log("课时", "lesson_transactions", i);
        return i;
      }
      if (op === "finish") {
        let c = get("course_schedules", id);
        if (!c || ["请假", "已完成"].includes(c.状态))
          fail("不可重复完成或扣课");
        ledger(
          {
            sid: c.sid,
            类型: c.状态 === "补课" ? "补课" : "消课",
            变动: -Number(c.课时),
            原因: c.科目 + " " + c.日期,
            课程: id,
          },
          true,
        );
        put("course_schedules", { ...c, 状态: "已完成" });
        log("完成", t, id);
        return;
      }
      if (op === "remove" && editable.includes(t)) {
        let a = get(t, id);
        if (!a) fail("记录不存在");
        if (t === "course_schedules" && a.状态 === "已完成") fail("请先冲正");
        if (
          t === "teachers" &&
          rows("course_schedules").some((c) => c.教师 === id)
        )
          fail("教师仍有关联课程");
        if(t==="teachers"&&rows("students").some(r=>r.教师编号===id))fail("请先变更或清空关联学生的任课老师");
        if (
          t === "guardians" &&
          rows("student_guardians").some((c) => c.家长 === id)
        )
          fail("请先解除关联");
        if (t === "student_memories")
          for (let v of rows("memory_versions", a.sid))
            if (v.记忆 === id) del("memory_versions", v.id);
        del(t, id);
        log("删除", t, id);
        return;
      }
      if (
        op === "import" &&
        get("students", sid) &&
        Array.isArray(list) &&
        list.length <= 10000
      ) {
        let batch = uuid(),
          count = 0;
        for (let v of list)
          try {
            save("communication_records", {
              日期: v.日期 || "",
              发送人: v.发送人,
              内容: v.内容,
              原文: v.原文 || v.内容,
              sid,
              id: null,
              批次: batch,
            });
            count++;
          } catch (e) {
            if (!e.message.includes("uniq_chat")) throw e;
          }
        return { batch, count };
      }
      if (op === "undo" && sid && id) {
        for (let table of [
          "communication_records",
          "student_memories",
          "student_summaries",
          "tasks",
          "memory_versions",
          "ai_messages",
        ])
          for (let a of rows(table, sid)) if (a.批次 === id) del(table, a.id);
        log("撤销导入", "communication_records", id);
        return;
      }
      fail("未知操作");
    });
  }
  function state() {
    return Object.fromEntries(
      tables
        .filter((t) => !["user_preferences", "operation_logs"].includes(t))
        .map((t) => [
          t,
          t==="attachments"?db.prepare("SELECT id,student_id AS sid,updated,json_extract(data,'$.名称') AS 名称 FROM attachments ORDER BY rowid DESC").all():rows(t),
        ]),
    );
  }
  return { db, rows, get, put, act, tx, log, state, balance, conflicts, save,ledger };
}
module.exports = { open, now, fail };
