// Isolated client and helper. Only the test build can target the synthetic window.
const { _electron: electron } = require("playwright"),
  path = require("path"),
  fs = require("fs"),
  assert = require("node:assert/strict"),
  cp = require("node:child_process");
fs.mkdirSync(".tools", { recursive: true });
const dir = fs.mkdtempSync(path.resolve(".tools/fixture-"));
for (let sub of ["desktop", "dist"])
  fs.cpSync(sub, path.join(dir, sub), { recursive: true });
fs.mkdirSync(path.join(dir, "bin"));
fs.copyFileSync(
  ".tools/TestBridge.exe",
  path.join(dir, "bin/WechatWindow.exe"),
);
fs.writeFileSync(
  path.join(dir, "package.json"),
  JSON.stringify({ name: "edu-fixture", main: "desktop/main.cjs" }),
);
const fixture = cp.spawn(".tools/EduMateFixture.exe", [], {
  windowsHide: false,
});
let app, p;
(async () => {
  app = await electron.launch({
    args: ["--user-data-dir=" + path.join(dir, "db"), dir],
  });
  p = await app.firstWindow();
  p.setDefaultTimeout(8000);
  const click = (s) => p.getByText(s, { exact: true }).first().click();
  const call = (op, a = {}) =>
    p.evaluate(
      async ([op, a]) => {
        let r = await window.edu.call(op, a);
        if (r.error) throw Error(r.error);
        return r.value;
      },
      [op, a],
    );
  await click("开始使用");
  const sid = await call("save", {
    t: "students",
    x: { 姓名: "陆嘉宁", 微信备注: "演示嘉宁妈妈" },
  });
  await p.reload();
  await click("微信助手");
  await click("查找微信窗口");
  await p.getByText(/演示嘉宁妈妈/).waitFor();
  // Stub just the consent dialog in this isolated fixture; no access to Weixin.
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBox = async () => ({ response: 0 });
  });
  await p.getByText(/演示嘉宁妈妈/).click();
  await p.getByText("已取消").waitFor();
  assert.equal(await p.locator(".wxCrop").count(), 0);
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBox = async () => ({ response: 1 });
  });
  await p.getByText(/演示嘉宁妈妈/).click();
  const img = p.locator(".wxCrop img");
  await img.waitFor();
  await p.waitForFunction(
    () => document.querySelector(".wxCrop img").naturalWidth > 1,
  );
  await img.scrollIntoViewIfNeeded();
  await img.screenshot({ path: ".tools/test-img.png" });
  const box = await img.boundingBox();
  await p.mouse.move(box.x + 3, box.y + box.height * 0.17);
  await p.mouse.down();
  await p.mouse.move(box.x + box.width - 4, box.y + box.height * 0.44, {
    steps: 8,
  });
  await p.mouse.up();
  await click("识别选中消息");
  await p.locator(".wx pre").waitFor({ timeout: 7500 });
  console.log("OCR fixture", await p.locator(".wx pre").innerText());
  await click("匹配学生并核对消息");
  await p.getByText(/唯一匹配/).waitFor();
  assert.equal(await p.locator(".wx select").first().inputValue(), sid);
  await p.locator(".wx input[aria-label=发送人]").first().fill("家长");
  await p.locator(".wx input[type=checkbox]").first().check();
  await click("本地规则整理");
  await p.locator(".wxDraft").fill("人工核对后的草稿");
  await click("仅填入「演示嘉宁妈妈」");
  await p.getByText(/已填入草稿/).waitFor();
  assert.equal((await call("state")).communication_records.length, 0);
  console.log(
    "isolated UI: cancellation, capture, crop, title match, draft-only insert OK",
  );
})()
  .catch(async (e) => {
    process.exitCode = 1;
    console.error(e);
    if (p) console.log((await p.locator("body").innerText()).slice(-700));
  })
  .finally(async () => {
    fixture.kill();
    await app?.close();
  });
