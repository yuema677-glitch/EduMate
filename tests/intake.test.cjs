const test = require("node:test"),
  assert = require("node:assert/strict");
const { open } = require("../desktop/db.cjs"),
  m = require("../desktop/intake.cjs");
const text =
  "教师王明，数学，电话13800000001，可用时间09:00-18:00\n新学生张子轩，初二，数学目前75分，目标100分，报名30课时，安排王老师，每周六下午两点上课，妈妈晚上八点后微信联系比较方便，家长电话13900000002";
test("mixed local intake creates linked profiles, verified opening balance, memory and followup once", () => {
  const b = open(":memory:"),
    rows = m.parse(text, "学生");
  assert.equal(rows.length, 2);
  assert.equal(rows[1].当前成绩, "75");
  assert.equal(rows[1].目标成绩, "100");
  assert.equal(rows[1].电话, undefined);
  const { hash, result } = m.check(b, rows);
  assert.equal(result[1].teacher.name, "王明");
  const req = { hash, rows, follow: true };
  assert.throws(() => m.apply(b, req), /课时/);
  assert.equal(b.rows("teachers").length, 0);
  assert.deepEqual(m.apply(b, { ...req, hours: true }), {
    学生: 1,
    教师: 1,
    记忆: 1,
    课时: 1,
    家长: 1,
    关联: 1,
    待办: 1,
  });
  const student = b.rows("students")[0];
  assert.equal(student.教师编号, b.rows("teachers")[0].id);
  assert.equal(b.balance(student.id), 30);
  assert.equal(b.rows("course_schedules").length, 0);
  assert.throws(() => m.apply(b, { ...req, hours: true }));
  assert.equal(b.rows("students").length, 1);
});
test("10+10 workbook, formula skips and nonstandard headers", async () => {
  const Excel = require("exceljs"),
    book = new Excel.Workbook(),
    path = require("path"),
    fs = require("fs");
  const dir = fs.mkdtempSync(path.join(require("os").tmpdir(), "edu-roster-"));
  const file = path.join(dir, "test.xlsx");
  const s = book.addWorksheet("春季学生"),
    t = book.addWorksheet("教师名单");
  s.addRows([
    ["春季学员信息"],
    [
      "学生姓名",
      "学员编号",
      "所在年级",
      "学科",
      "任课教师",
      "余额课时",
      "联系电话",
    ],
  ]);
  t.addRow(["教师姓名", "教授科目", "教师电话"]);
  for (let i = 0; i < 10; i++) {
    s.addRow([
      "学生" + i,
      "A" + i,
      "初三",
      "英语",
      "李老师" + i,
      12,
      { formula: "1+1" },
    ]);
    t.addRow(["李老师" + i, "英语", "1390000000" + i]);
  }
  await book.xlsx.writeFile(file);
  const { sheets } = await require("../desktop/sync.cjs").read(file);
  const config = sheets.map((sheet) => {
    let info = m.sheetInfo(sheet, "学生");
    return {
      ...info,
      mapping: info.options.find((v) => v.i === info.head).mapping,
    };
  });
  assert.equal(config[0].skipped, 10);
  const rows = m.fromBook(sheets, config);
  const b = open(":memory:"),
    { hash } = m.check(b, rows);
  const res = m.apply(b, { rows, hash, hours: true });
  assert.equal(res.教师, 10);
  assert.equal(res.学生, 10);
  assert.equal(res.关联, 10);
  assert.equal(res.课时, 10);
});
test("conflicts, duplicate IDs, ambiguous teacher matches and unsupported fields", () => {
  const b = open(":memory:");
  for (const 姓名 of ["王明", "王华"])
    b.save("teachers", { 姓名, 科目: "数学" });
  const r = {
    类别: "学生",
    姓名: "许小雨",
    学号: "D01",
    科目: "数学",
    任课老师: "王老师",
    id: "bad",
    sid: "bad",
    初始课时: "-1",
  };
  const { result } = m.check(b, [r, { ...r, 姓名: "其他" }]);
  assert.equal(result[0].teacher, null);
  assert.equal(result[0].v.id, undefined);
  assert.equal(result[0].errors.length, 2);
  assert.throws(() => m.parseAI('{"名单":[{"类别":"管理员"}]}'));
  const ctx = m.prepare(text, "学生", { 服务商: "DeepSeek" });
  assert.doesNotMatch(ctx.messages[1].content, /张子轩|王明|13900000002/);
  assert.equal(
    m.parseAI('{"名单":[{"类别":"学生","姓名":"张三","sid":"fake"}]}')[0].sid,
    undefined,
  );
});
test("avoid extracting spent hours, prefer remaining and isolate parent numbers", () => {
  for (const [s, h] of [
    ["已用12课时", undefined],
    ["购买30课时，剩余8课时", "8"],
    ["报名24课时", "24"],
  ]) {
    const [r] = m.parse("学生林晓，家长手机号13800000000，" + s, "学生");
    assert.equal(r.初始课时, h);
    assert.equal(r.电话, undefined);
    assert.equal(r.家长电话, "13800000000");
  }
});
test("paste teacher grid and keep association on rename", () => {
  const sheet = m.pasted("教师姓名\t任教学科\t电话\r\n王明\t数学\t13800000001");
  const info = m.sheetInfo(sheet, "学生");
  assert.equal(info.kind, "教师");
  const rows = m.fromBook(
    [sheet],
    [{ ...info, mapping: info.options[0].mapping }],
  );
  rows.push({ 类别: "学生", 姓名: "陈晓", 任课老师: "王明", 科目: "数学" });
  const b = open(":memory:");
  m.apply(b, { rows, hash: m.check(b, rows).hash });
  const t = b.rows("teachers")[0];
  b.act({ op: "save", t: "teachers", x: { ...t, 姓名: "王晓明" } });
  assert.equal(b.rows("students")[0].任课老师, "王晓明");
  assert.throws(() => b.act({ op: "remove", t: "teachers", id: t.id }));
  assert.throws(() => m.pasted("姓名"));
});
