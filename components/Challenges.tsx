'use client';
import {useState} from 'react';
import {dayKey,emptyLearning,priority,shuffled,matches,type Phrase,type Learning} from '../lib/engine';
export default function Challenges({read,save,phrases,onXP}:{read:(s:string)=>any,save:(s:string,v:any)=>void,phrases:Phrase[],onXP:(key:string,n:number)=>void}){
 const now=new Date(),monday=new Date(now);monday.setDate(now.getDate()-(now.getDay()+6)%7);monday.setHours(0,0,0,0);
 const key='weeklyBoss:'+dayKey(monday.getTime()),learning:Learning=read('learning')||emptyLearning();
 const recalled=new Set(learning.history.filter(a=>a.correct&&a.independent&&!a.hints&&dayKey(a.at)===dayKey(now.getTime())).map(a=>a.phraseId)).size;
 const days=new Set(learning.history.filter(a=>a.at>=monday.getTime()&&a.advanced).map(a=>dayKey(a.at))).size;
 const [group,setGroup]=useState<Phrase[]>([]),[index,setIndex]=useState(0),[answer,setAnswer]=useState(''),[correct,setCorrect]=useState(0),[checked,setChecked]=useState(false);
 const last=read(key);const p=group[index];
 return <section className="card stack"><span className="eyebrow">Challenges</span><h3>Before your next shift</h3><div className="grid"><div>Recall three phrases today<progress value={Math.min(3,recalled)} max={3}/><small>{Math.min(3,recalled)} of 3 independent recalls</small></div><div>Practice on four days this week<progress value={Math.min(4,days)} max={4}/><small>{days} practice days</small></div></div>
 {p?<form className="stack" onSubmit={e=>{e.preventDefault();if(!checked){if(matches(answer,[p.es,...p.alternatives||[]]))setCorrect(correct+1);setChecked(true)}else if(index+1===group.length){save(key,{score:correct,total:group.length});if(correct>=4)onXP(key,35);setGroup([])}else{setIndex(index+1);setAnswer('');setChecked(false)}}}><strong>Weekly boss · {index+1} of {group.length}</strong><p>{p.en}</p><label>Say it in Spanish<input required readOnly={checked} value={answer} onChange={e=>setAnswer(e.target.value)}/></label>{checked&&<p role="status">{matches(answer,[p.es,...p.alternatives||[]])?'Correct!':'Compare your answer'} · {p.es}</p>}<button className="primary">{checked?index+1===group.length?'Finish challenge':'Next expression':'Check recall'}</button></form>:<div>{last&&<p>Last weekly boss score · {last.score}/{last.total}</p>}<button className="secondary" onClick={()=>{setIndex(0);setCorrect(0);setAnswer('');setChecked(false);setGroup(shuffled(priority(phrases,learning).slice(0,25)).slice(0,5))}}>Play weekly boss · 5 phrases</button></div>}</section>
}
