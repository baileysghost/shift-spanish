'use client';
import {useState,type FormEvent} from 'react';
import {Bookmark,Check,ChevronDown,Headphones,Plus,Search,Star,Volume2,Zap} from 'lucide-react';
import {clean,dueSkill,emptyLearning,mastery,type Learning,type Phrase} from '../lib/engine';
import {say} from '../lib/speech';
import {parseBackup,serializeBackup,type Entry,type Backup} from '../lib/phrase-file';

type Props={
  mode:string;initial:string;phrases:Phrase[];read:(key:string)=>any;
  save:(key:string,value:any)=>void;onPractice:(phrases:Phrase[])=>void;
  ai:(kind:string,input:string)=>Promise<any>;
};
const label=['','Beginner','Intermediate','Advanced'];
const details: [keyof Entry,string][]=[['pronunciation','Pronunciation'],['meanings','Alternative meanings'],['literal','Literal meaning'],['breakdown','Word by word'],['grammar','Grammar'],['regional','Regional usage'],['formality','Formality'],['context','At the restaurant'],['examples','In conversation'],['interpretations','Possible interpretations'],['tags','Tags']];
function similar(a:string,b:string){
  const words=(s:string)=>new Set(clean(s).split(' ').filter(Boolean));
  const x=words(a),y=words(b);
  const common=[...x].filter(v=>y.has(v)).length;
  return common>=3&&common/new Set([...x,...y]).size>=0.7;
}
function download(name:string,data:string,format:'json'|'csv'){
  const url=URL.createObjectURL(new Blob([data],{type:format==='json'?'application/json':'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),5000);
}
function field(labelText:string,options:string[],value:string,onChange:(v:string)=>void){
  return <label>{labelText}<select value={value} onChange={e=>onChange(e.target.value)}>{options.map(o=><option key={o}>{o}</option>)}</select></label>;
}
export function Book({mode,initial,phrases,read,save,onPractice,ai}:Props){
  const translate=mode==='Translate & Save';
  const personal=(read('personal')||[]) as Entry[];
  const overrides=(read('overrides')||{}) as Record<string,Partial<Entry>>;
  const learning=(read('learning')||emptyLearning()) as Learning;
  const merged=new Map<string,Entry>();
  for(const p of [...phrases,...personal])if(!overrides[p.id]?.deleted)merged.set(p.id,{...p,...overrides[p.id]});
  const all=Array.from(merged.values());
  const [source,setSource]=useState(initial||''),[direction,setDirection]=useState('English → Spanish');
  const [busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[opened,setOpened]=useState('');
  const [search,setSearch]=useState(''),[category,setCategory]=useState('All categories'),[difficulty,setDifficulty]=useState('All levels'),[filter,setFilter]=useState('All phrases');
  const [limit,setLimit]=useState(20),[selection,setSelection]=useState<string[]>([]);
  const [editor,setEditor]=useState<Entry|null>(null),[remove,setRemove]=useState('');
  const [backup,setBackup]=useState<Backup|null>(null);
  const selected=all.filter(p=>selection.includes(p.id));
  const exact=(v:string,p:Entry)=>[p.en,p.es,...p.alternatives||[]].some(s=>clean(s)===clean(v));
  const audio=(p:Entry,rate=1)=>say(p.es,'es-MX',rate,read('settings')?.voice).catch(e=>setNotice(e.message));
  function update(p:Entry,changes:Partial<Entry>){
    if(personal.some(v=>v.id===p.id))save('personal',personal.map(v=>v.id===p.id?{...v,...changes}:v));
    else save('overrides',{...overrides,[p.id]:{...overrides[p.id],...changes}});
  }
  function store(p:Entry){
    const existing=all.find(v=>v.id===p.id||(clean(v.en)===clean(p.en)&&clean(v.es)===clean(p.es)));
    if(existing){update(existing,{...p,id:existing.id,personal:true,added:existing.added||Date.now()});setOpened(existing.id);}
    else{save('personal',[{...p,personal:true,added:Date.now()},...personal]);setOpened(p.id);}
  }
  async function translateText(e:FormEvent){
    e.preventDefault();
    const text=source.trim();if(!text||busy)return;
    const cached=all.find(p=>p.sourceLanguage===direction&&p.source&&clean(p.source)===clean(text));
    if(cached){setOpened(cached.id);setNotice('Opened your saved translation.');return;}
    setBusy(true);setNotice('');
    try{
      const result=await ai('translate',direction+'\n'+text);
      const existing=all.find(p=>clean(p.en)===clean(result.en)&&clean(p.es)===clean(result.es));
      const related=all.find(p=>p.id!==existing?.id&&(similar(p.es,result.es)||similar(p.en,result.en)));
      store({...result,id:existing?.id||crypto.randomUUID(),personal:true,source:text,sourceLanguage:direction,urgent:existing?.urgent||Boolean(initial)});
      setNotice(related?'Saved. A related expression in your book is “'+related.es+'”.':existing?'Saved the full translation to your existing phrase.':'Translation saved to your phrasebook.');
    }catch(error){
      const local=all.find(p=>exact(text,p));
      if(local){store({...local,source:text,sourceLanguage:direction});setNotice('AI is unavailable. Saved the matching bundled or previously studied expression.');}
      else setNotice(error instanceof Error?error.message:'Translation unavailable. You can still add a phrase manually.');
    }finally{setBusy(false);}
  }
  function edit(p?:Entry){
    setEditor(p?{...p}:{id:crypto.randomUUID(),en:'',es:'',personal:true,category:'My phrases',difficulty:1});setNotice('');
  }
  function commitEdit(e:FormEvent){
    e.preventDefault();if(!editor)return;
    const p={...editor,en:editor.en.trim(),es:editor.es.trim(),category:editor.category.trim()||'My phrases',alternatives:editor.alternatives?.map(v=>v.trim()).filter(Boolean)};
    if(!p.en||!p.es){setNotice('Enter both the English and Spanish phrase.');return;}
    const collision=all.find(v=>v.id!==p.id&&clean(v.en)===clean(p.en)&&clean(v.es)===clean(p.es));
    if(collision){setOpened(collision.id);setNotice('That phrase is already saved.');return;}
    const existing=merged.get(p.id);
    if(existing)update(existing,p);else store(p);
    setEditor(null);setOpened(p.id);
    const related=all.find(v=>v.id!==p.id&&(similar(p.en,v.en)||similar(p.es,v.es)));
    setNotice(related?'Saved. Similar expression: '+related.es:'Phrase saved.');
  }
  const cats=[...new Set(all.map(p=>p.category))].sort();
  const filtered=all.filter(p=>{
    if(search&&!clean(p.en+' '+p.es+' '+(p.tags||[]).join(' ')).includes(clean(search)))return false;
    if(category!=='All categories'&&category!==p.category)return false;
    if(difficulty!=='All levels'&&difficulty!==label[p.difficulty])return false;
    switch(filter){
      case 'Personal':return p.personal;
      case 'Curriculum':return !p.personal;
      case 'Favorites':return p.favorite;
      case 'Urgent for work':return p.urgent;
      case 'Due for review':return !!dueSkill(learning,p.id);
      case 'Mastered':return mastery(learning,p.id);
      case 'Learning':return !mastery(learning,p.id)&&Object.keys(learning.items).some(k=>k.startsWith(p.id+':'));
      case 'Recently added':return !!p.added&&Date.now()-p.added<7*86400000;
      default:return true;
    }
  }).sort((a,b)=>(b.added||0)-(a.added||0));
  const buttonRow={display:'flex',flexWrap:'wrap' as const,gap:8,alignItems:'center'};
  function renderEntry(p:Entry,expanded:boolean){
    return <article key={p.id} className="card stack">
      <div style={{...buttonRow,justifyContent:'space-between'}}><span className="eyebrow">{p.personal?'Personal':'Curriculum'} · {p.category}</span>
      {!translate&&<label style={buttonRow}><input style={{width:'auto'}} type="checkbox" aria-label={'Select '+p.en} checked={selection.includes(p.id)} onChange={e=>setSelection(e.target.checked?[...selection,p.id]:selection.filter(id=>id!==p.id))}/>Select</label>}</div>
      <div><h3 lang="es">{p.es}</h3><p>{p.en}</p></div>
      <div style={buttonRow}>
        <button className="secondary" onClick={()=>audio(p)}><Volume2 size={16}/> Listen</button>
        <button className="secondary" aria-label={'Favorite '+p.es} aria-pressed={!!p.favorite} onClick={()=>update(p,{favorite:!p.favorite})}><Star size={16} fill={p.favorite?'currentColor':'none'}/>{p.favorite?'Favorited':'Favorite'}</button>
        <button className="secondary" onClick={()=>onPractice([p])}>Practice</button>
        {!translate&&<button className="secondary" aria-expanded={expanded} onClick={()=>setOpened(expanded?'':p.id)}>Details <ChevronDown size={15}/></button>}
      </div>
      {expanded&&<div className="stack">
        <p>{label[p.difficulty]} · {mastery(learning,p.id)?'Mastered':dueSkill(learning,p.id)?'Due for review':'In your collection'}</p>
        {p.alternatives?.length? <div><strong>Other ways to say it</strong><ul>{p.alternatives.map((s,i)=><li key={i} lang="es">{s}</li>)}</ul></div>:null}
        {details.map(([k,title])=>{const v=p[k];if(!v||Array.isArray(v)&&!v.length)return null;return <div key={k}><strong>{title}</strong>{Array.isArray(v)?<ul>{v.map((line,i)=><li key={i}>{line}</li>)}</ul>:<p>{String(v)}</p>}</div>})}
        <div style={buttonRow}>
          <button className="secondary" onClick={()=>audio(p,0.72)}><Headphones size={16}/> Slow audio</button>
          <button className="secondary" aria-pressed={!!p.urgent} onClick={()=>update(p,{urgent:!p.urgent})}><Zap size={16}/>{p.urgent?'Urgent for work':'Mark urgent'}</button>
          <button className="secondary" onClick={()=>edit(p)}>Edit phrase</button>
          <button className="secondary" onClick={()=>setRemove(p.id)}>Delete</button>
        </div>
        {remove===p.id&&<div><p>Remove this phrase from your collection?</p><div style={buttonRow}><button className="secondary" onClick={()=>{if(personal.some(x=>x.id===p.id))save('personal',personal.filter(x=>x.id!==p.id));else update(p,{deleted:true});setRemove('');setOpened('');setNotice('Phrase removed.')}}>Remove phrase</button> <button className="secondary" onClick={()=>setRemove('')}>Keep phrase</button></div></div>}
      </div>}
    </article>;
  }
  const backupData=():Backup=>({version:1,personal,overrides,learning});
  return <section className="stack">
    {translate&&<form className="card stack" onSubmit={translateText}>
      <span className="eyebrow">Translate &amp; Save</span><h2>What did you hear on shift?</h2>
      {field('Direction',['English → Spanish','Spanish → English'],direction,setDirection)}
      <label>{direction.startsWith('English')?'What do you want to say?':'What did it sound like?'}<textarea required maxLength={1200} rows={3} placeholder={direction.startsWith('English')?'Can you cover my section?':'Write it the way you remember it…'} value={source} onChange={e=>setSource(e.target.value)}/></label>
      <button className="primary" disabled={busy||!source.trim()}>{busy?'Translating…':'Translate & save'} <Bookmark size={16}/></button>
    </form>}
    {!translate&&<div className="card stack"><span className="eyebrow">Phrasebook</span><h2>Your collection</h2>
      <label><Search size={16}/> Search in English or Spanish<input type="search" value={search} onChange={e=>{setSearch(e.target.value);setLimit(20)}} placeholder="Find a phrase"/></label>
      <div className="grid">{field('Collection',['All phrases','Personal','Curriculum','Favorites','Urgent for work','Due for review','Mastered','Learning','Recently added'],filter,setFilter)}{field('Category',['All categories',...cats],category,setCategory)}{field('Difficulty',['All levels',...label.slice(1)],difficulty,setDifficulty)}</div>
      <div style={buttonRow}><button className="primary" onClick={()=>edit()}><Plus size={16}/> Add phrase</button>
      <button className="secondary" disabled={!selected.length} onClick={()=>onPractice(selected)}>Practice selected ({selected.length})</button>
      {selected.length>0&&<button className="secondary" onClick={()=>setSelection([])}>Clear selection</button>}</div>
    </div>}
    {translate&&<button className="secondary" onClick={()=>edit()}><Plus size={16}/> Add a phrase manually</button>}
    {!!notice&&<p role="status" className="card">{notice}</p>}
    {editor&&<form className="card stack" onSubmit={commitEdit}><span className="eyebrow">Phrase editor</span>
      {(['en','es','category'] as const).map(k=><label key={k}>{{en:'English',es:'Spanish',category:'Category'}[k]}<input required maxLength={1000} value={editor[k]} onChange={e=>setEditor({...editor,[k]:e.target.value})}/></label>)}
      {field('Difficulty',label.slice(1),label[editor.difficulty],v=>setEditor({...editor,difficulty:label.indexOf(v)}))}
      <label>Alternative translations, one per line<textarea value={editor.alternatives?.join('\n')||''} onChange={e=>setEditor({...editor,alternatives:e.target.value.split('\n')})}/></label>
      <div style={buttonRow}><button className="primary"><Check size={16}/> Save phrase</button><button type="button" className="secondary" onClick={()=>setEditor(null)}>Cancel</button></div>
    </form>}
    {translate?(opened&&merged.has(opened)?renderEntry(merged.get(opened)!,true):null):<>
      <p>{filtered.length} {filtered.length===1?'phrase':'phrases'}{selected.length?' · '+selected.length+' selected':''}</p>
      <div className="stack">{filtered.slice(0,limit).map(p=>renderEntry(p,opened===p.id))}</div>
      {filtered.length>limit&&<button className="secondary" onClick={()=>setLimit(limit+20)}>Show more phrases</button>}
      {!filtered.length&&<p className="card">No phrases match your filters.</p>}
      <details className="card"><summary>Export or restore learning data</summary><section className="stack"><p>Back up personal phrases, curriculum edits, review history and schedules.</p>
        <div style={buttonRow}>{(['json','csv'] as const).map(f=><button key={f} className="secondary" onClick={()=>download('shift-spanish-'+new Date().toISOString().slice(0,10)+'.'+f,serializeBackup(backupData(),f),f)}>Export {f.toUpperCase()}</button>)}</div>
        <label>Choose a backup<input type="file" accept=".json,.csv" onChange={async e=>{const f=e.target.files?.[0];e.target.value='';setBackup(null);if(!f)return;try{if(f.size>25*1024*1024)throw Error('Choose a file under 25 MB.');setBackup(parseBackup(await f.text()));}catch(err){setNotice(err instanceof Error?err.message:'Unable to read backup.');}}}/></label>
        {backup&&<div><p>Replace your collection and review history with {backup.personal.length} personal phrases and {backup.learning.history.length} review attempts from this backup?</p><div style={buttonRow}><button className="primary" onClick={()=>{save('personal',backup.personal);save('overrides',backup.overrides);save('learning',backup.learning);setBackup(null);setSelection([]);setNotice('Backup restored.')}}>Restore backup</button><button className="secondary" onClick={()=>setBackup(null)}>Cancel</button></div></div>}
      </section></details>
    </>}
  </section>;
}
export default Book;
