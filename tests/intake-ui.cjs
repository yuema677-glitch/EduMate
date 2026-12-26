const { _electron } = require("playwright"),
  fs = require("fs"),
  path = require("path"),
  assert = require("node:assert/strict"),
  http = require("http"),
  Excel = require("exceljs");
let app,
  p,
  calls = 0;
const server = http.createServer((req, res) => {
  calls++;
  const content = JSON.stringify({
    名单: [{ 类别: "学生", 姓名: "张小雨", 年级: "初三", 科目: "英语" }],
  });
  res.writeHead(200, { "Content-Type": "text/event-stream" });
  res.end(
    "data: " +
      JSON.stringify({ choices: [{ delta: { content } }] }) +
      "\n\ndata: [DONE]\n\n",
  );
});
(async () => {
  fs.mkdirSync(".tools", { recursive: true });
  const root = fs.mkdtempSync(path.resolve(".tools/entry-ui-"));
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  app = await _electron.launch({
    ...(process.env.PACKAGED
      ? {
          executablePath: path.resolve("release/0.4.0/win-unpacked/知学伴.exe"),
        }
      : {}),
    args: ["--user-data-dir=" + root, ...(process.env.PACKAGED ? [] : ["."])],
  });
  p = await app.firstWindow();
  p.setDefaultTimeout(14000);
  p.on("pageerror", (e) => console.log("ERROR", e.message));
  const call = (op, a = {}) =>
    p.evaluate(
      async ([op, a]) => {
        const r = await window.edu.call(op, a);
        if (r.error) throw Error(r.error);
        return r.value;
      },
      [op, a],
    );
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  const finished = async () => {
    await click("完成");
    await p.locator(".intake").waitFor({ state: "hidden" });
  };
  await click("开始使用");
  await click("智能建档");
  await click("自然语言");
  await click("载入师生示例");
  await click("本地快速提取");
  await p
    .getByText(/已核对期初/)
    .locator("input")
    .check();
  await p
    .getByText(/为每位新生/)
    .locator("input")
    .check();
  await p.waitForTimeout(450);
  await p.screenshot({ path: ".tools/entry-verify.png" });
  await click("确认建档 2 人");
  await finished();
  let d = await call("state");
  assert.equal(d.students[0].教师编号, d.teachers[0].id);
  assert.equal(d.tasks.length, 1);
  assert.equal(d.student_memories.length, 1);
  console.log("text and teacher match OK");
  const name = path.join(root, "test.xlsx");
  await app.evaluate(({ dialog }, name) => {
    dialog.showSaveDialogSync = () => name;
    dialog.showOpenDialogSync = () => [name];
  }, name);
  await click("智能建档");
  await click("另存双表模板");
  await p.waitForFunction(
    () => !document.querySelector(".intake fieldset").disabled,
  );
  const wb = new Excel.Workbook();
  await wb.xlsx.readFile(name);
  assert.equal(wb.worksheets.length, 2);
  wb.worksheets[0].addRow(["李小川", "X18", "初一", "物理", "方老师"]);
  wb.worksheets[1].addRow(["方老师", "物理", "13900000002"]);
  await wb.xlsx.writeFile(name);
  await click("选择师生 Excel");
  await click("核对师生名单");
  await click("确认建档 2 人");
  await finished();
  d = await call("state");
  assert.equal(d.students.length, 2);
  assert.equal(d.teachers.length, 2);
  console.log("template and workbook OK");
  await click("智能建档");
  await click("直接粘贴 Excel 单元格");
  await p
    .getByLabel("表格区域")
    .fill("教师姓名\t科目\n王明\t数学\n赵老师\t化学");
  await click("读取粘贴名单");
  await click("核对师生名单");
  await click("跳过异常 1 人");
  await click("确认建档 1 人");
  await finished();
  assert.equal((await call("state")).teachers.length, 3);
  console.log("clipboard table and duplicate skip OK");
  await click("智能建档");
  await click("截图识别");
  const png = await p.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 670;
    c.height = 255;
    const g = c.getContext("2d");
    g.fillStyle = "white";
    g.fillRect(0, 0, 670, 255);
    g.fillStyle = "black";
    g.font = "42px Microsoft YaHei";
    ["姓名：赵明", "科目：数学", "电话：13812345678"].forEach((s, i) =>
      g.fillText(s, 30, 60 + 75 * i),
    );
    return c.toDataURL().split(",")[1];
  });
  await p.locator(".intake input[type=file]").setInputFiles({
    name: "test.png",
    mimeType: "image/png",
    buffer: Buffer.from(png, "base64"),
  });
  await p.waitForFunction(
    () => document.querySelector(".intake textarea")?.value.length > 0,
    null,
    { timeout: 60000 },
  );
  const val = await p.locator(".intake textarea").inputValue();
  console.log("OCR", val);
  assert.match(val, /13812345678/);
  await click("本地快速提取");
  console.log(
    "OCR name",
    await p.getByLabel("姓名", { exact: true }).inputValue(),
  );
  assert.equal(
    await p.getByLabel("姓名", { exact: true }).inputValue(),
    "赵明",
  );
  await click("确认建档 1 人");
  await finished();
  await call("prefs", {
    x: {
      服务商: "Ollama",
      模型: "mock",
      URL: "http://127.0.0.1:" + server.address().port + "/v1",
    },
  });
  await click("智能建档");
  await click("自然语言");
  await p.locator(".intake textarea").fill("张小雨是初三的，来学英语。");
  await click("AI 建档预览");
  await p.getByText("确认发送并提取", { exact: true }).waitFor();
  assert.equal(calls, 0);
  await click("确认发送并提取");
  await click("确认建档 1 人");
  await finished();
  assert.equal(calls, 1);
  assert.equal((await call("state")).students[0].姓名, "张小雨");
  console.log("AI preview and confirmed mock stream OK");
})()
  .catch(async (e) => {
    console.error(e);
    process.exitCode = 1;
    if (p) console.log((await p.locator("body").innerText()).slice(-480));
  })
  .finally(async () => {
    await app?.close();
    server.close();
  });
