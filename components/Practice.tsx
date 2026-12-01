'use client';
import {useEffect,useRef,useState} from 'react';
import {clean,daily,dueSkill,emptyLearning,matches,priority,record,shuffled,type Attempt,type Learning,type Phrase,type Skill} from '../lib/engine';
import {dictate,say,stopSpeaking} from '../lib/speech';

type Props={mode:string;phrases:Phrase[];read:(key:string)=>any;save:(key:string,value:any)=>void;onXP:(key:string,points:number)=>void;onExit:()=>void};
const SPEED='Speed Round', EAR='What Did They Say?', VOICE='Speak It', BUILD='Sentence Builder', MATCH='Memory Match', BLANK='Fill in the Blank', DAILY='Daily Training', QUICK='Quick Review';
const introductions:Record<string,string>={
  [SPEED]:'Translate as many phrases as you can before time runs out. Consecutive correct answers build your combo.',
  [EAR]:'Listen to a phrase in Spanish, then give its meaning in English.',
  [VOICE]:'Say the Spanish phrase aloud. You can also type your answer or check your own recall.',
  [BUILD]:'Build a Spanish sentence one word at a time.',
  [MATCH]:'Choose a Spanish phrase, then find its English meaning.',
  [BLANK]:'Read the English cue and complete the missing Spanish word.',
  [DAILY]:'Review due phrases, learn new ones, then switch between listening, speaking and recall.',
  [QUICK]:'Review the phrases your spaced-repetition schedule has marked due.',
};
type QuestionKind='meaning'|'recall'|'listening'|'speaking'|'writing'|'builder'|'blank';
type Result={ok:boolean;expected:string;points:number;explanation:string};
type Tile={index:number;text:string};
type Turn={kind:QuestionKind;p:Phrase;choices:string[];tokens:Tile[];blank:number};
type Answer={value:string;hint?:boolean;dictated?:boolean;self?:boolean;forced?:boolean};
function kindFor(mode:string,position:number,phrase:Phrase,state:Learning,now:number):QuestionKind{
  if(mode===SPEED)return position%2===0?'recall':'meaning';
  if(mode===EAR)return 'listening';
  if(mode===VOICE)return 'speaking';
  if(mode===BUILD)return 'builder';
  if(mode===BLANK)return 'blank';
  const cycle:QuestionKind[]=['recall','listening','builder','speaking','meaning','writing','blank'];
  return dueSkill(state,phrase.id,now)??cycle[position%cycle.length];
}
function turnFor(mode:string,index:number,p:Phrase,pool:Phrase[],state:Learning):Turn{
  const kind=kindFor(mode,index,p,state,Date.now());
  const toEnglish=kind==='meaning'||kind==='listening',field=toEnglish?'en':'es';
  const distractors=[...new Set(pool.filter(x=>x.id!==p.id).map(x=>x[field]))].filter(x=>clean(x)!==clean(p[field]));
  const words=p.es.split(/\s+/);
  const interesting=words.map((w,i)=>({word:clean(w),i})).filter(({word})=>word.length>0);
  const target=interesting[index%interesting.length]?.i||0;
  const tokens=shuffled(words.map((text,i)=>({index:i,text})));
  if(tokens.length>1&&tokens.every((tile,i)=>tile.index===i))tokens.push(tokens.shift()!);
  return {kind,p,choices:shuffled([p[field],...shuffled(distractors).slice(0,3)]),tokens,blank:target};
}
function blankNote(word:string){
  const w=clean(word);
  if(['el','la','los','las','un','una','unos','unas'].includes(w))return 'The article agrees with its noun in gender and number.';
  if(['a','al','de','del','en','con','para','por','sin','hasta','entre'].includes(w))return 'Listen to the whole expression and repeat the preposition together with the words around it.';
  if(['me','te','se','nos','le','les','lo','la','los','las'].includes(w))return 'The pronoun points to the person or thing involved in the action. Practice it together with its verb.';
  if(['hay','había','hubo'].includes(w))return 'This form of haber tells you that something exists or existed.';
  if(['estoy','estás','está','estamos','están'].includes(word.toLowerCase()))return 'Estar describes a location or a current state. Its form follows the subject.';
  return 'Read the English cue, then say the complete Spanish expression to practice this word in context.';
}
export default function Practice(props:Props){
  return <Player key={props.mode} {...props}/>;
}
function Player({mode,phrases,read,save,onXP,onExit}:Props){
  const settings=read('settings')||{};
  const [phase,setPhase]=useState<'setup'|'play'|'done'>('setup');
  const [minutes,setMinutes]=useState<number>([5,10,15,20,30,60].includes(settings.dailyGoal)?settings.dailyGoal:30),[seconds,setSeconds]=useState(60);
  const [style,setStyle]=useState('Choices'),[speed,setSpeed]=useState(1),[boardSize,setBoardSize]=useState(4);
  const [audioBoard,setAudioBoard]=useState(false),[timedBoard,setTimedBoard]=useState(false),[advanced,setAdvanced]=useState(false);
  const [deck,setDeck]=useState<Phrase[]>([]),[turn,setTurn]=useState<Turn|null>(null),[idx,setIdx]=useState(0);
  const [response,setResponse]=useState(''),[selected,setSelected]=useState<number[]>([]),[hint,setHint]=useState(false);
  const [notice,setNotice]=useState(''),[feedback,setFeedback]=useState<Result|null>(null),[transcript,setTranscript]=useState(false);
  const [recording,setRecording]=useState(false),[dictated,setDictated]=useState(false);
  const [left,setLeft]=useState(0),[score,setScore]=useState(0),[combo,setCombo]=useState(0),[right,setRight]=useState(0),[total,setTotal]=useState(0);
  const [intro,setIntro]=useState(false),[selfCheck,setSelfCheck]=useState(false);
  const [matchBoard,setMatchBoard]=useState<{p:Phrase;es:boolean}[]>([]),[picked,setPicked]=useState<number|null>(null),[solved,setSolved]=useState<string[]>([]);
  const [newRecord,setNewRecord]=useState(false);
  const [boardMistakes,setBoardMistakes]=useState(0);
  const startTime=useRef(0),turnTime=useRef(0),endTime=useRef(0),session=useRef(''),stopMic=useRef<()=>void>(()=>{}),handled=useRef(false),finished=useRef(false);
  const learning=useRef<Learning>(read('learning')||emptyLearning()),scoreRef=useRef(0),results=useRef({total:0,correct:0});
  const finishCallback=useRef<()=>void>(()=>{});
  const newDaily=new Set(learning.current.history.filter(a=>a.session===session.current).map(a=>a.phraseId));
  function start(){
    learning.current=read('learning')||emptyLearning();
    const state=learning.current,ordered=priority(phrases,state);
    let group=ordered;
    if(mode===QUICK)group=ordered.filter(p=>dueSkill(state,p.id));
    if(mode===DAILY){
      const selected=daily(phrases,state,minutes,Number(settings.newPerDay??settings.newPhrases??8));
      group=selected.slice();
      const capacity=Math.max(2,Math.ceil(minutes*1.6));
      while(selected.length&&group.length<capacity)group.push(...selected.slice(0,capacity-group.length));
    }
    if(mode===MATCH)group=ordered.slice(0,boardSize);
    if(!group.length){setNotice(mode===QUICK?'You’re caught up. Daily Training has new phrases to practice.':'No phrases available in this selection.');return}
    if(mode===MATCH&&group.length<2){setNotice('Select at least two phrases for a matching board.');return}
    if(mode!==DAILY&&mode!==QUICK&&mode!==SPEED&&mode!==MATCH)group=group.slice(0,12);
    if(mode===SPEED)group=group.slice(0,Math.min(group.length,80));
    session.current=crypto.randomUUID();startTime.current=turnTime.current=Date.now();finished.current=false;handled.current=false;
    endTime.current=(mode===SPEED||(mode===MATCH&&timedBoard)||mode===DAILY)?startTime.current+(mode===DAILY?minutes*60:seconds)*1000:0;
    setLeft(endTime.current?Math.ceil((endTime.current-startTime.current)/1000):0);
    setDeck(group);setIdx(0);setRight(0);setTotal(0);setScore(0);setCombo(0);setNotice('');setNewRecord(false);
    setSelected([]);setResponse('');setFeedback(null);setHint(false);setTranscript(false);setDictated(false);setSelfCheck(false);
    results.current={total:0,correct:0};scoreRef.current=0;
    if(mode===MATCH){
      setMatchBoard(shuffled(group.flatMap(p=>[{p,es:true},{p,es:false}])));setPicked(null);setSolved([]);setBoardMistakes(0);
    }else{
      const t=turnFor(mode,0,group[0],phrases,state);setTurn(t);
      const showIntro=mode===DAILY&&!state.history.some(a=>a.phraseId===t.p.id);
      setIntro(showIntro);if(t.kind==='listening'&&!showIntro)playAudio(t.p.es);
    }
    setPhase('play');
  }
  function playAudio(text:string){say(text,'es-MX',speed).catch(e=>setNotice(e.message))}
  function finish(){
    if(finished.current)return;
    finished.current=true;stopMic.current();stopSpeaking();
    const records={...(read('records')||{})};const key=mode===MATCH?`${mode} · ${boardSize} · ${audioBoard?'audio':'text'} · ${timedBoard?seconds+'s':'untimed'}`:mode===SPEED?`${mode} · ${seconds}s · ${style}`:mode;
    if((mode===SPEED||mode===MATCH)&&scoreRef.current>Number(records[key]||0)){
      records[key]=scoreRef.current;save('records',records);setNewRecord(true);
    }
    if(results.current.total){
      const previous=read('studySessions')||[];
      save('studySessions',[...previous,{id:session.current,mode,started:startTime.current,ended:Date.now(),score:scoreRef.current,...results.current}]);
    }
    setPhase('done');
  }
  useEffect(()=>{finishCallback.current=finish});
  useEffect(()=>{
    if(phase!=='play'||!endTime.current)return;
    const timer=setInterval(()=>{const remaining=Math.max(0,Math.ceil((endTime.current-Date.now())/1000));setLeft(remaining);if(!remaining)finishCallback.current()},250);
    return ()=>clearInterval(timer);
  },[phase]);
  useEffect(()=>()=>{stopMic.current();stopSpeaking()},[]);
  function log(p:Phrase,skill:Skill,correct:boolean,independent:boolean,hinted:boolean,timed:boolean){
    const at=Date.now(),attempt:Attempt={session:session.current,phraseId:p.id,skill,mode,at,ms:Math.max(0,Math.min(at-turnTime.current,300000)),correct,independent,hints:Number(hinted),timed};
    const {learning:next,xp}=record(learning.current,attempt);learning.current=next;save('learning',next);
    if(xp)onXP(session.current+':'+p.id+':'+skill,xp);
    results.current={total:results.current.total+1,correct:results.current.correct+Number(correct)};setRight(results.current.correct);setTotal(results.current.total);
    turnTime.current=at;return xp;
  }
  const choice=!!turn&&(mode===SPEED||mode===EAR)&&style==='Choices'&&turn.choices.length>1;
  function answer({value,hint:usedHint,dictated:spoken,self,forced}:Answer){
    if(!turn||handled.current||finished.current)return;
    handled.current=true;stopMic.current();setRecording(false);stopSpeaking();
    const {p,kind}=turn,toEnglish=kind==='meaning'||kind==='listening';
    const expected=kind==='blank'?p.es.split(/\s+/)[turn.blank]:toEnglish?p.en:p.es;
    const options=toEnglish||kind==='blank'?[expected]:[p.es,...(p.alternatives||[])];
    const ok=forced??matches(value,options);
    let skill:Skill=kind==='blank'||kind==='builder'?'writing':kind;
    if(kind==='speaking'&&!spoken&&!self)skill='writing';
    const independent=!choice&&!self&&(kind!=='builder'||advanced)&&kind!=='blank';
    const xp=log(p,skill,ok,independent,hint||!!usedHint,mode===SPEED);
    const nextCombo=ok?combo+1:0;setCombo(nextCombo);
    const points=mode===SPEED?(ok?10*Math.min(5,1+Math.floor((nextCombo-1)/3)):0):xp;
    scoreRef.current+=points;setScore(scoreRef.current);
    const explanation=kind==='blank'?blankNote(expected):kind==='builder'&&!ok?'Compare your word order with the complete phrase below.':self?'Saved as a self-check. Independent speaking progress comes from transcribed responses.':'';
    setFeedback({ok,expected,points,explanation});
  }
  function nextTurn(){
    if(!turn)return;
    let i=idx+1;
    if(i>=deck.length){if(mode!==SPEED){finish();return}i=0}
    const t=turnFor(mode,i,deck[i],phrases,learning.current);
    setIdx(i);setTurn(t);setSelected([]);setResponse('');setFeedback(null);setNotice('');setHint(false);setTranscript(false);setSelfCheck(false);setDictated(false);
    handled.current=false;turnTime.current=Date.now();
    const showIntro=mode===DAILY&&!newDaily.has(t.p.id)&&!learning.current.history.some(a=>a.phraseId===t.p.id);
    setIntro(showIntro);if(t.kind==='listening'&&!showIntro)playAudio(t.p.es);
  }
  function tile(index:number){setSelected(s=>s.includes(index)?s:[...s,index])}
  function pick(index:number){
    if(finished.current||solved.includes(matchBoard[index].p.id))return;
    const cell=matchBoard[index];if(cell.es&&audioBoard)playAudio(cell.p.es);
    if(picked===null||picked===index||matchBoard[picked].es===cell.es){setPicked(picked===index?null:index);return}
    const prior=matchBoard[picked],p=cell.es?cell.p:prior.p,ok=cell.p.id===prior.p.id;
    log(p,audioBoard?'listening':'meaning',ok,false,false,timedBoard);
    setPicked(null);
    if(ok){
      const complete=[...solved,p.id];setSolved(complete);setNotice('Matched!');
      scoreRef.current+=Math.max(1,10-boardMistakes);setScore(scoreRef.current);
      if(complete.length===deck.length)finish();
    }else{setBoardMistakes(n=>n+1);setNotice('Different meanings. Try another pair.')}
  }
  const back=<button className="secondary" onClick={onExit}>Back</button>;
  if(phase==='setup')return <section className="card stack"><span className="eyebrow">Practice studio</span><h2>{mode}</h2><p>{introductions[mode]||'Practice this group of phrases.'}</p>
    {mode===DAILY&&<label>Study time <select value={minutes} onChange={e=>setMinutes(+e.target.value)}>{[5,10,15,20,30,60].map(n=><option key={n} value={n}>{n} minutes</option>)}</select></label>}
    {mode===MATCH&&<><label>Pairs <select value={boardSize} onChange={e=>setBoardSize(+e.target.value)}>{[3,4,6,8].map(n=><option key={n}>{n}</option>)}</select></label><label><input type="checkbox" checked={audioBoard} onChange={e=>setAudioBoard(e.target.checked)}/> Use audio tiles</label><label><input type="checkbox" checked={timedBoard} onChange={e=>setTimedBoard(e.target.checked)}/> Timed board</label></>}
    {(mode===SPEED||(mode===MATCH&&timedBoard))&&<label>Round length <select value={seconds} onChange={e=>setSeconds(+e.target.value)}>{[30,60,90,120].map(n=><option key={n} value={n}>{n} seconds</option>)}</select></label>}
    {(mode===EAR||mode===SPEED)&&<label>Response <select value={style} onChange={e=>setStyle(e.target.value)}><option>Choices</option><option>Type it</option></select></label>}
    {mode===EAR&&<label>Speech speed <select value={speed} onChange={e=>setSpeed(+e.target.value)}><option value={.75}>Slow</option><option value={1}>Natural</option><option value={1.2}>Challenge</option></select></label>}
    {mode===BUILD&&<label><input type="checkbox" checked={advanced} onChange={e=>setAdvanced(e.target.checked)}/> Advanced · write without word tiles</label>}
    {notice&&<p role="status">{notice}</p>}<div><button className="primary" onClick={start}>Start {mode===DAILY?'training':'round'}</button> {back}</div></section>;
  if(phase==='done')return <section className="card stack"><span className="eyebrow">{mode}</span><h2>Session complete</h2><p>{right} correct out of {total} attempts.</p>{(mode===SPEED||mode===MATCH)&&<p>{score} points {newRecord?'· Personal best':''}</p>}<div><button className="primary" onClick={()=>setPhase('setup')}>Play again</button> {back}</div></section>;
  const status=<div className="eyebrow">{mode} · {endTime.current>0?`${Math.floor(left/60)}:${String(left%60).padStart(2,'0')}`:`${mode===MATCH?solved.length:idx+1} / ${deck.length}`}{mode===SPEED?` · ${score} pts · ${combo} combo`:''}</div>;
  if(mode===MATCH)return <section className="card stack">{status}<h2>Find the pairs</h2><div className="grid" style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:8}}>{matchBoard.map((cell,i)=><button key={i} className={picked===i?'primary':'secondary'} disabled={solved.includes(cell.p.id)} aria-pressed={i===picked} onClick={()=>pick(i)}>{solved.includes(cell.p.id)?'✓ ':''}{cell.es?(audioBoard?'▶ Audio '+(i+1):cell.p.es):cell.p.en}</button>)}</div><p aria-live="polite">{notice}</p><button className="secondary" onClick={finish}>Finish round</button></section>;
  if(!turn)return null;
  const {kind,p}=turn,words=p.es.split(/\s+/),built=kind==='builder'&&!advanced,bank=turn.tokens.filter(word=>!selected.includes(word.index));
  const prompt=kind==='meaning'?p.es:kind==='listening'?'What did you hear?':p.en;
  const answers=kind==='blank'?response:built?selected.map(i=>words[i]).join(' '):response;
  const mic=()=>{stopSpeaking();setNotice('');setRecording(true);stopMic.current=dictate(value=>{setResponse(value);setDictated(true);setRecording(false)},err=>{setNotice(err);setRecording(false)},'es-MX',()=>setRecording(false))};
  const label=kind==='listening'||kind==='meaning'?'English meaning':kind==='blank'?'Missing word':'Your Spanish';
  return <section className="card stack">{status}
    {intro?<><span className="eyebrow">New phrase</span><h2>{p.es}</h2><p>{p.en}</p><button className="secondary" onClick={()=>playAudio(p.es)}>▶ Hear Spanish</button><button className="primary" onClick={()=>{setIntro(false);setHint(true);turnTime.current=Date.now();if(kind==='listening')playAudio(p.es)}}>Practice it</button></>:<>
      <span className="eyebrow">{kind==='builder'?'Sentence construction':kind==='blank'?'Complete the phrase':kind==='speaking'?'Speak Spanish':kind==='listening'?'Listen in Spanish':label}</span>
      <h2>{prompt}</h2>
      {kind==='listening'&&<button className="secondary" onClick={()=>playAudio(p.es)}>▶ Replay audio</button>}
      {kind==='blank'&&<p lang="es">{words.map((w,i)=>i===turn.blank?'_____':w).join(' ')}</p>}
      {!feedback&&!selfCheck&&<>
        {choice?<div className="stack">{turn.choices.map(value=><button key={value} className="secondary" onClick={()=>answer({value})}>{value}</button>)}</div>:built?<><div aria-label="Your sentence" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const data=e.dataTransfer.getData('text/plain');if(/^\d+$/.test(data)&&bank.some(t=>t.index===+data))tile(+data)}} style={{border:'1px dashed currentColor',minHeight:64,padding:12,borderRadius:12}}>
        {!selected.length&&<small>Tap or drag words here</small>}{selected.map(i=><button className="secondary" key={i} onClick={()=>setSelected(selected.filter(x=>x!==i))}>{words[i]}</button>)}</div>
        <div>{bank.map(t=><button className="secondary" key={t.index} draggable onDragStart={e=>e.dataTransfer.setData('text/plain',String(t.index))} onClick={()=>tile(t.index)}>{t.text}</button>)}</div></>:<label>{label}<input autoComplete="off" autoCapitalize="sentences" value={response} onKeyDown={e=>{if(e.key==='Enter'&&answers.trim())answer({value:answers,dictated})}} onChange={e=>{setResponse(e.target.value);setDictated(false)}}/></label>}
        {kind==='speaking'&&<div><button className="secondary" onClick={recording?()=>{stopMic.current();setRecording(false)}:mic}>{recording?'Stop listening':'Use microphone'}</button> <button className="secondary" onClick={()=>{stopMic.current();setRecording(false);setSelfCheck(true)}}>Self-check aloud</button></div>}
        {!choice&&<button className="primary" disabled={!answers.trim()} onClick={()=>answer({value:answers,dictated})}>Check answer</button>}
        <button className="secondary" onClick={()=>setHint(true)} disabled={hint}>Hint</button>
        {hint&&<small>{kind==='listening'||kind==='meaning'?'English': 'Spanish'} starts with “{(kind==='listening'||kind==='meaning'?p.en:kind==='blank'?words[turn.blank]:p.es).slice(0,2)}…”</small>}
      </>}
      {selfCheck&&!feedback&&<div className="stack"><p>Say your answer first. Compare it with <b lang="es">{p.es}</b>.</p><div><button className="secondary" onClick={()=>answer({value:'',self:true,forced:false})}>Missed it</button> <button className="primary" onClick={()=>answer({value:'',self:true,forced:true})}>Recalled it</button></div></div>}
      {feedback&&<div className="stack" role="status"><h3>{feedback.ok?'¡Bien hecho!':'Let’s review'}</h3><p>{feedback.expected}{feedback.ok&&feedback.points>0?` · +${feedback.points} ${mode===SPEED?'pts':'XP'}`:''}</p>{feedback.explanation&&<small>{feedback.explanation}</small>}
      {kind==='listening'?<button className="secondary" onClick={()=>setTranscript(v=>!v)}>{transcript?p.es:'Show Spanish transcript'}</button>:<button className="secondary" onClick={()=>playAudio(p.es)}>▶ Hear Spanish</button>}
      <button className="primary" onClick={nextTurn}>{idx+1===deck.length&&mode!==SPEED?'See results':'Next phrase'}</button></div>}
    </>}
    {notice&&<p role="status">{notice}</p>}<button className="secondary" onClick={finish}>Finish session</button>
  </section>;
}
