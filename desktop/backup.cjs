const crypto = require("node:crypto"),
  fs = require("node:fs"),
  { open, fail } = require("./db.cjs");
function pack(buf, pw) {
  if (!pw || pw.length < 8) fail("备份密码至少8位");
  let salt = crypto.randomBytes(16),
    iv = crypto.randomBytes(12),
    c = crypto.createCipheriv(
      "aes-256-gcm",
      crypto.scryptSync(pw, salt, 32),
      iv,
    );
  let data = Buffer.concat([c.update(buf), c.final()]);
  return Buffer.concat([salt, iv, c.getAuthTag(), data]);
}
function unpack(buf, pw) {
  try {
    let c = crypto.createDecipheriv(
      "aes-256-gcm",
      crypto.scryptSync(pw, buf.subarray(0, 16), 32),
      buf.subarray(16, 28),
    );
    c.setAuthTag(buf.subarray(28, 44));
    return Buffer.concat([c.update(buf.subarray(44)), c.final()]);
  } catch {
    fail("备份密码错误或文件已损坏");
  }
}
function backup(b, file, out, pw) {
  fs.writeFileSync(out, pack(fs.readFileSync(file), pw), { flag: "wx" });
  b.log("备份", "backup_records", "本地");
}
function restore(file, buf, pw, demo = false) {
  let tmp = file + ".restore";
  fs.writeFileSync(tmp, unpack(buf, pw));
  let r = open(tmp);
  try {
    if (!!r.get("user_preferences", "space")?.demo !== demo)
      fail("演示与正式备份不可互相恢复");
    if (
      r.db.prepare("pragma integrity_check").get().integrity_check !== "ok" ||
      !r.get("user_preferences", "seed")
    )
      fail("数据无效");
    r.state();
  } finally {
    r.db.close();
  }
  fs.renameSync(tmp, file);
}
module.exports = { backup, restore, pack, unpack };
