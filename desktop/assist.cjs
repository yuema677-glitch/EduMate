const { fail } = require("./db.cjs");
const day = require("dayjs");
const { randomUUID } = require("node:crypto");
const ai = require("./ai.cjs");
const norm = (s) =>
  String(s || "")
    .normalize("NFKC")
    .replace(/\s/g, "")
    .toLowerCase();
const self = (s) => ["我", "本人", "学管师", "我方"].includes(s);
function matches(d, title,channel='个人微信') {
  const corporate=channel==='企业微信'
  const k = norm(title);
  if (
    !k ||
    [
      "微信",
      "企业微信","wecom","wework",
      "wechat",
      "weixin",
      "妈妈",
      "爸爸",
      "家长",
      "我",
      "老师",
      "对方",
    ].includes(k)
  )
    return [];
  const results = [];
  for (const s of d.students) {
    if (s.在读状态 === "归档") continue;
    const reasons = [];
    if (norm(corporate?s.企微备注:s.微信备注) === k) reasons.push(corporate?"学生企微备注":"学生微信备注");
    if (norm(s.学号) === k) reasons.push("学号");
    if (norm(s.姓名) === k) reasons.push("学生姓名");
    if (norm(s.昵称) === k) reasons.push("昵称");
    if (
      norm(s.姓名).length >= 2 &&
      k.includes(norm(s.姓名)) &&
      k !== norm(s.姓名)
    )
      reasons.push("标题含姓名");
    for (const l of d.student_guardians.filter((a) => a.sid === s.id)) {
      let g = d.guardians.find((a) => a.id === l.家长);
      if (g && norm(corporate?g.企微备注:g.微信) === k) reasons.push(corporate?"家长企微备注":"家长微信备注");
      if (g && norm(g.称呼) === k) reasons.push("家长称呼");
    }
    if (reasons.length)
      results.push({
        id: s.id,
        reason: reasons.join("、"),
        exact: reasons.some((a) => a !== "标题含姓名"),
      });
  }
  return results;
}
function validate(b, sid, list) {
  const s = b.get("students", sid);
  if (
    !s ||
    s.在读状态 === "归档" ||
    !Array.isArray(list) ||
    !list.length ||
    list.length > 80
  )
    fail("请选择在读档案，单次最多 80 条");
  let rows = list.map((a) => {
    if (
      !a ||
      typeof a.内容 !== "string" ||
      !a.内容.trim() ||
      a.内容.length > 2400 ||
      typeof a.发送人 !== "string" ||
      !a.发送人.trim() ||
      a.发送人.length > 80 ||
      typeof a.日期 !== "string"
    )
      fail("请核对每条消息的发送人和正文");
    let date = a.日期.trim().replace("T", " ");
    if (date) {
      const fmt = {
        10: "YYYY-MM-DD",
        16: "YYYY-MM-DD HH:mm",
        19: "YYYY-MM-DD HH:mm:ss",
      }[date.length];
      if (!fmt || day(date).format(fmt) !== date)
        fail("日期格式应为 YYYY-MM-DD 或带时分，存疑请留空");
      if (date.length === 16) date += ":00";
    }
    return {
      日期: date,
      发送人: a.发送人.trim(),
      内容: a.内容.trim(),
      原文: String(a.原文 || a.内容).slice(0, 3000),
    };
  });
  if (JSON.stringify(rows).length > 38000) fail("消息过长，请分批处理");
  return rows;
}
function prepare(b, p, { sid, list, style, channel='个人微信',local }) {
  if(!['个人微信','企业微信'].includes(channel))fail('渠道无效')
  const rows = validate(b, sid, list).map(a=>({...a,渠道:channel}));
  if(local===true)return {rows,sid,channel}
  const q = JSON.stringify(
    rows.map(({ 原文, ...v }, i) => ({ 行号: i + 1, ...v })),
  );
  const ctx = ai.prepare(b, p, {
    sid,
    mode: "微信",
    q,
    senders: [
      ...rows.map((a) => a.发送人),
      ...b
        .rows("communication_records", sid)
        .slice(0, 100)
        .map((a) => a.发送人)
        .filter(Boolean),
    ],
    style: typeof style === "string" ? style.slice(0, 50) : "自然亲切",
  });
  return { ctx, rows, sid,channel };
}
function due(row) {
  const t = row.内容,
    d = row.日期.slice(0, 10);
  if (
    !d ||
    !/^(\d{4})-\d\d-\d\d$/.test(d) ||
    /下周|周[一二三四五六日]|星期|月|昨天|明天或|明后天/.test(t)
  )
    return "";
  const dates = t.match(/今天|明天|后天/g);
  return dates?.length === 1
    ? day(d)
        .add(["今天", "明天", "后天"].indexOf(dates[0]), "day")
        .format("YYYY-MM-DD")
    : "";
}
function offline(rows) {
  const 记忆 = [],
    待办 = [];
  rows.forEach((r, i) => {
    const t = r.内容,
      行号 = i + 1,
      commit =
        self(r.发送人) &&
        /我.{0,14}(问|确认|联系|反馈|回复|核实|安排|发给)/.test(t);
    const 分类 = commit
      ? "承诺"
      : /微信|联系时间|方便|文字|电话/.test(t)
        ? "沟通偏好"
        : /续费|价格|费用/.test(t)
          ? "续费顾虑"
          : /希望|请|能不能|可以|想要|能否/.test(t)
            ? "家长诉求"
            : /考试|分数|作业|学习|成绩|上课|练习/.test(t)
              ? "学习情况"
              : "";
    if (分类) 记忆.push({ 行号, 分类, 内容: r.发送人 + "：" + t });
    if (
      commit ||
      (!self(r.发送人) && /请假|调课|补课|请帮|麻烦|能否|能不能/.test(t))
    )
      待办.push({ 行号, 内容: commit ? "落实承诺：" + t : "核实并回复：" + t });
  });
  const msg = rows.filter((r) => !self(r.发送人)).at(-1)?.内容 || "";
  const 回复 = /请假|调课|补课|时间/.test(msg)
    ? "收到，您方便再给我一两个备选时间吗？我先核对老师和孩子的课表，再跟您确认。"
    : /作业|熬夜|练习/.test(msg)
      ? "收到，先让孩子把卡住的题标一下，别一直耗在一道题上。我先跟老师核实一下作业要求，再回复您。"
      : /考试|成绩|分数/.test(msg)
        ? "这次考试您最关心的是哪部分？方便的话把试卷发我看看，我和老师一起核对一下失分点。"
        : "收到，我先核实一下具体情况，再跟您回复。";
  return { 回复, 记忆, 待办 };
}
function suggestions(job, answer) {
  let obj;
  if (answer == null) obj = offline(job.rows);
  else
    try {
      obj = JSON.parse(
        answer.slice(answer.indexOf("{"), answer.lastIndexOf("}") + 1),
      );
    } catch {
      fail("模型返回格式不完整，请重试或使用本地规则");
    }
  if (
    !obj ||
    typeof obj.回复 !== "string" ||
    !obj.回复.trim() ||
    !Array.isArray(obj.记忆) ||
    !Array.isArray(obj.待办)
  )
    fail("缺少回复或提取结果，请重新生成");
  let items = [];
  for (let kind of ["记忆", "待办"])
    for (let v of obj[kind].slice(0, 80)) {
      if (
        !Number.isInteger(v?.行号) ||
        !job.rows[v.行号 - 1] ||
        typeof v.内容 !== "string" ||
        !v.内容.trim()
      )
        continue;
      const row = job.rows[v.行号 - 1];
      items.push({
        kind,
        line: v.行号,
        content: v.内容.slice(0, 1200),
        category: typeof v.分类 === "string" ? v.分类.slice(0, 32) : "其他",
        due: kind === "待办" ? due(row) : "",
      });
    }
  return { draft: obj.回复.trim().slice(0, 3000), items };
}
function save(b, job, { selected, draft, sid }) {
  if (
    job.sid !== sid ||
    !Array.isArray(selected) ||
    selected.length > job.result.items.length ||
    typeof draft !== "string" ||
    draft.length > 3000
  )
    fail("学生或内容发生变化，请重试");
  const student = b.get("students", sid);
  if (
    !student ||
    student.在读状态 === "归档" ||
    student.姓名 !== job.name ||
    student.学号 !== job.number
  )
    fail("学生档案已变化，请重新核对");
  return b.tx(() => {
    const batch = randomUUID(),
      existing = b.rows("communication_records", sid);
    let imported = 0,
      created = 0;
    const refs = job.rows.map((row) => {
      let old = existing.find(
        (a) =>
          (a.渠道||'个人微信')===row.渠道&&a.日期 === row.日期 && a.发送人 === row.发送人 && a.内容 === row.内容,
      );
      if (old) return old.id;
      let id = b.save("communication_records", { sid, ...row, 批次: batch });
      existing.push({ ...row, id });
      imported++;
      return id;
    });
    for (let v of selected) {
      const item = job.result.items[v.index];
      if (
        !Number.isInteger(v.index) ||
        !item ||
        typeof v.content !== "string" ||
        !v.content.trim() ||
        v.content.length > 1200
      )
        fail("请检查勾选的内容");
      const r = job.rows[item.line - 1],
        ref = refs[item.line - 1],
        memory = item.kind === "记忆",
        t = memory ? "student_memories" : "tasks";
      const data = {
        sid,
        内容: v.content.trim(),
        引用: ref,
        来源: r.渠道+" · "+r.日期 + " " + r.发送人,
        渠道:r.渠道,
        跟进类别:!memory&&self(r.发送人)?'承诺':'',
        批次: b.get("communication_records", ref).批次 || batch,
      };
      if (
        b
          .rows(t, sid)
          .some((x) => x.引用 === ref && norm(x.内容) === norm(data.内容))
      )
        continue;
      if (
        !memory &&
        v.due &&
        (!/^\d{4}-\d{2}-\d{2}$/.test(v.due) ||
          day(v.due).format("YYYY-MM-DD") !== v.due)
      )
        fail("截止日期不正确");
      b.save(
        t,
        memory
          ? {
              ...data,
              性质: job.local ? "用户描述" : "AI 推测",
              确认: "待确认",
              分类: item.category,
              日期: r.日期.slice(0, 10),
            }
          : {
              ...data,
              任务状态: "待确认",
              截止日期: v.due || "",
              优先级: "普通",
            },
      );
      created++;
    }
    if (
      draft.trim() &&
      !b
        .rows("ai_messages", sid)
        .some(
          (a) =>
            a.类型 === "微信草稿" &&
            a.内容 === draft &&
            a.引用?.at(-1) === refs.at(-1),
        )
    )
      b.put("ai_messages", {
        sid,
        问题: "【"+job.channel+"草稿 · 未发送】" + (job.local ? "本地规则" : "模型建议"),
        渠道:job.channel,
        发送状态:"草稿",
        内容: draft,
        类型: "微信草稿",
        引用: refs,
        批次: batch,
      });
    b.log("微信整理", "communication_records", batch);
    return { imported, created };
  });
}
module.exports = { matches, prepare, suggestions, save, validate, due };
