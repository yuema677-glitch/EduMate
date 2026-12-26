const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const {Worker}=require('node:worker_threads')
const {fail,now}=require('./db.cjs')
const day=require('dayjs')
const aliases={姓名:'学生姓名 学员姓名 学生 学员 名字 姓名',学号:'学员编号 学生编号 学员ID 学生ID 编号 学号 学籍号',微信备注:'微信名 微信昵称 个人微信 微信备注名',企微备注:'企业微信 企业微信备注 企微昵称 企微',电话:'手机号 手机 学生电话 联系电话 学员电话 联系方式',年级:'所在年级 年级名称',学校:'就读学校 所在学校',班级:'所在班级',科目:'课程 报名科目 学科',任课老师:'老师 教师 授课老师 任课教师',当前成绩:'成绩 分数 最新成绩',目标成绩:'目标分数',报名日期:'入学日期 报名时间',有效期:'课程有效期 到期日',剩余课时:'剩余节数 可用课时 余额课时 剩余课次 课时余额 剩余课时数',在读状态:'学员状态 学习状态',备注:'学生备注',薄弱点:'知识薄弱点'}
const fields=[...Object.keys(aliases),...'昵称 性别 标签 作业 课堂表现 老师评价 阶段目标 班型 固定上课时间 学习习惯 结课日期 自定义字段'.split(' ')]
const norm=v=>String(v??'').normalize('NFKC').trim().toLowerCase()
const header=v=>norm(v).replace(/[\s*：:]/g,'').replace(/\((节|小时|课时|必填|选填)\)$/,'')
const guess=v=>fields.find(k=>[k,...(aliases[k]||'').split(' ')].filter(Boolean).some(s=>header(s)===header(v)))||''
function detect(sheet){
 return sheet.cells.slice(0,15).map(({i,values})=>{
 const columns=Array.from(values,(name,j)=>({j,name:name||'第 '+(j+1)+' 列',field:guess(name)}))
 return {row:i,score:columns.reduce((n,c)=>n+(c.field==='姓名'?10:c.field?1:0),0),columns}
 }).sort((a,b)=>b.score-a.score)[0]
}
function linkInfo(file){
 const stat=fs.lstatSync(file)
 if(stat.isSymbolicLink()||!stat.isFile()||path.extname(file).toLowerCase()!=='.xlsx'||stat.size>12*1024*1024)fail('请选择本机普通 .xlsx 文件，最大 12 MB')
 return stat.size+':'+stat.mtimeMs
}
const fingerprint=value=>crypto.createHash('sha256').update(String(value)).digest('hex')
function plan(b,sheet,head,map,baseValues={}){
 if(!Array.isArray(map)||map.length>100||!map.every(x=>x===''||fields.includes(x))||!map.includes('姓名'))fail('请选择唯一的姓名列')
 const used=map.filter(Boolean)
 if(new Set(used).size!==used.length)fail('同一字段只能映射一列')
 if(!sheet.cells.some(c=>c.i===head))fail('表头位置无效')
 const people=b.rows('students')
 const data=sheet.cells.filter(c=>c.i>head).map(({i,values})=>{
 const v={}
 map.forEach((k,j)=>{if(k&&values[j])v[k]=values[j]})
 return {i,v}
 }).filter(r=>Object.keys(r.v).length)
 const counts=new Map()
 for(const {v} of data)for(const k of ['学号','姓名'])if(v[k]){
 const id=k+norm(v[k]);counts.set(id,(counts.get(id)||0)+1)}
 return data.map(({i,v})=>{
  const base={i,name:v.姓名||'未填姓名',code:v.学号||'',changes:[]}
  const conflict=reason=>({...base,type:'冲突',reason})
  if(!v.姓名)return conflict('缺少姓名')
  if(v.学号&&counts.get('学号'+norm(v.学号))>1)return conflict('表内重复学号')
  const same=people.filter(s=>norm(s.姓名)===norm(v.姓名))
  const hits=v.学号?people.filter(s=>norm(s.学号)===norm(v.学号)):[]
  if(hits.length>1)return conflict('库内学号不唯一')
  const old=hits[0]
  if(old&&norm(old.姓名)!==norm(v.姓名))return conflict('学号与档案姓名不一致')
  if(!old&&same.length)return conflict('已存在同名档案，请核对并填写原学号')
  if(!v.学号&&counts.get('姓名'+norm(v.姓名))>1)return conflict('同名需填写不同学号')
  if(old?.在读状态==='归档')return conflict('已归档，请先人工核实')
  if(v.在读状态&&!['在读','暂停','结课'].includes(v.在读状态))return conflict('在读状态应为在读、暂停或结课')
  for(const k of ['报名日期','有效期','结课日期'])if(v[k]){
    const text=v[k].replaceAll('/','-').replace(/[年月]/g,'-').replace('日','')
    const parts=text.split('-').map(Number)
    if(!/^\d{4}-\d{1,2}-\d{1,2}$/.test(text)||day(text).date()!==parts[2]||day(text).month()+1!==parts[1])return conflict(k+'格式错误')
    v[k]=day(text).format('YYYY-MM-DD')
  }
  if(v.剩余课时&&(!/^\d+(\.\d{1,2})?$/.test(v.剩余课时)||+v.剩余课时>1e6))return conflict('课时应为非负数字，最多两位小数')
  let changes=[]
  for(let [k,value] of Object.entries(v)){
    if(old&&['姓名','学号'].includes(k))continue
    if(k==='剩余课时')value=String(Number(value))
    const before=k==='剩余课时'?String(old?b.balance(old.id):0):String(old?.[k]??'')
    const previous=old&&baseValues[old.id]?.[k]
    if(previous===fingerprint(value))continue
    if(previous&&before!==value&&fingerprint(before)!==previous)return conflict(k+' 在两边均有修改，请核对')
    if(before!==value)changes.push({field:k,before,value})
  }
  return {...base,sid:old?.id,type:old?changes.length?'更新':'相同':'新增',changes}
 })
}
function apply(b,preview,ids,allowHours){
 if(!Array.isArray(ids)||!ids.length||!ids.every(i=>Number.isInteger(i)&&preview.some(p=>p.i===i&&['新增','更新'].includes(p.type))))fail('请核对选中行')
 let students=0,hours=0
 for(const p of preview.filter(p=>ids.includes(p.i))){
  const old=p.sid?b.get('students',p.sid):null
  let changed=false,x={...old}
  let delta=0
  for(const {field,value,before} of p.changes){
   if(field==='剩余课时'){if(allowHours===true)delta=Number((+value - +before).toFixed(2));continue}
   x[field]=value;changed=true
  }
  let sid=p.sid
  if(changed){sid=b.save('students',x);students++}
  if(delta){b.ledger({sid,类型:'调整',变动:delta,原因:'Excel 余额核对 · 第 '+p.i+' 行'});b.log('余额核对','lesson_transactions',sid);hours++}
 }
 return {students,hours}
}
function read(file){
 linkInfo(file)
 return new Promise((resolve,reject)=>{
 const worker=new Worker(path.join(__dirname,'sheet-reader.cjs'),{workerData:file,resourceLimits:{maxOldGenerationSizeMb:192}})
 const failRead=()=>reject(Error('工作簿过大或读取失败，请精简后重试'))
 const timer=setTimeout(()=>{worker.terminate();failRead()},30000)
 worker.once('message',({data,error})=>error?reject(Error(error)):resolve(data))
 worker.once('error',failRead)
 worker.once('exit',code=>{clearTimeout(timer);if(code)failRead()})
 })
}
function makeSync(dbFile){
 const config=dbFile+'.sheet.json'
 const pending=new Map()
 let link
 try{const data=JSON.parse(fs.readFileSync(config,'utf8'));if(typeof data.file==='string')link=data}catch{}
 function state(){
  if(!link)return null
  let status='已连接'
  try{if(linkInfo(link.file)!==link.stamp)status='有更新'}catch{status='文件不可用'}
  return {name:path.basename(link.file),time:link.time,status,sheet:link.sheet}
 }
 async function handle(b,w,a,dialog,active){
  const owner=w.webContents
  if(a.op==='syncClose'){pending.delete(owner);return}
  if(a.op==='syncForget'){pending.clear();fs.rmSync(config,{force:true});link=null;return}
  if(a.op==='syncOpen'){
   let file=a.choose===true?dialog.showOpenDialogSync(w,{title:'选择授权读取的学生表格',properties:['openFile'],filters:[{name:'Excel 工作簿',extensions:['xlsx']}]})?.[0]:link?.file
   if(!file)return null
   const token=crypto.randomUUID(),stamp=linkInfo(file)
   pending.set(owner,{token})
   const book=await read(file)
   if(!active()||pending.get(owner)?.token!==token||stamp!==linkInfo(file))fail('表格或工作区已变化，请重试')
   const sheets=book.sheets.map(s=>{
    const h=detect(s)
    const possible=s.cells.slice(0,15).map(r=>({i:r.i,values:Array.from(r.values,v=>v?.slice(0,100)||'')}))
    const saved=file===link?.file&&link.sheet===s.name&&link.head===h.row&&link.header===JSON.stringify(h.columns.map(c=>c.name))
    return {name:s.name,skipped:s.skipped,head:h.row,possible,mapping:saved?link.mapping:h.columns.map(c=>c.field),score:h.score}
   })
   const index=Math.max(0,sheets.findIndex(s=>file===link?.file?s.name===link.sheet:s.score===Math.max(...sheets.map(s=>s.score))))
   pending.set(owner,{token,file,stamp,book})
   return {token,name:path.basename(file),sheets,index,fields}
  }
  const session=pending.get(owner)
  if(!session?.book||session.token!==a.token)fail('请重新打开表格')
  const {file,book,stamp}=session
  if(a.op==='syncPlan'){
    const sheet=book.sheets[a.index]
    if(!sheet||!Number.isInteger(a.index))fail('工作表无效')
    const base=file===link?.file&&sheet.name===link.sheet?link.base||{}:{}
    const rows=plan(b,sheet,a.head,a.mapping,base)
    session.plan={sheet,rows,head:a.head,mapping:a.mapping,id:crypto.randomUUID(),base}
    return {rows,id:session.plan.id}
  }
  const job=session.plan
  if(!job||a.id!==job.id||a.op!=='syncApply')fail('请重新预览')
  if(linkInfo(file)!==stamp||crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')!==book.hash)fail('表格已变化，请重新预览')
  const {sheet,rows,head,mapping}=job
  const result=b.tx(()=>{
   if(JSON.stringify(plan(b,sheet,head,mapping,job.base))!==JSON.stringify(rows))fail('档案或课时已变化，请重新预览')
   return a.ids?.length?apply(b,rows,a.ids,a.hours):{students:0,hours:0}
  })
  pending.delete(owner)
  if(a.remember===true){
   const header=JSON.stringify(Array.from(sheet.cells.find(c=>c.i===head).values,(v,j)=>v||'第 '+(j+1)+' 列'))
   const base={...job.base}
   for(const p of rows){
    if(p.type==='冲突'||(p.type!=='相同'&&!a.ids.includes(p.i)))continue
    const student=p.sid?b.get('students',p.sid):b.rows('students').find(s=>p.code?norm(s.学号)===norm(p.code):norm(s.姓名)===norm(p.name))
    if(!student)continue
    const cells=sheet.cells.find(c=>c.i===p.i).values
    const fields=base[student.id]||={}
    mapping.forEach((k,j)=>{
      if(!k||!cells[j])return
      const actual=k==='剩余课时'?String(b.balance(student.id)):student[k]
      const value=k==='剩余课时'?String(+cells[j]):cells[j]
      if(actual===value||p.changes.some(c=>c.field===k&&c.value===actual)) fields[k]=fingerprint(actual)
    })
   }
   const meta={file,sheet:sheet.name,head,mapping,header,stamp,time:now(),base}
   try{fs.writeFileSync(config,JSON.stringify(meta),{mode:0o600});link=meta}catch{result.warning='数据已提交，但连接未保存'}
  }
  return result
 }
 return {handle,state,clear:()=>pending.clear(),drop:s=>pending.delete(s)}
}
module.exports={guess,plan,apply,read,detect,makeSync}

