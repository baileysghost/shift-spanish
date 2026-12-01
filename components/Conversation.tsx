"use client";

import { useEffect, useRef, useState } from "react";
import { clean, type Phrase } from "../lib/engine";
import { dictate, say, stopSpeaking } from "../lib/speech";

type Props = {
  ai: (kind: string, input: string) => Promise<unknown>;
  read: (key: string) => unknown;
  save: (key: string, value: unknown) => void;
  onXP: (key: string, points: number) => void;
};
const scenes = [
  ["Talking to a coworker", "¿En qué sección te tocó hoy?", "Which section did you get today?", "Me tocó la sección…"],
  ["Asking the kitchen", "¿Para qué mesa es la orden?", "Which table is the order for?", "Es para la mesa…"],
  ["Introducing yourself", "¡Mucho gusto! ¿Cómo te llamas?", "Nice to meet you! What's your name?", "Me llamo…"],
  ["Weekend plans", "¿Qué hiciste el fin de semana?", "What did you do over the weekend?", "El sábado fui a…"],
  ["Ordering food", "¿Qué se te antoja comer?", "What are you in the mood to eat?", "Se me antojan unos…"],
  ["Meeting new people", "¿De dónde conoces a la gente de aquí?", "How do you know the people here?", "Conozco a…"],
  ["Asking for directions", "¿A dónde quieres llegar?", "Where are you trying to get to?", "Quiero llegar a…"],
  ["A break at work", "¿Ya saliste a tu descanso?", "Have you gone on your break yet?", "Todavía no, voy a salir…"],
  ["Everyday conversation", "¿Qué tal estuvo tu día?", "How was your day?", "Estuvo… porque…"]
] as const;
const levels = ["Beginner", "Intermediate", "Advanced"] as const;
const styles = ["Light", "Coach", "Detailed"] as const;
type Level = typeof levels[number];
type Style = typeof styles[number];
type Pair = { en: string; es: string };
type Reply = {reply: string; english: string; hint: string; correction: string; grammar: string; summary: string; vocabulary: Pair[]};
type Turn = {text: string; reply: Reply};
type Chat = {id: string; scene: number; started: number; finished: boolean; level: Level; style: Style; turns: Turn[]};
const historyKey = "conversation.sessions";
function replyFrom(value: unknown): Reply {
  if (!value || typeof value !== "object") throw new Error("The tutor returned an incomplete reply. Please retry.");
  const obj = value as Record<string, unknown>;
  for (const key of ["reply","english","hint","correction","grammar","summary"]) {
    if (typeof obj[key] !== "string" || (key === "reply" && !(obj[key] as string).trim())) throw new Error("The tutor returned an incomplete reply. Please retry.");
  }
  if (!Array.isArray(obj.vocabulary) || !obj.vocabulary.every(p => p && typeof p.en === "string" && typeof p.es === "string")) throw new Error("The vocabulary was incomplete. Please retry.");
  return obj as Reply;
}
function loadChats(value: unknown): Chat[] {
  if (!Array.isArray(value)) return [];
  return value.filter(chat => chat && typeof chat.id === "string" && scenes[chat.scene as 0] && Array.isArray(chat.turns));
}
function openTurn(scene: number): Reply {
  const [,reply,english,hint] = scenes[scene];
  return {reply,english,hint,correction:"",grammar:"",summary:"",vocabulary:[]};
}
export default function Conversation({ai, read, save, onXP}: Props) {
  const [chats, setChats] = useState(() => loadChats(read(historyKey)));
  const [selected, select] = useState<string | null>(() => chats.find(c => !c.finished)?.id ?? null);
  const [scene, setScene] = useState(0);
  const [level, setLevel] = useState<Level>(()=>{const level=(read("settings") as {difficulty?:Level}|undefined)?.difficulty;return level&&["Beginner","Intermediate","Advanced"].includes(level)?level:"Beginner"});
  const [style, setStyle] = useState<Style>(() => {
    const pref = read("conversation.corrections");
    return styles.includes(pref as Style) ? pref as Style : "Light";
  });
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [listening, setListening] = useState(false);
  const [online, setOnline] = useState(true);
  const stopMic = useRef<(() => void) | null>(null);
  const busy = useRef(false);
  const chat = chats.find(c => c.id === selected);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      stopMic.current?.();
      stopSpeaking();
    };
  }, []);
  function setHistory(next: Chat[]) {
    save(historyKey, next);
    setChats(next);
  }
  function replaceChat(next: Chat) {
    setHistory(chats.map(c => c.id === next.id ? next : c));
  }
  function open(id: string | null) {
    stopMic.current?.(); stopSpeaking(); setListening(false);
    select(id); setNotice(""); setInput("");
  }
  function start() {
    const next: Chat = {id: crypto.randomUUID(), scene, level, style, started: Date.now(), finished: false, turns: []};
    setHistory([next, ...chats]); open(next.id);
  }
  function changeStyle(value: Style) {
    setStyle(value); save("conversation.corrections", value);
    if (chat) replaceChat({...chat,style:value});
  }
  async function submit() {
    const text = input.trim();
    if (!chat || !text || chat.finished || !online || busy.current) return;
    busy.current = true; setPending(true); setNotice("");
    stopMic.current?.(); setListening(false);
    const [topic, opener] = scenes[chat.scene];
    const instruction = {
      topic, opener, startingLevel: chat.level, correctionStyle: chat.style,
      turnsCompleted: chat.turns.length,
      tutoring: "Answer the latest learner message in conversational Mexican Spanish. If the learner handles prior turns independently, introduce one harder expression or follow-up. Simplify after confusion. Light: only correct meaning-blocking errors. Coach: give one useful correction. Detailed: add brief grammar. Provide an English summary of the session so far, an optional reply starter, and useful bilingual expressions. Be explicit when a phrase is ambiguous.",
      recentTurns: chat.turns.slice(-3).map(t => [t.text.slice(0,160),t.reply.reply.slice(0,180)]),
      message: text
    };
    try {
      const reply = replyFrom(await ai("conversation", JSON.stringify(instruction)));
      const turns = [...chat.turns, {text, reply}];
      replaceChat({...chat, turns}); setInput("");
      if (new Set(turns.map(t => clean(t.text))).size >= 3 && turns.length >= 3) {
        onXP("conversation-" + new Date().toLocaleDateString("en-CA"), 12);
      }
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Could not reach the tutor. Your reply is ready to retry.");
    } finally {
      busy.current = false; setPending(false);
    }
  }
  function add(pair: Pair) {
    const value = read("personal");
    const list: Phrase[] = Array.isArray(value) ? value : [];
    if (list.some(p => clean(p.es) === clean(pair.es) && clean(p.en) === clean(pair.en))) {
      setNotice("Already in your phrasebook."); return;
    }
    const phrase: Phrase = {...pair, id: crypto.randomUUID(), category:"Conversation", personal:true, difficulty:levels.indexOf(chat?.level ?? "Beginner") + 1};
    save("personal", [phrase,...list]);
    setNotice("Saved to your phrasebook.");
  }
  function listen(text: string) {
    setNotice(""); void say(text).catch((e: Error) => setNotice(e.message));
  }
  function bubble(reply: Reply, last: boolean) {
    return <div className="stack"><strong lang="es-MX">{reply.reply}</strong><div className="grid">
      <button type="button" className="secondary" onClick={() => listen(reply.reply)}>Listen</button>
      {reply.english && <button type="button" className="secondary" onClick={() => add({es:reply.reply,en:reply.english})}>Save expression</button>}
    </div>{reply.english && <details><summary>English translation</summary><p>{reply.english}</p></details>}
      {last && !chat?.finished && reply.hint && <details><summary>Help me reply</summary><p>{reply.hint}</p></details>}
      {reply.correction && <p><strong>Try saying </strong>{reply.correction}</p>}
      {reply.grammar && <details><summary>Grammar note</summary><p>{reply.grammar}</p></details>}
    </div>;
  }
  if (!chat) return <section className="stack"><div className="card stack">
    <span className="eyebrow">AI Conversation</span><h2>Choose a conversation</h2>
    <label>Situation<select value={scene} onChange={e => setScene(Number(e.target.value))}>{scenes.map(([name],i) => <option key={name} value={i}>{name}</option>)}</select></label>
    <label>Starting level<select value={level} onChange={e => setLevel(e.target.value as Level)}>{levels.map(s => <option key={s}>{s}</option>)}</select></label>
    <label>Corrections<select value={style} onChange={e => changeStyle(e.target.value as Style)}>{styles.map(s => <option key={s}>{s}</option>)}</select></label>
    <button className="primary" onClick={start}>Start conversation</button><small>New tutor replies need internet and available AI requests. Saved conversations can be read offline.</small>
    </div>{chats.length > 0 && <div className="card stack"><h3>Your conversations</h3>{chats.map(c => <button className="secondary" key={c.id} onClick={() => open(c.id)}>{scenes[c.scene][0]} · {new Date(c.started).toLocaleDateString()} · {c.turns.length} replies{c.finished ? " · Finished" : ""}</button>)}</div>}</section>;
  const last = chat.turns.at(-1)?.reply;
  const vocab = [...new Map(chat.turns.flatMap(t => t.reply.vocabulary).map(p => [clean(p.es),p])).values()];
  return <section className="stack"><div className="card stack">
    <span className="eyebrow">AI Conversation · {chat.level}</span><h2>{scenes[chat.scene][0]}</h2>
    {!chat.finished && <label>Corrections<select value={chat.style} disabled={pending} onChange={e => changeStyle(e.target.value as Style)}>{styles.map(s => <option key={s}>{s}</option>)}</select></label>}
    <button className="secondary" disabled={pending} onClick={() => open(null)}>All conversations</button></div>
    <article className="card stack"><span className="eyebrow">Conversation partner</span>{bubble(openTurn(chat.scene),chat.turns.length === 0)}</article>
    {chat.turns.map(({text,reply},i) => <article className="card stack" key={i}><span className="eyebrow">You</span><p lang="es-MX">{text}</p><span className="eyebrow">Conversation partner</span>{bubble(reply,i === chat.turns.length - 1)}</article>)}
    {!chat.finished ? <form className="card stack" onSubmit={e => {e.preventDefault(); void submit();}}><label>Your reply<textarea value={input} maxLength={500} disabled={pending} lang="es-MX" onChange={e => setInput(e.target.value)} placeholder="Escribe en español…" rows={3}/></label>
      <div className="grid"><button className="secondary" type="button" disabled={pending} onClick={() => {
        if (listening) {stopMic.current?.(); setListening(false); return;}
        setNotice(""); setListening(true); stopMic.current = dictate(s => setInput(current => [current,s].filter(Boolean).join(" ").slice(0,500)),setNotice,"es-MX",() => setListening(false));
      }}>{listening ? "Stop microphone" : "Dictate reply"}</button>
      <button className="primary" disabled={pending || !input.trim() || !online}>{pending ? "Waiting for tutor…" : "Send reply"}</button></div>
      {!online && <p role="status">Offline. Reconnect to send a reply.</p>}
      <button className="secondary" type="button" disabled={pending} onClick={() => {stopMic.current?.(); setListening(false); replaceChat({...chat,finished:true});setNotice("");}}>Finish conversation</button></form> :
      <div className="card stack"><span className="eyebrow">Session summary</span><h3>{chat.turns.length} learner {chat.turns.length === 1 ? "reply" : "replies"}</h3>{last?.summary && <p>{last.summary}</p>}{vocab.length > 0 && <><h4>Words to practice</h4>{vocab.map(p => <button key={p.es} className="secondary" onClick={() => add(p)}>Save {p.es} · {p.en}</button>)}</>}</div>}
    {notice && <p className="card" role="status">{notice}</p>}
  </section>;
}
