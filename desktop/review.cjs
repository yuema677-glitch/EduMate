const {now,fail}=require('./db.cjs')

function review(b,a){
 return b.tx(()=>{
 if(a.op==='reviewItems'){
  if(!Array.isArray(a.list)||!a.list.length||a.list.length>300)fail('请检查选择的条目')
  for(const choice of a.list){
   const t=choice.t
   if(!['student_memories','tasks'].includes(t))fail('不支持的记录')
   const r=b.get(t,choice.id)
   if(!r||r.sid!==choice.sid||r.内容!==choice.content||r.updated!==choice.updated||(t==='tasks'?r.任务状态:r.确认)!=='待确认')fail('记录已变化，请刷新后核对')
   b.save(t,{...r,...t==='tasks'?{任务状态:'待办'}:{确认:'已确认'}})
  }
  return a.list.length
 }
 const r=b.get('ai_messages',a.id)
 if(!r||r.sid!==a.sid||r.类型!=='微信草稿'||!['草稿',undefined].includes(r.发送状态))fail('草稿不存在或已处理')
 if(a.action==='archive'){
  b.put('ai_messages',{...r,发送状态:'已搁置',问题:'【已搁置】'+(r.渠道||'个人微信')})
  b.log('搁置草稿','ai_messages',r.id);return
 }
 if(a.action!=='sent'||typeof a.text!=='string'||!a.text.trim()||a.text.length>3000)fail('请填写实际发出的文字')
 const stamp=now().replace('T',' '),channel=r.渠道||'个人微信',text=a.text.trim()
 const ref=b.save('communication_records',{sid:r.sid,渠道:channel,日期:stamp,发送人:'我',原文:text,内容:text,记录方式:'手动登记 · 时间为登记时间'})
 b.put('ai_messages',{...r,发送状态:'已登记',问题:'【已手动登记 · '+channel+'】原草稿',发送引用:ref})
 b.log('登记已发','ai_messages',r.id)
 return ref
 })
}
module.exports={review}
