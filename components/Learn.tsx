"use client"
import { useEffect, useRef, useState } from "react"
import { levels, patterns, programTasks, scenarios, type Pair } from "../data/lessons"

type Props = {
  mode:string
  ai?:(kind:string,input:string)=>Promise<any>
  onPractice:(category:string)=>void
  read:(key:string)=>any // The owner store can contain imported or older records.
  save:(key:string,value:any)=>void
  onXP:(key:string,points:number)=>void
}
type Task = {prompt:string; answer:string; alternatives?:string[]; explanation:string}
const keyText=(s:string)=>s.toLocaleLowerCase("es").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9ñ\s]/g," ").replace(/\s+/g," ").trim()
const matches=(s:string,answers:string[])=>answers.some(answer=>keyText(answer)===keyText(s))
function say(s:string, speed=1){
 if (!("speechSynthesis" in window)) return false
 window.speechSynthesis.cancel()
 const utterance=new SpeechSynthesisUtterance(s)
 const voices=window.speechSynthesis.getVoices()
 utterance.voice=voices.find(v=>v.lang.toLowerCase()==="es-mx")??voices.find(v=>/^es/i.test(v.lang))??null
 utterance.lang=utterance.voice?.lang??"es-MX";utterance.rate=speed
 window.speechSynthesis.speak(utterance)
 return true
}
function audioPair(p:Pair,why:string):Task {return {prompt:p[0],answer:p[1],explanation:why}}
function makeTask(p:number,i:number):Task{
 const pattern=patterns[p]
 return {...audioPair(pattern.examples[i],pattern.why),alternatives:pattern.alternatives?.[i]}
}
type Run={title:string;tasks:Task[];purpose:"placement"|"pattern"|"program";id:number}
type Result={assigned:number;score:number;missed:Task[]}
type ProgramProgress={day:number;missed:Task[];lastScore?:number}
const programs=["30-Day Restaurant Spanish Intensive","90-Day Conversational Spanish Program"]
const isProgram=(s:string)=>programs.includes(s)
function screenFor(s:string){
 if(s==="Survive the Shift")return "sim"
 if(s==="Placement")return "placement"
 if(s==="Grammar")return "grammar"
 if(s==="Restaurant Spanish"||isProgram(s))return "program"
 return "road"
}
function trainingDay(day:number,restaurant:boolean,missed:Task[]){
 const checkpoint=day%7===0||day===(restaurant?30:90)
 const items:Task[]=[]
 for(let i=0;i<3;i++){
   if(restaurant){
     const index=(day-1+(checkpoint?-i:i)+scenarios.length)%scenarios.length
     const scenario=scenarios[index];const path=scenario.routes[(day+i)%2]
     const line=(day+i)%3?path.line:path.next
     items.push({prompt:line.en,answer:line.es,alternatives:line.accepts,explanation:scenario.setting+" "+path.outcome})
   }else {
     const p=(day-1+(checkpoint?-i:i)+patterns.length)%patterns.length
     items.push(makeTask(p,Math.floor((day-1)/patterns.length+i)%3))
   }
 }
 return [...missed.slice(0,2),...items].filter((x,i,a)=>a.findIndex(y=>y.answer===x.answer)===i)
}
function SpeakButton({line,slow=false}:{line:string;slow?:boolean}){
 const [unavailable,setUnavailable]=useState(false)
 return <><button type="button" className="secondary" onClick={()=>setUnavailable(!say(line,slow?.78:1))}>{slow?"Listen slowly":"Listen in Spanish"}</button>{unavailable&&<span role="status">Audio playback is unavailable in this browser.</span>}</>
}

function Drill({run,finish,back}:{run:Run;finish:(r:Result)=>void;back:()=>void}){
 const [i,setI]=useState(0),[value,setValue]=useState(""),[graded,setGraded]=useState<boolean|null>(null),[peek,setPeek]=useState(false)
 const [score,setScore]=useState(0),[missed,setMissed]=useState<Task[]>([])
 const t=run.tasks[i]
 function grade(reveal:boolean){
   if(graded!==null)return
   const ok=!peek&&!reveal&&matches(value,[t.answer,...(t.alternatives??[])])
   setGraded(ok)
   if(ok)setScore(n=>n+1);else setMissed(entries=>[...entries,t])
 }
 function next(){
   if(i+1===run.tasks.length){finish({score,assigned:run.tasks.length,missed});return}
   setI(i+1);setValue("");setGraded(null);setPeek(false)
 }
 return <section className="card stack"><div className="eyebrow">{run.title} · {i+1} / {run.tasks.length}</div><h2>{t.prompt}</h2><form onSubmit={e=>{e.preventDefault();if(graded!==null)next();else if(value.trim())grade(false)}} className="stack">
 <label>Say it in Spanish<input value={value} onChange={e=>setValue(e.target.value)} readOnly={graded!==null} lang="es" autoComplete="off" placeholder="Type your answer" /></label>
 {graded===null?<><button type="submit" className="primary" disabled={!value.trim()}>Check answer</button><button type="button" className="secondary" onClick={()=>grade(true)}>Show model answer</button>
 {!peek&&<button type="button" className="secondary" onClick={()=>setPeek(true)}>Show first word</button>}{peek&&<span>Starts with <strong lang="es">{t.answer.split(" ")[0]}</strong>. This one will return for review.</span>}</>:
 <div aria-live="polite" className="stack"><strong>{graded?"Independent recall":"Review this expression"}</strong><h3 lang="es">{t.answer}</h3><span>{t.explanation}</span><small>Other natural phrasings are possible.</small><SpeakButton line={t.answer}/><button type="submit" className="primary">{i+1===run.tasks.length?"View results":"Continue"}</button></div>}</form>
 <button type="button" className="secondary" onClick={back}>Leave lesson</button></section>
}

type RecognitionLike={lang:string;continuous:boolean;interimResults:boolean;start:()=>void;abort:()=>void;onresult:((e:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void)|null;onerror:(()=>void)|null;onend:(()=>void)|null}
function Dictate({onText}:{onText:(s:string)=>void}){
 const [active,setActive]=useState(false),[message,setMessage]=useState("")
 const mic=useRef<RecognitionLike|null>(null)
 useEffect(()=>()=>{if(mic.current){mic.current.onend=null;mic.current.onerror=null;mic.current.onresult=null;mic.current.abort()}},[])
 function listen(){
   const w=window as typeof window & {SpeechRecognition?:new()=>RecognitionLike;webkitSpeechRecognition?:new()=>RecognitionLike}
   const SR=w.SpeechRecognition??w.webkitSpeechRecognition
   if(!SR){setMessage("Speech input is unavailable here. Type your reply below.");return}
   if(active){mic.current?.abort();return}
   const s=new SR();mic.current=s;s.lang="es-MX";s.continuous=false;s.interimResults=false
   s.onresult=e=>onText(e.results[0][0].transcript)
   s.onerror=()=>setMessage("Speech input stopped. You can type or try again.")
   s.onend=()=>setActive(false)
   try{s.start();setMessage("");setActive(true)}catch{setMessage("Microphone unavailable. Type your reply below.")}
 }
 return <><button type="button" onClick={listen} className="secondary">{active?"Stop listening":"Speak reply"}</button>{message&&<span role="status">{message}</span>}</>
}

type ExtraShift={situation:string;question:string;answers:string[];correct:number;explanation:string}
function ExtraScenario({read,save,onXP,ai}:Pick<Props,"read"|"save"|"onXP"|"ai">){
 const cached=read("shift:extras")
 const entries:ExtraShift[]=Array.isArray(cached)?cached:[]
 const [topic,setTopic]=useState("Dinner rush"),[busy,setBusy]=useState(false),[error,setError]=useState(""),[index,setIndex]=useState<number|null>(null),[choice,setChoice]=useState<number|null>(null)
 const item=index===null?undefined:entries[index]
 const waiting=useRef(false)
 async function generate(){
   if(waiting.current||!ai)return
   waiting.current=true;setBusy(true);setError("")
   try{
     const result:ExtraShift=await ai("scenario","Create one realistic Southern California restaurant exchange about "+topic.trim()+". Give the setup in English and dialogue and response choices in Mexican Spanish.")
     if(typeof result?.situation!=="string"||typeof result.question!=="string"||typeof result.explanation!=="string"||!Array.isArray(result.answers)||result.answers.length<2||result.answers.length>8||result.answers.some(x=>typeof x!=="string")||!Number.isInteger(result.correct)||result.correct<0||result.correct>=result.answers.length)throw new Error("The exchange could not be validated. Try a bundled shift.")
     const existing=entries.findIndex(x=>keyText(x.question)===keyText(result.question))
     if(existing<0)save("shift:extras",[...entries,result])
     setIndex(existing<0?entries.length:existing);setChoice(null)
   }catch(e){setError(e instanceof Error?e.message:"AI is unavailable. Bundled shifts are ready to play.")}
   finally{waiting.current=false;setBusy(false)}
 }
 return <details className="card stack"><summary>Additional shift practice</summary><div className="stack">
 {ai&&<><label>Scenario topic<input maxLength={120} value={topic} onChange={e=>setTopic(e.target.value)}/></label><button disabled={!topic.trim()||busy} className="primary" onClick={generate}>{busy?"Creating exchange…":"Generate an exchange"}</button><small>New exchanges use an AI request. Saved exchanges can be replayed offline.</small></>}
 {error&&<p role="status">{error}</p>}
 {entries.length>0&&<label>Saved exchanges<select value={index??""} onChange={e=>{setIndex(e.target.value===""?null:Number(e.target.value));setChoice(null)}}><option value="">Choose an exchange</option>{entries.map((entry,i)=><option key={i} value={i}>{entry.situation}</option>)}</select></label>}
 {item&&<div className="stack"><p>{item.situation}</p><strong lang="es">{item.question}</strong><SpeakButton line={item.question}/>{item.answers.map((answer,i)=><button key={i} className="secondary" disabled={choice!==null} onClick={()=>{setChoice(i);if(i===item.correct)onXP("extra-shift-"+keyText(item.question),6)}}>{answer}</button>)}{choice!==null&&<div role="status"><strong>{choice===item.correct?"Correct response":"Review the response"}</strong><p lang="es">{item.answers[item.correct]}</p><p>{item.explanation}</p></div>}</div>}
 {!ai&&entries.length===0&&<p>Additional exchanges require the online AI tutor. All bundled shifts are available above.</p>}</div></details>
}

const stages=["Beginner","Intermediate","Advanced","Expert"]
function Simulator({read,save,onXP,ai}:Pick<Props,"read"|"save"|"onXP"|"ai">){
 const [scenario,setScenario]=useState<number|null>(null),[tier,setTier]=useState(0),[step,setStep]=useState(0),[branch,setBranch]=useState(0)
 const [value,setValue]=useState(""),[feedback,setFeedback]=useState(""),[hint,setHint]=useState(false),[mistakes,setMistakes]=useState(0)
 const [done,setDone]=useState(false),[audioFallback,setAudioFallback]=useState(false)
 const [awaiting,setAwaiting]=useState(false)
 const saved=(read("shift:results")??{}) as Record<string,number>
 const n=scenario??0,s=scenarios[n],path=s.routes[branch],line=step===0?s.line:path.reply
 const choices=step===0?[...s.routes.map(p=>p.line),s.distractor]:[path.next,s.distractor,s.routes[1-branch].line]
 const inputLock=useRef(false)
 function launch(i:number){
   setScenario(i);setDone(false);setStep(0);setValue("");setFeedback("");setMistakes(0);setHint(false);setAwaiting(false);inputLock.current=false;setAudioFallback(false)
   if(tier>0)setAudioFallback(!say(scenarios[i].line,tier===1?.83:1))
 }
 function submit(choice:number){
   if(awaiting||inputLock.current)return
   const valid=step===0?choice===0||choice===1:choice===0
   if(!valid){setMistakes(x=>x+1);setFeedback(step===0?s.feedback:"Listen to the follow-up and answer the specific request. Other wordings may be valid.");return}
   inputLock.current=true
   if(step===0)setBranch(choice)
   setFeedback(step===0?"Your coworker or guest responds next.":path.outcome);setAwaiting(true)
 }
 function advance(){
   if(step===0){setStep(1);setValue("");setFeedback("");setHint(false);setAwaiting(false);inputLock.current=false;if(tier>0)setAudioFallback(!say(path.reply,tier===1?.83:1));return}
   const id=n+"-"+tier
   const score=Math.max(20,100-mistakes*15)
   save("shift:results",{...saved,[id]:Math.max(saved[id]??0,score)})
   onXP("shift-"+id,Math.max(3,12-mistakes*2)+tier*2);setDone(true)
 }
 const hintText=step===0?s.routes.map(x=>x.line.es).join(" / "):path.next.es
 if(scenario===null)return <section className="stack"><div className="card stack"><span className="eyebrow">Restaurant simulation</span><h2>Survive the Shift</h2><p>Listen to the person on shift, choose how to help, and follow through on their reply.</p><label>Difficulty<select value={tier} onChange={e=>setTier(+e.target.value)}>{stages.map((x,i)=><option key={x} value={i}>{x}</option>)}</select></label></div><div className="grid">{scenarios.map((item,i)=><button key={item.title} className="card stack" onClick={()=>launch(i)}><small>{item.role}</small><strong>{item.title}</strong><span>{saved[i+"-"+tier]?`Best ${saved[i+"-"+tier]}/100`:"Start shift →"}</span></button>)}</div><ExtraScenario ai={ai} read={read} save={save} onXP={onXP}/></section>
 if(done)return <section className="card stack"><span className="eyebrow">Shift complete · {stages[tier]}</span><h2>{s.title}</h2><strong>{Math.max(20,100-mistakes*15)} / 100</strong><p>{path.outcome}</p><p>{mistakes?"Replay this exchange slowly, then try responding without the model.":"Try the other approach or move up a difficulty."}</p><button className="primary" onClick={()=>setScenario(null)}>Choose another shift</button></section>
 const order=choices.map((_,i)=>(i+n+step+1)%choices.length)
 return <section className="card stack"><span className="eyebrow">{s.title} · turn {step+1} / 2 · {stages[tier]}</span><h2>{s.role}</h2>{tier<3&&<p>{s.setting}</p>}
 {(tier===0||audioFallback||hint)&&<blockquote lang="es">{line}</blockquote>}<SpeakButton line={line} slow={tier===1}/>
 {!awaiting&&(tier<2?<div className="stack">{order.map(i=><button key={i} className="secondary" lang="es" onClick={()=>submit(i)}>{choices[i].es}</button>)}</div>:
 <form className="stack" onSubmit={e=>{e.preventDefault();submit(choices.findIndex(c=>matches(value,[c.es,...c.accepts])))}}><label>Your Spanish reply<input lang="es" value={value} onChange={e=>setValue(e.target.value)} autoComplete="off"/></label><Dictate onText={setValue}/><button className="primary" disabled={!value.trim()}>Respond</button></form>)}
 {!awaiting&&!hint&&<button className="secondary" onClick={()=>{setHint(true);setMistakes(x=>x+1)}}>Show a hint</button>}{hint&&<span lang="es">{hintText}</span>}
 {feedback&&<p role="status">{feedback}</p>}{awaiting&&<button className="primary" onClick={advance}>{step===0?"Hear the reply":"Finish shift"}</button>}
 <button className="secondary" onClick={()=>{window.speechSynthesis?.cancel();setScenario(null)}}>Leave shift</button></section>
}

export default function Learn({mode,onPractice,read,save,onXP,ai}:Props){
 const [screen,setScreen]=useState(screenFor(mode)),[level,setLevel]=useState(0),[pattern,setPattern]=useState<number|null>(null),[program,setProgram]=useState(mode===programs[1]?1:0)
 const [run,setRun]=useState<Run|null>(null),[summary,setSummary]=useState(""),[rerender,setRerender]=useState(0)
 useEffect(()=>{setScreen(screenFor(mode));setProgram(mode===programs[1]?1:0);setPattern(null);setRun(null);setSummary("")},[mode])
 function navigate(to:string){setScreen(to);setPattern(null);setRun(null);setSummary("")}
 const roadmap=levels[level],days=program===0?30:90,prKey="program:"+days
 const progress=(read(prKey)??{day:1,missed:[]}) as ProgramProgress
 const day=Math.min(days,progress.day||1)
 const dayTask=programTasks[day===days?6:(day-1)%7]
 const due=trainingDay(day,program===0,Array.isArray(progress.missed)?progress.missed:[])
 const placement=read("learn:placement") as {band:number;score:number;count:number}|undefined
 function finish(r:Result){
   if(!run)return
   let note=""
   if(run.purpose==="placement"){
     const band=Math.min(5,Math.floor(6*r.score/r.assigned));save("learn:placement",{band,score:r.score,count:r.assigned});setLevel(band)
     note="Suggested starting level: "+levels[band].name+". You can choose any level."
   }else if(run.purpose==="pattern"){
     if(r.score===r.assigned){save("pattern:"+run.id,true);onXP("pattern-"+run.id,12)}
     note=r.missed.length?"Review the model answers and try again.":"Pattern completed."
   }else{
     const pass=r.score>=Math.ceil(r.assigned*2/3)
     save(prKey,{day:pass?day+1:day,missed:r.missed,lastScore:r.score})
     if(pass)onXP("program-"+days+"-"+day,10)
     note=pass?(day===days?"Program completed.":"Day complete. Missed expressions return in the next lesson."):"This day stays open. Review the missed expressions, then try again."
   }
   setSummary(r.score+" of "+r.assigned+" recalled independently. "+note);setRun(null);setRerender(rerender+1)
 }
 function begin(r:Run){setSummary("");setRun(r)}
 if(run)return <Drill key={run.title} run={run} finish={finish} back={()=>setRun(null)}/>
 if(screen==="sim")return <Simulator read={read} save={save} onXP={onXP} ai={ai}/>
 return <section className="stack"><nav aria-label="Learning sections" className="grid">{[["road","Road to Fluency"],["program","Programs"],["grammar","Sentence patterns"],["placement","Placement"]].map(([id,label])=><button key={id} className={screen===id?"primary":"secondary"} aria-pressed={screen===id} onClick={()=>navigate(id)}>{label}</button>)}</nav>
 {summary&&<div className="card" role="status">{summary}</div>}
 {screen==="road"&&<><div className="card stack"><span className="eyebrow">Learning path</span><h2>Road to Fluency</h2><p>Choose a level or take the short placement check to find a starting point.</p><button className="secondary" onClick={()=>navigate("placement")}>Check my starting point</button></div>
 <div className="grid">{levels.map((l,i)=><button className={level===i?"primary":"card"} key={l.name} aria-pressed={level===i} onClick={()=>setLevel(i)}>Level {i+1} · {l.name}</button>)}</div><div className="card stack"><span className="eyebrow">Level {level+1}</span><h3>{roadmap.name}</h3><p>{roadmap.goal}</p>{roadmap.patterns.map(i=><button className="secondary" key={i} onClick={()=>{navigate("grammar");setPattern(i)}}>{patterns[i].form}{read("pattern:"+i)?" ✓":""}</button>)}<button className="primary" onClick={()=>onPractice(roadmap.category)}>Practice vocabulary</button></div></>}
 {screen==="placement"&&<div className="card stack"><span className="eyebrow">Optional · six prompts</span><h2>Find your starting point</h2><p>Try one expression from each level. Enter your own Spanish answer before looking at the model.</p>{placement&&<p>Last check · {placement.score}/{placement.count} · {levels[placement.band]?.name}</p>}<button className="primary" onClick={()=>begin({title:"Placement check",purpose:"placement",id:0,tasks:[0,4,13,12,14,16].map((p,i)=>makeTask(p,i%3))})}>Start placement check</button></div>}
 {screen==="grammar"&&(pattern===null?<><div className="card stack"><span className="eyebrow">Practical grammar</span><h2>Sentence patterns</h2><p>Learn one structure, hear it in three contexts, then recall it independently.</p></div><div className="grid">{patterns.map((p,i)=><button key={p.form} className="card" onClick={()=>setPattern(i)}>{p.form}{read("pattern:"+i)?" ✓":""}</button>)}</div></>:<div className="card stack"><span className="eyebrow">Sentence pattern</span><h2 lang="es">{patterns[pattern].form}</h2><p>{patterns[pattern].why}</p>{patterns[pattern].examples.map(([en,es])=><div key={es} className="card stack"><strong lang="es">{es}</strong><span>{en}</span><SpeakButton line={es}/></div>)}<button className="primary" onClick={()=>begin({title:patterns[pattern].form,purpose:"pattern",id:pattern,tasks:[0,1,2].map(i=>makeTask(pattern,i))})}>Practice this pattern</button><button className="secondary" onClick={()=>setPattern(null)}>All sentence patterns</button></div>)}
 {screen==="program"&&<><div className="card stack"><span className="eyebrow">Guided programs</span><h2>Choose your intensive</h2><label>Program<select value={program} onChange={e=>{setProgram(+e.target.value);setSummary("")}}>{programs.map((s,i)=><option key={s} value={i}>{s}</option>)}</select></label><progress aria-label="Program completion" max={days} value={Math.min(days,day-1+(progress.day>days?1:0))}/><span>{Math.min(days,Math.max(0,(progress.day||1)-1))} of {days} learning days complete</span></div>
 {progress.day<=days?<div className="card stack"><span className="eyebrow">Day {day} · {dayTask[0]}</span><h2>{day%7===0||day===days?"Recall checkpoint":program===0?scenarios[(day-1)%scenarios.length].title:patterns[(day-1)%patterns.length].form}</h2><p>{dayTask[1]}</p>{progress.missed?.length>0&&<p>Today includes up to two expressions from your last review.</p>}<details><summary>Study today’s expressions</summary>{due.map(t=><div key={t.answer} className="card stack"><strong lang="es">{t.answer}</strong><span>{t.prompt}</span><SpeakButton line={t.answer}/></div>)}</details><button className="primary" onClick={()=>begin({title:"Day "+day+" · "+dayTask[0],purpose:"program",id:day,tasks:due})}>Start day {day}</button></div>:<div className="card"><h3>Program complete</h3><p>Continue with sentence patterns, restaurant scenarios, or a daily review.</p></div>}<button className="secondary" onClick={()=>navigate(program===0?"sim":"grammar")}>{program===0?"Play a restaurant shift":"Explore sentence patterns"}</button></>}
 </section>
}
