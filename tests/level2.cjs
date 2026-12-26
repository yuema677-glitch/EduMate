const { _electron: electron } = require("playwright"),
  fs = require("fs"),
  path = require("path"),
  assert = require("node:assert/strict");
let app,
  p,
  queries = [];
fs.mkdirSync(".tools", { recursive: true });
let dir = fs.mkdtempSync(path.resolve(".tools/wx-"));
const model = require("node:http").createServer((req, res) => {
  let body = "";
  req.on("data", (d) => (body += d));
  req.on("end", () => {
    queries.push(body);
    let content = JSON.stringify({
      回复: "我先问一下王老师，明天微信文字回复您。",
      记忆: [{ 行号: 1, 分类: "家长诉求", 内容: "希望调课" }],
      待办: [{ 行号: 2, 内容: "询问王老师可用时间" }],
    });
    res.end(
      "data: " +
        JSON.stringify({ choices: [{ delta: { content } }] }) +
        "\n\ndata: [DONE]\n\n",
    );
  });
});
(async () => {
  await new Promise((r) => model.listen(0, "127.0.0.1", r));
  app = await electron.launch({
    ...(process.env.PACKAGED
      ? { executablePath: path.resolve("release/0.4.0/win-unpacked/知学伴.exe") }
      : {}),
    args: ["--user-data-dir=" + dir, ...(process.env.PACKAGED ? [] : ["."])],
  });
  p = await app.firstWindow();
  p.setDefaultTimeout(6000);
  p.on("pageerror", (e) => console.log("page error", e));
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 260));
  });
  let call = (op, a = {}) =>
    p.evaluate(
      async ([op, a]) => {
        const r = await window.edu.call(op, a);
        if (r.error) throw Error(r.error);
        return r.value;
      },
      [op, a],
    );
  const click = (s) => p.getByText(s, { exact: true }).first().click();
  await click("开始使用");
  let sid = await call("save", {
    t: "students",
    x: { 姓名: "陆嘉宁", 微信备注: "嘉宁妈妈" },
  });
  await call("save", {
    t: "student_memories",
    x: { sid, 内容: "偏好文字", 确认: "已确认" },
  });
  await call("save", {
    t: "students",
    x: { 姓名: "王同学", 备注: "仅王可见" },
  });
  await assert.rejects(call("wxCapture", { token: "forged" }));
  await assert.rejects(
    call("wxFill", { token: "forged", recipient: "嘉宁妈妈", draft: "test" }),
  );
  for (let online of [false, true]) {
    if (online)
      await call("prefs", {
        x: {
          服务商: "Ollama",
          URL: "http://127.0.0.1:" + model.address().port + "/v1",
          模型: "mock",
        },
      });
    await p.reload();
    await click("微信助手");
    const modal = p.locator(".wx");
    await modal
      .locator("textarea")
      .fill(
        "2026-12-25 19:42 嘉宁妈妈：能不能调课？\n2026-12-25 19:45 我：明天帮您问问王老师。",
      );
    await click("匹配学生并核对消息");
    await p
      .getByText(/唯一匹配/)
      .first()
      .waitFor();
    assert.equal(await modal.locator("select").first().inputValue(), sid);
    await modal.locator("input[type=checkbox]").first().check();
    if (!online) {
      await click("本地规则整理");
      await modal.locator(".wxDraft").waitFor();
      assert.equal(queries.length, 0);
    } else {
      await click("预览 AI 请求");
      await p.getByText("确认交给模型分析").waitFor();
      assert.equal(queries.length, 0);
      await click("确认交给模型分析");
      await modal.locator(".wxDraft").waitFor();
      assert.equal(queries.length, 1);
      assert.match(queries[0], /偏好文字/);
      assert.doesNotMatch(queries[0], /仅王可见/);
      assert.equal(
        await modal.locator("input[type=date]").inputValue(),
        "2026-12-26",
      );
      assert.equal((await call("state")).tasks.length, 0);
      await modal.locator(".wxDraft").fill("人工修改的草稿");
      await click("确认保存记录、草稿和勾选项");
      await p.getByText(/已新增 2 条消息/).waitFor();
      const d = await call("state");
      assert.equal(d.tasks[0].任务状态, "待确认");
      assert.equal(d.student_memories[0].确认, "待确认");
      assert.equal(d.ai_messages[0].内容, "人工修改的草稿");
      assert.equal(d.communication_records.length, 2);
    }
    console.log(
      online
        ? "mock preview, generation, editing, pending save OK"
        : "offline UI, no model requests OK",
    );
    await p.keyboard.press("Escape");
  }
  await click("微信助手");
  const png = await p.evaluate(() => {
    let c = document.createElement("canvas");
    c.width = 720;
    c.height = 160;
    let ctx = c.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 720, 160);
    ctx.fillStyle = "black";
    ctx.font = "44px Microsoft YaHei";
    ctx.fillText("数学老师 12345", 40, 90);
    return c.toDataURL().split(",")[1];
  });
  await p
    .locator(".wx input[type=file]")
    .setInputFiles({
      name: "sample.png",
      mimeType: "image/png",
      buffer: Buffer.from(png, "base64"),
    });
  const box = await p.locator(".wxCrop img").boundingBox();
  await p.mouse.move(box.x + 3, box.y + 3);
  await p.mouse.down();
  await p.mouse.move(box.x + box.width - 4, box.y + box.height - 4, {
    steps: 8,
  });
  await p.mouse.up();
  await click("识别选中消息");
  await p
    .locator(".wx pre")
    .filter({ hasText: "12345" })
    .waitFor({ timeout: 20000 });
  console.log("region OCR passed");
})()
  .catch(async (e) => {
    console.error(e);
    if (p) console.log((await p.locator("body").innerText()).slice(-600));
    process.exitCode = 1;
  })
  .finally(async () => {
    model.close();
    await app?.close();
  });
