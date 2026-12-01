'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {motion} from 'framer-motion';
import {Home as House,BookOpen,Gamepad2,LibraryBig,UserRound,AudioLines,ArrowLeft,ArrowUpRight,Timer,Headphones,Mic,Blocks,Layers,PencilLine,ChefHat,MessagesSquare} from 'lucide-react';
import type {Session} from '@supabase/supabase-js';
import {get,set,del} from 'idb-keyval';
import {database} from '../lib/cloud';
import {StudyStore} from '../lib/store';
import type {Phrase} from '../lib/engine';
import restaurant from '../data/restaurant.json';
import generalA from '../data/general-a.json';
import generalB from '../data/general-b.json';
import Challenges from '../components/Challenges';
import Home,{modes} from '../components/Home';
import Learn from '../components/Learn';
import Profile from '../components/Profile';
import Practice from '../components/Practice';
import Conversation from '../components/Conversation';
import Book from '../components/Book';
import Audio from '../components/Audio';
import Offline from '../components/Offline';
const curriculum:Phrase[]=[...restaurant,...generalA,...generalB];
const nav=[{name:'Home',icon:House},{name:'Learn',icon:BookOpen},{name:'Games',icon:Gamepad2},{name:'Phrasebook',icon:LibraryBig},{name:'Profile',icon:UserRound}];
const gameIcons=[Timer,Headphones,Mic,Blocks,Layers,PencilLine,ChefHat,MessagesSquare];
const descriptions=['Race the clock in both languages.','Catch the meaning by ear.','Practice saying it out loud.','Put each word in its place.','Pair phrases with their meanings.','Find the missing word.','Navigate a dinner rush.','Chat with your Spanish tutor.'];
export default function Page(){
 const [db]=useState(()=>typeof window==='undefined'?null:database());
 const [session,setSession]=useState<Session|null>(null),[store,setStore]=useState<StudyStore|null>(null),[,tick]=useState(0);
 const [mode,setMode]=useState('Home'),[initial,setInitial]=useState(''),[subset,setSubset]=useState<Phrase[]|null>(null);
 const [status,setStatus]=useState(''),[usage,setUsage]=useState(null),[reward,setReward]=useState(''),[email,setEmail]=useState(''),[sent,setSent]=useState(false),[loginNotice,loginMsg]=useState(''),[busy,setBusy]=useState(false);
 const [mailLink,setMailLink]=useState('');
 const [password,setPassword]=useState('');
 const [ready,setReady]=useState(false);const previous=useRef('Home'),storeRef=useRef<StudyStore|null>(null);
 const owner=!!session&&!!store&&store.uid===session.user.id;
 useEffect(()=>{let live=true,seq=0;
 async function activate(s:Session|null){const task=++seq;let verified=false;
 if(s&&db){const {data,error}=navigator.onLine?await db.rpc('shift_is_owner'):{data:null,error:true};
 verified=data===true||(!!error&&await get('shift-verified')===s.user.id);if(data===true)await set('shift-verified',s.user.id);}
 if(!live||seq!==task)return;const uid=s&&verified?s.user.id:'guest';if(storeRef.current?.uid===uid){setSession(verified?s:null);return}
 const st=new StudyStore(uid,db,()=>{if(live)tick(n=>n+1)},setStatus);await st.load();if(!live||seq!==task)return;
 await storeRef.current?.close();storeRef.current=st;setStore(st);setSession(verified?s:null);setReady(true);setStatus('Saved on this device');void st.sync();
 }
 if(db){const {data}=db.auth.onAuthStateChange((_event,s)=>{setTimeout(()=>{if(live)void activate(s)},0)});return()=>{live=false;data.subscription.unsubscribe()}}
 void activate(null);return()=>{live=false};
 },[db]);
 useEffect(()=>{const sync=()=>void store?.sync();window.addEventListener('online',sync);const t=setInterval(sync,30000);return()=>{clearInterval(t);window.removeEventListener('online',sync)}},[store]);
 const read=useCallback((k:string)=>store?.read(k),[store]);const save=useCallback((k:string,v:any)=>store?.save(k,v),[store]);
 const theme=read('settings')?.theme||'system';useEffect(()=>{document.documentElement.dataset.theme=theme;},[theme]);
 useEffect(()=>{if(!session||mode!=='Profile'){setUsage(null);return}let alive=true;fetch('/api/ai',{headers:{Authorization:'Bearer '+session.access_token}}).then(r=>r.ok?r.json():null).then(v=>{if(alive)setUsage(v)}).catch(()=>{});return()=>{alive=false}},[session,mode]);
 const phrases=curriculum.concat(read('personal')||[]).map(p=>({...p,...read('overrides')?.[p.id]})).filter(p=>!p.deleted);
 function open(m:string){if(m==='Start Daily Training')m='Daily Training';const privateModes=['AI Conversation','Translate & Save'];if(!owner&&privateModes.includes(m)){previous.current=m;m='Sign in'}setSubset(null);setInitial('');setMode(m);window.scrollTo(0,0)}
 useEffect(()=>{if(owner&&mode==='Sign in')setMode(previous.current==='Sign in'?'Home':previous.current)},[owner,mode]);
 const onXP=(key:string,points:number)=>{const ledger=read('xp')||{};if(!points||ledger[key])return;save('xp',{...ledger,[key]:{at:Date.now(),points}});setReward('+'+points+' XP');setTimeout(()=>setReward(''),1400);
 if(read('settings')?.sound){try{const ctx=new AudioContext(),osc=ctx.createOscillator(),gain=ctx.createGain();osc.connect(gain);gain.connect(ctx.destination);gain.gain.value=.035;osc.frequency.value=660;osc.start();osc.stop(ctx.currentTime+.09);osc.onended=()=>void ctx.close()}catch{}}};
 const ai=async(kind:string,input:string)=>{if(!owner)throw Error('Sign in as the owner to use AI.');const res=await fetch('/api/ai',{method:'POST',headers:{'content-type':'application/json',Authorization:'Bearer '+session!.access_token},body:JSON.stringify({kind,input,region:read('settings')?.region})});const data=await res.json();if(!res.ok)throw Error(data.error||'AI unavailable');return data};
 function practice(group:Phrase[]){setMode('Daily Training');setSubset(group);window.scrollTo(0,0)}
 const tab=nav.some(n=>n.name===mode)?mode:modes.includes(mode)?'Games':mode==='Translate & Save'?'Phrasebook':mode==='Sign in'?'Profile':'Learn';
 return <><Offline/><header><div className="top"><button className="brand" onClick={()=>open('Home')}><span className="brandmark"><AudioLines size={26}/></span>Shift <i>Spanish</i></button><button className="account" onClick={()=>open(owner?'Profile':'Sign in')}>{owner?'BA':<UserRound size={18}/>}</button></div></header><div className="shell"><aside><span className="eyebrow">WORKSPACE</span><nav>{nav.map(n=><button key={n.name} className={tab===n.name?'active':''} onClick={()=>open(n.name)}><n.icon size={19}/>{n.name}</button>)}</nav><div className="asidefoot">Learn it. Speak it. Use it.</div></aside><main>
 {!ready?<p role="status">Opening Shift Spanish…</p>:<motion.div key={mode} initial={{opacity:.4,y:3}} animate={{opacity:1,y:0}} transition={{duration:.16}}>
 {mode!=='Home'&&<button className="back" onClick={()=>open('Home')}><ArrowLeft size={15}/> Home</button>}
 {mode==='Home'?<><Home {...{read,phrases,onOpen:open}}/><Challenges {...{read,save,phrases,onXP}}/></>:mode==='Games'?<><span className="eyebrow">Practice arcade</span><h1>Games</h1><div className="gamegrid">{modes.map((m,i)=>{const Icon=gameIcons[i];return <button key={m} onClick={()=>open(m)}><span className={'icon '+['mint','gold','lilac','orange'][i%4]}><Icon/></span><h3>{m}</h3><p>{descriptions[i]}</p><ArrowUpRight size={17}/></button>})}</div></>:mode==='Sign in'?<section className="card stack signin"><span className="eyebrow">Private workspace</span><h1>Owner sign-in</h1><p>Sign in to sync your progress and use the AI tools.</p>
 <form className="stack" onSubmit={async event=>{
   event.preventDefault();
   if (!db) return loginMsg('Sign-in is unavailable.');
   setBusy(true);
   loginMsg('');
   try {
     const {error}=await db.auth.signInWithPassword({email:email.trim(),password});
     if (error) throw error;
     setPassword('');
   } catch {
     loginMsg('Sign-in failed. Check your email and password, or use the email option below.');
   } finally { setBusy(false); }
 }}>
   <label>Email address<input type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)}/></label>
   <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/></label>
   <button className="primary" disabled={busy}>{busy?'Please wait…':'Sign in'}</button>
 </form>
 <button className="secondary" onClick={()=>open('Home')}>Study on this device</button>
 <details><summary>Use email to access your account</summary><form className="stack" onSubmit={async e=>{e.preventDefault();if(!db)return loginMsg('Supabase needs configuration.');setBusy(true);try{const {error}=await db.auth.signInWithOtp({email:email.trim(),options:{emailRedirectTo:window.location.origin}});if(error)throw error;setSent(true);loginMsg('Check your email and open the sign-in link on this device.')}catch{loginMsg('Could not send a sign-in link. Check the approved address and try again later.')}finally{setBusy(false)}}}><label>Email address<input type="email" required autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></label><button className="primary" disabled={busy}>{busy?'Sending…':sent?'Send another link':'Email my sign-in link'}</button></form><details><summary>Use a sign-in link on this device</summary><form className="stack" onSubmit={async e=>{e.preventDefault();if(!db)return;setBusy(true);try{const u=new URL(mailLink.trim());const token_hash=u.searchParams.get('token')||u.searchParams.get('token_hash');if(!token_hash||u.origin!==process.env.NEXT_PUBLIC_SUPABASE_URL)throw Error();const {error}=await db.auth.verifyOtp({type:'email',token_hash});if(error)throw error;setMailLink('');loginMsg('Signed in.')}catch{loginMsg('Link invalid or expired. Request a fresh email and copy its unopened sign-in link.')}finally{setBusy(false)}}}><label>Copy the unopened link from your Supabase email<input type="password" autoComplete="off" value={mailLink} required onChange={e=>setMailLink(e.target.value)}/></label><button className="secondary" disabled={busy}>Verify email link</button></form></details></details><p role="status">{loginNotice}</p></section>:
 mode==='Profile'?<Profile {...{read,save,phrases,owner,usage,onSetPassword:async(value:string)=>{if(!db)throw Error();const {error}=await db.auth.updateUser({password:value});if(error)throw error},onOpen:open,onSignOut:async()=>{await db?.auth.signOut({scope:'local'});await del('shift-verified');await store?.close(true);open('Home')}}}/>:
 mode==='Phrasebook'||mode==='Translate & Save'?<>{!owner&&<p className="banner">Phrasebook saved in this browser. <button onClick={()=>open('Sign in')}>Sign in to sync.</button></p>}<Book {...{read,save,phrases,mode,initial,ai,onPractice:practice}}/></>:
 mode==='Audio Training'||mode==='Post-Shift Debrief'?<Audio {...{mode,phrases,read,save,onTranslate:(s:string)=>{open('Translate & Save');setInitial(s)}}}/>:
 mode==='AI Conversation'?<Conversation {...{ai,read,save,onXP}}/>:
 [...modes.slice(0,6),'Quick Review','Daily Training'].includes(mode)?<Practice {...{read,save,phrases:subset||phrases,mode,onXP,onExit:()=>open('Home')}}/>:
 <Learn {...{mode,ai,read,save,onXP,onPractice:(category:string)=>{const list=phrases.filter(p=>p.category.toLowerCase()===category.toLowerCase());practice(list.length?list:category.toLowerCase().includes('restaurant')?phrases.filter(p=>p.id.startsWith('r')):phrases)}}}/>}
 </motion.div>}{ready&&<footer>{owner?status:<>{status} · <button onClick={()=>open('Sign in')}>Sign in to sync</button></>}</footer>}</main></div><nav className="mobileNav">{nav.map(n=><button key={n.name} className={tab===n.name?'active':''} onClick={()=>open(n.name)}><n.icon size={20}/>{n.name}</button>)}</nav>{reward&&<div className="reward" role="status">{reward}</div>}</>
}
