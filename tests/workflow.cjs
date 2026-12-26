const { _electron: electron } = require("playwright"),
  path = require("path"),
  fs = require("fs"),
  assert = require("assert");
fs.mkdirSync(".tools", { recursive: true });
let dir = fs.mkdtempSync(path.resolve(".tools/flow-")),
  app,
  received = [];
let server = require("node:http").createServer((req, res) => {
  let s = "";
  req.on("data", (v) => (s += v));
  req.on("end", () => {
    let q = JSON.parse(s).messages[1].content;
    received.push(q);
    let content = q.includes("只输出JSON")
      ? JSON.stringify({
          摘要: "作业沟通",
          记忆: [{ 编号: 2, 分类: "诉求", 内容: "核实作业量" }],
          待办: [{ 编号: 2, 内容: "询问数学老师" }],
        })
      : "收到，我先核实作业量。";
    res.end(
      "data: " +
        JSON.stringify({ choices: [{ delta: { content } }] }) +
        "\n\ndata: [DONE]\n\n",
    );
  });
});
(async () => {
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  app = await electron.launch({
    ...(process.env.PACKAGED
      ? { executablePath: path.resolve("release/0.4.0/win-unpacked/知学伴.exe") }
      : {}),
    args: ["--user-data-dir=" + dir, ...(process.env.PACKAGED ? [] : ["."])],
  });
  let p = await app.firstWindow();
  p.setDefaultTimeout(8000);
  p.on("pageerror", (e) => console.log("page", e));
  p.on("console", (m) => {
    if (m.type() === "error") console.log("err", m.text().slice(0, 300));
  });
  let call = (op, a = {}) =>
    p.evaluate(
      async ([op, a]) => {
        let r = await window.edu.call(op, a);
        if (r.error) throw Error(r.error);
        return r.value;
      },
      [op, a],
    );
  await p.getByText("开始使用").click();
  let sid = await call("save", {
    t: "students",
    x: { 姓名: "模拟学生", 初始课时: 8 },
  });
  await call("prefs", {
    x: {
      服务商: "Ollama",
      URL: "http://127.0.0.1:" + server.address().port + "/v1",
      模型: "mock",
    },
  });
  let r = await call("import", {
    sid,
    list: [
      {
        日期: "2026-02-02",
        发送人: "家长",
        内容: "明天能帮忙问一下数学老师吗",
      },
    ],
  });
  let preview = await call("preview", {
    sid,
    q: "提取",
    mode: "提取",
    batch: r.batch,
  });
  await assert.rejects(call("run", { token: "bad" }));
  assert.equal((await call("run", { token: preview.token })).count, 2);
  let d = await call("state");
  assert.equal(d.tasks[0].截止日期, "2026-02-03");
  await call("save", {
    t: "student_memories",
    x: { ...d.student_memories[0], 确认: "已确认" },
  });
  preview = await call("preview", {
    sid,
    q: "好的，等你消息",
    mode: "回复",
    style: "简洁",
  });
  assert.equal(
    (await call("run", { token: preview.token })).answer,
    "收到，我先核实作业量。",
  );
  assert(received[1].includes("核实作业量"));
  console.log("mock workflow ok");
  await call("prefs", {
    x: { 服务商: "DeepSeek", URL: "https://api.deepseek.com" },
    key: "FAKE_KEY_TEST_279999",
  });
  for (let f of ["work.db", "work.db.key"])
    assert(
      !fs.readFileSync(path.join(dir, f)).includes("FAKE_KEY_TEST_279999"),
    );
  assert(!JSON.stringify(await call("state")).includes("FAKE_KEY_TEST_279999"));
  console.log("safeStorage mock key ok");
  await call("batch", {
    t: "students",
    list: Array.from({ length: 499 }, (_, i) => ({ 姓名: "成员" + i })),
  });
  await p.reload();
  await p.locator(".nav").nth(1).click();
  await p.getByText("成员498", { exact: true }).waitFor();
  let start = Date.now();
  await p.getByPlaceholder("姓名、学号、科目、标签…").fill("模拟学生");
  await p.getByText("成员498", { exact: true }).waitFor({ state: "detached" });
  console.log("500 UI search ms", Date.now() - start);
  await p.getByText("模拟学生", { exact: true }).first().click();
  await p.getByText("导入聊天", { exact: true }).click();
  let png = await p.evaluate(() => {
    let c = document.createElement("canvas");
    c.width = 600;
    c.height = 120;
    let ctx = c.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 600, 120);
    ctx.fillStyle = "black";
    ctx.font = "48px Microsoft YaHei";
    ctx.fillText("数学老师 12345", 40, 75);
    return c.toDataURL().split(",")[1];
  });
  await p
    .locator(".modal input[type=file]")
    .setInputFiles({
      name: "sample.png",
      mimeType: "image/png",
      buffer: Buffer.from(png, "base64"),
    });
  await p.waitForFunction(
    () => document.querySelector(".modal textarea").value.includes("12345"),
    null,
    { timeout: 20000 },
  );
  console.log("OCR sample", await p.locator(".modal textarea").inputValue());
})()
  .catch((e) => {
    process.exitCode = 1;
    console.log(e);
  })
  .finally(async () => {
    server.close();
    await app?.close();
  });
