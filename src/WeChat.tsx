import React, { useEffect, useRef, useState } from "react";
import {
  ScanLine,
  MessagesSquare,
  ClipboardCopy,
  ChevronRight,
  Sparkles,
  CheckCircle2,
  ShieldCheck,
  ImagePlus,
} from "lucide-react";
import { Button as B, label } from "./ui";
import "./wechat.css";
import day from "dayjs";

function splitLine(line: string) {
  const match = line
    .trim()
    .match(
      /^(?:(\d{4}[-/]\d{1,2}[-/]\d{1,2}(?:[ T]\d{1,2}:\d{2}(?::\d{2})?)?)\s+)?([^：:\n]{1,40})[：:]\s*(.+)$/,
    );
  const safe = match && !/^\d{1,2}$/.test(match[2]);
  return {
    原文: line,
    日期: safe ? match[1]?.replaceAll("/", "-") || "" : "",
    发送人: safe ? match[2].trim() : "",
    内容: safe ? match[3] : line.trim(),
  };
}
const generic = /^(微信|wechat|weixin|企业微信|wecom|wework)(\s*\(\d+\))?$/i;
const clean = (s: string) =>
  s.trim().replace(/(?<=[\u4e00-\u9fff]) +(?=[\u4e00-\u9fff])/g, "");
async function recognize(canvas, signal, status, titleOnly) {
  const t = await import("tesseract.js");
  const base = new URL("ocr/", location.href).href;
  if (signal.aborted) throw Error("已停止");
  const worker = await t.createWorker(["chi_sim", "eng"], 1, {
    workerPath: base + "worker.min.js",
    corePath: base + "tesseract-core-lstm.wasm.js",
    langPath: base.slice(0, -1),
    workerBlobURL: false,
    logger: (m) => {
      if (!signal.aborted && m.status === "recognizing text")
        status("本地识别 " + Math.round(m.progress * 100) + "%");
    },
  });
  const kill = () => worker.terminate();
  try {
    if (signal.aborted) throw Error("已停止");
    signal.addEventListener("abort", kill, { once: true });
    await worker.setParameters({
      tessedit_pageseg_mode: titleOnly ? t.PSM.SINGLE_LINE : t.PSM.SPARSE_TEXT,
    });
    const { data } = await worker.recognize(
      canvas,
      {},
      { blocks: true, text: true },
    );
    if (!data.text.trim()) throw Error("未识别到文字，请调整选区或改用粘贴");
    if (titleOnly) return clean(data.text);
    const lines = (data.blocks || [])
      .flatMap((b) => b.paragraphs.flatMap((p) => p.lines))
      .sort((a, b) => a.bbox.y0 - b.bbox.y0);
    if (!lines.length)
      return data.text
        .split(/\r?\n/)
        .filter(Boolean)
        .map((s) => splitLine(clean(s)));
    return lines
      .map((line) => {
        const text = clean(line.text),
          row = splitLine(text);
        // Geometry is only a hint. The user must verify all roles before proceeding.
        let left = line.bbox.x0 / canvas.width,
          right = line.bbox.x1 / canvas.width;
        if (!row.发送人 && line.confidence >= 55) {
          if (left < 0.25 && right < 0.69) row.发送人 = "对方";
          if (left > 0.31 && right > 0.75) row.发送人 = "我";
        }
        return row;
      })
      .filter((r) => r.内容);
  } finally {
    signal.removeEventListener("abort", kill);
    await worker.terminate();
  }
}
function Crop({ picture, onCrop, remove }) {
  const ref = useRef<HTMLImageElement>(null),
    anchor = useRef<any>(null);
  const [rect, box] = useState<any>(null);
  function point(e) {
    const r = e.currentTarget.getBoundingClientRect(),
      clamp = (v) => Math.max(0, Math.min(1, v));
    return {
      x: clamp((e.clientX - r.left) / r.width),
      y: clamp((e.clientY - r.top) / r.height),
    };
  }
  function crop(title) {
    const im = ref.current,
      w = im.naturalWidth,
      h = im.naturalHeight;
    if (!rect || rect.w * w < 18 || rect.h * h < 10)
      throw Error("请先拖动框选区域");
    const c = document.createElement("canvas"),
      scale = Math.min(2, 2400 / (rect.w * w), 3000 / (rect.h * h));
    c.width = Math.round(w * rect.w * scale);
    c.height = Math.round(h * rect.h * scale);
    const ctx = c.getContext("2d");
    ctx.drawImage(
      im,
      w * rect.x,
      h * rect.y,
      w * rect.w,
      h * rect.h,
      0,
      0,
      c.width,
      c.height,
    );
    onCrop(c, title);
  }
  return (
    <div className="wxCropArea">
      <p>
        在图上拖动框选。可先选聊天标题，再选消息区，避开会话列表、输入框和无关内容。
      </p>
      <div
        className="wxCrop"
        onPointerDown={(e) => {
          anchor.current = point(e);
          e.currentTarget.setPointerCapture(e.pointerId);
          box(null);
        }}
        onPointerMove={(e) => {
          let a = anchor.current;
          if (!a) return;
          let b = point(e);
          box({
            x: Math.min(a.x, b.x),
            y: Math.min(a.y, b.y),
            w: Math.abs(a.x - b.x),
            h: Math.abs(a.y - b.y),
          });
        }}
        onPointerCancel={() => (anchor.current = null)}
        onPointerUp={() => (anchor.current = null)}
      >
        <img draggable={false} src={picture} ref={ref} />
        {rect && (
          <i
            style={{
              left: rect.x * 100 + "%",
              top: rect.y * 100 + "%",
              width: rect.w * 100 + "%",
              height: rect.h * 100 + "%",
            }}
          />
        )}
      </div>
      <div className="line">
        <B disabled={!rect} onClick={() => crop(true)}>
          识别标题
        </B>
        <B disabled={!rect} onClick={() => crop(false)}>
          识别选中消息
        </B>
        <B onClick={remove}>移除图片</B>
      </div>
    </div>
  );
}
export function WeChat({ d, call, reload, profile, mini, toast,initialText="" }: any) {
  const [channel,setChannel]=useState("个人微信")
  const [step, go] = useState(0),
    [busy, status] = useState(""),
    [error, warn] = useState(""),
    [windows, found] = useState<any[]>([]),
    [target, setTarget] = useState<any>(),
    [picture, image] = useState(""),
    [title, setTitle] = useState(""),
    [raw, text] = useState(initialText),
    [rows, update] = useState<any[]>([]),
    [sid, select] = useState(""),
    [matches, suggest] = useState<any[]>([]),
    [checked, check] = useState(false),
    [preview, show] = useState<any>(),
    [result, setResult] = useState<any>(),
    [style, tone] = useState("自然亲切"),
    [saved, done] = useState<any>(),
    [local, offline] = useState(false);
  const ctrl = useRef<AbortController | null>(null),
    seq = useRef(0),
    runModel = useRef(false);
  const student = d.students.find((a) => a.id === sid),
    model = d.p.服务商 === "Ollama" || (d.hasKey && d.p.云端 === "允许");
  function stop() {
    seq.current++;
    ctrl.current?.abort();
    if (runModel.current) call("stop");
    call("wxStop");
    call("wxDiscard");
    status("");
    found([]);
    setTarget(null);
    show(null);
  }
  useEffect(
    () => () => {
      seq.current++;
      ctrl.current?.abort();
      if (runModel.current) call("stop");
      call("wxStop");
      call("wxDiscard");
    },
    [],
  );
  async function work(msg, fn) {
    if (ctrl.current && !ctrl.current.signal.aborted) return;
    const c = new AbortController(),
      n = ++seq.current;
    ctrl.current = c;
    status(msg);
    warn("");
    try {
      await fn(c.signal);
    } catch (e) {
      if (n === seq.current) warn(e.message || "操作失败，请重试");
    } finally {
      if (n === seq.current) {
        status("");
        ctrl.current = null;
      }
    }
  }
  function resetMatch() {
    select("");
    check(false);
    suggest([]);
    show(null);
    setResult(null);
    done(null);
  }
  async function match(v, signal) {
    const ids = await call("wxMatch", { title: v,channel });
    if (signal.aborted) return;
    suggest(ids);
    select(ids.length === 1 && ids[0].exact ? ids[0].id : "");
    check(false);
  }
  function review(list) {
    if (!list.length) return warn("请粘贴本次聊天或识别截图");
    if (list.length > 80) return warn("单次最多 80 条，请分批整理");
    const name =
      title.trim() ||
      list.find(
        (a) =>
          a.发送人 &&
          !["我", "本人", "对方", "家长", "学管师"].includes(a.发送人),
      )?.发送人 ||
      "";
    setTitle(name);
    update(list);
    resetMatch();
    image("");
    go(1);
    return work("正在匹配档案", (signal) => match(name, signal));
  }
  function scan() {
    work("查找可见的微信窗口", async (signal) => {
      setTarget(null);
      found([]);
      const list = await call("wxList",{channel});
      if (signal.aborted) return;
      found(list);
      if (!list.length)
        warn(
          "没有发现可见的微信窗口。请打开独立聊天窗口并取消最小化，或使用截图、粘贴。",
        );
    });
  }
  function capture(w) {
    work("等待授权并读取所选窗口", async (signal) => {
      let data = await call("wxCapture", { token: w.token,channel });
      if (signal.aborted) return;
      setTarget({ ...w, fillable: data.fillable });
      image(data.image);
      found([]);
      setTitle(generic.test(w.title.trim()) ? "" : w.title);
      text("");
      update([]);
    });
  }
  function onCrop(canvas, onlyTitle) {
    work("正在加载本机识别模型", async (signal) => {
      const output = await recognize(canvas, signal, status, onlyTitle);
      if (signal.aborted) return;
      if (typeof output === "string") setTitle(String(output).slice(0, 100));
      else {
        update(output);
        text("");
        toast("请逐行核对左右方向、换行、日期和发送人");
      }
    });
  }
  function patch(i, delta) {
    update(rows.map((a, j) => (i === j ? { ...a, ...delta } : a)));
    check(false);
  }
  function generate(useLocal) {
    work(useLocal ? "本地规则整理中" : "准备脱敏预览", async (signal) => {
      const r = await call("wxPrepare", {
        channel,
        sid,
        list: rows,
        local: useLocal,
        style,
      });
      if (signal.aborted) return;
      offline(useLocal);
      if (useLocal) finish(r);
      else {
        show(r);
        go(2);
      }
    });
  }
  function finish(r) {
    setResult({
      ...r,
      items: r.items.map((a, index) => ({ ...a, index, take: true })),
    });
    go(3);
  }
  function run() {
    work("正在生成回复、记忆和待办", async (signal) => {
      runModel.current = true;
      try {
        const r = await call("run", { token: preview.token });
        if (!signal.aborted) finish(r);
      } finally {
        runModel.current = false;
        if (!signal.aborted) {
          show(null);
          await reload();
        }
      }
    });
  }
  function save() {
    work("正在归档", async (signal) => {
      const r = await call("wxSave", {
        sid,
        token: result.token,
        selected: result.items.filter((a) => a.take),
        draft: result.draft,
      });
      if (signal.aborted) return;
      done(r);
      await reload();
    });
  }
  function item(i, delta) {
    setResult({
      ...result,
      items: result.items.map((a, j) => (i === j ? { ...a, ...delta } : a)),
    });
  }
  function restart() {
    stop();
    resetMatch();
    setTitle("");
    image("");
    text("");
    update([]);
    go(0);
    warn("");
  }
  const permitted =
    !!student &&
    checked &&
    !!rows.length &&
    rows.every((a) => a.发送人.trim() && a.内容.trim());
  return (
    <div className="wx stack">
      <div className="wxSteps">
        {["读取", "核对", "预览", "草稿"].map((s, i) => (
          <span key={i} className={step === i ? "now" : ""}>
            {i + 1} {s}
          </span>
        ))}
      </div>
      {busy && (
        <div className="wxNotice" role="status">
          {busy}
          <B
            onClick={() => {
              stop();
              if (step === 2) go(1);
            }}
          >
            停止
          </B>
        </div>
      )}
      {error && (
        <div role="alert" className="wxError">
          {error}
        </div>
      )}
      <fieldset disabled={!!busy} className="stack">
        {step===0?<div className="line">{["个人微信","企业微信"].map(v=><B key={v} variant={channel===v?"default":"outline"} onClick={()=>{
          if(v===channel)return
          if((picture||raw||rows.length)&&!confirm('切换渠道会清空未保存的输入，继续吗？'))return
          restart();setChannel(v)
        }}>{v}</B>)}{channel==='企业微信'&&<small>单次窗口读取或手动导入，未连接会话存档。请确认机构授权。</small>}</div>:<b>{channel} · 仅处理本次对话</b>}
        {step === 0 && (
          <>
            <div className="wxPanel">
              <h3>
                <MessagesSquare />
                读取一段微信对话
              </h3>
              <p>
                先在微信双击联系人打开独立窗口。只在你选择并授权后读取一次，图片留在本机。
              </p>
              <small>
                {d.demo
                  ? "演示库请用虚构消息，不支持填入真实微信。"
                  : "窗口读取为试用功能。若出现黑屏或文字不全，请改用截图或粘贴。"}
              </small>
              <div className="line">
                <B variant="default" onClick={scan}>
                  <ScanLine />
                  {channel==='企业微信'?'查找企业微信窗口':'查找微信窗口'}
                </B>
                {d.demo && (
                  <B
                    onClick={() => {
                      const today = day(Date.now() + 28800000)
                        .toISOString()
                        .slice(0, 10);
                      setTitle("陆嘉宁");
                      setTarget(null);
                      found([]);
                      image("");
                      update([]);
                      text(
                        today +
                          " 18:20 嘉宁妈妈：二次函数看图题还是容易卡住，能不能帮忙问问老师哪些题要重点练？\n" +
                          today +
                          " 18:25 我：明天我帮您问王老师，晚上八点后微信回复您。\n" +
                          today +
                          " 18:28 嘉宁妈妈：那今晚的作业要全部做完吗？",
                      );
                    }}
                  >
                    载入演示对话
                  </B>
                )}
                <label className="wxUpload">
                  <ImagePlus />
                  选择截图
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => {
                      const file = e.target.files[0];
                      if (!file) return;
                      e.target.value = "";
                      if (file.size > 15000000) return warn("截图请小于 15 MB");
                      work("读取截图", async (signal) => {
                        const src = await new Promise<string>((ok, no) => {
                          let r = new FileReader();
                          r.onload = () => ok(String(r.result));
                          r.onerror = no;
                          r.readAsDataURL(file);
                        });
                        if (signal.aborted) return;
                        setTarget(null);
                        found([]);
                        image(src);
                        setTitle("");
                        text("");
                        update([]);
                      });
                    }}
                  />
                </label>
              </div>
              {windows.map((w, i) => (
                <button
                  className="result"
                  key={w.token}
                  onClick={() => capture(w)}
                >
                  {i + 1}　{w.title}
                  <ChevronRight />
                </button>
              ))}
            </div>
            {picture && (
              <Crop
                picture={picture}
                onCrop={onCrop}
                remove={() => {
                  image("");
                  setTarget(null);
                }}
              />
            )}
            <label>
              微信聊天标题或备注
              <input
                placeholder="例如 陆嘉宁妈妈，留空可从发送人匹配"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={100}
              />
            </label>
            {rows.length ? (
              <div>
                <p>识别到 {rows.length} 行，下一步可校正。</p>
                <pre>{rows.map((r) => r.内容).join("\n")}</pre>
                <B onClick={() => update([])}>改用粘贴</B>
              </div>
            ) : (
              <label>
                或直接粘贴聊天记录
                <textarea
                  value={raw}
                  onChange={(e) => text(e.target.value)}
                  placeholder={
                    "2026-12-25 19:42 嘉宁妈妈：可以调整作业量吗？\n2026-12-25 19:45 我：明天帮您问问老师。"
                  }
                />
              </label>
            )}
            <B
              variant="default"
              disabled={!rows.length && !raw.trim()}
              onClick={() =>
                review(
                  rows.length
                    ? rows
                    : raw
                        .split(/\r?\n/)
                        .filter((s) => s.trim())
                        .map(splitLine),
                )
              }
            >
              匹配学生并核对消息
              <ChevronRight />
            </B>
          </>
        )}
        {step === 1 && (
          <>
            <div className="wxPanel">
              <div className="line">
                <input
                  aria-label="微信标题"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    resetMatch();
                  }}
                  placeholder="微信标题"
                />
                <B onClick={() => work("匹配中", (s) => match(title, s))}>
                  重新匹配
                </B>
              </div>
              <p>
                {matches.length === 1 && matches[0].exact
                  ? "唯一匹配 · " + matches[0].reason
                  : matches.length
                    ? "存在歧义，请核对学号后手动选择"
                    : "无唯一匹配，请手选学生。可在学生档案填写微信备注。"}
              </p>
              {matches.map((m) => (
                <B
                  key={m.id}
                  onClick={() => {
                    select(m.id);
                    check(false);
                  }}
                >
                  {label(d.students.find((a) => a.id === m.id))}
                </B>
              ))}
              <select
                aria-label="归属学生"
                value={sid}
                onChange={(e) => {
                  select(e.target.value);
                  check(false);
                }}
              >
                <option value="">手动选择学生</option>
                {d.students
                  .filter((s) => s.在读状态 !== "归档")
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {label(s)} {s.年级}
                    </option>
                  ))}
              </select>
            </div>
            <b>按对话顺序核对 · {rows.length} 条</b>
            <p>
              左右方向只是提示。自己发的请填“我”，日期不明请留空，跨行内容可合并编辑，删除无关行。
            </p>
            <div className="wxLines">
              {rows.map((r, i) => (
                <div key={i}>
                  <div className="line">
                    <b>{i + 1}</b>
                    <input
                      aria-label="发送人"
                      value={r.发送人}
                      placeholder="发送人"
                      onChange={(e) => patch(i, { 发送人: e.target.value })}
                    />
                    <input
                      aria-label="日期时间"
                      placeholder="YYYY-MM-DD HH:mm"
                      value={r.日期}
                      onChange={(e) => patch(i, { 日期: e.target.value })}
                    />
                    <B onClick={() => patch(i, { 发送人: "我" })}>我</B>
                    <B onClick={() => patch(i, { 发送人: title || "对方" })}>
                      对方
                    </B>
                    <B
                      onClick={() => {
                        update(rows.filter((_, j) => i !== j));
                        check(false);
                      }}
                    >
                      移除
                    </B>
                  </div>
                  <textarea
                    value={r.内容}
                    aria-label="消息内容"
                    onChange={(e) => patch(i, { 内容: e.target.value })}
                  />
                </div>
              ))}
            </div>
            <label>
              <input
                type="checkbox"
                checked={checked}
                disabled={!student}
                onChange={(e) => check(e.target.checked)}
              />{" "}
              已核对 {student ? label(student) : "学生"}
              、发送人、顺序和日期。空白日期保留未知。
            </label>
            <div className="line">
              <B
                onClick={() => {
                  go(0);
                  warn("");
                }}
              >
                返回
              </B>
              <select value={style} onChange={(e) => tone(e.target.value)}>
                {[
                  "自然亲切",
                  "专业稳重",
                  "简短直接",
                  "安抚情绪",
                  "续费沟通",
                ].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              <B
                disabled={!permitted}
                variant={model ? "outline" : "default"}
                onClick={() => generate(true)}
              >
                本地规则整理
              </B>
              {model && (
                <B
                  disabled={!permitted}
                  variant="default"
                  onClick={() => generate(false)}
                >
                  <Sparkles />
                  预览 AI 请求
                </B>
              )}
            </div>
            {!model && (
              <p>
                当前未启用模型。可离线生成规则草稿和候选项，或在设置配置
                DeepSeek / Ollama。
              </p>
            )}
          </>
        )}
        {step === 2 && preview && (
          <>
            <b>
              {label(student)} · {d.p.服务商} / {d.p.模型}
            </b>
            <small>{d.p.URL}</small>
            <p>
              确认已获授权，并检查替换后是否仍有姓名或隐私信息。只向模型发送下列文字，不发送截图。
            </p>
            <pre>{preview.messages.map((m) => m.content).join("\n")}</pre>
            <B variant="default" onClick={run}>
              确认交给模型分析
            </B>
          </>
        )}
        {step === 2 && (
          <B
            onClick={() => {
              show(null);
              go(1);
              warn("");
            }}
          >
            返回核对
          </B>
        )}
        {step === 3 && result && (
          <>
            <div className="wxNotice">
              <b>{label(student)}</b>
              {local ? "本地规则 · 非 AI" : "模型草稿"} · 未发送
            </div>
            <p>请核对收件人和承诺内容。知学伴不会点击发送。</p>
            <textarea
              className="wxDraft"
              readOnly={!!saved}
              maxLength={3000}
              value={result.draft}
              onChange={(e) => setResult({ ...result, draft: e.target.value })}
            />
            <div className="line">
              <B
                disabled={!result.draft.trim()}
                variant="default"
                onClick={async () => {
                  await navigator.clipboard.writeText(result.draft);
                  toast("已复制，请回到微信核对并手动发送");
                }}
              >
                <ClipboardCopy />
                复制回复
              </B>
              {!d.demo &&
                target?.fillable &&
                target.title === title &&
                matches.length === 1 &&
                matches[0].exact &&
                matches[0].id === sid && (
                  <B
                    onClick={() =>
                      work("核对独立聊天窗口", async () => {
                        await call("wxFill", {
                          channel,
                          sid,
                          recipient: title,
                          draft: result.draft,
                          token: target.token,
                        });
                        setTarget(null);
                        toast("已填入草稿，请到微信核对，手动点击发送");
                      })
                    }
                  >
                    仅填入「{title}」
                  </B>
                )}
              {!saved && (
                <B
                  onClick={() => {
                    go(1);
                    warn("");
                  }}
                >
                  返回调整
                </B>
              )}
            </div>
            <h3>长期记忆与待办 · {result.items.length}</h3>
            <small>
              只勾选需要的条目。保存后进入待确认区，可从学生档案查看原文或确认。不会自动更改课表。
            </small>
            {!result.items.length && <p>未提取到明确事项。</p>}
            {result.items.map((a, i) => (
              <div className="wxPanel" key={i}>
                <label>
                  <input
                    type="checkbox"
                    disabled={!!saved}
                    checked={a.take}
                    onChange={(e) => item(i, { take: e.target.checked })}
                  />{" "}
                  {a.kind}　{a.kind === "记忆" ? a.category : "截止日"}{" "}
                </label>
                {a.kind === "待办" && (
                  <input
                    type="date"
                    disabled={!!saved}
                    value={a.due}
                    onChange={(e) => item(i, { due: e.target.value })}
                  />
                )}
                <textarea
                  readOnly={!!saved}
                  value={a.content}
                  maxLength={1200}
                  onChange={(e) => item(i, { content: e.target.value })}
                />
                <small>
                  原文 {a.line} · {rows[a.line - 1].发送人}　
                  {rows[a.line - 1].内容}
                </small>
              </div>
            ))}
            {saved ? (
              <>
                <div className="wxNotice">
                  <CheckCircle2 />
                  已新增 {saved.imported} 条消息、{saved.created} 条待确认事项
                </div>
                {!mini && (
                  <div className="line">
                    <B onClick={() => profile(sid, 2)}>查看长期记忆</B>
                    <B onClick={() => profile(sid, 8)}>查看待办</B>
                  </div>
                )}
              </>
            ) : (
              <B onClick={save} variant="default">
                <ShieldCheck />
                确认保存记录、草稿和勾选项
              </B>
            )}
            <B onClick={restart}>处理下一段对话</B>
          </>
        )}
      </fieldset>
    </div>
  );
}
