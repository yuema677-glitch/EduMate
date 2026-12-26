// Short-lived worker keeps workbook objects out of the Electron main process.
const {parentPort,workerData}=require('node:worker_threads')
const fs=require('node:fs'), crypto=require('node:crypto')
async function read(file){
 const data=fs.readFileSync(file)
 if(data.length>12*1024*1024)throw Error('请选择小于 12 MB 的工作簿')
 const zip=await require('unzipper').Open.buffer(data)
 if(zip.files.length>1000||zip.files.reduce((n,e)=>n+e.uncompressedSize,0)>48*1024*1024)throw Error('表格解压后过大，请单独导出学生名单')
 const Excel=require('exceljs'),book=new Excel.Workbook()
 await book.xlsx.load(data)
 const sheets=[]
 let total=0
 for(const ws of book.worksheets){
  if(ws.state!=='visible'||!ws.rowCount)continue
  if(ws.columnCount>100||ws.rowCount>2500)continue
  let cells=[],skipped=0
  ws.eachRow((row,i)=>{
   const values=[]
   row.eachCell((cell,j)=>{
    const v=cell.value
    if(cell.isMerged&&cell.master.address!==cell.address)return
    if(cell.formula||v?.error||v?.sharedFormula){skipped++;return}
    const text=v instanceof Date?v.toISOString().slice(0,10):
    typeof v==='number'&&/^0{2,}$/.test(cell.numFmt)?String(v).padStart(Math.min(cell.numFmt.length,50),'0'):cell.text.trim()
    if(text.length>4000)throw Error('单元格超过 4000 字，请精简表格')
    total+=text.length
    if(total>2000000)throw Error('数据量过大，请拆分工作簿')
    if(text)values[j-1]=text
   })
   if(values.length)cells.push({i,values})
  })
  if(cells.length>1)sheets.push({name:ws.name,cells,skipped})
 }
 if(!sheets.length)throw Error('没有可读名单，请检查工作表是否可见、有表头，且不超过 2500 行、100 列')
 return {sheets,hash:crypto.createHash('sha256').update(data).digest('hex')}
}
read(workerData).then(data=>parentPort.postMessage({data}),e=>parentPort.postMessage({error:/^[\u4e00-\u9fff]/.test(e.message)?e.message:'无法打开 Excel，请另存为未加密的 .xlsx 文件'}))
