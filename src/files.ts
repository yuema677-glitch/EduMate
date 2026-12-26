import Excel from "exceljs";
import day from "dayjs";
export async function write(name, rows) {
  if (!rows.length) throw Error("没有可导出记录");
  let book = new Excel.Workbook(),
    s = book.addWorksheet(name);
  s.columns = Array.from(
    new Set<string>(rows.flatMap((r) => Object.keys(r))),
  ).map((k) => ({ header: k, key: k, width: 24 }));
  s.addRows(rows);
  s.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  s.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF2876CC" },
  };
  const bytes = await book.xlsx.writeBuffer();
  const result = await (window as any).edu.call("xlsx", {
    name,
    bytes: new Uint8Array(bytes).buffer,
  });
  if (result.error) throw Error(result.error);
}
export async function sheet(file) {
  let book = new Excel.Workbook();
  await book.xlsx.load(await file.arrayBuffer());
  let ws = book.worksheets[0],
    keys = {},
    out: any[] = [];
  ws.eachRow((r, i) => {
    let a = {};
    r.eachCell((c, j) => {
      if (i === 1) keys[j] = c.text.trim();
      else if (keys[j])
        a[keys[j]] =
          c.value instanceof Date
            ? day(c.value).format("YYYY-MM-DD")
            : c.text.trim();
    });
    if (i > 1) out.push(a);
  });
  return out;
}
export async function read(files, status, ctrl) {
  let all = [],
    worker,
    stop = false;
  ctrl.current = () => {
    stop = true;
    worker?.terminate();
  };
  function fmt(a) {
    return typeof a === "string"
      ? a
      : [a.日期 || a.date, a.发送人 || a.sender].filter(Boolean).join(" ") +
          "：" +
          (a.内容 || a.content || "");
  }
  try {
    for (let f of files) {
      if (stop) break;
      if (f.size > 25000000) throw Error("文件上限25 MB");
      let ext = f.name.split(".").pop().toLowerCase();
      if (ext === "xlsx") all.push(...(await sheet(f)).map(fmt));
      else if (ext === "json") {
        let a = JSON.parse(await f.text());
        all.push(...(a.messages || a).map(fmt));
      } else if (ext === "pdf") {
        let pdf = await import("pdfjs-dist");
        pdf.GlobalWorkerOptions.workerSrc = new URL(
          "pdfjs-dist/build/pdf.worker.min.mjs",
          import.meta.url,
        ).href;
        let doc = await pdf.getDocument({
          data: await f.arrayBuffer(),
          useSystemFonts: true,
        }).promise;
        for (let i = 1; i <= doc.numPages && !stop; i++) {
          let page = await doc.getPage(i);
          all.push(
            (await page.getTextContent()).items
              .map((a: any) => (a.str || "") + (a.hasEOL ? "\n" : ""))
              .join(""),
          );
        }
      } else if (f.type.startsWith("image/")) {
        let t = await import("tesseract.js"),
          base = new URL("ocr/", location.href).href;
        worker ??= await t.createWorker(["chi_sim", "eng"], 1, {
          workerPath: base + "worker.min.js",
          corePath: base + "tesseract-core-lstm.wasm.js",
          langPath: base.slice(0, -1),
          workerBlobURL: false,
          logger: (m) =>
            status("本地识别 " + Math.round(m.progress * 100) + "%"),
        });
        if (!stop)
          all.push(
            (await worker.recognize(f)).data.text.replace(
              /(?<=[\u4e00-\u9fff]) +(?=[\u4e00-\u9fff])/g,
              "",
            ),
          );
      } else if (ext === "csv") {
        let lines = (await f.text()).split(/\r?\n/).filter(Boolean);
        for (let l of lines) {
          let [日期, 发送人, ...rest] = l.split(",");
          if (日期 !== "日期")
            all.push(fmt({ 日期, 发送人, 内容: rest.join(",") }));
        }
      } else if (ext === "txt") all.push(await f.text());
      else throw Error("不支持该格式");
    }
    return all.join("\n");
  } finally {
    await worker?.terminate();
  }
}
