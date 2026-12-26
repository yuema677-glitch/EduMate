const test=require('node:test'), assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),os=require('os'),Excel=require('exceljs')
const sync=require('../desktop/sync.cjs'),wx=require('../desktop/assist.cjs'),{open}=require('../desktop/db.cjs'),{review}=require('../desktop/review.cjs')
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'edumate-xlsx-'))
test('Excel local link, header detection, protected fields, stale preview and three-way conflicts',async()=>{
 const dbfile=path.join(dir,'formal.db'),b=open(dbfile),file=path.join(dir,'school.xlsx')
 const book=new Excel.Workbook(),sheet=book.addWorksheet('学生')
 sheet.addRows([['春季班'],['学员编号','学生姓名','所在年级','剩余课次','备注','联系电话','企业微信'],['A1','周同学','初一',8,'','13900000000','家长甲'],['A2','陈同学','初二',6,'备注',{formula:'3+1'}]])
 await book.xlsx.writeFile(file)
 const w={webContents:{}},dialog={showOpenDialogSync:()=>[file]},service=sync.makeSync(dbfile)
 const call=(op,v)=>service.handle(b,w,{op,...v},dialog,()=>true)
 async function load(choose=false){
  const data=await call('syncOpen',{choose}),s=data.sheets[0]
  assert.equal(s.head,2);assert.equal(s.skipped,1)
  assert.deepEqual(s.mapping,['学号','姓名','年级','剩余课时','备注','电话','企微备注'])
  const r=await call('syncPlan',{token:data.token,index:0,head:s.head,mapping:s.mapping})
  return {...r,token:data.token}
 }
 const first=await load(true)
 assert.equal(first.rows[0].type,'新增')
 await call('syncApply',{...first,ids:[3,4],remember:true,hours:true})
 let s=b.rows('students').find(a=>a.姓名==='周同学')
 assert.equal(b.balance(s.id),8);assert.equal(s.企微备注,'家长甲')
 assert.equal(service.state().status,'已连接')
 b.save('students',{...s,年级:'初三',备注:'本地记录'})
 b.ledger({sid:s.id,类型:'调整',变动:-1,原因:'人工调整'})
 assert.equal((await load()).rows[0].type,'相同')
 const previous=await load()
 sheet.getCell('C3').value='初二'
 await book.xlsx.writeFile(file)
 assert.equal(service.state().status,'有更新')
 await assert.rejects(call('syncApply',{...previous,ids:[3]}),/表格已变化/)
 assert.equal((await load()).rows[0].type,'冲突')
 sheet.getCell('C3').value='初三';sheet.getCell('F3').value='13800000000'
 await book.xlsx.writeFile(file)
 const p=await load()
 assert.deepEqual(p.rows[0].changes.map(a=>a.field),['电话'])
 await call('syncApply',{...p,ids:[3],remember:true,hours:true})
 assert.equal(b.get('students',s.id).备注,'本地记录')
 assert.equal(b.balance(s.id),7)
 assert.equal((await load()).rows[0].type,'相同')
 await call('syncForget');assert.equal(service.state(),null)
 b.db.close()
})
test('reject ambiguous names, invalid dates, duplicate student IDs and unsafe balances',()=>{
 const b=open(':memory:');b.save('students',{姓名:'李明',学号:'101'})
 const sheet={cells:[['姓名','学号','报名日期','剩余课时'],['李明'],['其他','101'],['A','2'],['B','2'],['C','3','2026-02-30'],['D','4','','-3']].map((values,i)=>({i,values}))}
 assert(sync.plan(b,sheet,0,sheet.cells[0].values).every(p=>p.type==='冲突'))
 assert.throws(()=>sync.plan(b,sheet,0,['姓名','姓名']));b.db.close()
})
test('two channels with same text, one student, review and manual sent receipt',()=>{
 const b=open(':memory:'),sid=b.save('students',{姓名:'甲同学',学号:'S1',企微备注:'同一备注'}),other=b.save('students',{姓名:'乙同学',微信备注:'同一备注'})
 assert.equal(wx.matches(b.state(),'同一备注','企业微信')[0].id,sid)
 assert.equal(wx.matches(b.state(),'同一备注','个人微信')[0].id,other)
 for(const channel of ['个人微信','企业微信']){
 const job=wx.prepare(b,{},{sid,channel,local:true,list:[{日期:'2026-08-01',内容:'我明天联系老师',发送人:'我'}]})
 Object.assign(job,{local:true,name:'甲同学',number:'S1',result:wx.suggestions(job,null)})
 wx.save(b,job,{sid,draft:'好',selected:job.result.items.map((x,index)=>({...x,index}))})
 }
 assert.equal(b.rows('communication_records').length,2)
 const list=b.rows('tasks').map(a=>({t:'tasks',content:a.内容,id:a.id,sid,updated:a.updated}))
 assert.throws(()=>review(b,{op:'reviewItems',list:[list[0],{...list[1],sid:other}]}))
 assert(b.rows('tasks').every(a=>a.任务状态==='待确认'))
 review(b,{op:'reviewItems',list});assert(b.rows('tasks').every(a=>a.任务状态==='待办'&&a.跟进类别==='承诺'))
 const id=b.rows('ai_messages')[0].id
 review(b,{action:'sent',id,sid,text:'真正发送的消息'})
 assert.throws(()=>review(b,{action:'sent',id,sid,text:'重复登记'}))
 assert.equal(b.rows('communication_records',sid)[0].渠道,'企业微信')
 assert.equal(b.rows('communication_records',other).length,0);b.db.close()
})
