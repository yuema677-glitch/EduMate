import React,{useState} from 'react'
import {Button as B,label} from './ui'
import {CheckCheck,Copy,ArrowUpRight} from 'lucide-react'
export function inbox(d,cutoff){
 const drafts=d.ai_messages.filter(a=>a.类型==='微信草稿'&&(!a.发送状态||a.发送状态==='草稿'))
 const pending=[...d.student_memories.filter(a=>a.确认==='待确认').map(a=>({...a,t:'student_memories'})),...d.tasks.filter(a=>a.任务状态==='待确认').map(a=>({...a,t:'tasks'}))]
 const promises=d.tasks.filter(a=>a.任务状态==='待办'&&(a.跟进类别==='承诺'||a.内容.startsWith('落实承诺')||d.communication_records.some(c=>c.sid===a.sid&&c.id===a.引用&&['我','学管师'].includes(c.发送人))))
 const last=new Map<string,string>()
 for(const a of d.communication_records){
  const k=a.日期?.slice(0,10)
  if(k&&k>(last.get(a.sid)||''))last.set(a.sid,k)
 }
 const detached=d.students.filter(a=>a.在读状态==='在读').flatMap(a=>{
 const dt=last.get(a.id)||a.报名日期||a.创建?.slice(0,10)
 return dt&&dt<=cutoff?[{...a,last:last.get(a.id)||'无带日期的记录'}]:[]
 })
 return {drafts,pending,promises,detached}
}
function DraftCard({draft:a,run,copy,student,profile,d}:any){
 const [text,edit]=useState(a.内容)
 const last=d.communication_records.find(v=>v.sid===a.sid&&v.id===a.引用?.at(-1))
 return <article>
 <div className="head"><button className="link" onClick={()=>profile(a.sid,3)}>{label(student)}</button><small>{a.渠道||'个人微信'} · {a.updated.slice(0,10)} · {a.问题}</small></div>
 {last&&<p>关联原文 · {last.发送人}　{last.内容}</p>}
 <textarea value={text} maxLength={3000} onChange={e=>edit(e.target.value)}/>
 <div className="line"><B onClick={()=>copy(text)} disabled={!text.trim()}><Copy/>复制</B>
 <B disabled={!text.trim()} onClick={()=>confirm('确认你已在微信中手动发给 '+label(student)+'？将上方实际文字登记到沟通记录，不会发消息。')&&run('reviewDraft',{id:a.id,sid:a.sid,action:'sent',text})}>登记已手动发送</B>
 <B onClick={()=>confirm('将此草稿移出待处理列表？历史仍保留。')&&run('reviewDraft',{id:a.id,sid:a.sid,action:'archive'})}>搁置</B></div>
 </article>
}
export function Review({d,cutoff,initial,Records,Tabs,profile,mutate,copy,toast,today,ask}:any){
 const [index,tab]=useState(initial),[selected,mark]=useState<string[]>([]),[query,search]=useState(''),[busy,wait]=useState(false)
 const {drafts,pending,promises,detached}=inbox(d,cutoff)
 const student=id=>d.students.find(a=>a.id===id)
 const match=a=>[label(student(a.sid||a.id)),a.渠道,a.内容,a.分类].join(' ').includes(query.trim())
 const list=[drafts,pending,promises,detached][index].filter(match)
 const chosen=pending.filter(a=>selected.includes(a.id)&&match(a))
 async function run(op,v){
  wait(true)
  try{await mutate(op,v);mark([]);toast('已更新工作台')}finally{wait(false)}
 }
 return <div className="stack">
 <Tabs value={index} change={i=>{tab(i);search('');mark([])}} items={['回复草稿 '+drafts.length,'待确认 '+pending.length,'未完成承诺 '+promises.length,'联系提醒 '+detached.length]}/>
 <input value={query} onChange={e=>{search(e.target.value);mark([])}} placeholder="按姓名、学号、渠道或内容筛选"/>
 {index===0&&<small>仅显示已保存的微信助手草稿。编辑后请自行复制发送，再登记实际文字。离开页面不会保存临时改稿。</small>}
 {index===1&&!!list.length&&<div className="line"><B onClick={()=>mark(list.map(r=>r.id))}>选中本页</B><B onClick={()=>mark([])}>取消选择</B><B variant="default" disabled={busy||!chosen.length} onClick={()=>confirm('确认采纳这 '+chosen.length+' 条建议？任务会加入待办，AI 推测仍会保留其性质。')&&run('reviewItems',{list:chosen.map(a=>({id:a.id,t:a.t,sid:a.sid,content:a.内容,updated:a.updated}))})}><CheckCheck/>确认选中 {chosen.length} 条</B></div>}
 {index===2&&<small>仅列出已确认且关联我方消息或标为承诺的未完成任务。按承诺内容核对后再标记完成。</small>}
 {index===3&&<small>按带日期的沟通记录判断。14 天未记录联系，或报名已满 14 天仍没有记录，仅供人工核查。</small>}
 <fieldset disabled={busy}>
 {!list.length&&<div className="empty">当前没有匹配的事项</div>}
 {index===0&&list.map(a=><DraftCard key={a.id} {...{draft:a,student:student(a.sid),run,copy,profile,d}} />)}
 {index===1&&list.map(a=>{
 const ref=d.communication_records.find(c=>c.id===a.引用&&c.sid===a.sid)
 return <article key={a.id}><label><input type="checkbox" checked={selected.includes(a.id)} onChange={e=>mark(e.target.checked?[...selected,a.id]:selected.filter(i=>i!==a.id))}/> {label(student(a.sid))}　{a.分类||'待办'} · {a.性质||a.截止日期||'日期待补充'}</label>
 <div className="wrap">{a.内容}</div>{ref&&<p>{ref.渠道} · {ref.发送人}　{ref.内容}</p>}
 <B variant="ghost" onClick={()=>profile(a.sid,a.t==='tasks'?8:2)}>去档案核对 <ArrowUpRight/></B></article>})}
 {index===2&&!!list.length&&<Records t="tasks" list={list}/>}
 {index===3&&list.map(a=><div key={a.id} className="row"><button className="link grow left" onClick={()=>profile(a.id,3)}>{label(a)}<small>最近沟通　{a.last}</small></button><B onClick={()=>ask(a.id)}>起草回访</B></div>)}
 </fieldset>
 </div>
}
