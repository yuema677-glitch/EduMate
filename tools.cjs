const fs = require("fs"),
  Excel = require("exceljs");
fs.mkdirSync("public/ocr", { recursive: true });
for (let p of [
  "tesseract.js/dist/worker.min.js",
  "tesseract.js-core/tesseract-core-lstm.wasm.js",
  ...["chi_sim", "eng"].map(
    (k) => "@tesseract.js-data/" + k + "/4.0.0/" + k + ".traineddata.gz",
  ),
])
  fs.copyFileSync("node_modules/" + p, "public/ocr/" + p.split("/").pop());
let book = new Excel.Workbook(),
  s = book.addWorksheet("学生");
let fields =
  "姓名 学号 昵称 性别 年级 学校 班级 电话 报名日期 在读状态 结课日期 标签 置顶 微信备注 企微备注 科目 任课老师 当前成绩 目标成绩 薄弱点 学习习惯 作业 课堂表现 老师评价 学习意愿 阶段目标 有效期 单价 班型 固定上课时间 可用时间 补课情况 请假情况 历史报名 重要事件 备注 自定义字段";
s.columns = fields
  .split(" ")
  .map((header) => ({ header, width: 20, style: { numFmt: "@" } }));
s.views = [{ state: "frozen", ySplit: 1 }];
s.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
s.getRow(1).fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FF267AC2" },
};
book.xlsx.writeFile("学生导入模板.xlsx");


const both=new Excel.Workbook()
for(const [name,keys] of Object.entries(require('./desktop/intake.cjs').fields)){
 const ws=both.addWorksheet(name)
 ws.columns=keys.map(header=>({header,width:20,style:{numFmt:'@'}}))
 ws.views=[{state:'frozen',ySplit:1}]
 ws.getRow(1).font={bold:true,color:{argb:'FF266DCA'}}
}
both.xlsx.writeFile('师生建档模板.xlsx')
