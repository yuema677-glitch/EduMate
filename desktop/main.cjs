const {
  app,
  BrowserWindow,
  ipcMain,
  safeStorage,
  dialog,
  globalShortcut,
  clipboard,
  Tray,
  Menu,
  nativeImage,
  Notification,
  powerMonitor,
  session,
} = require("electron");
const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto"),
  { pathToFileURL } = require("node:url");
const { open, now, fail } = require("./db.cjs"),
  ai = require("./ai.cjs"),
  vault = require("./backup.cjs");
const root = app.getPath("userData"),
  index = path.resolve(__dirname, "../dist/index.html");
if (!app.requestSingleInstanceLock()) app.exit(0);
let b,
  file,
  main,
  float,
  tray,
  locked = false,
  demo = false,
  quitting = false,
  epoch = 0;
const defaults = {
  昵称: "学管师",
  主题: "浅色",
  服务商: "DeepSeek",
  URL: "https://api.deepseek.com",
  模型: "deepseek-flash",
  温度: "0.6",
  最大输出: "3000",
  云端: "关闭",
  表情: "禁止",
  提醒阈值: "10,5,3,0",
  锁定分钟: "10",
  后台: "关闭",
  自启: "关闭",
  自动备份: "关闭",
};
const prefs = () => ({ ...defaults, ...b.get("user_preferences", "prefs") });
const keyFile = () => file + ".key";
let sync, lastSheetStatus
function encrypt(s) {
  if (!safeStorage.isEncryptionAvailable()) fail("系统安全存储不可用");
  return safeStorage.encryptString(s);
}
const intake=require("./intake.cjs"), books=new Map()
const previews = new Map(),
  runs = new Map();
const wx = require("./wechat.cjs").bridge(app, dialog);
const assist = require("./assist.cjs"),
  reviews = new Map();
function broadcast(msg, except) {
  for (let w of BrowserWindow.getAllWindows())
    if (w.webContents !== except) w.webContents.send("event", msg);
}
function invalidate() {
  books.clear();sync?.clear()
  epoch++;
  reviews.clear();
  wx.clear();
  previews.clear();
  for (let c of runs.values()) c.abort();
  runs.clear();
}
function init(test) {
  invalidate();
  demo = test;
  file = path.join(root, test ? "demo.db" : "work.db");
  b = open(file);
  sync=require('./sync.cjs').makeSync(file)
  lastSheetStatus=sync.state()?.status
  require("./seed.cjs")(b, demo);
  b.put("user_preferences", { id: "space", demo });
  locked = !!b.get("user_preferences", "lock");
}
function lock() {
  if (!b.get("user_preferences", "lock")) fail("请先设置启动密码");
  locked = true;
  invalidate();
  for (let w of BrowserWindow.getAllWindows()) w.reload();
}
function windowFor(small = false) {
  let w = new BrowserWindow({
    width: small ? 460 : 1340,
    height: small ? 690 : 864,
    minWidth: small ? 370 : 850,
    minHeight: 520,
    alwaysOnTop: small,
    autoHideMenuBar: true,
    backgroundColor: "#f5f7fb",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
    },
  });
  w.webContents.on("will-navigate", (e) => e.preventDefault());
  const contents = w.webContents;
  const reset = () => {
    wx.stop(contents);
    books.delete(contents);sync?.drop(contents)
    reviews.delete(contents);
    previews.delete(contents);
    runs.get(contents)?.abort();
  };
  contents.on("did-start-navigation", (_e, _url, inPlace, mainFrame) => {
    if (!inPlace && mainFrame) reset();
  });
  contents.once("destroyed", reset);
  w.on("hide", () => wx.stop(contents));
  w.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  w.loadFile(index, { hash: small ? "float" : "" });
  w.on("close", (e) => {
    if (!quitting && (small || prefs().后台 === "开启")) {
      e.preventDefault();
      w.hide();
    } else if (!small) {
      quitting = true;
      app.quit();
    }
  });
  return w;
}
function popup() {
  if (!float || float.isDestroyed()) float = windowFor(true);
  float.show();
  float.focus();
}
function backup(pw) {
  let dir = demo
    ? path.join(root, "demo-backups")
    : prefs().目录 || path.join(root, "backups");
  fs.mkdirSync(dir, { recursive: true });
  let out = path.join(dir, "EduMate-" + Date.now() + ".bak");
  vault.backup(b, file, out, pw);
  b.put("backup_records", { 日期: now(), 位置: out });
  return out;
}
async function handle(e, a) {
  if (
    !a ||
    typeof a.op !== "string" ||
    [a.id, a.sid, a.t, a.pw].some((s) => s != null && typeof s !== "string")
  )
    fail("请求参数不正确");
  let { op, x, id, t, sid, pw } = a,
    p = prefs(),
    sender = e.sender,
    w = BrowserWindow.fromWebContents(sender),
    ver = epoch;
  if (
    !w ||
    ![main, float].includes(w) ||
    sender.getURL().split("#")[0] !== pathToFileURL(index).href ||
    e.senderFrame !== sender.mainFrame
  )
    fail("拒绝请求");
  if (op === "state")
    return locked
      ? { locked: true }
      : {
          ...b.state(),
          sheet:sync.state(),
          p,
          demo,
          hasKey: fs.existsSync(keyFile()),
          hasLock: !!b.get("user_preferences", "lock"),
          root,
          shortcuts,
        };
  function verify() {
    let r = b.get("user_preferences", "lock");
    if (
      r &&
      !crypto.timingSafeEqual(
        crypto.scryptSync(String(pw), r.salt, 32),
        Buffer.from(r.hash, "hex"),
      )
    )
      fail("启动密码错误");
  }
  if (op === "unlock") {
    verify();
    locked = false;
    broadcast("refresh");
    return;
  }
  if (locked) fail("软件已锁定");
  if (JSON.stringify(a).length > 32000000) fail("单批数据过大");

  if(op==='entryFields')return intake.fields
  if(op==='entryOpen'){
   const book={sheets:[]}
   if(a.paste){
     book.sheets.push(intake.pasted(a.paste))
   }else{
     const files=dialog.showOpenDialogSync(w,{title:'选择师生名单（可多选）',filters:[{name:'Excel',extensions:['xlsx']}],properties:['openFile','multiSelections']})
     if(!files?.length)return
     if(files.length>4)fail('每次最多选择四个工作簿')
     for(const file of files){
       const data=await require('./sync.cjs').read(file)
       if(locked||ver!==epoch||sender.isDestroyed())fail('工作区已变化')
       for(const sheet of data.sheets){
         if(files.length>1)sheet.name=path.basename(file)+' / '+sheet.name
         book.sheets.push(sheet)
       }
     }
   }
   const token=crypto.randomUUID()
   books.set(sender,{token,book})
   return {token,sheets:book.sheets.map(s=>intake.sheetInfo(s,a.role))}
  }
  if(op==='entryRows'){
   const session=books.get(sender)
   if(!session||session.token!==a.token)fail('请重新选择工作簿')
   return intake.fromBook(session.book.sheets,a.config)
  }
  if(op==='entryClose'){
   books.delete(sender)
   if(previews.get(sender)?.intake)previews.delete(sender)
   return
  }
  if(op==='entryParse')return intake.parse(a.text,a.role)
  if(op==='entryPreview'){
   const ctx=intake.prepare(a.text,a.role,p),token=crypto.randomUUID()
   previews.set(sender,{ctx,token,a:{mode:'建档'},intake:true,endpoint:[p.URL,p.模型,p.服务商].join('|')})
   return {token,messages:ctx.messages,provider:p.服务商,url:p.URL,model:p.模型}
  }
  if(op==='entryCheck')return intake.check(b,a.rows)
  if(op==='entryApply'){
   const result=intake.apply(b,a)
   books.delete(sender);broadcast('refresh',sender);return result
  }
  if(op==='reviewItems'||op==='reviewDraft'){
    const result=require('./review.cjs').review(b,a)
    broadcast('refresh',sender)
    return result
  }
  if(["syncOpen","syncPlan","syncApply","syncClose","syncForget"].includes(op)){
    const result=await sync.handle(b,w,a,dialog,()=>!locked&&epoch===ver&&!sender.isDestroyed())
    if(op==="syncApply"||op==="syncForget"){lastSheetStatus=sync.state()?.status;broadcast("refresh",sender)}
    return result
  }
  function matchWindow(title) {
    if (typeof title !== "string" || title.length > 512) fail("标题过长");
    return assist.matches(
      {
        students: b.rows("students"),
        guardians: b.rows("guardians"),
        student_guardians: b.rows("student_guardians"),
      },
      title,
      a.channel,
    );
  }
  if (op === "wxFill") {
    if (demo) fail("演示库不允许向微信填入草稿");
    const selected = matchWindow(a.recipient);
    if (
      selected.length !== 1 ||
      !selected[0].exact ||
      !sid ||
      selected[0].id !== sid
    )
      fail("收件人无法唯一匹配，请手动核实并复制");
  }
  if (["wxList", "wxCapture", "wxStop", "wxFill"].includes(op))
    return wx.handle(w, a);
  if (op === "wxMatch") {
    return matchWindow(a.title);
  }
  function review(job, answer) {
    const result = assist.suggestions(job, answer),
      token = crypto.randomUUID();
    reviews.set(sender, { ...job, result, token, local: answer == null });
    return { ...result, token };
  }
  if (op === "wxPrepare") {
    if (runs.has(sender)) fail("请先停止其他生成任务");
    const job = assist.prepare(b, p, a),
      s = b.get("students", sid);
    job.name = s.姓名;
    job.number = s.学号;
    reviews.delete(sender);
    previews.delete(sender);
    if (a.local === true) return review(job, null);
    const token = crypto.randomUUID();
    previews.set(sender, {
      ctx: job.ctx,
      a: { mode: "微信", sid },
      token,
      job,
    });
    return { messages: job.ctx.messages, token };
  }
  if (op === "wxSave") {
    const job = reviews.get(sender);
    if (!job || job.token !== a.token) fail("草稿已失效，请重新生成");
    let r = assist.save(b, job, a);
    reviews.delete(sender);
    broadcast("refresh", sender);
    return r;
  }
  if (op === "wxDiscard") {
    reviews.delete(sender);
    if (previews.get(sender)?.job) previews.delete(sender);
    return;
  }
  if (op === "lock") return lock();
  if (op === "password") {
    verify();
    if (
      !a.pass &&
      dialog.showMessageBoxSync(w, {
        message: "确定关闭启动保护？",
        buttons: ["取消", "确定"],
        cancelId: 0,
      }) !== 1
    )
      fail("已取消");
    if (a.pass) {
      if (typeof a.pass !== "string" || a.pass.length < 6) fail("至少6位");
      let salt = crypto.randomBytes(16).toString("hex");
      b.put("user_preferences", {
        id: "lock",
        salt,
        hash: crypto.scryptSync(a.pass, salt, 32).toString("hex"),
      });
    } else b.db.exec("DELETE FROM user_preferences WHERE id='lock'");
    return;
  }
  if (op === "demo") {
    b.db.close();
    init(!demo);
    for (let v of BrowserWindow.getAllWindows()) v.reload();
    return;
  }
  if (op === "float") return popup();
  if (op === "hide") return w.hide();
  if (op === "folder") {
    let r = dialog.showOpenDialogSync(w, {
      properties: ["openDirectory", "createDirectory"],
    });
    if (r) b.put("user_preferences", { ...p, id: "prefs", 目录: r[0] });
    return r?.[0];
  }
  if (op === "prefs") {
    if (
      typeof x.URL === "string" &&
      (/[@?#]/.test(x.URL) || /sk-[a-z0-9]{10,}/i.test(x.URL))
    )
      fail("请勿在地址中填写密钥或凭据");
    let y = { ...p, id: "prefs" };
    for (let k of [
      ...Object.keys(defaults),
      "已引导",
      "预算",
      "输入单价",
      "输出单价",
      "节假日",
      "家长风格",
      "学生风格",
      "任课老师风格",
      "同事风格",
      "领导风格",
    ])
      if (typeof x[k] === "string" && x[k].length < 5000) y[k] = x[k];
    if (
      !y.昵称.trim() ||
      !/^\d+(,\d+)*$/.test(y.提醒阈值) ||
      !(+y.最大输出 > 0 && +y.最大输出 <= 64000) ||
      !(+y.温度 >= 0 && +y.温度 <= 2)
    )
      fail("请检查昵称、阈值或模型参数");
    if (a.key && typeof a.key !== "string") fail("密钥格式错误");
    if (a.key && y.服务商 !== "Ollama")
      fs.writeFileSync(
        keyFile(),
        encrypt(JSON.stringify([y.URL, y.服务商, String(a.key).trim()])),
      );
    else if (a.clear || y.URL !== p.URL || y.服务商 !== p.服务商)
      fs.rmSync(keyFile(), { force: true });
    if (a.backpass && y.自动备份 === "每天") {
      if (a.backpass.length < 8) fail("备份密码至少8位");
      fs.writeFileSync(file + ".auto", encrypt(a.backpass));
    }
    if (y.自动备份 === "每天" && !fs.existsSync(file + ".auto"))
      fail("请填写备份密码");
    if (!demo && app.isPackaged && y.自启 !== p.自启)
      app.setLoginItemSettings({ openAtLogin: y.自启 === "开启" });
    previews.clear();
    b.put("user_preferences", y);
    broadcast("refresh", sender);
    return;
  }
  if (op === "backup") return backup(pw);
  if (op === "restore") {
    let r = dialog.showOpenDialogSync(w, {
      filters: [{ name: "知学伴", extensions: ["bak"] }],
    });
    if (!r) return;
    let buf = fs.readFileSync(r[0]);
    vault.unpack(buf, pw);
    backup(pw);
    invalidate();
    b.db.close();
    try {
      vault.restore(file, buf, pw, demo);
    } finally {
      init(demo);
      b.put("user_preferences", {
        ...prefs(),
        id: "prefs",
        目录: p.目录 || "",
        自动备份: "关闭",
      });
      for (let v of BrowserWindow.getAllWindows()) v.reload();
    }
    return;
  }
  if (op === "attachment") {
    let f = b.get("attachments", id);
    if (!f || f.sid !== sid) fail("附件不存在");
    let dest = dialog.showSaveDialogSync(w, {
      defaultPath: path.basename(f.名称) + ".download",
    });
    if (dest) fs.writeFileSync(dest, Buffer.from(f.文件, "base64"));
    return;
  }
  if (op === "xlsx") {
    if (
      typeof a.name !== "string" ||
      !/^[\u4e00-\u9fff]{1,24}$/.test(a.name) ||
      !(a.bytes instanceof ArrayBuffer) ||
      a.bytes.byteLength > 32000000
    )
      fail("表格数据无效或超出 32 MB");
    let buf = Buffer.from(a.bytes);
    if (buf.readUInt32LE(0) !== 0x04034b50) fail("表格文件无效");
    const dest = dialog.showSaveDialogSync(w, {
      defaultPath: a.name + ".xlsx",
      filters: [{ name: "Excel", extensions: ["xlsx"] }],
    });
    if (dest && ver === epoch) {
      if (!dest.toLowerCase().endsWith(".xlsx")) fail("请将文件保存为 .xlsx");
      fs.writeFileSync(dest, buf);
    }
    return;
  }
  if (op === "pdf") {
    let dest = dialog.showSaveDialogSync(w, { defaultPath: "工作报告.pdf" });
    if (dest) {
      let buf = await sender.printToPDF({
        printBackground: true,
        pageSize: "A4",
      });
      if (ver === epoch) fs.writeFileSync(dest, buf);
    }
    return;
  }
  if (op === "slots") {
    if (
      !x ||
      x.状态 !== "已安排" ||
      x.id ||
      !/^\d{4}-\d{2}-\d{2}$/.test(x.日期) ||
      !Number.isInteger(a.minutes) ||
      a.minutes <= 0 ||
      a.minutes > 1440 ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(x.开始)
    )
      fail("无效时段");
    let result = [];
    for (
      let i = Number(x.开始.split(":")[0]) * 60 + Number(x.开始.slice(3));
      i + Number(a.minutes) <= 1439 && result.length < 12;
      i += 30
    ) {
      const hm = (n) =>
        String(Math.floor(n / 60)).padStart(2, "0") +
        ":" +
        String(n % 60).padStart(2, "0");
      let c = { ...x, 开始: hm(i), 结束: hm(i + Number(a.minutes)) };
      if (!b.conflicts(c)) result.push(c);
    }
    return result;
  }
  if (op === "stop") {
    runs.get(sender)?.abort();
    return;
  }
  if (op === "preview") {
    if (
      !["回复", "排课", "全局", "提取", "连接", "风格", "问答"].includes(
        a.mode,
      ) ||
      (a.style && typeof a.style !== "string")
    )
      fail("无效请求");
    let ctx = ai.prepare(b, p, a),
      token = crypto.randomUUID();
    previews.set(sender, { ctx, a, token });
    return { token, messages: ctx.messages, sources: ctx.sources };
  }
  if (op === "run") {
    let job = previews.get(sender);
    if (!job || a.token !== job.token || runs.has(sender))
      fail("请重新预览或等待当前生成完成");
    previews.delete(sender);
    if(job.intake&&job.endpoint!==[p.URL,p.模型,p.服务商].join('|'))fail('模型设置已变更，请重新预览')
    let { ctx, a: req } = job,
      key = "";
    if (fs.existsSync(keyFile()) && p.服务商 !== "Ollama") {
      let [url, v, k] = JSON.parse(
        safeStorage.decryptString(fs.readFileSync(keyFile())),
      );
      if (url === p.URL && v === p.服务商) key = k;
    }
    let ctrl = new AbortController();
    runs.set(sender, ctrl);
    try {
      let { answer, usage } = await ai.stream(
        p,
        key,
        ctx.messages,
        ctrl,
        (s) => !job.intake && !job.job && sender.send("event", { chunk: s }),
      );
      if (ver !== epoch || ctrl.signal.aborted) fail("已取消");
      if (req.mode === "风格") ctx.map.clear();
      for (let [orig, z] of ctx.map)
        answer = answer.replaceAll(z, () =>
          job.job || job.intake ? JSON.stringify(orig).slice(1, -1) : orig,
        );
      let cost =
        ((usage.prompt_tokens || 0) * Number(p.输入单价 || 0) +
          (usage.completion_tokens || 0) * Number(p.输出单价 || 0)) /
        1e6;
      b.put("ai_usage", {
        日期: now(),
        模型: p.模型,
        tokens: usage.total_tokens || 0,
        cost,
      });
      let count;
      if(job.intake)return intake.parseAI(answer)
      if (job.job) return review(job.job, answer);
      if (req.mode === "提取")
        count = ai.extract(b, req.sid, answer, ctx.sources, req.batch);
      else if (
        ["回复", "问答"].includes(req.mode) &&
        b.get("students", req.sid)
      )
        b.put("ai_messages", {
          sid: req.sid,
          问题: req.q,
          内容: answer,
          类型: req.mode,
          引用: ctx.sources.map((s) => s.id),
        });
      broadcast("refresh", sender);
      return { answer, count };
    } finally {
      runs.delete(sender);
    }
  }
  if (
    !["save", "remove", "finish", "batch", "ledger", "import", "undo"].includes(
      op,
    )
  )
    fail("操作不允许");
  let r = b.act(a);
  if (op === "remove" || op === "undo") invalidate();
  broadcast("refresh", sender);
  return r;
}
let shortcuts = [];
app.whenReady().then(() => {
  init(false);
  session.defaultSession.setPermissionRequestHandler((_, __, cb) => cb(false));
  ipcMain.handle("edu", async (e, a) => {
    try {
      return { value: await handle(e, a) };
    } catch (err) {
      return {
        error: /UNIQUE/.test(err.message)
          ? "记录重复，请检查学号或关联"
          : /^[\u4e00-\u9fff]/.test(err.message)
            ? err.message
            : "操作失败，请检查输入、文件权限或接口配置",
      };
    }
  });
  main = windowFor();
  let img = nativeImage.createFromDataURL(
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  );
  tray = new Tray(img.resize({ width: 16, height: 16 }));
  tray.setToolTip("知学伴");
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: "打开知学伴", click: () => main.show() },
      { label: "悬浮助手", click: popup },
      { label: "退出", click: () => app.quit() },
    ]),
  );
  tray.on("click", () => main.show());
  shortcuts = ["CommandOrControl+Shift+J", "CommandOrControl+Shift+U"].map(
    (k, i) =>
      globalShortcut.register(k, () => {
        if (locked) return main.show();
        if (!i) return popup();
        main.show();
        main.focus();
        main.webContents.send("event", { paste: clipboard.readText() });
      }),
  );
  setInterval(() => {
    let p = prefs();
    if (locked) return;
    const status=sync.state()?.status
    if(status!==lastSheetStatus){
      lastSheetStatus=status
      broadcast("refresh")
      if(status==='有更新')broadcast({notice:"Excel 名单有更新，请到学生管理核对差异"})
    }
    if (
      +p.锁定分钟 > 0 &&
      powerMonitor.getSystemIdleTime() >= +p.锁定分钟 * 60 &&
      b.get("user_preferences", "lock")
    )
      return lock();
    for (let t of b.rows("tasks"))
      if (
        t.任务状态 === "待办" &&
        t.提醒 &&
        t.提醒 <= now() &&
        t.已提醒 !== t.提醒 &&
        Notification.isSupported()
      ) {
        new Notification({
          title: "知学伴",
          body: "有待办事项需要处理，请打开工作台查看。",
        }).show();
        b.put("tasks", { ...t, 已提醒: t.提醒 });
      }
    if (
      p.自动备份 === "每天" &&
      !b.rows("backup_records")[0]?.日期.startsWith(now().slice(0, 10))
    )
      try {
        backup(safeStorage.decryptString(fs.readFileSync(file + ".auto")));
      } catch {
        broadcast({ notice: "自动备份失败，请检查设置" });
      }
  }, 30000);
});
app.on("second-instance", () => main?.show());
app.on("before-quit", () => (quitting = true));
app.on("will-quit", () => {
  globalShortcut.unregisterAll();
  b?.db.close();
});

