const { _electron: electron } = require("playwright"),
  path = require("path"),
  fs = require("fs"),
  assert = require("node:assert");
fs.mkdirSync(".tools", { recursive: true });
const dir = fs.mkdtempSync(path.resolve(".tools/e2e-"));
let app;
async function launch() {
  app = await electron.launch({
    args: ["--user-data-dir=" + dir, "."],
    timeout: 18000,
  });
  app.process().stderr.on("data", (d) => console.log(String(d).slice(0, 300)));
  let p = await app.firstWindow();
  p.setDefaultTimeout(5000);
  p.on("pageerror", (e) => console.log("PAGE", e));
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 250));
  });
  p.on("dialog", (d) => d.accept());
  return p;
}
(async () => {
  let p = await launch(),
    click = (s) => p.getByText(s, { exact: true }).first().click();
  await click("开始使用");
  await click("新建学生");
  await p.locator(".modal input").first().fill("同名测试");
  await click("保存");
  await click("导入聊天");
  await p
    .locator(".modal textarea")
    .fill("2026-03-11 家长：请问数学老师作业情况");
  await click("解析预览");
  await p.locator(".modal input[type=checkbox]").last().uncheck();
  await click("确认导入 1 条");
  await click("沟通记录");
  await p.getByText("请问数学老师作业情况", { exact: false }).first().waitFor();
  await app.close();
  p = await launch();
  await click("学生管理");
  await click("同名测试");
  await click("沟通记录");
  await p.getByText("请问数学老师作业情况", { exact: false }).first().waitFor();
  console.log("restart import ok");
  await click("设置");
  await click("体验 30 人演示库");
  await p.getByText("退出演示").first().waitFor();
  await p.screenshot({ path: ".tools/home.png" });
  for (let n of await p.locator(".nav").all()) {
    await n.click();
    await p.waitForTimeout(180);
    assert((await p.locator("main").innerText()).length > 1);
  }
  console.log("navigation ok");
  await p
    .locator("label")
    .filter({ hasText: "主题" })
    .locator("select")
    .selectOption("深色");
  await click("保存设置");
  await p.locator(".nav").first().click();
  await p.evaluate(() => window.edu.call("float"));
  await p.waitForTimeout(500);
  assert(app.windows().length > 1);
  await p.screenshot({ path: ".tools/dark.png" });
  console.log("dark float ok");
})()
  .catch(async (e) => {
    console.error(e);
    process.exitCode = 1;
    if (app?.windows()[0])
      console.log(
        (await app.windows()[0].locator("body").innerText()).slice(-600),
      );
  })
  .finally(() => app?.close());
