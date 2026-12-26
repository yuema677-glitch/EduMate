const { execFile } = require("node:child_process");
const { randomUUID } = require("node:crypto");
const { fail } = require("./db.cjs");
const path = require("node:path");
function execute(exe, mode, input = "", signal) {
  return new Promise((resolve, reject) => {
    const child = execFile(
      exe,
      [mode],
      {
        encoding: "buffer",
        windowsHide: true,
        maxBuffer: 24 * 1024 * 1024,
        timeout: 12000,
        signal,
      },
      (err, out) => {
        if (err)
          reject(
            Error(
              signal?.aborted
                ? "已停止"
                : mode === "fill"
                  ? "无法确认输入框或窗口已变化，请检查微信草稿，必要时手动复制。"
                  : "微信窗口不可用，请保持窗口可见，检查系统权限，或改用截图 / 粘贴。",
            ),
          );
        else resolve(out);
      },
    );
    child.stdin.on("error", () => {});
    child.stdin.end(input, "utf8");
  });
}
function bridge(app, dialog) {
  const exe = path.join(
    app.isPackaged ? process.resourcesPath : path.resolve(__dirname, ".."),
    "bin",
    process.platform === "win32" ? "WechatWindow.exe" : "WechatWindow",
  );
  const sessions = new Map();
  function stop(sender) {
    sessions.get(sender)?.controller.abort();
    sessions.delete(sender);
  }
  async function handle(w, { op, token, recipient, draft,channel='个人微信' }) {
    const sender = w.webContents;
    if (op === "wxStop") return stop(sender);
    if (!w.isVisible()) fail("请先打开工作窗口");
    if (op === "wxList") {
      stop(sender);
      if(!['个人微信','企业微信'].includes(channel))fail('渠道无效')
      const state = { controller: new AbortController(), items: new Map(),channel,prefix:channel==='企业微信'?'work-':'' };
      sessions.set(sender, state);
      let lines = (await execute(exe, state.prefix+"list", "", state.controller.signal))
        .toString("utf8")
        .split(/\r?\n/);
      return lines
        .filter((s) => /^\d+\t\d+\t[A-Za-z0-9+/]+=*$/.test(s))
        .slice(0, 50)
        .map((key) => {
          const title = Buffer.from(key.split("\t")[2], "base64").toString(
              "utf8",
            ),
            token = randomUUID();
          state.items.set(token, { title, key, expires: Date.now() + 120000 });
          return { title, token };
        });
    }
    const state = sessions.get(sender),
      item = state?.items.get(token);
    if (!item || state.channel!==channel||state.busy || item.expires < Date.now())
      fail("窗口选择已过期，请重新查找");
    const fill = op === "wxFill";
    if (!fill && op !== "wxCapture") fail("不支持的窗口操作");
    if (
      fill &&
      (!item.fillable ||
        recipient !== item.title ||
        typeof draft !== "string" ||
        !draft.trim() ||
        draft.length > 3000 ||
        draft.includes("\0"))
    )
      fail("请核对独立窗口标题和收件人，或手动复制");
    if (!fill && item.captured) fail("本次已读取，请重新选择窗口");
    state.busy = true;
    try {
      const approved = await dialog.showMessageBox(w, {
        type: "question",
        title: "知学伴 · 微信助手",
        message:
          channel+" · "+(fill ? "仅填入草稿到" : "仅读取一次") + "「" + item.title + "」？",
        detail: fill
          ? "核对收件人及内容。不会点击发送。\n\n" + draft
          : "请确认这是获准处理的微信会话。仅在本机预览所选窗口，随后框选聊天区域。建议先双击联系人打开独立窗口。",
        buttons: ["取消", fill ? "仅填入，不发送" : "读取一次"],
        defaultId: 0,
        cancelId: 0,
      });
      if (
        approved.response !== 1 ||
        state.controller.signal.aborted ||
        !w.isVisible()
      )
        fail("已取消");
      if (fill) item.fillable = false;
      const out = await execute(
        exe,
        fill ? "fill" : state.prefix+"capture",
        item.key + "\n" + (fill ? draft : ""),
        state.controller.signal,
      );
      if (state.controller.signal.aborted) fail("已停止");
      if (fill) return true;
      if (out.length < 60 || out.toString("hex", 0, 8) !== "89504e470d0a1a0a")
        fail("未能读取图片，请重新选择窗口");
      item.captured = true;
      item.expires = Date.now() + 600000;
      item.fillable =
        process.platform === "win32" &&!state.prefix&&
        !/^(微信|wechat|weixin)(\s*\(\d+\))?$|[群聊]|[（(]\d+[)）]/i.test(
          item.title.trim(),
        );
      return {
        image: "data:image/png;base64," + out.toString("base64"),
        fillable: item.fillable,
      };
    } finally {
      state.busy = false;
    }
  }
  return {
    handle,
    stop,
    clear() {
      for (let s of sessions.keys()) stop(s);
    },
  };
}
module.exports = { execute, bridge };
