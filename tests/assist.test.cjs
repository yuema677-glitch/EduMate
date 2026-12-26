const test = require("node:test"),
  assert = require("node:assert/strict");
const wx = require("../desktop/assist.cjs"),
  { open } = require("../desktop/db.cjs");
function setup() {
  const b = open(":memory:");
  const sid = b.save("students", { 姓名: "李同学", 微信备注: "李同学妈妈" }),
    other = b.save("students", { 姓名: "李同学", 备注: "仅乙可见" });
  const g = b.save("guardians", { 称呼: "李女士", 微信: "共享联系人" });
  for (const id of [sid, other])
    b.save("student_guardians", { sid: id, 家长: g });
  const list = [
    { 内容: "能不能改作业？", 发送人: "李同学妈妈", 日期: "" },
    { 内容: "我明天问老师", 发送人: "我", 日期: "2026-12-31 19:30" },
  ];
  return { b, sid, other, list };
}
test("exact alias, duplicate names and shared guardian", () => {
  const { b, sid } = setup(),
    d = b.state();
  assert.deepEqual(
    wx
      .matches(d, " 李同学妈妈 ")
      .map((a) => a.id)
      .sort(),
    d.students.map((a) => a.id).sort(),
  );
  assert.equal(wx.matches(d, "李同学").length, 2);
  assert.equal(wx.matches(d, "共享联系人").length, 2);
  assert.equal(wx.matches(d, "微信").length, 0);
  assert.equal(
    wx.matches(d, "李同学妈妈").find((v) => v.id === sid).exact,
    true,
  );
  b.save("students", {
    ...d.students.find((s) => s.id !== sid),
    在读状态: "归档",
  });
  assert.equal(wx.matches(b.state(), "李同学妈妈").length, 1);
});
test("scope, preview, validation and no fabricated dates", () => {
  const { b, sid, list } = setup();
  const job = wx.prepare(b, { 服务商: "DeepSeek" }, { sid, list });
  assert.doesNotMatch(JSON.stringify(job.ctx.messages), /李同学妈妈|仅乙可见/);
  const r = wx.suggestions(job, null);
  assert.deepEqual(
    r.items.filter((a) => a.kind === "待办").map((a) => a.due),
    ["", "2027-01-01"],
  );
  assert.throws(() =>
    wx.validate(b, sid, [{ ...list[0], 日期: "2026-02-30" }]),
  );
  assert.throws(() => wx.suggestions(job, "non JSON"));
  assert.equal(
    wx.suggestions(
      job,
      JSON.stringify({
        回复: "好的",
        记忆: [{ 行号: 99, 内容: "错引" }],
        待办: [],
      }),
    ).items.length,
    0,
  );
  assert.equal(b.rows("tasks").length, 0);
});
test("review bound to student, atomic save, deduplication, undo, no draft counted as sent", () => {
  const { b, sid, list, other } = setup();
  const job = wx.prepare(b, { 服务商: "Ollama" }, { sid, list });
  job.name = "李同学";
  job.number = b.get("students", sid).学号;
  job.result = wx.suggestions(job, null);
  const input = {
    sid,
    selected: job.result.items.map((a, index) => ({ ...a, index })),
    draft: "待发送",
  };
  assert.throws(() => wx.save(b, job, { ...input, sid: other }));
  assert.throws(() =>
    wx.save(b, job, {
      ...input,
      selected: [...input.selected.slice(0, -1), { index: 99 }],
    }),
  );
  assert.equal(b.rows("communication_records").length, 0);
  assert.deepEqual(wx.save(b, job, input), { imported: 2, created: 4 });
  assert.deepEqual(wx.save(b, job, input), { imported: 0, created: 0 });
  assert.equal(b.rows("ai_messages").length, 1);
  assert.equal(b.rows("communication_records").length, 2);
  for (let a of b.rows("tasks")) {
    assert.equal(a.任务状态, "待确认");
    assert.equal(b.get("communication_records", a.引用).sid, sid);
  }
  b.act({ op: "undo", id: b.rows("communication_records")[0].批次, sid });
  for (let t of [
    "tasks",
    "communication_records",
    "student_memories",
    "ai_messages",
  ])
    assert.equal(b.rows(t).length, 0);
});
