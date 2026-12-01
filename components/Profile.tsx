"use client";

import { useState } from "react";
import { dayKey, emptyLearning, summary, type Learning, type Phrase } from "../lib/engine";

type Usage = { today?: number; month?: number; cached?: number; quotaErrors?: number; available?: boolean; model?: string | null };
type Props = {
  read: (key: string) => unknown;
  save: (key: string, value: unknown) => void;
  phrases: Phrase[];
  onOpen: (mode: string) => void;
  onSetPassword: (value: string) => Promise<void>;
  onSignOut: () => void;
  owner: boolean;
  usage: Usage | null;
};
type Preferences = { dailyGoal: number; newPerDay: number; difficulty: string; region: string; theme: string; sound: boolean };
const defaults: Preferences = {dailyGoal:30, newPerDay:8, difficulty:"Beginner", region:"Mexico", theme:"system", sound:false};
const minute = 60000;
function daysEndingToday(length: number, now: Date) {
  return Array.from({length}, (_,index) => {
    const when = new Date(now);
    when.setDate(when.getDate() - (length - index - 1));
    return {day:dayKey(when.getTime()), label:when.toLocaleDateString(undefined,{weekday:"short"})};
  });
}
function runLengths(days: Set<string>, now: Date) {
  const t = new Date(now);
  if (!days.has(dayKey(t.getTime()))) t.setDate(t.getDate()-1);
  let current = 0;
  while (days.has(dayKey(t.getTime()))) { current++; t.setDate(t.getDate()-1); }
  let longest=0, latest="",run=0;
  for (const date of Array.from(days).sort()) {
    const previous = new Date(date+"T12:00:00");
    previous.setDate(previous.getDate()-1);
    run = dayKey(previous.getTime())===latest ? run+1 : 1; latest=date; longest=Math.max(longest,run);
  }
  return {current,longest};
}
function timeLabel(ms:number) {
  if (!ms) return "0 min";
  if (ms < minute) return "<1 min";
  return Math.round(ms/minute)+" min";
}
function metric(label: string, value: string | number) {
  return <div className="card stack" key={label}><span className="eyebrow">{label}</span><strong>{value}</strong></div>;
}
export default function Profile({ read, save, phrases, onOpen, onSignOut, onSetPassword, owner, usage }: Props) {
  const [password,setPassword]=useState("");
  const [passwordNotice,setPasswordNotice]=useState("");
  const [savingPassword,setSavingPassword]=useState(false);
  const [offline,setOffline]=useState(()=>typeof window==="undefined"||localStorage.getItem("shift-offline")!=="off");
  const [prefs, setPrefs] = useState<Preferences>(() => ({...defaults,...(read("settings") as Partial<Preferences> ?? {})}));
  const [corrections, setCorrections] = useState(String(read("conversation.corrections") ?? "Light"));
  const [limit, setLimit] = useState(Number(read("aiLimit") ?? 25));
  function update<K extends keyof Preferences>(key:K,value:Preferences[K]) {
    const next={...prefs,...(read("settings") as Partial<Preferences> ?? {}),[key]:value};
    setPrefs(next); save("settings",next);
    if (key==="theme") document.documentElement.dataset.theme=String(value);
  }
  const now=new Date(), today=dayKey(now.getTime());
  const learning=(read("learning") as Learning) ?? emptyLearning();
  const stats=summary(learning,phrases,now.getTime());
  const xp=(read("xp") as Record<string,{at:number;points:number}>) ?? {};
  const awards=Object.values(xp).filter(x=>x && Number.isFinite(x.at) && Number.isFinite(x.points));
  const experience=awards.reduce((n,x)=>n+x.points,0);
  const debrief=(read("debrief.entries") as {at:string;notes:string[]}[]) ?? [];
  const realUses=debrief.filter(e=>e.notes?.[2]?.trim());
  const chats=(read("conversation.sessions") as {turns:unknown[]}[]) ?? [];
  const shifts=Object.keys((read("shift:results") as Record<string,number>) ?? {}).length;
  const records=Object.entries((read("records") as Record<string,number>) ?? {});
  const active=new Set(learning.history.map(a=>dayKey(a.at)));
  awards.forEach(x=>active.add(dayKey(x.at)));
  const streak=runLengths(active,now);
  const byDay=new Map<string,number>(), firstStudy=new Map<string,number>();
  learning.history.forEach(attempt=>{
    const key=dayKey(attempt.at);
    byDay.set(key,(byDay.get(key)??0)+Math.max(0,attempt.ms));
    if(attempt.advanced)firstStudy.set(attempt.phraseId,Math.min(firstStudy.get(attempt.phraseId)??Infinity,attempt.at));
  });
  const week=daysEndingToday(7,now);
  const weeklyTime=week.reduce((n,d)=>n+(byDay.get(d.day)??0),0);
  const chartPeak=Math.max(minute,...week.map(d=>byDay.get(d.day)??0));
  const weeklyDates=new Set(week.map(d=>d.day));
  const newThisWeek=Array.from(firstStudy.values()).filter(at=>weeklyDates.has(dayKey(at))).length;
  const attempts=learning.history.filter(a=>!a.timed);
  const productive=attempts.filter(a=>a.independent&&!a.hints);
  const listening=attempts.filter(a=>a.skill==="listening");
  const speaking=attempts.filter(a=>a.skill==="speaking"&&a.independent);
  const percentage=(n:number,denominator:number)=>denominator ? n+"%" : "—";
  const badges:[string,boolean,string][]=[
    ["First conversation",chats.some(c=>c.turns?.length),"Exchange a reply with the tutor."],
    ["First 10 phrases",stats.studied>=10,"Study 10 unique phrases."],
    ["First 100 phrases",stats.studied>=100,"Study 100 unique phrases."],
    ["Seven-day streak",streak.longest>=7,"Practice on seven consecutive days."],
    ["Restaurant survivor",shifts>0,"Finish a restaurant scenario."],
    ["Used at work",realUses.length>0,"Log a successful real-world expression in a debrief."],
    ["Listening master",listening.filter(a=>a.correct).length>=30 && stats.listening>=85,"Answer at least 30 listening questions correctly with 85% accuracy."]
  ];
  const todayTime=byDay.get(today)??0;
  return <section className="stack">
    <div className="card stack"><span className="eyebrow">Profile</span><h2>Your progress</h2>
      <div className="grid">{metric("Experience",experience+" XP")}{metric("Current streak",streak.current+" "+(streak.current===1?"day":"days"))}{metric("Phrases studied",stats.studied)}{metric("Phrases mastered",stats.mastered)}</div>
    </div>
    <div className="card stack"><span className="eyebrow">Last seven days</span><h3>{timeLabel(weeklyTime)} of answer practice</h3>
      {week.map(d=><div key={d.day} style={{display:"grid",gridTemplateColumns:"3em 1fr 4em",alignItems:"center",gap:8}}>
        <span>{d.label}</span><progress aria-label={d.day+" answer practice"} value={byDay.get(d.day)??0} max={chartPeak} style={{width:"100%",accentColor:"var(--accent, #32ad79)"}}/><small>{timeLabel(byDay.get(d.day)??0)}</small>
      </div>)}
      <p>{timeLabel(todayTime)} today toward your {prefs.dailyGoal}-minute goal. {newThisWeek} newly studied {newThisWeek===1?"phrase":"phrases"} this week.</p>
    </div>
    <div className="card stack"><h3>Language skills</h3><div className="grid">
      {metric("Unaided recall",percentage(stats.accuracy,productive.length))}
      {metric("Listening accuracy",percentage(stats.listening,listening.length))}
      {metric("Spoken recall",percentage(stats.speaking,speaking.length))}
      {metric("FSRS estimated retention",percentage(stats.retention,Object.keys(learning.items).length))}
      {metric("Restaurant phrases mastered",stats.readiness+"%")}{metric("Real-world use reports",realUses.length)}
    </div><p>{stats.due ? stats.due+" phrases are due. Review those before taking on new material." : stats.studied ? "Your reviews are up to date. Try a short session with new material." : "Start daily training to get your first recall and listening results."}</p>
      {stats.strong && stats.weak && stats.strong!==stats.weak && <p>Your strongest category is {stats.strong}. Give {stats.weak} extra practice next session.</p>}
      <button className="primary" onClick={()=>onOpen(stats.due?"Quick Review":"Start Daily Training")}>{stats.due?"Review due phrases":"Start daily training"}</button>
    </div>
    <details className="card"><summary>Achievements · {badges.filter(([,won])=>won).length} of {badges.length}</summary>
      {badges.map(([label,won,tip])=><p key={label}><strong>{won?"Earned":"Locked"} · {label}</strong><br/>{tip}</p>)}
      {records.length>0 && <><h3>Personal records</h3>{records.map(([label,n])=><p key={label}>{label} · {n} points</p>)}</>}
    </details>
    <div className="card stack"><h3>Learning preferences</h3><div className="grid">
      <label>Daily study goal<select value={prefs.dailyGoal} onChange={e=>update("dailyGoal",Number(e.target.value))}>{[5,10,15,20,30,60].map(n=><option key={n} value={n}>{n} minutes</option>)}</select></label>
      <label>New phrases per day<select value={prefs.newPerDay} onChange={e=>update("newPerDay",Number(e.target.value))}>{[0,3,5,8,10,15,20].map(n=><option key={n}>{n}</option>)}</select></label>
      <label>Starting difficulty<select value={prefs.difficulty} onChange={e=>update("difficulty",e.target.value)}>{["Beginner","Intermediate","Advanced"].map(s=><option key={s}>{s}</option>)}</select></label>
      <label>Preferred Spanish<select value={prefs.region} onChange={e=>update("region",e.target.value)}><option value="Mexico">Mexican Spanish</option><option value="Latin America">General Latin American Spanish</option></select></label>
      <label>Conversation corrections<select value={corrections} onChange={e=>{setCorrections(e.target.value);save("conversation.corrections",e.target.value);}}>{["Light","Coach","Detailed"].map(s=><option key={s}>{s}</option>)}</select></label>
      <label>Appearance<select value={prefs.theme} onChange={e=>update("theme",e.target.value)}><option value="system">Device theme</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
      <label><input type="checkbox" checked={prefs.sound} onChange={e=>update("sound",e.target.checked)}/> Answer sound effects</label>
    </div><button className="secondary" onClick={()=>onOpen("Audio Training")}>Audio speed, voice and playlists</button></div>
    <div className="card stack"><span className="eyebrow">Google Gemini</span><h3>AI usage</h3><p>{!owner?"Sign in to see your AI usage.":!usage?"Usage is unavailable.":usage.available?"AI credentials configured.":"AI credentials need configuration."} Paid fallback is disabled.</p>
      {owner && usage && <><div className="grid">{metric("Requests today",usage.today??"—")}{metric("Requests this month",usage.month??"—")}{metric("Cached AI responses",usage.cached??"—")}{metric("Quota errors",usage.quotaErrors??"—")}</div><p>Model · {usage.model||"Unconfigured"}</p></>}
      <label>Your daily request limit<select value={limit} onChange={e=>{const n=Number(e.target.value);setLimit(n);save("aiLimit",n);}}>{Array.from(new Set([0,5,10,15,25,50,100,limit])).sort((a,b)=>a-b).map(n=><option key={n}>{n}</option>)}</select></label>
      <small>The server also enforces a daily ceiling. Provider quotas can be lower.</small>
    </div>
    <div className="card stack"><h3>Account and data</h3><label><span><input type="checkbox" checked={offline} onChange={e=>{const enabled=e.target.checked;setOffline(enabled);localStorage.setItem("shift-offline",enabled?"on":"off");window.dispatchEvent(new Event("shift-offline-preference"));}}/> Download lessons for offline use on this device</span></label><p>{owner?"Signed in as the app owner.":"Studying on this device."}</p>
      <button className="secondary" onClick={()=>onOpen("Phrasebook")}>Phrasebook, export and import</button>
      {owner && <details><summary>Set a sign-in password</summary>
        <form className="stack" onSubmit={async event=>{
          event.preventDefault();
          setSavingPassword(true);
          try {
            await onSetPassword(password);
            setPassword("");
            setPasswordNotice("Password saved. You can now use it on your other devices.");
          } catch { setPasswordNotice("Could not save the password. Sign in again and retry."); }
          finally { setSavingPassword(false); }
        }}>
          <label>New password<input type="password" autoComplete="new-password" minLength={8} required value={password} onChange={e=>setPassword(e.target.value)}/></label>
          <button className="secondary" disabled={savingPassword}>Save password</button>
          <p role="status">{passwordNotice}</p>
        </form>
      </details>}
      {owner?<button className="secondary" onClick={onSignOut}>Sign out</button>:<button className="primary" onClick={()=>onOpen("Sign in")}>Sign in</button>}
    </div>
  </section>;
}
