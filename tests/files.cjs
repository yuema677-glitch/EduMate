const { _electron: electron } = require("playwright"),
  fs = require("fs"),
  path = require("path"),
  Excel = require("exceljs"),
  assert = require("node:assert/strict");
let app;
fs.mkdirSync(".tools", { recursive: true });
let dir = fs.mkdtempSync(path.resolve(".tools/files-"));
(async () => {
  app = await electron.launch({
    ...(process.env.PACKAGED
      ? { executablePath: path.resolve("release/0.4.0/win-unpacked/知学伴.exe") }
      : {}),
    args: ["--user-data-dir=" + dir, ...(process.env.PACKAGED ? [] : ["."])],
  });
  let p = await app.firstWindow();
  p.setDefaultTimeout(6000);
  let call = (op, a = {}) =>
    p.evaluate(
      async ([op, a]) => {
        let r = await window.edu.call(op, a);
        if (r.error) throw Error(r.error);
        return r.value;
      },
      [op, a],
    );
  let click = (k) => p.getByText(k, { exact: true }).first().click();
  p.on("pageerror", (e) => console.error(e));
  await click("开始使用");
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].setSize(870, 620),
  );
  for (let i = 0; i < 12; i++) {
    await p.locator(".nav").nth(i).click();
    let overflow = await p
      .locator("main")
      .evaluate((el) => el.scrollWidth - el.clientWidth);
    console.log(i, overflow);
  }
  let wb = new Excel.Workbook();
  await wb.xlsx.readFile("学生导入模板.xlsx");
  wb.worksheets[0].addRow(["文件测试", "T9001"]);
  await p.locator(".nav").nth(1).click();
  await click("批量导入");
  await p.locator(".modal input[type=file]").setInputFiles({
    name: "test.xlsx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: Buffer.from(await wb.xlsx.writeBuffer()),
  });
  await click("确认导入 1 人");
  await click("文件测试");
  await click("导入聊天");
  let input = p.locator(".modal input[type=file]");
  await input.setInputFiles([
    {
      name: "a.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("家长：请假"),
    },
    {
      name: "b.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        '[{"date":"2026-01-01","sender":"学生","content":"你好"}]',
      ),
    },
    {
      name: "c.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("日期,发送人,内容\n2026-02-02,教师,补课"),
    },
  ]);
  await p.waitForFunction(() =>
    document.querySelector(".modal textarea").value.includes("补课"),
  );
  await click("解析预览");
  assert.equal(await p.locator(".scroll .line").count(), 3);
  console.log("xlsx roster + txt json csv OK");
  await p.keyboard.press("Escape");
  await p.locator(".nav").nth(9).click();
  let dest = path.join(dir, "report.xlsx");
  await app.evaluate(({ dialog }, file) => {
    dialog.showSaveDialogSync = () => file;
  }, dest);
  await click("导出 Excel");
  await p.waitForTimeout(1000);
  await wb.xlsx.readFile(dest);
  assert(wb.worksheets[0].rowCount >= 10);
  console.log("excel report OK");
  await app.evaluate(({ dialog }, file) => {
    dialog.showSaveDialogSync = () => file;
  }, dest + ".pdf");
  await click("导出 PDF");
  await p.waitForTimeout(1600);
  assert.equal(
    fs
      .readFileSync(dest + ".pdf")
      .subarray(0, 4)
      .toString(),
    "%PDF",
  );
  console.log("PDF OK");
  await call("password", { pass: "sample_password" });
  // Lock reloads every renderer, including the frame invoking the IPC call.
  await Promise.all([
    p.waitForEvent("framenavigated"),
    call("lock").catch((e) => {
      if (!e.message.includes("Execution context was destroyed")) throw e;
    }),
  ]);
  await p.getByText("解锁", { exact: true }).waitFor();
  assert.deepEqual(await call("state"), { locked: true });
  await assert.rejects(call("unlock", { pw: "wrong" }));
  await call("unlock", { pw: "sample_password" });
  assert.equal((await call("state")).students.length, 1);
  console.log("lock OK");
})()
  .catch((e) => {
    process.exitCode = 1;
    console.error(e);
  })
  .finally(() => app?.close());
