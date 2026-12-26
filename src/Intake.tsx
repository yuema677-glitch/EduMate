import React, { useEffect, useRef, useState } from "react";
import { Button as B } from "./ui";
import {
  FileSpreadsheet,
  ScanText,
  MessageSquareText,
  CheckCircle2,
} from "lucide-react";
import "./intake.css";
const example =
  "教师王明，数学，电话13800000001，可用时间09:00-18:00\n新学生张子轩，初二，数学目前75分，目标100分，报名30课时，安排王老师，每周六下午两点上课，妈妈晚上八点后微信联系比较方便。";
const opts = ["学生", "教师"];
export function Intake({ d, role, call, reload, close, toast }: any) {
  const [kind, K] = useState(role),
    [tab, T] = useState(0),
    [text, S] = useState(""),
    [error, E] = useState(""),
    [busy, W] = useState(""),
    [preview, P] = useState<any>(),
    [book, F] = useState<any>(),
    [fields, H] = useState<any>({}),
    [done, D] = useState<any>();
  const [rows, R] = useState<any[]>([]),
    [check, C] = useState<any>(),
    [follow, A] = useState(false),
    [hours, Bal] = useState(false),
    [method, M] = useState(""),
    [filter, Q] = useState(false);
  const [paste, setPaste] = useState("");
  const stop = useRef<any>(null),
    root = useRef<HTMLDivElement>(null),
    file = useRef<HTMLInputElement>(null),
    alive = useRef(true);
  const top = () => root.current?.closest(".modal")?.scrollTo(0, 0);
  useEffect(() => {
    alive.current = true;
    call("entryFields").then(H);
    return () => {
      alive.current = false;
      stop.current?.();
      call("entryClose");
    };
  }, []);
  const selected = rows.filter((r) => !r.skip);
  const errors = check?.result.filter((a) => a.errors.length).length;
  const pupils = selected.filter((r) => r.类别 === "学生").length;
  const hasHours = selected.some((r) => r.类别 === "学生" && +r.初始课时 > 0);
  useEffect(() => {
    if (!rows.length) return;
    C(undefined);
    Bal(false);
    if (!selected.length) return;
    let live = true;
    const id = setTimeout(
      () =>
        call("entryCheck", { rows: selected }).then(
          (res) => {
            if (live) C(res);
          },
          (e) => {
            if (live) E(e.message);
          },
        ),
      180,
    );
    return () => {
      clearTimeout(id);
      live = false;
    };
  }, [rows]);
  async function run(msg, fn) {
    E("");
    W(msg);
    try {
      await fn();
    } catch (e) {
      E(e.message);
      top();
    } finally {
      W("");
      stop.current = null;
    }
  }
  function begin(v, source) {
    if (!v?.length || v.length > 300) throw Error("请分批提供 1 至 300 人");
    Q(false);
    R(v);
    M(source);
    P(null);
    top();
  }
  function panel(t) {
    P(null);
    T(t);
    E("");
  }
  function update(i, v) {
    E("");
    C(null);
    R(rows.map((r, j) => (i === j ? { ...r, ...v } : r)));
  }
  function config(i, v) {
    F({
      ...book,
      sheets: book.sheets.map((s, j) => (i === j ? { ...s, ...v } : s)),
    });
  }
  async function openBook(raw = "") {
    const data = await call("entryOpen", { role: kind, paste: raw });
    if (data)
      F({
        ...data,
        sheets: data.sheets.map((s) => ({
          ...s,
          mapping: s.options.find((o) => o.i === s.head).mapping,
        })),
      });
  }
  function ocr(files: File[]) {
    if (!files.length || busy) return;
    run("正在读取截图", async () => {
      if (
        files.length > 6 ||
        files.some(
          (f) =>
            !["image/png", "image/jpeg", "image/webp"].includes(f.type) ||
            f.size > 12000000,
        )
      )
        throw Error("一次最多 6 张 PNG、JPEG 或 WebP，每张最大 12 MB");
      const { read } = await import("./files");
      const result = [];
      for (const f of files) {
        if (!alive.current) return;
        const bitmap = await createImageBitmap(f);
        const size = bitmap.width * bitmap.height;
        bitmap.close();
        if (size > 16000000) throw Error("分辨率过高，请裁剪至个人资料区域");
        if (!alive.current) return;
        const value = await read([f], W, stop);
        if (!value.trim())
          throw Error("没有识别到文字，请换清晰的截图或粘贴文字");
        result.push(value.trim());
      }
      S((t) => [t, ...result].filter(Boolean).join("\n\n"));
      P(null);
    });
  }
  function parse(ai = false) {
    run(ai ? "生成发送预览" : "本地提取中", async () => {
      if (ai) P(await call("entryPreview", { text, role: kind }));
      else
        begin(
          await call("entryParse", { text, role: kind }),
          tab === 2 ? "截图 · 本地提取" : "文字 · 本地提取",
        );
    });
  }
  async function save() {
    const result = await call("entryApply", {
      rows: selected,
      hash: check.hash,
      follow,
      hours,
    });
    D(result);
    setPaste("");
    R([]);
    S("");
    F(null);
    P(null);
    top();
    await reload();
    toast("建档已完成");
  }
  let n = -1;
  return (
    <div
      className="intake stack"
      ref={root}
      onPaste={(e) => {
        if (tab !== 2 || rows.length || preview || busy) return;
        const pics = Array.from(e.clipboardData.files).filter((f) =>
          f.type.startsWith("image/"),
        );
        if (pics.length) {
          e.preventDefault();
          ocr(pics);
        }
      }}
    >
      {error && (
        <div className="entryError" role="alert">
          {error}
        </div>
      )}
      {busy && (
        <div className="hint">
          {busy}
          {stop.current && <B onClick={() => stop.current?.()}>停止</B>}
        </div>
      )}
      {done ? (
        <>
          <div className="hint">
            <CheckCircle2 /> 已完成建档
          </div>
          <div className="entryGrid">
            {Object.entries(done).map(([k, v]) => (
              <article key={k}>
                {{
                  关联: "已关联教师的学生",
                  课时: "已登记期初课时的学生",
                  记忆: "长期记忆",
                  待办: "首次回访待办",
                }[k] || k}{" "}
                <b>{String(v)}</b>
              </article>
            ))}
          </div>
          <p>
            档案已保存。固定上课时间仅供排课参考，没有自动占用课表或发送消息。
          </p>
          <div className="line">
            <B
              onClick={() => {
                D(null);
                A(false);
                Bal(false);
              }}
            >
              继续建档
            </B>
            <B variant="default" onClick={close}>
              完成
            </B>
          </div>
        </>
      ) : (
        <fieldset disabled={!!busy} className="stack">
          {!rows.length ? (
            <>
              <div className="entryModes">
                {[FileSpreadsheet, MessageSquareText, ScanText].map(
                  (Icon, i) => (
                    <button
                      key={i}
                      aria-pressed={tab === i}
                      onClick={() => panel(i)}
                    >
                      <Icon size={20} />
                      {["Excel 名单", "自然语言", "截图识别"][i]}
                    </button>
                  ),
                )}
              </div>
              {!preview && (
                <div className="line">
                  <small>默认类型</small>
                  {opts.map((o) => (
                    <B
                      key={o}
                      variant={o === kind ? "default" : "outline"}
                      onClick={() => K(o)}
                    >
                      {o}
                    </B>
                  ))}
                  <small>
                    {d.demo
                      ? "演示库 · 请使用虚构资料"
                      : "正式库 · 核对后才会写入"}
                  </small>
                </div>
              )}
              {tab === 0 ? (
                <>
                  <p>
                    可同时选择最多 4
                    个工作簿，学生和教师可分文件。建议一人一行，分表存放，首行写字段名。已有档案不会被覆盖。
                  </p>
                  <div className="line">
                    <B
                      variant="default"
                      onClick={() => run("读取名单中", openBook)}
                    >
                      选择师生 Excel
                    </B>
                    <B
                      onClick={() =>
                        run("准备模板", async () => {
                          const Excel = (await import("exceljs")).default;
                          const wb = new Excel.Workbook();
                          for (const o of opts) {
                            const ws = wb.addWorksheet(o);
                            ws.columns = fields[o].map((header) => ({
                              header,
                              width: 20,
                              style: { numFmt: "@" },
                            }));
                            ws.views = [{ state: "frozen", ySplit: 1 }];
                            ws.getRow(1).font = {
                              bold: true,
                              color: { argb: "FF266DCA" },
                            };
                          }
                          await call("xlsx", {
                            name: "师生建档模板",
                            bytes: new Uint8Array(await wb.xlsx.writeBuffer())
                              .buffer,
                          });
                        })
                      }
                    >
                      另存双表模板
                    </B>
                  </div>
                  <details>
                    <summary>直接粘贴 Excel 单元格</summary>
                    <textarea
                      aria-label="表格区域"
                      value={paste}
                      onChange={(e) => setPaste(e.target.value)}
                      placeholder="在 Excel 里选中包含表头的区域，复制后粘贴到这里"
                    />
                    <B
                      disabled={!paste.trim()}
                      onClick={() => run("读取粘贴内容", () => openBook(paste))}
                    >
                      读取粘贴名单
                    </B>
                  </details>
                  <small>
                    支持 .xlsx，最大 12 MB，单批最多 300
                    人。公式跳过，未映射列不导入。若有剩余和购买课时两列，请只选剩余课时。
                  </small>
                  {book &&
                    book.sheets.map((s, i) => {
                      const option = s.options.find((o) => o.i === s.head);
                      return (
                        <article key={i}>
                          <div className="line">
                            <label>
                              <input
                                type="checkbox"
                                checked={s.enabled}
                                onChange={() =>
                                  config(i, { enabled: !s.enabled })
                                }
                              />{" "}
                              {s.name}
                            </label>
                            <select
                              aria-label="表格类型"
                              value={s.kind}
                              onChange={(e) =>
                                config(i, {
                                  kind: e.target.value,
                                  mapping: s.mapping.map((k) =>
                                    fields[e.target.value].includes(k) ? k : "",
                                  ),
                                })
                              }
                            >
                              {opts.map((o) => (
                                <option key={o}>{o}</option>
                              ))}
                            </select>
                            <select
                              aria-label="表头"
                              value={s.head}
                              onChange={(e) => {
                                const head = +e.target.value;
                                config(i, {
                                  head,
                                  mapping: s.options.find((o) => o.i === head)
                                    .mapping,
                                });
                              }}
                            >
                              {s.options.map((o) => (
                                <option key={o.i} value={o.i}>
                                  第 {o.i} 行作表头
                                </option>
                              ))}
                            </select>
                          </div>
                          {s.enabled && (
                            <details>
                              <summary>
                                已识别 {s.mapping.filter(Boolean).length} 列 ·
                                忽略 {s.mapping.filter((x) => !x).length} 列 ·
                                跳过公式或错误值 {s.skipped} 个 · 调整映射
                              </summary>
                              <div className="entryGrid">
                                {option.headers.map((h, j) => (
                                  <label key={j}>
                                    {h || "列 " + (j + 1)}
                                    <select
                                      value={s.mapping[j]}
                                      onChange={(e) =>
                                        config(i, {
                                          mapping: s.mapping.map((k, l) =>
                                            l === j ? e.target.value : k,
                                          ),
                                        })
                                      }
                                    >
                                      <option value="">忽略</option>
                                      {fields[s.kind].map((k) => (
                                        <option key={k}>{k}</option>
                                      ))}
                                    </select>
                                  </label>
                                ))}
                              </div>
                            </details>
                          )}
                        </article>
                      );
                    })}
                  {book && (
                    <B
                      variant="default"
                      onClick={() =>
                        run("检查字段", async () =>
                          begin(
                            await call("entryRows", {
                              token: book.token,
                              config: book.sheets.map(
                                ({ enabled, kind, head, mapping }) => ({
                                  enabled,
                                  kind,
                                  head,
                                  mapping,
                                }),
                              ),
                            }),
                            "Excel",
                          ),
                        )
                      }
                    >
                      核对师生名单
                    </B>
                  )}
                </>
              ) : preview ? (
                <>
                  <b>
                    发送前核对 · {preview.provider} / {preview.model}
                  </b>
                  <small>{preview.url}</small>
                  <p>
                    请确认已获授权。下方可能仍含姓名或联系方式，原图不会上传。
                  </p>
                  <pre>
                    {preview.messages.map((m) => m.content).join("\n\n")}
                  </pre>
                  <div className="line">
                    <B onClick={() => P(null)}>返回修改</B>
                    <B
                      variant="default"
                      onClick={() =>
                        run("模型正在提取", async () => {
                          stop.current = () => call("stop");
                          begin(
                            await call("run", { token: preview.token }),
                            "AI 建议 · 请逐项核实",
                          );
                        })
                      }
                    >
                      确认发送并提取
                    </B>
                  </div>
                </>
              ) : (
                <>
                  {tab === 2 && (
                    <div
                      className="entryDrop"
                      tabIndex={0}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        ocr(Array.from(e.dataTransfer.files));
                      }}
                    >
                      <B onClick={() => file.current?.click()}>选择报名截图</B>{" "}
                      或拖入、粘贴截图
                      <input
                        ref={file}
                        type="file"
                        hidden
                        multiple
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) => {
                          ocr(Array.from(e.target.files));
                          e.target.value = "";
                        }}
                      />
                      <p>
                        本机识别，每张建议只含一人。先核对姓名、号码和课时。
                      </p>
                    </div>
                  )}
                  <div className="line">
                    <b>{tab === 2 ? "识别文字" : "粘贴招生消息或教师资料"}</b>
                    <B
                      onClick={() =>
                        S((t) => [t, example].filter(Boolean).join("\n\n"))
                      }
                    >
                      载入师生示例
                    </B>
                  </div>
                  <textarea
                    aria-label="建档原文"
                    value={text}
                    onChange={(e) => S(e.target.value)}
                    placeholder={example}
                  />
                  <small>
                    多人请用空行分隔，行首注明学生或教师。可先用本地规则，复杂描述可选
                    AI。只有确认发送才会调用模型。
                  </small>
                  <div className="line">
                    <B
                      disabled={!text.trim()}
                      variant="default"
                      onClick={() => parse()}
                    >
                      本地快速提取
                    </B>
                    <B disabled={!text.trim()} onClick={() => parse(true)}>
                      AI 建档预览
                    </B>
                  </div>
                </>
              )}
            </>
          ) : (
            <>
              <div className="line">
                <B
                  onClick={() => {
                    R([]);
                    C(null);
                    E("");
                    top();
                  }}
                >
                  返回资料
                </B>
                <b>{method} · 核对档案</b>
              </div>
              {tab !== 0 && (
                <details>
                  <summary>查看输入原文</summary>
                  <pre>{text}</pre>
                </details>
              )}
              <small>
                仅新增，默认在读，未填报名日期取今天。填写家长称呼或电话会建立家长档案，沟通偏好会保存为长期记忆。固定时间不会直接排课。
              </small>
              <div className="line">
                <b>
                  学生 {pupils} · 教师 {selected.length - pupils} · 已跳过{" "}
                  {rows.length - selected.length}
                </b>
                {!!errors && (
                  <B
                    onClick={() => {
                      let j = 0;
                      R(
                        rows.map((r) =>
                          r.skip
                            ? r
                            : { ...r, skip: !!check.result[j++].errors.length },
                        ),
                      );
                    }}
                  >
                    跳过异常 {errors} 人
                  </B>
                )}
                <label>
                  <input
                    type="checkbox"
                    checked={filter}
                    onChange={() => Q(!filter)}
                  />
                  只看异常
                </label>
              </div>
              <datalist id="intake-teachers">
                {[
                  ...d.teachers,
                  ...selected.filter((r) => r.类别 === "教师"),
                ].map((t, i) => (
                  <option key={i} value={t.姓名}>
                    {t.科目}
                  </option>
                ))}
              </datalist>
              <div className="entryList">
                {rows.map((r, i) => {
                  const item = r.skip ? null : check?.result[++n];
                  if (filter && check && !item?.errors.length) return null;
                  const keys = fields[r.类别] || [];
                  return (
                    <article key={i}>
                      <div className="line">
                        <label>
                          <input
                            type="checkbox"
                            checked={!r.skip}
                            onChange={() => update(i, { skip: !r.skip })}
                          />{" "}
                          {i + 1}. {r.姓名 || "未识别姓名"}
                        </label>
                        <select
                          value={r.类别}
                          aria-label="人员类型"
                          onChange={(e) => update(i, { 类别: e.target.value })}
                        >
                          {opts.map((o) => (
                            <option key={o}>{o}</option>
                          ))}
                        </select>
                        <small>
                          {tab === 0 ? r.出处 : r.年级} {r.科目} {r.学号}
                        </small>
                      </div>
                      {!r.skip && (
                        <>
                          {item?.errors.length > 0 && (
                            <p className="entryError">
                              {item.errors.join(" · ")}
                            </p>
                          )}
                          <small>
                            {item?.teacher &&
                              "关联 " + item.teacher.name + " · "}
                            {item?.tips.join(" · ")}
                          </small>
                          <details open={rows.length === 1 || undefined}>
                            <summary>
                              {keys
                                .filter((k) => r[k] && k !== "姓名")
                                .map((k) => k + " " + r[k])
                                .join(" · ") || "补充资料"}
                            </summary>
                            <div className="entryGrid">
                              {keys.map((k) => (
                                <label key={k}>
                                  {k}
                                  <input
                                    aria-label={k}
                                    list={
                                      k === "任课老师"
                                        ? "intake-teachers"
                                        : undefined
                                    }
                                    value={r[k] || ""}
                                    onChange={(e) =>
                                      update(i, { [k]: e.target.value })
                                    }
                                  />
                                </label>
                              ))}
                            </div>
                          </details>
                        </>
                      )}
                    </article>
                  );
                })}
                {filter && !errors && <small>当前没有异常</small>}
              </div>
              {hasHours && (
                <label>
                  <input
                    type="checkbox"
                    checked={hours}
                    onChange={() => Bal(!hours)}
                  />{" "}
                  已核对期初课时，按调整入账，不登记收款
                </label>
              )}
              {!!pupils && (
                <label>
                  <input
                    type="checkbox"
                    checked={follow}
                    onChange={() => A(!follow)}
                  />{" "}
                  为每位新生创建明天的首次回访待办
                </label>
              )}
              <B
                variant="default"
                disabled={
                  !selected.length || !check || !!errors || (hasHours && !hours)
                }
                onClick={() => run("保存名单", save)}
              >
                确认建档 {selected.length} 人
              </B>
            </>
          )}
        </fieldset>
      )}
    </div>
  );
}
