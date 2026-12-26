const { spawn } = require("node:child_process"),
  assert = require("node:assert/strict"),
  { execute } = require("../desktop/wechat.cjs");
const fixture = spawn(".tools/EduMateFixture.exe", [], { windowsHide: false });
const runner = ".tools/TestBridge.exe";
(async () => {
  let key = "";
  for (let i = 0; i < 20 && !key; i++) {
    await new Promise((r) => setTimeout(r, 180));
    key = (await execute(runner, "list")).toString().trim();
  }
  assert.ok(key);
  assert.equal(
    Buffer.from(key.split("\t")[2], "base64").toString(),
    "演示嘉宁妈妈",
  );
  await assert.rejects(execute("bin/WechatWindow.exe", "capture", key + "\n"));
  await assert.rejects(execute(runner, "capture", key + "invalid\n"));
  const png = await execute(runner, "capture", key + "\n");
  assert.equal(png.toString("hex", 0, 8), "89504e470d0a1a0a");
  console.log("fixture list, identity guard and isolated PNG OK", png.length);
  await execute(runner, "fill", key + "\n测试草稿，不发送");
  await assert.rejects(execute(runner, "fill", key + "\n覆盖"));
  console.log("verified draft insertion and overwrite guard");
})().finally(() => fixture.kill());
