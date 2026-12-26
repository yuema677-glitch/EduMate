import React, { useState as use, useEffect as effect } from "react";
import { createRoot } from "react-dom/client";
import { create } from "zustand";
import day from "dayjs";
import utc from "dayjs/plugin/utc";
import {
  LayoutDashboard,
  Users,
  MessagesSquare,
  Inbox,
  CalendarDays,
  Clock3,
  RefreshCw,
  ListChecks,
  GraduationCap,
  ChartColumn,
  BookOpenText,
  Settings,
  Search,
  PanelLeft,
  Sparkles,
  Plus,
  ChevronRight,
  X,
  ArrowUpRight,
  Check,
  CalendarClock,
  Pin,
  Lock,
  Layers,
  Sun,
  CloudSun,
  Moon,
  PanelsTopLeft,
  Import,
  Send,
  Clipboard,
  Download,
} from "lucide-react";
import { Form, Button as B, names, fields, options, label, stages } from "./ui";
import "./style.css";
import { WeChat } from "./WeChat";
import {Intake} from "./Intake"
import {SheetSync} from "./SheetSync"
import {Review,inbox} from "./Review"
day.extend(utc);
const cn = () => day().utcOffset(480),
  today = () => cn().format("YYYY-MM-DD"),
  date = (n = 0) => cn().add(n, "day").format("YYYY-MM-DD");
const edu = (window as any).edu,
  mini = location.hash === "#float";
const nav =
  "工作台 学生管理 AI对话 消息处理 智能排课 课时管理 续费管理 待办事项 教师管理 数据统计 话术中心 设置".split(
    " ",
  );
const icons = [
  LayoutDashboard,
  Users,
  MessagesSquare,
  Inbox,
  CalendarDays,
  Clock3,
  RefreshCw,
  ListChecks,
  GraduationCap,
  ChartColumn,
  BookOpenText,
  Settings,
];
const tabs = [
  "学生概览",
  "AI 专属助手",
  "长期记忆",
  "沟通记录",
  "学习成绩",
  "课程安排",
  "课时记录",
  "续费记录",
  "待办事项",
  "附件资料",
];
const tables = [
  "",
  "",
  "student_memories",
  "communication_records",
  "exam_scores",
  "course_schedules",
  "lesson_transactions",
  "renewal_records",
  "tasks",
  "attachments",
];
const store = create<any>(() => ({
  d: null,
  page: mini ? 3 : 0,
  sid: "",
  tab: 0,
  m: null,
  msg: "",
  side: false,
}));
const set = store.setState,
  get = store.getState;
let timer: any;
function toast(msg) {
  set({ msg });
  clearTimeout(timer);
  timer = setTimeout(() => set({ msg: "" }), 4500);
}
window.onunhandledrejection = (e) => {
  e.preventDefault();
  toast(e.reason?.message || "操作失败");
};
async function call(op, data = {}) {
  let r = await edu.call(op, data);
  if (r.error) throw Error(r.error);
  return r.value;
}
async function reload() {
  let d = await call("state");
  set({ d });
  if (!d.locked && !d.p.已引导 && !d.demo && !mini && !get().m)
    modal("欢迎使用知学伴", <Setup d={d} />);
}
function modal(title, body) {
  set({ m: { title, body } });
}
function close() {
  set({ m: null });
}
function go(page, sid = "", tab = 0) {
  set({ page, sid, tab, m: null, side: false });
}
function profile(id, tab = 0) {
  go(1, id, tab);
}
function student(id) {
  return get().d.students.find((s) => s.id === id);
}
function teacher(id) {
  return get().d.teachers.find((s) => s.id === id)?.姓名 || "未指定";
}
function own(t, sid) {
  return get().d[t].filter((a) => a.sid === sid);
}
function balance(id) {
  return own("lesson_transactions", id)[0]?.结余 || 0;
}
function copy(v) {
  navigator.clipboard
    .writeText(v)
    .then(() => toast("已复制，请核对后手动发送"));
}
async function mutate(op, a) {
  let v = await call(op, a);
  await reload();
  return v;
}
async function remove(t, id) {
  if (
    confirm(
      t === "students"
        ? "永久删除该学生及关联的聊天、课时、任务等全部记录？共享家长将保留。"
        : "确定永久删除这条记录？",
    )
  ) {
    await mutate("remove", { t, id });
    if (t === "students") go(1);
  }
}
function edit(t, row = {}, sid = "") {
  modal(
    ((row as any).id ? "编辑" : "新增") + names[t],
    <Editor {...{ t, row, sid }} />,
  );
}
function Avatar({ s }: any) {
  return (
    <span className={"avatar tone" + ((s?.姓名?.charCodeAt(0) || 0) % 5)}>
      {s?.姓名?.[0] || "知"}
    </span>
  );
}
function Empty({ text = "暂无记录" }: any) {
  return <div className="empty">{text}</div>;
}
function Editor({ t, row, sid }) {
  let spec = fields[t] + (t === "students" && !row.id ? " 初始课时" : ""),
    [x, setX] = use<any>(() => ({
      ...Object.fromEntries(
        spec
          .split(" ")
          .map((k) => k.replace(/[*#]/g, ""))
          .filter((k) => options[k])
          .map((k) => [k, options[k][0]]),
      ),
      ...(spec.includes("sid") ? { sid } : {}),
      ...(spec.includes("日期*") || spec.includes(" 日期 ")
        ? { 日期: today() }
        : {}),
      ...(t === "students"
        ? { 报名日期: today() }
        : t === "tasks"
          ? { 截止日期: today() }
          : t === "course_schedules"
            ? {
                开始: "09:00",
                结束: "10:00",
                课时: "1",
                科目: student(sid)?.科目 || "",
              }
            : t === "communication_records"
              ? {
                  日期时间: row.日期 || cn().format("YYYY-MM-DDTHH:mm"),
                  发送人: "家长",
                }
              : {}),
      ...row,
    }));
  async function submit(e) {
    e.preventDefault();
    let v = { ...x },
      id;
    if (
      Object.values(v).some((a) => typeof a === "string" && a.length > 200000)
    )
      throw Error("单字段过长");
    if (t === "communication_records") {
      v.日期 = v.日期时间 || "";
      delete v.日期时间;
    }
    if (
      t === "students" &&
      v.初始课时 &&
      (!Number.isFinite(+v.初始课时) ||
        +v.初始课时 < 0 ||
        +v.初始课时 > 1e6 ||
        Math.round(+v.初始课时 * 100) / 100 !== +v.初始课时)
    )
      throw Error("初始课时应为非负数，最多两位小数");
    if (t === "students" && v.在读状态 === "结课") v.结课日期 ||= today();
    if (t === "course_schedules" && v.每周重复 && !row.id) {
      let n = +v.每周重复;
      delete v.每周重复;
      await mutate("batch", {
        t,
        list: Array.from({ length: n + 1 }, (_, i) => ({
          ...v,
          日期: day(v.日期)
            .add(i * 7, "day")
            .format("YYYY-MM-DD"),
        })),
      });
    } else
      id = await mutate(t === "lesson_transactions" ? "ledger" : "save", {
        t,
        x: v,
      });
    close();
    if (t === "guardians" && sid && !row.id)
      await mutate("save", {
        t: "student_guardians",
        x: { sid, 家长: id, 主要对象: "是" },
      });
    if (t === "students" && !row.id) {
      profile(id);
    }
    if (t === "course_schedules" && row.id) {
      let msg =
        student(v.sid).姓名 +
        "的" +
        v.科目 +
        "课调整为 " +
        v.日期 +
        " " +
        v.开始 +
        "–" +
        v.结束 +
        " " +
        (v.教室 || "") +
        "，请确认是否方便。";
      modal(
        "调课通知草稿",
        <>
          {["家长您好，", "同学你好，", teacher(v.教师) + "您好，"].map((k) => (
            <Draft key={k} text={k + msg} />
          ))}
        </>,
      );
    }
    toast("已保存");
  }
  return (
    <form onSubmit={submit}>
      <Form
        spec={row.id ? spec.replace(" 每周重复", "") : spec}
        x={x}
        set={v=>{
          if(t==='course_schedules'&&!row.id&&v.sid&&v.sid!==x.sid){
            const s=student(v.sid)
            const match=get().d.teachers.filter(a=>a.姓名===s?.任课老师&&(!s.教师编号||s.教师编号===a.id)&&(!s.科目||!a.科目||a.科目===s.科目))
            v={...v,教师:match.length===1?match[0].id:'',科目:s?.科目||''}
          }
          setX(v)
        }}
        d={get().d}
      />
      <footer>
        <B type="button" onClick={close}>
          取消
        </B>
        <B variant="default">保存</B>
      </footer>
    </form>
  );
}
function Draft({ text }) {
  let [v, s] = use(text);
  return (
    <div className="stack">
      <textarea value={v} onChange={(e) => s(e.target.value)} />
      <B onClick={() => copy(v)}>复制草稿</B>
    </div>
  );
}
function Pick({ value, onChange, empty = "选择学生", required = false }: any) {
  let d = store((s) => s.d);
  return (
    <select
      required={required}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">{empty}</option>
      {d.students.map((s) => (
        <option key={s.id} value={s.id}>
          {label(s)}
        </option>
      ))}
    </select>
  );
}
function SearchBox() {
  let [q, s] = use(""),
    d = get().d;
  return (
    <>
      <input
        autoFocus
        placeholder="输入姓名、家长、课程、教师、消息或待办"
        value={q}
        onChange={(e) => s(e.target.value)}
      />
      {q &&
        Object.keys(names).flatMap((t) =>
          d[t]
            .filter((a) => match(a, q))
            .slice(0, 20)
            .map((a) => (
              <button
                className="result"
                key={a.id}
                onClick={() => {
                  if (t === "students") profile(a.id);
                  else if (a.sid)
                    profile(a.sid, Math.max(0, tables.indexOf(t)));
                  else if (t === "lesson_transactions") go(5);
                  else edit(t, a);
                }}
              >
                {names[t]} · {student(a.sid)?.姓名}{" "}
                {String(
                  a.姓名 ||
                    a.称呼 ||
                    a.内容 ||
                    a.科目 ||
                    a.标题 ||
                    a.名称 ||
                    a.原因 ||
                    a.阶段 ||
                    a.关系 ||
                    "",
                ).slice(0, 65)}
              </button>
            )),
        )}
    </>
  );
}
function search() {
  modal("全局搜索", <SearchBox />);
}
function match(a, q) {
  return Object.values(a)
    .join(" ")
    .toLowerCase()
    .includes(q.trim().toLowerCase());
}
function intakeForm(role='学生'){
 modal('智能建档',<Intake {...{role,d:get().d,call,reload,close,toast}}/>)
}
function syncSheet(){
  modal("Excel 名单同步",<SheetSync {...{d:get().d,call,reload,close,toast}}/>)
}
function LiveReview({initial}){
 const d=store(s=>s.d)
 return <Review {...{d,initial,cutoff:date(-14),Records,Tabs,profile,mutate,copy,toast,ask:sid=>set({m:null,sid,side:true,question:'帮我起草一条简短的家长回访消息，请询问近期学习情况，不要声称很久没有联系。',mode:'回复'})}}/>
}
function reviewInbox(initial=0){modal("集中处理",<LiveReview initial={initial}/>)}
function Students({ d }) {
  let [q, s] = use(""),
    [status, ss] = use(""),
    [tag, st] = use(""),
    [grade, sg] = use("");
  let list = d.students
    .filter(
      (a) =>
        match(a, q) &&
        (!status ? a.在读状态 !== "归档" : status === a.在读状态) &&
        (!grade || grade === a.年级) &&
        (!tag || a.标签?.includes(tag)),
    )
    .sort((a, b) => Number(b.置顶 === "是") - Number(a.置顶 === "是"));
  return (
    <>
      <Head title={"学生管理 · " + list.length}>
        <B onClick={syncSheet}><RefreshCw/>Excel 同步{d.sheet?.status==='有更新'?' · 有更新':''}</B>
        <B variant="default" onClick={()=>intakeForm()}>智能建档</B>
        <B onClick={() => studentImport()}>批量导入</B>
        <B
          onClick={() =>
            excel(
              "学生档案",
              list.map((s) => ({ ...clean(s), 剩余课时: balance(s.id) })),
            )
          }
        >
          导出
        </B>
        <B variant="default" onClick={() => edit("students")}>
          <Plus />
          新建学生
        </B>
      </Head>
      <section>
        <div className="line">
          <input
            placeholder="姓名、学号、科目、标签…"
            value={q}
            onChange={(e) => s(e.target.value)}
          />
          {[
            [status, ss, "在读状态", options.在读状态],
            [
              grade,
              sg,
              "年级",
              [...new Set(d.students.map((a) => a.年级).filter(Boolean))],
            ],
          ].map(([v, f, k, arr]: any) => (
            <select key={k} value={v} onChange={(e) => f(e.target.value)}>
              <option value="">全部{k}</option>
              {arr.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          ))}
          <input
            placeholder="筛选标签"
            value={tag}
            onChange={(e) => st(e.target.value)}
          />
        </div>
        {!list.length && <Empty text="没有匹配的学生，可新建档案或导入名单" />}
        {list.map((a) => (
          <div key={a.id} className="row">
            <Avatar s={a} />
            <button className="grow left" onClick={() => profile(a.id)}>
              <b>{a.姓名}</b>
              <small>
                {a.学号} · {a.年级} {a.学校}
              </small>
            </button>
            <span>{a.科目}</span>
            <span className="pill">{a.标签 || a.在读状态}</span>
            <span>{balance(a.id)} 课时</span>
            <B
              title="置顶"
              variant="ghost"
              onClick={() =>
                mutate("save", {
                  t: "students",
                  x: { ...a, 置顶: a.置顶 === "是" ? "否" : "是" },
                })
              }
            >
              <Pin fill={a.置顶 === "是" ? "currentColor" : "none"} />
            </B>
            <B onClick={() => go(3, a.id)}>消息</B>
            <B onClick={() => profile(a.id)}>
              档案
              <ChevronRight />
            </B>
          </div>
        ))}
      </section>
    </>
  );
}
function clean(a) {
  let { id, sid, updated, 初始课时, 引用, 批次, 原文, ...v } = a;
  return v;
}
function Details({ a }) {
  return (
    <div className="details">
      {Object.entries(clean(a))
        .filter(([k, v]) => !!v || v === 0)
        .map(([k, v]) => (
          <div key={k}>
            <small>{k}</small>
            {String(v)}
          </div>
        ))}
    </div>
  );
}
function Profile({ d, s, tab }) {
  let t = tables[tab],
    sid = s.id;
  return (
    <>
      <div className="line">
        <B variant="ghost" onClick={() => go(1)}>
          学生管理
        </B>
        <ChevronRight />
        {s.姓名}
      </div>
      <Head
        title={
          <>
            <Avatar s={s} />
            {s.姓名}
            <small>
              {s.学号} · 余 {balance(sid)} 课时
            </small>
          </>
        }
      >
        <B onClick={() => edit("students", s)}>编辑档案</B>
        <B
          onClick={() =>
            mutate("save", {
              t: "students",
              x: { ...s, 在读状态: s.在读状态 === "归档" ? "在读" : "归档" },
            })
          }
        >
          {s.在读状态 === "归档" ? "恢复" : "归档"}
        </B>
        <B onClick={() => remove("students", sid)}>删除</B>
        <B variant="default" onClick={() => importChat(sid)}>
          <Import />
          导入聊天
        </B>
      </Head>
      <Tabs items={tabs} value={tab} change={(i) => set({ tab: i })} />
      {!tab ? (
        <>
          <section>
            <h3>档案资料</h3>
            <Details a={s} />
          </section>
          <section>
            <Head title="家长与联系人">
              <B onClick={() => edit("guardians", {}, sid)}>新建并关联家长</B>
              <B onClick={() => edit("student_guardians", {}, sid)}>
                关联已有家长
              </B>
            </Head>
            {own("student_guardians", sid).map((l) => {
              let g = d.guardians.find((a) => a.id === l.家长);
              return (
                <div key={l.id}>
                  <Details a={{ ...g, 关系: l.关系, 主要对象: l.主要对象 }} />
                  <B onClick={() => edit("guardians", g)}>编辑共享信息</B>
                  <B onClick={() => edit("student_guardians", l)}>编辑关系</B>
                  <B onClick={() => remove("student_guardians", l.id)}>
                    解除关联
                  </B>
                </div>
              );
            })}
          </section>
        </>
      ) : tab === 1 ? (
        <section>
          <Assistant key={sid} sid={sid} />
        </section>
      ) : (
        <section>
          <Head title={tabs[tab]}>
            {tab === 2 && (
              <B
                onClick={() =>
                  set({ side: true, question: "总结学生情况", mode: "提取" })
                }
              >
                AI 提取记忆与待办
              </B>
            )}
            {tab === 9 ? (
              <Upload sid={sid} />
            ) : (
              <B variant="default" onClick={() => edit(t, {}, sid)}>
                <Plus />
                {names[t]}
              </B>
            )}
          </Head>
          <Records t={t} list={own(t, sid)} />
          {tab === 2 && (
            <>
              <h3>阶段摘要</h3>
              <Records
                t="student_summaries"
                list={own("student_summaries", sid)}
              />
            </>
          )}
        </section>
      )}
    </>
  );
}
function Head({ title, children = null }: any) {
  return (
    <div className="head">
      <h2>{title}</h2>
      <div className="line">{children}</div>
    </div>
  );
}
function Tabs({ items, value, change }) {
  return (
    <div className="tabs">
      {items.map((a, i) => (
        <button
          key={a}
          className={i === value ? "active" : ""}
          onClick={() => change(i)}
        >
          {a}
        </button>
      ))}
    </div>
  );
}
async function complete(a) {
  let x = { ...a, 任务状态: "已完成" },
    list = [x];
  if (a.周期 && a.周期 !== "无") {
    let { id, updated, 已提醒, ...v } = a;
    let next = (d, fmt) =>
      day(d || today())
        .add(1, ({ 每天: "day", 每周: "week", 每月: "month" } as any)[a.周期])
        .format(fmt);
    list.push({
      ...v,
      截止日期: next(a.截止日期, "YYYY-MM-DD"),
      提醒: a.提醒 ? next(a.提醒, "YYYY-MM-DDTHH:mm") : "",
    });
  }
  await mutate("batch", { t: "tasks", list });
}
function Records({ t, list, compact = false }: any) {
  if (!list.length) return <Empty />;
  let task = t === "tasks",
    mem = t === "student_memories",
    ledger = t === "lesson_transactions",
    course = t === "course_schedules",
    chat = t === "communication_records";
  return (
    <>
      {(chat
        ? [...list].sort((a, b) => b.日期.localeCompare(a.日期))
        : list
      ).map((a) => {
        let s = student(a.sid),
          ref =
            a.引用 &&
            own("communication_records", a.sid).find((c) => c.id === a.引用),
          pending = mem ? a.确认 === "待确认" : task && a.任务状态 === "待确认";
        let title =
          a.内容 ||
          a.姓名 ||
          a.称呼 ||
          a.名称 ||
          (course
            ? a.科目 + " · " + a.开始 + "–" + a.结束 + " " + teacher(a.教师)
            : ledger
              ? a.类型 + " " + a.原有 + " → " + a.结余 + " (" + a.变动 + ")"
              : a.阶段 || a.科目 + " · " + a.分数 + " 分");
        return (
          <div className="row" key={a.id}>
            {task && a.任务状态 === "待办" && (
              <button className="tick" title="完成" onClick={() => complete(a)}>
                <Check />
              </button>
            )}
            <div className="grow wrap">
              {s && (
                <button className="link" onClick={() => profile(s.id)}>
                  {s.姓名}　
                </button>
              )}
              {title}
              <small
                className={
                  task &&
                  a.截止日期 &&
                  a.截止日期 < today() &&
                  a.任务状态 !== "已完成"
                    ? "red"
                    : ""
                }
              >
                {[
                  a.日期 || a.截止日期 || "",
                  a.发送人,
                  a.渠道,
                  a.发送状态,
                  a.状态,
                  a.任务状态,
                  a.优先级,
                  a.确认,
                  a.分类,
                  a.性质,
                  a.原因,
                  a.来源,
                  a.电话,
                  a.科目,
                  a.教室,
                  a.课时 && a.课时 + "课时",
                  a.下次跟进日期,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
              {mem &&
                pending &&
                own(t, a.sid).some(
                  (v) =>
                    v.id !== a.id && v.分类 === a.分类 && v.确认 === "已确认",
                ) && (
                  <small className="red">已有同类记忆，请核对是否冲突</small>
                )}
              {ref && (
                <details>
                  <summary>查看原始引用</summary>
                  {ref.原文 || ref.内容}
                </details>
              )}
              {mem && (
                <details>
                  <summary>历史版本</summary>
                  {own("memory_versions", a.sid)
                    .filter((v) => v.记忆 === a.id)
                    .map((v) => (
                      <p key={v.id}>
                        {v.版本时间} {v.确认} {v.内容}
                      </p>
                    ))}
                </details>
              )}
              {chat && (
                <details>
                  <summary>原文</summary>
                  {a.原文 || a.内容}
                </details>
              )}
            </div>
            <div className="line actions">
              {pending && (
                <B
                  onClick={() =>
                    mutate("save", {
                      t,
                      x: {
                        ...a,
                        ...(mem ? { 确认: "已确认" } : { 任务状态: "待办" }),
                      },
                    })
                  }
                >
                  确认
                </B>
              )}
              {mem && pending && (
                <B
                  onClick={() =>
                    mutate("save", { t, x: { ...a, 确认: "忽略" } })
                  }
                >
                  忽略
                </B>
              )}
              {task && a.任务状态 === "待办" && (
                <B
                  title="延期一天"
                  onClick={() =>
                    mutate("save", {
                      t,
                      x: {
                        ...a,
                        截止日期: day(
                          a.截止日期 && a.截止日期 >= today()
                            ? a.截止日期
                            : today(),
                        )
                          .add(1, "day")
                          .format("YYYY-MM-DD"),
                        提醒: "",
                      },
                    })
                  }
                >
                  <CalendarClock />
                </B>
              )}
              {(task || a.阶段) && s && (
                <B
                  onClick={() =>
                    set({
                      sid: a.sid,
                      side: true,
                      question: a.阶段
                        ? "分析续费时机、真实成果和明确顾虑并给出下一步沟通草稿"
                        : a.内容,
                      mode: a.阶段 ? "问答" : "回复",
                    })
                  }
                >
                  <Sparkles />
                </B>
              )}
              {course && !["已完成", "请假"].includes(a.状态) && (
                <B
                  onClick={() =>
                    confirm("确认已上课并扣除 " + a.课时 + " 课时？") &&
                    mutate("finish", { t, id: a.id })
                  }
                >
                  完成
                </B>
              )}
              {chat && a.批次 && (
                <B
                  onClick={() =>
                    confirm("撤销整批消息及关联提取结果？") &&
                    mutate("undo", { sid: a.sid, id: a.批次 })
                  }
                >
                  撤销该批
                </B>
              )}
              {ledger
                ? !a.冲正 &&
                  !list.some((v) => v.冲正 === a.id) &&
                  a.变动 !== 0 && (
                    <B
                      onClick={() =>
                        confirm("确认生成反向流水？") &&
                        mutate("ledger", {
                          x: {
                            sid: a.sid,
                            冲正: a.id,
                            原因: "人工冲正",
                            变动: 0,
                          },
                        })
                      }
                    >
                      冲正
                    </B>
                  )
                : a.状态 !== "已完成" && (
                    <>
                      {t === "attachments" ? (
                        <B
                          onClick={() =>
                            call("attachment", { id: a.id, sid: a.sid })
                          }
                        >
                          另存为
                        </B>
                      ) : (
                        <B onClick={() => edit(t, a)}>编辑</B>
                      )}
                      <B
                        variant="ghost"
                        title="删除"
                        onClick={() => remove(t, a.id)}
                      >
                        <X />
                      </B>
                    </>
                  )}
            </div>
          </div>
        );
      })}
    </>
  );
}

let streamListener: any;
const tones = [
  "自然亲切",
  "专业稳重",
  "简短直接",
  "高情商沟通",
  "安抚情绪",
  "续费沟通",
];
function Assistant({
  sid = "",
  initial = "",
  mode = "问答",
  batch = "",
  incoming = "",
  auto = false,
  onParsed,
}: any) {
  let d = store((s) => s.d),
    [q, sq] = use(initial || incoming),
    [kind, sk] = use(mode),
    [ans, sa] = use(""),
    [busy, sb] = use(false),
    [preview, sp] = use<any>(),
    [sent, ss] = use<any>(),
    [tone, st] = use(tones[0]),
    [target, select] = use("家长"),
    [versions, sv] = use<any[]>([]);
  effect(() => {
    sq(incoming || initial);
    sk(mode);
  }, [incoming, initial, mode]);
  effect(() => {
    if (auto) prepare(initial);
  }, []);
  async function prepare(text = q, extra = "", k = kind) {
    let v = await call("preview", {
      sid,
      q: text,
      mode: k,
      batch,
      style: target + "，" + tone + "。" + (d.p[target + "风格"] || "") + extra,
    });
    sp({ ...v, kind: k, text });
  }
  async function run() {
    if (streamListener) return toast("已有任务正在生成");
    let job = preview;
    ss(job);
    sp(null);
    sb(true);
    sa("");
    streamListener = (c) => sa((old) => old + c);
    try {
      let r = await mutate("run", { token: job.token });
      sa(r.answer);
      sv((v) => [r.answer, ...v]);
      if (r.count !== undefined)
        toast("新增 " + r.count + " 条待确认记录，请在长期记忆及待办中核对");
    } finally {
      sb(false);
      streamListener = null;
    }
  }
  return (
    <div className="stack">
      {sid && (
        <div className="hint">
          <b>{label(student(sid))}</b>　余 {balance(sid)} 课时
          <p>
            {student(sid)?.薄弱点}{" "}
            {
              own("student_memories", sid).find((a) => a.确认 === "已确认")
                ?.内容
            }
          </p>
        </div>
      )}
      {sid && (
        <Tabs
          items={["问答", "回复", "提取"]}
          value={["问答", "回复", "提取"].indexOf(kind)}
          change={(i) => {
            sk(["问答", "回复", "提取"][i]);
            sp(null);
          }}
        />
      )}
      {kind === "回复" && (
        <div className="line">
          <select value={target} onChange={(e) => select(e.target.value)}>
            {["家长", "学生", "任课老师", "同事", "领导"].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          <select value={tone} onChange={(e) => st(e.target.value)}>
            {tones.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </div>
      )}
      <textarea
        placeholder={
          kind === "回复" ? "粘贴家长刚发来的消息…" : "输入问题或提取要求…"
        }
        value={q}
        onChange={(e) => {
          sq(e.target.value);
          sp(null);
        }}
      />
      <div className="line">
        {busy ? (
          <B onClick={() => call("stop")}>停止生成</B>
        ) : (
          <B variant="default" onClick={() => prepare()}>
            <Sparkles />
            {ans ? "重新生成" : "预览并生成"}
          </B>
        )}
        {sid && <B onClick={() => edit("tasks", { 内容: q }, sid)}>记待办</B>}
        {sid && (
          <B
            onClick={() =>
              edit("student_memories", { 内容: q, 分类: "重要事件" }, sid)
            }
          >
            记事件
          </B>
        )}
      </div>
      {preview && (
        <div className="hint">
          <b>发送前核对 · {d.p.服务商}</b>
          <small>
            {d.p.URL} · {d.p.模型}
          </small>
          <p>请确认已获授权，检查是否仍有隐私信息。仅发送以下内容。</p>
          <pre>{preview.messages.map((a) => a.content).join("\n")}</pre>
          <B variant="default" onClick={run}>
            确认发送
          </B>{" "}
          <B onClick={() => sp(null)}>取消</B>
        </div>
      )}
      {(ans || busy) && (
        <>
          <textarea
            className="answer"
            value={ans}
            onChange={(e) => sa(e.target.value)}
            placeholder="生成中…"
          />
          <div className="line">
            <B onClick={() => copy(ans)}>
              <Clipboard />
              复制
            </B>
            {sid && kind === "回复" && (
              <B onClick={() => importChat(sid, "家长：" + q + "\n我：" + ans)}>
                保存沟通
              </B>
            )}
            {kind === "排课" && (
              <B onClick={() => onParsed(ans)}>核对并查询课表</B>
            )}
            {kind === "风格" && (
              <B
                onClick={() =>
                  mutate("prefs", { x: { [target + "风格"]: ans } }).then(
                    () => {
                      close();
                      set({ revision: Date.now() });
                      toast("风格已保存");
                    },
                  )
                }
              >
                保存为{target}风格
              </B>
            )}
          </div>
          {kind === "回复" && (
            <div className="line">
              {"再自然一点 再简短一点 再委婉一点 更像真人 去掉AI味 不要太客套 不要有推销感 表达更坚定 增加具体学习反馈"
                .split(" ")
                .map((k) => (
                  <B key={k} onClick={() => prepare(q + "\n原稿：" + ans, k)}>
                    {k}
                  </B>
                ))}
            </div>
          )}
        </>
      )}
      {versions.length > 1 && (
        <div className="line">
          {versions.map((v, i) => (
            <B key={i} onClick={() => sa(v)}>
              版本 {versions.length - i}
            </B>
          ))}
        </div>
      )}
      {sent?.sources.length > 0 && (
        <details>
          <summary>本次参考来源 · {sent.sources.length}</summary>
          {sent.sources.map((s, i) => (
            <p key={i}>
              [{i + 1}] {s.k} {s.txt}
            </p>
          ))}
        </details>
      )}
      {kind === "风格" && (
        <select value={target} onChange={(e) => select(e.target.value)}>
          {["家长", "学生", "任课老师", "同事", "领导"].map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
      )}
      {sid && (
        <details>
          <summary>专属对话历史</summary>
          {own("ai_messages", sid).map((a) => (
            <article key={a.id}>
              <b>{a.问题}</b>
              <p>{a.内容}</p>
            </article>
          ))}
        </details>
      )}
    </div>
  );
}
function Messages({ d, sid }) {
  let [q, sq] = use(""),
    [input, si] = use(""),
    [msg, sm] = use(""),
    s = student(sid);
  return (
    <div className={mini ? "stack" : "messages"}>
      <section>
        <input
          placeholder="搜索学生 / 学号"
          value={q}
          onChange={(e) => sq(e.target.value)}
        />
        {d.students
          .filter((a) => match(a, q))
          .slice(0, mini ? 4 : 500)
          .map((a) => (
            <button
              key={a.id}
              className={"result " + (a.id === sid ? "active" : "")}
              onClick={() => {
                set({ sid: a.id });
                sm("");
                si("");
              }}
            >
              <Avatar s={a} />
              {a.姓名}
              <small>{a.学号}</small>
            </button>
          ))}
      </section>
      {!s ? (
        <Empty text="选择学生后开始处理消息" />
      ) : (
        <>
          {!mini && (
            <section className="stack">
              <Head title={s.姓名}>
                <B onClick={() => importChat(sid)}>导入</B>
              </Head>
              <div className="chats">
                {own("communication_records", sid)
                  .sort((a, b) => a.日期.localeCompare(b.日期))
                  .map((a) => (
                    <div key={a.id} className={a.发送人 === "我" ? "mine" : ""}>
                      <small>
                        {a.渠道||'历史记录'} · {a.发送人}　{a.日期 || "日期未知"}
                      </small>
                      <article>{a.内容}</article>
                    </div>
                  ))}
              </div>
              <textarea
                value={input}
                onChange={(e) => si(e.target.value)}
                placeholder="粘贴当前消息"
              />
              <B
                variant="default"
                onClick={() => {
                  sm(input);
                  si("");
                }}
              >
                <Send />
                交给回复助手
              </B>
            </section>
          )}
          <section>
            <Assistant key={sid + msg} sid={sid} incoming={msg} mode="回复" />
          </section>
        </>
      )}
    </div>
  );
}
function importChat(sid = "", text = "") {
  modal("导入沟通记录", <Importer initial={sid} text={text} />);
}
function parse(text) {
  return text
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .map((line) => {
      let m = line.match(
        /^(?:(\d{4}[-/]\d{1,2}[-/]\d{1,2}(?:[ T]\d{1,2}:\d{2}(?::\d{2})?)?)\s+)?([^：:\n]{1,30})[：:]\s*(.+)$/,
      );
      return {
        原文: line,
        日期: m?.[1]?.replaceAll("/", "-") || "",
        发送人: m?.[2]?.trim() || "",
        内容: m?.[3] || line,
      };
    });
}
function Importer({ initial, text }) {
  let [sid, select] = use(initial),
    [raw, sr] = use(text),
    [rows, update] = use<any[]>([]),
    [sender, ss] = use(""),
    [busy, sb] = use(""),
    [auto, sa] = use(true),
    [unknown, su] = use(false);
  let ctrl = React.useRef<any>(null);
  async function files(list) {
    if (!list.length) return;
    sb("读取文件…");
    try {
      let { read } = await import("./files");
      let str = await read([...list], sb, ctrl);
      sr((v) => v + "\n" + str);
      update([]);
    } finally {
      sb("");
    }
  }
  async function save() {
    if (
      !sid ||
      !rows.length ||
      rows.some(
        (a) =>
          !a.发送人.trim() ||
          !a.内容.trim() ||
          (!a.日期 && !unknown) ||
          (a.日期 &&
            !/^\d{4}-\d{1,2}-\d{1,2}([ T]\d{1,2}:\d\d(:\d\d)?)?$/.test(a.日期)),
      )
    )
      throw Error(
        "请核对学生、发送人、内容和日期，无法确定的日期请勾选保留未知",
      );
    let list = rows.map((a) => {
      let dt = day(a.日期);
      if (
        a.日期 &&
        (!dt.isValid() ||
          dt.date() !== Number(a.日期.split(/[ T]/)[0].split("-")[2]))
      )
        throw Error("存在无效日期");
      return {
        ...a,
        日期: !a.日期
          ? ""
          : dt.format(
              a.日期.length <= 10 ? "YYYY-MM-DD" : "YYYY-MM-DD HH:mm:ss",
            ),
        内容: a.内容.trim(),
        发送人: a.发送人.trim(),
      };
    });
    if (
      !confirm(
        "确认归入 " +
          label(student(sid)) +
          "？共 " +
          list.length +
          " 条，重复项将跳过。",
      )
    )
      return;
    let r = await mutate("import", { sid, list });
    close();
    toast("导入 " + r.count + " 条，跳过 " + (list.length - r.count) + " 条");
    if (auto && r.count)
      modal(
        "摘要与记忆预览",
        <Assistant
          sid={sid}
          mode="提取"
          initial="总结本批沟通并提取记忆与待办"
          batch={r.batch}
          auto
        />,
      );
  }
  return (
    <div
      className="stack"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        files(e.dataTransfer.files);
      }}
    >
      <Pick value={sid} onChange={select} />
      <div className="hint">
        单次读取微信窗口请用顶部「微信助手」。此处支持粘贴或拖入
        TXT、CSV、Excel、JSON、PDF、截图。每行一条，如 2026-05-12 18:30
        家长：周六请假。截图仅本地 OCR，请人工核对气泡、顺序和日期。
      </div>
      <input
        type="file"
        multiple
        disabled={!!busy}
        onChange={(e) => files(e.target.files)}
      />
      {busy && <B onClick={() => ctrl.current?.()}>{busy} · 停止识别</B>}
      <textarea
        value={raw}
        onChange={(e) => {
          sr(e.target.value);
          update([]);
        }}
        placeholder="粘贴聊天内容"
      />
      <div className="line">
        <B onClick={() => update(parse(raw))}>解析预览</B>
        <input
          placeholder="批量补全缺失发送人"
          value={sender}
          onChange={(e) => ss(e.target.value)}
        />
        <B
          onClick={() =>
            update(rows.map((a) => ({ ...a, 发送人: a.发送人 || sender })))
          }
        >
          补全
        </B>
      </div>
      {rows.length > 0 && (
        <>
          <div className="scroll">
            {rows.map((a, i) => (
              <div className="line nowrap" key={i}>
                {["日期", "发送人", "内容"].map((k) => (
                  <input
                    key={k}
                    placeholder={k}
                    value={a[k]}
                    onChange={(e) =>
                      update(
                        rows.map((v, j) =>
                          i === j ? { ...v, [k]: e.target.value } : v,
                        ),
                      )
                    }
                  />
                ))}
                <B onClick={() => update(rows.filter((_, j) => j !== i))}>
                  <X />
                </B>
              </div>
            ))}
          </div>
          <label>
            <input
              type="checkbox"
              checked={unknown}
              onChange={(e) => su(e.target.checked)}
            />{" "}
            已核对，空白日期保留为未知
          </label>
          <label>
            <input
              type="checkbox"
              checked={auto}
              onChange={(e) => sa(e.target.checked)}
            />{" "}
            导入后预览 AI 摘要、记忆与待办请求
          </label>
          <B variant="default" onClick={save}>
            确认导入 {rows.length} 条
          </B>
        </>
      )}
    </div>
  );
}
function Upload({ sid }) {
  return (
    <input
      type="file"
      onChange={(e) => {
        let f = e.target.files[0];
        if (!f) return;
        if (f.size > 15000000) return toast("附件上限 15 MB");
        let r = new FileReader();
        r.onload = () =>
          mutate("save", {
            t: "attachments",
            x: { sid, 名称: f.name, 文件: String(r.result).split(",")[1] },
          });
        r.readAsDataURL(f);
      }}
    />
  );
}
async function excel(title, rows) {
  let { write } = await import("./files");
  await write(title, rows);
}
function studentImport() {
  modal("导入学生名单", <Roster />);
}
function Roster() {
  let [list, sl] = use<any[]>([]);
  let keys = fields.students.replaceAll("*", "").replaceAll("#", "").split(" ");
  return (
    <div className="stack">
      <B
        onClick={() =>
          excel("学生模板", [Object.fromEntries(keys.map((k) => [k, ""]))])
        }
      >
        下载 Excel 模板
      </B>
      <input
        type="file"
        accept=".xlsx"
        onChange={async (e) => {
          let f = e.target.files[0];
          if (!f) return;
          let { sheet } = await import("./files");
          let a = await sheet(f);
          sl(
            a
              .map((x) =>
                Object.fromEntries(
                  Object.entries(x).filter(([k]) => keys.includes(k)),
                ),
              )
              .map((v) => ({ ...v, 在读状态: v.在读状态 || "在读" })),
          );
        }}
      />
      <p>仅新增档案，学号不得重复。期初余额请通过课时管理登记。</p>
      <pre>
        {list.map((x) => x.姓名 + " " + (x.学号 || "自动编号")).join("\n")}
      </pre>
      {!!list.length && (
        <B
          onClick={async () => {
            await mutate("batch", { t: "students", list });
            close();
            go(1);
          }}
        >
          确认导入 {list.length} 人
        </B>
      )}
    </div>
  );
}
const pending = (d) =>
  d.tasks
    .filter((a) => a.任务状态 !== "已完成")
    .sort(
      (a, b) =>
        (a.截止日期 || "9").localeCompare(b.截止日期 || "9") ||
        Number(b.优先级 === "紧急") - Number(a.优先级 === "紧急"),
    );
const active = (d) => d.students.filter((s) => s.在读状态 === "在读");
function latest(s) {
  return own("renewal_records", s.id).sort((a, b) =>
    b.日期.localeCompare(a.日期),
  )[0];
}
function attention(d) {
  return active(d).filter(
    (s) => balance(s.id) <= Math.max(...d.p.提醒阈值.split(",").map(Number)),
  );
}
function follow(d) {
  return active(d).filter((s) => {
    let a = latest(s);
    return a
      ? a.阶段 === "需要跟进" || (a.下次跟进日期 && a.下次跟进日期 <= today())
      : balance(s.id) <= 5;
  });
}
function Home({ d }) {
  const queues=inbox(d,date(-14))
  let hour = cn().hour(),
    Greeting = hour < 12 ? Sun : hour < 18 ? CloudSun : Moon,
    tasks = pending(d),
    due = tasks.filter((a) => a.截止日期 === today()),
    late = tasks.filter((a) => a.截止日期 && a.截止日期 < today()),
    courses = d.course_schedules
      .filter((a) => a.日期 === today() && a.状态 !== "请假")
      .sort((a, b) => a.开始.localeCompare(b.开始)),
    risk = attention(d),
    renew = follow(d),
    feedback = tasks.filter((a) => a.内容.includes("反馈")),
    change = d.course_schedules.filter((a) => a.状态 === "待确认");
  return (
    <>
      <div className="welcome">
        <div>
          <h1>
            {hour < 6
              ? "夜深了"
              : hour < 12
                ? "上午好"
                : hour < 18
                  ? "下午好"
                  : "晚上好"}
            ，{d.p.昵称}
            <Greeting color="#e7aa46" size={26} />
          </h1>
          <p>
            {cn().format("YYYY 年 M 月 D 日")}　星期
            {"日一二三四五六"[cn().day()]}　·　今天有 {courses.length} 节课，
            {due.length} 项待办
          </p>
        </div>
        <B
          variant="default"
          onClick={() =>
            set({
              side: true,
              sid: "",
              mode: "全局",
              question:
                "根据今天的任务、课程和续费情况，按紧急程度和截止时间生成今日工作计划，分上午下午。",
            })
          }
        >
          <Sparkles />
          生成今日工作计划
        </B>
      </div>
      <div className="stats">
        {[
          ["今日课程", courses, CalendarDays, 4],
          ["今日待办", due, ListChecks, 7],
          ["课时预警", risk, Clock3, 5],
          ["续费跟进", renew, RefreshCw, 6],
        ].map(([k, a, I, n]: any, i) => (
          <button className="metric" key={k} onClick={() => go(n)}>
            <span className={"symbol tone" + i}>
              <I />
            </span>
            <div>
              <small>{k}</small>
              <strong>{a.length}</strong>
            </div>
            <ArrowUpRight />
          </button>
        ))}
      </div>
      <section className="reviewStrip">
        <b>集中处理</b><B onClick={()=>intakeForm()}>智能建档</B>
        {['回复草稿','待确认','未完成承诺','联系提醒'].map((v,i)=><button key={i} onClick={()=>reviewInbox(i)}>{v} <strong>{[queues.drafts,queues.pending,queues.promises,queues.detached][i].length}</strong></button>)}
        <B onClick={syncSheet}><RefreshCw/>{d.sheet?'Excel · '+d.sheet.status:'连接 Excel'}</B>
      </section>
      <div className="columns">
        <div className="stack">
          <section>
            <Head title="待办事项">
              <B variant="ghost" onClick={() => edit("tasks")}>
                <Plus />
                添加待办
              </B>
            </Head>
            <div className="line">
              <button className="pill red" onClick={() => go(7)}>
                已逾期 {late.length}
              </button>
              <button className="pill" onClick={() => go(7)}>
                待反馈 {feedback.length}
              </button>
              <button className="pill" onClick={() => go(4)}>
                调课待确认 {change.length}
              </button>
            </div>
            <Records t="tasks" list={[...late, ...due].slice(0, 6)} />
            <button className="more" onClick={() => go(7)}>
              查看全部待办 <ChevronRight />
            </button>
          </section>
          <section>
            <Head title="最近处理的学生" />
            <div className="line">
              {[...d.students]
                .sort((a, b) => recent(b).localeCompare(recent(a)))
                .slice(0, 6)
                .map((s) => (
                  <button
                    key={s.id}
                    className="person"
                    onClick={() => profile(s.id)}
                  >
                    <Avatar s={s} />
                    {s.姓名}
                  </button>
                ))}
              {!d.students.length && (
                <B onClick={() => edit("students")}>新建学生</B>
              )}
            </div>
          </section>
        </div>
        <div className="stack">
          <section>
            <Head title="今日课表">
              <B variant="ghost" onClick={() => go(4)}>
                查看课表
                <ChevronRight />
              </B>
            </Head>
            {!courses.length && <Empty text="今天暂无课程" />}
            {courses.map((c, i) => (
              <button
                className="schedule"
                key={c.id}
                onClick={() => profile(c.sid, 5)}
              >
                <div>
                  <b>{c.开始}</b>
                  <small>{c.结束}</small>
                </div>
                <div className={"bar tone" + (i % 5)} />
                <div className="grow left">
                  <b>
                    {student(c.sid)?.姓名} · {c.科目}
                  </b>
                  <small>
                    {teacher(c.教师)}　{c.教室}
                  </small>
                </div>
                <span className="pill">{c.状态}</span>
              </button>
            ))}
          </section>
          <section>
            <Head title="重点关注" />
            {risk
              .sort((a, b) => balance(a.id) - balance(b.id))
              .slice(0, 4)
              .map((s) => (
                <button
                  key={s.id}
                  className="result"
                  onClick={() => profile(s.id, 6)}
                >
                  <Avatar s={s} />
                  {s.姓名}
                  <small>剩余 {balance(s.id)} 课时</small>
                </button>
              ))}
            {!risk.length && <Empty text="暂无课时预警" />}
          </section>
        </div>
      </div>
    </>
  );
}
function recent(s) {
  return [
    s.updated,
    ...[
      "communication_records",
      "ai_messages",
      "tasks",
      "student_memories",
    ].map((t) => own(t, s.id)[0]?.updated || ""),
  ]
    .sort()
    .pop();
}
function Tasks({ d }) {
  let [i, si] = use(0),
    [q, sq] = use("");
  return (
    <>
      <Head title="待办事项">
        <B onClick={()=>reviewInbox(2)}>承诺跟进</B>
        <B variant="default" onClick={() => edit("tasks")}>
          新增待办
        </B>
      </Head>
      <section>
        <Tabs
          items={["未完成", "今天", "明天", "本周", "逾期", "待确认", "已完成"]}
          value={i}
          change={si}
        />
        <input
          placeholder="搜索任务"
          value={q}
          onChange={(e) => sq(e.target.value)}
        />
        <Records
          t="tasks"
          list={(i === 6 ? d.tasks : pending(d)).filter(
            (a) =>
              match(a, q) &&
              [
                true,
                a.截止日期 === today(),
                a.截止日期 === date(1),
                a.截止日期 >= date(-((cn().day() + 6) % 7)) &&
                  a.截止日期 <= date(6 - ((cn().day() + 6) % 7)),
                a.截止日期 && a.截止日期 < today(),
                a.任务状态 === "待确认",
                a.任务状态 === "已完成",
              ][i],
          )}
        />
      </section>
    </>
  );
}
function Calendar({ d }) {
  let [i, si] = use(1),
    [dt, sd] = use(today()),
    [id, select] = use(""),
    [q, sq] = use(""),
    [slots, ss] = use<any>(null);
  let unit: any = i === 0 ? "day" : i === 2 ? "month" : "week",
    base = day(dt),
    start =
      i === 0
        ? base
        : i === 2
          ? base.startOf("month")
          : base.subtract((base.day() + 6) % 7, "day"),
    days = Array.from(
      { length: i === 0 ? 1 : i === 2 ? base.daysInMonth() : 7 },
      (_, j) => start.add(j, "day").format("YYYY-MM-DD"),
    );
  async function find(withAI = false) {
    let names = (list) =>
        list.filter(
          (a) => q.includes(a.姓名) || (a.学号 && q.includes(a.学号)),
        ),
      s = names(d.students),
      t = names(d.teachers);
    if (s.length !== 1 || t.length !== 1)
      return toast("请写明唯一学生全名或学号、教师全名");
    if (withAI) {
      modal(
        "解析排课条件",
        <Assistant
          mode="排课"
          initial={q}
          auto
          onParsed={async (text) => {
            let a;
            try {
              a = JSON.parse(
                text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1),
              );
            } catch {
              return toast("请核对模型输出格式");
            }
            if (
              !a.日期 ||
              day(a.日期).format("YYYY-MM-DD") !== a.日期 ||
              !Number.isInteger(a.分钟) ||
              a.分钟 <= 0 ||
              !a.开始 ||
              typeof a.科目 !== "string"
            )
              return toast("请补充明确日期、时间、分钟和科目");
            let h = a.分钟 / 60,
              x = {
                sid: s[0].id,
                教师: t[0].id,
                日期: a.日期,
                开始: a.开始,
                科目: a.科目,
                课时: String(Math.round(h * 100) / 100),
                状态: "已安排",
              };
            ss(await call("slots", { x, minutes: a.分钟 }));
            close();
          }}
        />,
      );
      return;
    }
    let h = q.match(/(\d+|[一二三四五六七八九十])(?:点|:)(\d+)?/),
      dur = q.match(/(\d+|[一二两三四五])小时/),
      num = (v) =>
        Number(v) || "零一二三四五六七八九十".indexOf(v === "两" ? "二" : v),
      hour = h ? num(h[1]) : q.includes("下午") ? 13 : 9;
    if (/下午|晚上/.test(q) && hour < 12) hour += 12;
    let wd = q.match(/(下?)周([一二三四五六日天])/),
      dateStr =
        q.match(/\d{4}-\d\d-\d\d/)?.[0] ||
        (wd
          ? date(
              (wd[1] ? 7 : 0) +
                "一二三四五六日".indexOf(wd[2].replace("天", "日")) -
                ((cn().day() + 6) % 7),
            )
          : q.includes("明天")
            ? date(1)
            : dt);
    let x = {
      sid: s[0].id,
      教师: t[0].id,
      日期: dateStr,
      开始: String(hour).padStart(2, "0") + ":" + (h?.[2] || "00"),
      科目: t[0].科目 || s[0].科目,
      课时: String(dur ? num(dur[1]) : 1),
      状态: "已安排",
    };
    ss(await call("slots", { x, minutes: +x.课时 * 60 }));
  }
  return (
    <>
      <Head title="智能排课">
        <B variant="default" onClick={() => edit("course_schedules")}>
          新增课程
        </B>
      </Head>
      <section>
        <div className="line">
          <input
            className="grow"
            placeholder="本地查空档，如 林思远 周六下午三点以后 周老师 两小时"
            value={q}
            onChange={(e) => sq(e.target.value)}
          />
          <B onClick={() => find()}>查询可约时间</B>
          <B onClick={() => find(true)}>
            <Sparkles />
            AI 解析
          </B>
        </div>
        {slots && (
          <div className="line">
            {slots.length
              ? slots.map((x) => (
                  <B key={x.开始} onClick={() => edit("course_schedules", x)}>
                    {student(x.sid)?.姓名} {teacher(x.教师)} {x.科目} {x.日期}{" "}
                    {x.开始}–{x.结束}
                  </B>
                ))
              : "暂无可选时段，请核对课时和可用时间"}
          </div>
        )}
        <Tabs
          items={["日", "周", "月", "教师", "学生"]}
          value={i}
          change={(n) => {
            si(n);
            select("");
          }}
        />
        <div className="line">
          <B onClick={() => sd(base.subtract(1, unit).format("YYYY-MM-DD"))}>
            上一页
          </B>
          <input
            type="date"
            value={dt}
            onChange={(e) => sd(e.target.value || today())}
          />
          <B onClick={() => sd(base.add(1, unit).format("YYYY-MM-DD"))}>
            下一页
          </B>
          <B onClick={() => sd(today())}>今天</B>
          {i === 3 ? (
            <select onChange={(e) => select(e.target.value)}>
              <option value="">全部老师</option>
              {d.teachers.map((a) => (
                <option key={a.id} value={a.id}>
                  {label(a)}
                </option>
              ))}
            </select>
          ) : i === 4 ? (
            <Pick value={id} onChange={select} />
          ) : null}
        </div>
        <div className={"calendar " + (i === 0 ? "single" : "")}>
          {days.map((v) => (
            <div
              className={v === today() ? "day current" : "day"}
              key={v}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                let c = d.course_schedules.find(
                  (a) => a.id === e.dataTransfer.getData("text"),
                );
                if (c)
                  edit("course_schedules", { ...c, 日期: v, 状态: "调课" });
              }}
            >
              <button onClick={() => edit("course_schedules", { 日期: v })}>
                {v.slice(5)} 周{"日一二三四五六"[day(v).day()]}
              </button>
              {d.course_schedules
                .filter(
                  (a) =>
                    a.日期 === v && (!id || a[i === 3 ? "教师" : "sid"] === id),
                )
                .sort((a, b) => a.开始.localeCompare(b.开始))
                .map((a) => (
                  <button
                    draggable={a.状态 !== "已完成"}
                    onDragStart={(e) => e.dataTransfer.setData("text", a.id)}
                    className="lesson"
                    key={a.id}
                    onClick={() =>
                      modal(
                        "课程详情",
                        <Records t="course_schedules" list={[a]} />,
                      )
                    }
                  >
                    {a.开始}–{a.结束}
                    <br />
                    {student(a.sid)?.姓名} · {a.科目}
                    <br />
                    {teacher(a.教师)}
                    <br />
                    {a.状态}
                  </button>
                ))}
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
function Finance({ d, renew = false }: any) {
  let [id, sel] = use(""),
    [i, si] = use(0),
    t = renew ? "renewal_records" : "lesson_transactions";
  let list = (id ? [student(id)] : d.students)
    .filter(Boolean)
    .sort((a, b) => balance(a.id) - balance(b.id));
  function card(s) {
    let a = latest(s),
      n = balance(s.id),
      eta = own("course_schedules", s.id)
        .filter((c) => !["请假", "已完成"].includes(c.状态))
        .sort((a, b) => a.日期.localeCompare(b.日期))
        .find((c) => (n -= +c.课时) <= 0);
    return (
      <article key={s.id}>
        <button className="link" onClick={() => profile(s.id, renew ? 7 : 6)}>
          {label(s)}
        </button>
        　余 {balance(s.id)} 课时　
        {renew
          ? a?.阶段 || stages[0]
          : "提醒线 " +
            (d.p.提醒阈值
              .split(",")
              .map(Number)
              .sort((a, b) => a - b)
              .find((x) => x >= balance(s.id)) ?? "—")}
        {renew && (
          <p>
            预计用尽 {eta?.日期 || "排课不足以估算"} · 已续{" "}
            {own(t, s.id).filter((v) => v.阶段 === "已续费").length} 次 ·
            上次沟通{" "}
            {own("communication_records", s.id)
              .map((c) => c.日期)
              .sort()
              .pop() || "—"}{" "}
            · 下次 {a?.下次跟进日期 || "—"}
            <br />
            需求 {a?.需求}　顾虑 {a?.顾虑}　未解决 {a?.未解决问题}
          </p>
        )}
        <B onClick={() => edit(t, {}, s.id)}>
          {renew ? "记录跟进" : "变动课时"}
        </B>
        {renew && (
          <B
            onClick={() =>
              set({
                sid: s.id,
                side: true,
                mode: "问答",
                question:
                  "结合真实成果、需求、顾虑分析续费时机，给出沟通建议与话术",
              })
            }
          >
            <Sparkles />
          </B>
        )}
      </article>
    );
  }
  return (
    <>
      <Head title={renew ? "续费管理" : "课时管理"}>
        <Pick value={id} onChange={sel} empty="全部学生" />
      </Head>
      <section>
        {renew && <Tabs items={["列表", "看板"]} value={i} change={si} />}
        {i ? (
          <div className="board">
            {stages.map((k) => (
              <div key={k}>
                <h3>{k}</h3>
                {list
                  .filter((s) => (latest(s)?.阶段 || stages[0]) === k)
                  .map(card)}
              </div>
            ))}
          </div>
        ) : (
          list.map(card)
        )}
        {!list.length && <Empty />}
        {id && <Records t={t} list={own(t, id)} />}
      </section>
    </>
  );
}
function Templates({ d }) {
  let [sid, select] = use(""),
    [q, sq] = use(""),
    [fav, sf] = use(false),
    s = student(sid),
    next = own("course_schedules", sid)
      .filter((a) => a.日期 >= today() && !["请假", "已完成"].includes(a.状态))
      .sort((a, b) => (a.日期 + a.开始).localeCompare(b.日期 + b.开始))[0];
  return (
    <>
      <Head title="话术中心">
        <B variant="default" onClick={() => edit("message_templates")}>
          新建话术
        </B>
      </Head>
      <section>
        <div className="line">
          <Pick value={sid} onChange={select} />
          <input
            placeholder="搜索话术"
            value={q}
            onChange={(e) => sq(e.target.value)}
          />
          <B onClick={() => sf(!fav)}>{fav ? "查看全部" : "仅收藏"}</B>
        </div>
        {d.message_templates
          .filter((a) => match(a, q) && (!fav || a.收藏 === "是"))
          .map((a) => {
            let v = s
              ? a.内容.replace(
                  /\{([^}]+)\}/g,
                  (m, k) =>
                    ({
                      ...s,
                      余额: balance(sid),
                      下次课:
                        next && next.日期 + " " + next.开始 + " " + next.科目,
                    })[k] ?? m,
                )
              : a.内容;
            return (
              <article key={a.id}>
                <Head title={a.标题}>
                  <B
                    onClick={() =>
                      mutate("save", {
                        t: "message_templates",
                        x: { ...a, 收藏: a.收藏 === "是" ? "否" : "是" },
                      })
                    }
                  >
                    {a.收藏 === "是" ? "取消收藏" : "收藏"}
                  </B>
                  <B onClick={() => edit("message_templates", a)}>编辑</B>
                  <B onClick={() => remove("message_templates", a.id)}>删除</B>
                  <B onClick={() => copy(v)}>复制</B>
                </Head>
                {v}
              </article>
            );
          })}
      </section>
    </>
  );
}
function Chart({ data }) {
  let el = React.useRef(null);
  effect(() => {
    let chart,
      dead = false;
    import("echarts").then((ec) => {
      if (dead) return;
      chart = ec.init(el.current);
      chart.setOption({
        grid: { top: 16, bottom: 34 },
        xAxis: { type: "category", data: Object.keys(data) },
        yAxis: { type: "value", minInterval: 1 },
        series: [
          {
            type: "bar",
            data: Object.values(data),
            itemStyle: { color: "#5396de", borderRadius: [5, 5, 0, 0] },
            barMaxWidth: 40,
          },
        ],
      });
    });
    return () => {
      dead = true;
      chart?.dispose();
    };
  }, [JSON.stringify(data)]);
  return <div ref={el} style={{ height: 220 }} />;
}
function Reports({ d }) {
  let [from, sf] = use(cn().startOf("month").format("YYYY-MM-DD")),
    [to, st] = use(today()),
    [sid, select] = use(""),
    [i, si] = use(0);
  let range = (v) => v && v.slice(0, 10) >= from && v.slice(0, 10) <= to,
    sub = (a) => !sid || a.sid === sid,
    students = d.students.filter((s) => !sid || s.id === sid),
    rows = (t) => d[t].filter((a) => sub(a) && range(a.日期 || a.updated)),
    r = rows("renewal_records"),
    paid = r.filter((a) => a.阶段 === "已续费"),
    num = (a) => new Set(a.map((v) => v.sid)).size,
    tasks = rows("tasks"),
    ratio = (a, b) => (b ? ((a / b) * 100).toFixed(1) + "%" : "—"),
    courses = rows("course_schedules"),
    count = (a) =>
      a.reduce(
        (o, k) => ({ ...o, [k || "未填"]: (o[k || "未填"] || 0) + 1 }),
        {},
      );
  let stats = {
    管理学生: students.length,
    在读: students.filter((s) => s.在读状态 === "在读").length,
    期间新增: students.filter((s) => range(s.报名日期)).length,
    期间结课: students.filter((s) => range(s.结课日期)).length,
    消课: rows("lesson_transactions")
      .filter((a) => a.课程)
      .reduce((n, a) => n - a.变动, 0),
    续费人数: num(paid),
    续费金额: paid.reduce((n, a) => n + Number(a.金额 || 0), 0),
    续费率: ratio(num(paid), num(r)),
    待办完成率: ratio(
      tasks.filter((a) => a.任务状态 === "已完成").length,
      tasks.length,
    ),
    待跟进: follow(d).filter((s) => !sid || s.id === sid).length,
  };
  let subjects = count(students.map((a) => a.科目)),
    teachers = count(courses.map((a) => teacher(a.教师))),
    titles = ["工作总结", "阶段学习报告", "家长沟通报告", "续费跟进报告"],
    list = [tasks, rows("exam_scores"), rows("communication_records"), r][i];
  let out = [
    ...Object.entries({
      ...stats,
      ...Object.fromEntries(
        Object.entries(subjects).map(([k, v]) => ["科目 " + k, v]),
      ),
      ...Object.fromEntries(
        Object.entries(teachers).map(([k, v]) => ["授课 " + k, v]),
      ),
    }).map(([指标, 值]) => ({ 起始: from, 截至: to, 指标, 值 })),
    ...list.map((a) => ({ 学生: label(student(a.sid)), ...clean(a) })),
  ];
  return (
    <>
      <Head title="数据统计">
        <B onClick={() => excel(titles[i], out)}>导出 Excel</B>
        <B onClick={() => call("pdf")}>导出 PDF</B>
      </Head>
      <section>
        <div className="line">
          {["今日", "本周", "本月"].map((k, j) => (
            <B
              key={k}
              onClick={() => {
                sf(
                  [
                    today(),
                    date(-((cn().day() + 6) % 7)),
                    cn().startOf("month").format("YYYY-MM-DD"),
                  ][j],
                );
                st(today());
              }}
            >
              {k}
            </B>
          ))}
          <input
            type="date"
            value={from}
            onChange={(e) => sf(e.target.value)}
          />
          <input type="date" value={to} onChange={(e) => st(e.target.value)} />
          <Pick value={sid} onChange={select} empty="全部学生" />
        </div>
        <Tabs items={titles} value={i} change={si} />
      </section>
      <section id="report">
        <h2>
          {titles[i]}　{student(sid)?.姓名}　{from} 至 {to}
        </h2>
        <Details a={stats} />
        <p>
          管理含归档，在读与跟进取当前状态。新增按报名日，结课按结课日，消课按流水净额。续费率按期间已续人数
          / 有跟进记录人数，任务按最近变更日统计完成占比。金额单位为元。
        </p>
        <h3>学生科目分布（按档案科目组合）</h3>
        <Chart data={subjects} />
        <Details a={subjects} />
        <h3>教师课程数量（含请假）</h3>
        <Details a={teachers} />
        {list.map((a) => (
          <article key={a.id}>
            <b>{label(student(a.sid))}</b>
            <Details a={a} />
          </article>
        ))}
      </section>
    </>
  );
}
const endpoints = {
  DeepSeek: "https://api.deepseek.com",
  通义千问: "https://dashscope.aliyuncs.com/compatible-mode/v1",
  豆包: "https://ark.cn-beijing.volces.com/api/v3",
  "智谱 GLM": "https://open.bigmodel.cn/api/paas/v4",
  Ollama: "http://localhost:11434/v1",
  自定义: "",
};
function Setup({ d, full = false }: any) {
  let [x, sx] = use<any>(d.p),
    [key, sk] = use(""),
    [pass, sp] = use(""),
    [old, so] = use(""),
    [bp, sb] = use(""),
    [clear, sc] = use(false),
    [start, ss] = use("进入工作台");
  let u = d.ai_usage.filter((a) => a.日期.startsWith(today().slice(0, 7))),
    cost = u.reduce((n, a) => n + a.cost, 0);
  let change = (v) => {
    if (v.服务商 !== x.服务商) {
      sk("");
      v.URL = endpoints[v.服务商];
      v.模型 = v.服务商 === "DeepSeek" ? "deepseek-flash" : "";
    }
    sx(v);
  };
  let form = (spec) => <Form {...{ spec, d, x, set: change }} />;
  async function save() {
    if (!x.昵称.trim()) throw Error("请输入昵称");
    if (pass || old) await call("password", { pw: old, pass });
    await mutate("prefs", {
      x: { ...x, 已引导: "是" },
      key,
      clear,
      backpass: bp,
    });
    sp("");
    so("");
    sk("");
    sb("");
    sc(false);
    toast("设置已保存");
    if (!full) {
      close();
      if (start === "导入 Excel") studentImport();
      if (start === "手动建档") edit("students");
    }
  }
  return (
    <div className="stack">
      <div className="hint">
        数据保存在本机。处理真实学生资料前请确认机构授权和隐私要求。
        <br />
        演示与正式数据分库保存。
        <B onClick={() => call("demo")}>
          {d.demo ? "返回正式库" : "体验 30 人演示库"}
        </B>
      </div>
      {form("昵称* 主题")}
      <details open={full}>
        <summary>AI 服务 · 可跳过</summary>
        {form("服务商 云端 URL 模型 温度 最大输出 表情 预算 输入单价 输出单价")}
        <label>
          API Key · {d.hasKey ? "已加密保存，留空沿用" : "未设置"}
          <input
            type="password"
            autoComplete="off"
            value={key}
            onChange={(e) => sk(e.target.value)}
          />
        </label>
        <label>
          <input
            type="checkbox"
            checked={clear}
            onChange={(e) => sc(e.target.checked)}
          />{" "}
          清除已保存密钥
        </label>
        <p>
          更换地址或服务商需重填密钥。本月 {u.reduce((n, a) => n + a.tokens, 0)}{" "}
          Token，按调用时填写的每百万 Token 费率估算 ¥{cost.toFixed(4)}
          。未填费率或接口未返回用量的部分未计费。
          {+x.预算 && cost >= +x.预算 ? "已达到预算！" : ""}
        </p>
        {full && (
          <B
            onClick={async () => {
              await save();
              modal("测试连接", <Assistant mode="连接" initial="你好" auto />);
            }}
          >
            保存并测试连接
          </B>
        )}
      </details>
      {full && (
        <>
          <details>
            <summary>个人语言风格</summary>
            <p>
              粘贴自己发过的脱敏消息，提取后再核对语言特征。清空后保存即可重置。
            </p>
            <B onClick={() => modal("语言风格学习", <Assistant mode="风格" />)}>
              学习我的表达
            </B>
            {form("家长风格# 学生风格# 任课老师风格# 同事风格# 领导风格#")}
          </details>
          {form("提醒阈值 节假日 后台 自启 锁定分钟 自动备份")}
          <p>
            阈值以英文逗号分隔。节假日填 YYYY-MM-DD。自启仅安装版生效。快捷键
            Ctrl / ⌘ + Shift + J 悬浮，U 导入剪贴板。
            {d.shortcuts?.includes(false) ? "有快捷键被占用。" : ""}
          </p>
        </>
      )}
      <h3>备份与启动保护</h3>
      <div className="line">
        <B
          onClick={async () => {
            let dir = await call("folder");
            if (dir) sx({ ...x, 目录: dir });
          }}
        >
          选择备份位置
        </B>
        {x.目录 || d.root + "/backups"}
      </div>
      {d.hasLock && (
        <label>
          原启动密码（只填此项将解除保护）
          <input
            type="password"
            value={old}
            onChange={(e) => so(e.target.value)}
          />
        </label>
      )}
      <label>
        新启动密码 · 可选，至少 6 位
        <input
          type="password"
          value={pass}
          onChange={(e) => sp(e.target.value)}
        />
      </label>
      {full && (
        <>
          <label>
            备份密码 · 至少 8 位，设置自动备份后保存到系统安全存储
            <input
              type="password"
              value={bp}
              onChange={(e) => sb(e.target.value)}
            />
          </label>
          <div className="line">
            <B
              onClick={async () =>
                toast("已加密备份至 " + (await mutate("backup", { pw: bp })))
              }
            >
              立即备份
            </B>
            <B
              onClick={() =>
                confirm(
                  "将覆盖当前库并重启界面，已自动保留恢复前的加密副本。确认继续？",
                ) && call("restore", { pw: bp })
              }
            >
              从备份恢复
            </B>
            {d.hasLock && (
              <B onClick={() => call("lock")}>
                <Lock />
                锁定
              </B>
            )}
          </div>
          <small>
            最近备份 {d.backup_records[0]?.位置 || "无"} ·
            请妥善保管密码。启动密码无法加密本机数据库。
          </small>
        </>
      )}
      {!full && (
        <select value={start} onChange={(e) => ss(e.target.value)}>
          {["进入工作台", "导入 Excel", "手动建档"].map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
      )}
      <B variant="default" onClick={save}>
        {full ? "保存设置" : "开始使用"}
      </B>
    </div>
  );
}
function App() {
  let { d, page, sid, tab, m, msg, side, question, mode } = store(),
    [fold, sf] = use(false),
    [pw, sp] = use("");
  effect(() => {
    reload();
    edu.listen((e) => {
      if (e === "refresh") reload();
      if (e?.chunk) streamListener?.(e.chunk);
      if (e?.paste !== undefined && !get().d?.locked) modal("微信助手",<WeChat key={Date.now()} {...{d:get().d,call,reload,profile,mini,toast,initialText:e.paste}}/>);
      if (e?.notice) toast(e.notice);
    });
    window.onkeydown = (e) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        !get().d?.locked
      ) {
        e.preventDefault();
        search();
      }
      if (e.key === "Escape") close();
    };
  }, []);
  effect(() => {
    if (d?.p) document.documentElement.dataset.theme = d.p.主题;
  }, [d?.p?.主题]);
  if (!d) return <p>正在打开本地工作区… {msg}</p>;
  if (d.locked)
    return (
      <div className="overlay">
        <section>
          <h2>知学伴 · 已锁定</h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await call("unlock", { pw });
              sp("");
              await reload();
            }}
          >
            <input
              autoFocus
              type="password"
              value={pw}
              onChange={(e) => sp(e.target.value)}
            />
            <B>解锁</B>
            {msg}
          </form>
        </section>
      </div>
    );
  let s = student(sid),
    body = [
      <Home d={d} />,
      s ? <Profile d={d} s={s} tab={tab} /> : <Students d={d} />,
      <section>
        <Head title="AI 工作助手">
          <Pick
            value={sid}
            onChange={(v) => set({ sid: v })}
            empty="全局查询"
          />
        </Head>
        <Assistant key={sid} mode={sid ? "问答" : "全局"} sid={sid} />
      </section>,
      <Messages d={d} sid={sid} />,
      <Calendar d={d} />,
      <Finance d={d} />,
      <Finance d={d} renew />,
      <Tasks d={d} />,
      <section>
        {["teachers", "guardians"].map((t) => (
          <div key={t}>
            <Head title={t === "teachers" ? "教师管理" : "共享家长通讯录"}>
              {t==="teachers"&&<B variant="default" onClick={()=>intakeForm("教师")}>智能建档</B>}
              <B onClick={() => edit(t)}>新增{names[t]}</B>
            </Head>
            <Records t={t} list={d[t]} />
          </div>
        ))}
      </section>,
      <Reports d={d} />,
      <Templates d={d} />,
      <section>
        <Head title="偏好设置" />
        <Setup key={get().revision} d={d} full />
      </section>,
    ][page];
  return (
    <div className={"shell " + (fold ? "fold " : "") + (mini ? "mini" : "")}>
      {!mini && (
        <aside>
          <div className="brand">
            <span>
              <GraduationCap />
            </span>
            <b>
              知学伴<small>EduMate</small>
            </b>
          </div>
          {nav.map((a, i) => {
            let I = icons[i];
            return (
              <button
                key={a}
                title={a}
                onClick={() => go(i)}
                className={"nav " + (page === i ? "active" : "")}
              >
                <I />
                <span>{a}</span>
                {i === 7 && pending(d).length > 0 && (
                  <em>{pending(d).length}</em>
                )}
              </button>
            );
          })}
          <div className="user">
            <Avatar s={{ 姓名: d.p.昵称 }} />
            <b>
              {d.p.昵称}
              <small>{d.demo ? "演示空间" : "个人工作区"}</small>
            </b>
          </div>
        </aside>
      )}
      <div className="main">
        <header>
          {!mini ? (
            <>
              <B variant="ghost" onClick={() => sf(!fold)}>
                <PanelLeft />
              </B>
              <b>{nav[page]}</b>
              <button className="search" onClick={search}>
                <Search />
                搜索学生、消息、任务…<kbd>⌘ / Ctrl K</kbd>
              </button>
            </>
          ) : (
            <b>知学伴 · 悬浮助手</b>
          )}
          {d.demo && <B onClick={() => call("demo")}>退出演示</B>}
          <B variant="default" onClick={()=>modal("微信助手",<WeChat {...{d,call,reload,profile,mini,toast}} />)}>
            <MessagesSquare/>微信助手
          </B>
          {mini ? (
            <B onClick={() => call("hide")}>隐藏</B>
          ) : (
            <>
              <B variant="ghost" title="悬浮助手" onClick={() => call("float")}>
                <PanelsTopLeft />
              </B>
              <B
                onClick={() =>
                  set({ side: !side, question: "", mode: s ? "问答" : "全局" })
                }
              >
                <Sparkles />
                AI 助手
              </B>
            </>
          )}
        </header>
        <main key={page}>{body}</main>
      </div>
      {side && (
        <div className="side">
          <Head title="AI 助手">
            <B onClick={() => set({ side: false })}>
              <X />
            </B>
          </Head>
          <Assistant
            key={sid + mode + question}
            sid={sid}
            initial={question}
            mode={mode}
          />
        </div>
      )}
      {m && (
        <div className="overlay">
          <section className="modal" key={m.title}>
            <Head title={m.title}>
              <B variant="ghost" onClick={close}>
                <X />
              </B>
            </Head>
            {m.body}
          </section>
        </div>
      )}
      {msg && <div className="toast">{msg}</div>}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);

