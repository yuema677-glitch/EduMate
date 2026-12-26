import React,{useState,useEffect} from 'react'
import {FileSpreadsheet,RefreshCw,CheckCircle2} from 'lucide-react'
import {Button as B} from './ui'
export function SheetSync({d,call,reload,close,toast}:any){
 const [book,open]=useState<any>(),[index,select]=useState(0),[head,setHead]=useState(1),[map,remap]=useState<string[]>([]),[plan,preview]=useState<any>(),[ids,mark]=useState<number[]>([]),[hours,allow]=useState(false),[remember,keep]=useState(false),[busy,setBusy]=useState(false),[error,warn]=useState('')
 const sheet=book?.sheets[index],cols=sheet?.possible.find(c=>c.i===head)?.values||[],link=d.sheet
 useEffect(()=>()=>{call('syncClose')},[])
 async function run(fn){if(busy)return;setBusy(true);warn('');try{await fn()}catch(e){warn(e.message)}finally{setBusy(false)}}
 function change(b,i){
  const s=b.sheets[i]
  select(i);setHead(s.head);remap(s.mapping);preview(null);allow(false)
 }
 function read(choose){run(async()=>{
 const r=await call('syncOpen',{choose});if(!r)return
 open(r);change(r,r.index);keep(!choose)
 })}
 function check(){run(async()=>{
  const p=await call('syncPlan',{token:book.token,index,head,mapping:map})
  preview(p);mark(p.rows.filter(a=>a.type==='新增').map(a=>a.i));allow(false)
 })}
 function apply(){run(async()=>{
 if(!confirm('确认应用 '+ids.length+' 行？'+(hours?'将按差额调整勾选行的剩余课时。':'不修改课时。')+(remember?'将记住此工作簿并检查文件变化。':'')))return
 const r=await call('syncApply',{token:book.token,id:plan.id,ids,hours,remember})
 close();await reload();toast(r.warning||('已写入 '+r.students+' 份档案，新增 '+r.hours+' 笔课时调整'))
 })}
 const choices=plan?.rows.filter(a=>['新增','更新'].includes(a.type))||[]
 return <div className="stack sync"><div className="hint"><b>只读 Excel · 人工确认后更新档案</b><p>按学号核对姓名，不按同名覆盖。空白、公式和未映射列会跳过。缺行不删除学生。</p></div>
 {link&&<div className="stack"><b>{link.name} · {link.sheet}　{link.status}</b><small>上次核对 {link.time?.replace('T',' ')}</small><div className="line"><B disabled={busy} onClick={()=>read(false)}><RefreshCw/>重新检查</B><B disabled={busy} onClick={()=>run(async()=>{if(confirm('解除本机文件连接？保留原文件和学生档案。')){await call('syncForget');close();await reload()}})}>解除连接</B></div></div>}
 <B variant="default" disabled={busy} onClick={()=>read(true)}><FileSpreadsheet/>选择 Excel 名单</B>
 {busy&&<p>正在处理，请稍候…</p>}{error&&<div role="alert" className="red">{error}</div>}
 {book&&<fieldset className="stack" disabled={busy}>
 <b>{book.name}</b>
 <div className="line"><label>工作表<select value={index} onChange={e=>change(book,Number(e.target.value))}>{book.sheets.map((s,i)=><option value={i} key={i}>{s.name}</option>)}</select></label><label>表头行<select value={head} onChange={e=>{const h=Number(e.target.value);setHead(h);preview(null);remap(h===sheet.head?sheet.mapping:Array(sheet.possible.find(c=>c.i===h).values.length).fill(''))}}>{sheet.possible.map(c=><option key={c.i} value={c.i}>第 {c.i} 行 · {c.values.filter(Boolean).slice(0,3).join(' / ').slice(0,30)}</option>)}</select></label></div>
 {!!sheet.skipped&&<p className="red">已跳过 {sheet.skipped} 个公式或错误单元格。需要同步时请另存为纯值。</p>}
 {!plan?<><div className="form scroll">{cols.map((k,i)=><label key={i}>{i+1}. {k||'未命名列'}<select value={map[i]||''} onChange={e=>remap(map.map((v,j)=>j===i?e.target.value:v))}><option value="">忽略</option>{book.fields.map(f=><option key={f}>{f}</option>)}</select></label>)}</div><B variant="default" onClick={check}>预览差异</B></>:<>
 <div className="line">{['新增','更新','冲突','相同'].map(type=><span key={type} className={'pill '+(type==='冲突'?'red':'')}>{type} {plan.rows.filter(r=>r.type===type).length}</span>)}</div>
 <div className="line"><B onClick={()=>mark(choices.map(a=>a.i))}>全选可写行</B><B onClick={()=>mark([])}>取消全选</B><B onClick={()=>preview(null)}>修改映射</B></div>
 <div className="scroll">{plan.rows.filter(a=>a.type!=='相同').map(a=><article key={a.i}><label><input type="checkbox" checked={ids.includes(a.i)} disabled={!!a.reason} onChange={e=>mark(e.target.checked?[...ids,a.i]:ids.filter(v=>v!==a.i))}/> 第 {a.i} 行 · {a.name} {a.code}　{a.type}</label>
 {a.reason?<p className="red">{a.reason}</p>:a.changes.map(c=><p key={c.field}>{c.field}　{c.before||'空'} → {c.value}{c.field==='剩余课时'&&!hours?'（不写入）':''}</p>)}</article>)}
 {!plan.rows.some(a=>a.type!=='相同')&&<p>无新变化，未改动任何档案。</p>}</div>
 {map.includes('剩余课时')&&<label><input type="checkbox" checked={hours} onChange={e=>allow(e.target.checked)}/> 我已核对余额，以表格为准生成课时调整流水（不代表购买或退款）</label>}
 <label><input type="checkbox" checked={remember} onChange={e=>keep(e.target.checked)}/> 记住此表格和列映射，运行时检测变化并提醒。只连接一份，替换旧连接。</label>
 <B variant="default" disabled={!ids.length&&!remember} onClick={apply}><CheckCircle2/>{ids.length?'确认应用 '+ids.length+' 行':'只保存连接'}</B></>}
 </fieldset>}
 </div>
}
