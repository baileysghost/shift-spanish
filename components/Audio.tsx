"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { availableVoices, dictate, say, stopSpeaking } from "../lib/speech";

type Phrase = { id: string; en: string; es: string; urgent?: boolean; personal?: boolean };
type Props = {
  mode: string;
  phrases: Phrase[];
  read: (key: string) => unknown;
  save: (key: string, value: unknown) => void;
  onTranslate: (text: string) => void;
};
type Playlist = { id: string; name: string; ids: string[] };
type Order = "English first" | "Spanish first" | "Spanish only";
type Options = { duration: number; order: Order; pause: number; speed: number; slow: boolean; voice: string };
type Step = { line: string; lang?: string; speed?: number };
type Session = {
  id: string; deck: Phrase[]; options: Options; turn: number; step: number; heard: Set<string>;
  elapsed: number; since: number; running: boolean; generation: number;
};
const defaults: Options = { duration: 10, order: "English first", pause: 4, speed: 1, slow: true, voice: "" };
const choices = [5, 10, 20, 30, 60];
const orderChoices: Order[] = ["English first", "Spanish first", "Spanish only"];
const optionKey = "audio.preferences";
const playlistKey = "audio.playlists";
function arrayFrom<T>(value: unknown): T[] { return Array.isArray(value) ? value as T[] : []; }
function freshId() { return crypto.randomUUID(); }
function time(ms: number) {
  const seconds = Math.ceil(Math.max(0, ms) / 1000);
  return Math.floor(seconds / 60) + "m " + String(seconds % 60).padStart(2, "0") + "s";
}
function phraseAt(session: Session) {
  // Every fourth turn retrieves a phrase introduced two new items earlier.
  const group = Math.floor(session.turn / 4);
  const offset = session.turn % 4;
  return session.deck[(group * 3 + (offset === 3 ? 0 : offset)) % session.deck.length];
}
function script(phrase: Phrase, o: Options): Step[] {
  const spanish = { line: phrase.es, lang: "es-MX", speed: o.speed };
  const english = { line: phrase.en, lang: "en-US", speed: 1 };
  const recall = { line: o.order === "Spanish first" ? "Say the meaning in English." : o.order === "Spanish only" ? "Repeat the phrase aloud." : "Say it in Spanish." };
  const steps: Step[] = o.order === "English first" ? [english, recall, spanish] : o.order === "Spanish first" ? [spanish, recall, english] : [spanish, recall];
  if (o.slow) steps.push({ ...spanish, speed: Math.max(0.55, o.speed * 0.75) });
  else if (o.order === "Spanish first") steps.push(spanish);
  steps.push({ line: "Repeat the Spanish phrase." });
  return steps;
}

function Player({ phrases, read, save }: Props) {
  const [options, setOptions] = useState<Options>(() => ({ ...defaults, ...(read(optionKey) as Partial<Options> | null) }));
  const [source, setSource] = useState("all");
  const [playlists, setPlaylists] = useState(() => arrayFrom<Playlist>(read(playlistKey)));
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [filter, setFilter] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [status, setStatus] = useState<"setup" | "playing" | "paused" | "done">("setup");
  const [subtitle, setSubtitle] = useState("");
  const [remaining, setRemaining] = useState(0);
  const [notice, setNotice] = useState("");
  const live = useRef<Session | null>(null);
  const waitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const settlePause = useRef<(() => void) | null>(null);
  function stopTimers() {
    if (waitTimer.current) clearTimeout(waitTimer.current);
    settlePause.current?.();
    settlePause.current = null;
    stopSpeaking();
  }
  useEffect(() => {
    const synth = window.speechSynthesis;
    const load = () => setVoices(availableVoices().filter(v => v.lang.toLowerCase().startsWith("es")));
    load();
    synth?.addEventListener("voiceschanged", load);
    return () => {
      synth?.removeEventListener("voiceschanged", load);
      if (live.current) { live.current.running = false; live.current.generation++; }
      stopTimers();
    };
  }, []);
  const deck = useMemo(() => {
    if (source === "all") return phrases;
    if (source === "personal") return phrases.filter(p => p.personal);
    if (source === "urgent") return phrases.filter(p => p.urgent);
    const ids = playlists.find(p => p.id === source)?.ids ?? [];
    return ids.flatMap(id => phrases.find(p => p.id === id) ?? []);
  }, [source, phrases, playlists]);
  const matches = useMemo(() => phrases.filter(p => (p.en + " " + p.es).toLowerCase().includes(filter.toLowerCase())).slice(0, 40), [phrases, filter]);

  function change<K extends keyof Options>(key: K, value: Options[K]) {
    const next = { ...options, [key]: value };
    setOptions(next); save(optionKey, next);
  }
  function freeze(s: Session) {
    if (s.running) s.elapsed += Math.max(0, Date.now() - s.since);
    s.running = false; s.generation++;
    stopTimers();
    setRemaining(s.options.duration * 60000 - s.elapsed);
  }
  function finish(s: Session) {
    freeze(s);
    if (s.heard.size) save("audio.session." + s.id, { at: new Date().toISOString(), seconds: Math.min(Math.round(s.elapsed / 1000), s.options.duration * 60), phraseIds: [...s.heard] });
    setStatus("done");
  }
  async function run(s: Session) {
    s.running = true; s.since = Date.now();
    const epoch = ++s.generation;
    setStatus("playing"); setNotice("");
    const active = () => live.current === s && s.running && s.generation === epoch;
    try {
      while (active()) {
        if (s.elapsed + Date.now() - s.since >= s.options.duration * 60000) { finish(s); return; }
        const phrase = phraseAt(s);
        const steps = script(phrase, s.options);
        const step = steps[s.step];
        setSubtitle(step.line);
        if (step.lang) await say(step.line, step.lang, step.speed, s.options.voice);
        else await new Promise<void>(resolve => {
          settlePause.current = resolve;
          waitTimer.current = setTimeout(resolve, s.options.pause * 1000);
        });
        if (!active()) return;
        settlePause.current = null;
        s.step++;
        if (s.step >= steps.length) { s.heard.add(phrase.id); s.turn++; s.step = 0; }
      }
    } catch (error) {
      if (!active()) return;
      freeze(s); setStatus("paused"); setNotice(error instanceof Error ? error.message : "Playback paused. Tap resume to continue.");
    }
  }
  useEffect(() => {
    if (status !== "playing") return;
    const tick = setInterval(() => {
      const s = live.current;
      if (s?.running) setRemaining(Math.max(0, s.options.duration * 60000 - s.elapsed - Date.now() + s.since));
    }, 250);
    return () => clearInterval(tick);
  }, [status]);
  function start() {
    if (!deck.length) return;
    const ordered = [...deck];
    if (!playlists.some(p => p.id === source)) {
      for (let i = ordered.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [ordered[i], ordered[j]] = [ordered[j], ordered[i]];
      }
    }
    const s: Session = { id: freshId(), deck: ordered, options: { ...options }, turn: 0, step: 0, heard: new Set(), elapsed: 0, since: 0, running: false, generation: 0 };
    live.current = s; setRemaining(options.duration * 60000); void run(s);
  }
  function storePlaylist() {
    if (!name.trim() || !picked.length) return;
    const item = { name: name.trim(), ids: picked, id: freshId() };
    const next = [...playlists, item];
    save(playlistKey, next); setPlaylists(next); setSource(item.id); setName(""); setPicked([]); setEditing(false);
  }
  if (status === "done") return <section className="card stack"><span className="eyebrow">Audio training</span><h2>Lesson finished</h2><p>{live.current?.heard.size ?? 0} distinct phrases practiced aloud.</p><button className="primary" onClick={() => setStatus("setup")}>Choose another lesson</button></section>;
  if (status !== "setup") return <section className="card stack"><span className="eyebrow">Hands-free audio · {status}</span><h2>{subtitle}</h2><div>{time(remaining)} remaining</div>{notice && <p role="status">{notice}</p>}<button className="primary" onClick={() => {
    const s = live.current; if (!s) return;
    if (s.running) { freeze(s); setStatus("paused"); }
    else void run(s);
  }}>{status === "playing" ? "Pause" : "Resume"}</button><button className="secondary" onClick={() => { if (live.current) finish(live.current); }}>End lesson</button></section>;
  return <section className="card stack">
    <span className="eyebrow">Audio training</span><h2>Hands-free practice</h2>
    <p>Set up before you drive. Listen, answer aloud, then shadow the Spanish voice. Keep the app open for reliable playback. Background and locked-screen playback depend on your device.</p>
    <div className="grid"><label>Phrase source<select value={source} onChange={e => setSource(e.target.value)}><option value="all">All phrases</option><option value="personal">Personal phrasebook</option><option value="urgent">Urgent for work</option>{playlists.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
    <label>Duration<select value={options.duration} onChange={e => change("duration", Number(e.target.value))}>{choices.map(n => <option key={n} value={n}>{n} minutes</option>)}</select></label>
    <label>Language order<select value={options.order} onChange={e => change("order", e.target.value as Order)}>{orderChoices.map(v => <option key={v}>{v}</option>)}</select></label>
    <label>Answer pause<select value={options.pause} onChange={e => change("pause", Number(e.target.value))}>{[2, 4, 6, 8, 10].map(n => <option key={n} value={n}>{n} seconds</option>)}</select></label>
    <label>Spanish speed<select value={options.speed} onChange={e => change("speed", Number(e.target.value))}>{[0.75, 0.9, 1, 1.15, 1.3].map(n => <option key={n} value={n}>{n}×</option>)}</select></label>
    <label>Spanish voice<select value={options.voice} onChange={e => change("voice", e.target.value)}><option value="">Automatic · prefer Mexican Spanish</option>{voices.map(v => <option key={v.voiceURI} value={v.voiceURI}>{v.name} ({v.lang})</option>)}</select></label></div>
    <label><input type="checkbox" checked={options.slow} onChange={e => change("slow", e.target.checked)} /> Repeat slowly</label>
    <button className="primary" disabled={!deck.length} onClick={start}>Start {options.duration}-minute lesson</button>
    {!deck.length && <p role="status">This source has no phrases yet. Choose another source or add a phrase first.</p>}
    <button className="secondary" onClick={() => setEditing(!editing)}>{editing ? "Close playlist editor" : "Create a playlist"}</button>
    {editing && <div className="stack"><label>Playlist name<input maxLength={80} value={name} onChange={e => setName(e.target.value)} /></label><label>Find phrases<input type="search" value={filter} onChange={e => setFilter(e.target.value)} /></label>
    <div style={{ maxHeight: 240, overflowY: "auto" }}>{matches.map(p => <label key={p.id} style={{ display: "block" }}><input type="checkbox" checked={picked.includes(p.id)} onChange={() => setPicked(ids => ids.includes(p.id) ? ids.filter(id => id !== p.id) : [...ids, p.id])} /> {p.es} · {p.en}</label>)}</div>
    <button className="secondary" disabled={!name.trim() || !picked.length} onClick={storePlaylist}>Save playlist ({picked.length})</button></div>}
  </section>;
}

const questions = [
  "What did someone say that you didn’t understand?",
  "What did you want to say but didn’t know how?",
  "What Spanish did you successfully use?",
  "Which situation was difficult?"
];
type Entry = { id: string; at: string; notes: string[] };
function Debrief({ read, save, onTranslate }: Props) {
  const [entries, setEntries] = useState(() => arrayFrom<Entry>(read("debrief.entries")));
  const [notes, setNotes] = useState(["", "", "", ""]);
  const [message, setMessage] = useState("");
  const [mic, setMic] = useState<number | null>(null);
  const stopMic = useRef<(() => void) | null>(null);
  useEffect(() => () => stopMic.current?.(), []);
  function edit(i: number, text: string, append = false) {
    setNotes(values => values.map((v, k) => k === i ? (append ? [v, text].filter(Boolean).join(" ") : text).slice(0, 1000) : v));
  }
  function submit() {
    if (!notes.some(n => n.trim())) return;
    stopMic.current?.(); setMic(null);
    const entry = { id: freshId(), at: new Date().toISOString(), notes: notes.map(n => n.trim()) };
    const next = [entry, ...entries]; save("debrief.entries", next); setEntries(next); setNotes(["", "", "", ""]); setMessage("Debrief saved. Choose a note below to turn it into a practice phrase.");
  }
  return <section className="stack"><div className="card stack"><span className="eyebrow">After work</span><h2>Post-shift debrief</h2>
    <p>Capture one moment while it’s fresh. Fill in whichever prompts apply.</p>
    {questions.map((q, i) => <div key={q}><label htmlFor={"debrief-" + i}>{q}</label><textarea id={"debrief-" + i} value={notes[i]} maxLength={1000} onChange={e => edit(i, e.target.value)} rows={2} />
    <button className="secondary" onClick={() => {
      stopMic.current?.();
      if (mic === i) { setMic(null); return; }
      setMic(i); setMessage("");
      stopMic.current = dictate(s => edit(i, s, true), setMessage, i === 0 || i === 2 ? "es-MX" : "en-US", () => setMic(null));
    }}>{mic === i ? "Stop dictating" : "Dictate in " + (i === 0 || i === 2 ? "Spanish" : "English")}</button></div>)}
    <button className="primary" disabled={!notes.some(n => n.trim())} onClick={submit}>Save debrief</button>{message && <p role="status">{message}</p>}</div>
    {entries.map(e => <article className="card stack" key={e.id}><span className="eyebrow">{new Date(e.at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</span>
      {e.notes.map((n, i) => n ? <div key={i}><strong>{i === 2 ? "Used at work" : questions[i]}</strong><p>{n}</p><button className="secondary" onClick={() => onTranslate(n)}>Translate &amp; practice</button></div> : null)}</article>)}
  </section>;
}
export default function Audio(props: Props) {
  return props.mode === "Post-Shift Debrief" ? <Debrief {...props} /> : <Player {...props} />;
}
