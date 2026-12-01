import type {Learning, Phrase} from './engine';

export interface Entry extends Phrase {
  added?:number; source?:string; sourceLanguage?:string; deleted?:boolean;
  meanings?:string[]; pronunciation?:string; literal?:string; breakdown?:string;
  grammar?:string; regional?:string; formality?:string; context?:string;
  examples?:string[]; tags?:string[]; interpretations?:string[];
}
export type Backup={version:1;personal:Entry[];overrides:Record<string,Partial<Entry>>;learning:Learning};
const plain=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const safeId=(x:unknown):x is string=>typeof x==='string'&&/^[a-z\d][a-z\d_.:-]{0,120}$/i.test(x)&&!['constructor','prototype'].includes(x);
const validText=(x:unknown):x is string=>typeof x==='string'&&x.length<=12000;
const numeric=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
const time=(x:unknown)=>typeof x==='string'&&Number.isFinite(Date.parse(x));
const levels=[1,2,3];
const skills=['recall','meaning','listening','writing','speaking'];
const fields=['en','es','source','sourceLanguage','category','pronunciation','literal','breakdown','grammar','regional','formality','context'];
const arrays=['alternatives','meanings','examples','tags','interpretations'];
function entry(x:unknown,partial=false):boolean {
  if(!plain(x))return false;
  if(!partial&&(!safeId(x.id)||!validText(x.en)||!x.en.trim()||!validText(x.es)||!x.es.trim()||!validText(x.category)||!levels.includes(Number(x.difficulty))))return false;
  return Object.entries(x).every(([k,v])=>{
    if(k==='id')return safeId(v);
    if(k==='difficulty')return typeof v==='number'&&levels.includes(v);
    if(k==='added')return numeric(v);
    if(['deleted','personal','favorite','urgent'].includes(k))return typeof v==='boolean';
    if(fields.includes(k))return validText(v);
    if(arrays.includes(k))return Array.isArray(v)&&v.every(validText);
    return false;
  });
}
function validate(x:unknown):Backup {
  if(!plain(x)||x.version!==1||!Array.isArray(x.personal)||!x.personal.every(v=>entry(v)&&!/^([rg]\d+)$/i.test(v.id))
    ||!plain(x.overrides)||!Object.entries(x.overrides).every(([k,v])=>safeId(k)&&entry(v,true)&&plain(v)&&(!v.id||v.id===k))
    ||new Set(x.personal.map(p=>p.id)).size!==x.personal.length)throw Error('This file has invalid or duplicate phrase records.');
  const l=x.learning;
  if(!plain(l)||!plain(l.items)||!Array.isArray(l.history))throw Error('This file is missing learning data.');
  for(const [key,item] of Object.entries(l.items)){
    if(!safeId(key)||!skills.includes(key.split(':').at(-1)!)||!plain(item)||!plain(item.card)||!numeric(item.right)||!numeric(item.wrong)||!numeric(item.streak)||!Array.isArray(item.independentDays)||!item.independentDays.every(validText)||!validText(item.lastSession))throw Error('Invalid learning item in backup.');
    const c=item.card;
    if(!time(c.due)||!['stability','difficulty','reps','lapses','scheduled_days','state'].every(k=>numeric(c[k]))||(c.last_review!==undefined&&!time(c.last_review)))throw Error('Invalid review schedule in backup.');
  }
  for(const a of l.history){
    if(!plain(a)||!safeId(a.phraseId)||!skills.includes(String(a.skill))||!validText(a.mode)||!validText(a.session)||!numeric(a.at)||!numeric(a.ms)||!numeric(a.hints)||!['correct','independent','timed'].every(k=>typeof a[k]==='boolean'))throw Error('Invalid review attempt in backup.');
  }
  return x as unknown as Backup;
}
function quote(value:string){return '"'+(/^[=+\-@\t\r]/.test(value)?"'":"")+value.replaceAll('"','""')+'"'}
export function serializeBackup(b:Backup,format:'json'|'csv'){
  if(format==='json')return JSON.stringify(b,null,2);
  const rows=[['kind','id','English','Spanish','data'],['version','1','','','1']];
  for(const p of b.personal)rows.push(['phrase',p.id,p.en,p.es,JSON.stringify(p)]);
  for(const [k,v] of Object.entries(b.overrides))rows.push(['override',k,v.en||'',v.es||'',JSON.stringify(v)]);
  for(const [k,v] of Object.entries(b.learning.items))rows.push(['schedule',k,'','',JSON.stringify(v)]);
  for(const a of b.learning.history)rows.push(['attempt',a.phraseId,'','',JSON.stringify(a)]);
  return rows.map(row=>row.map(quote).join(',')).join('\r\n');
}
function parseCSV(text:string){
  const rows:string[][]=[];let row:string[]=[],cell='',quoted=false;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(c==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}
    else if(c===','&&!quoted){row.push(cell);cell='';}
    else if(/[\r\n]/.test(c)&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell='';}
    else cell+=c;
  }
  if(quoted)throw Error('An unmatched quote was found in the CSV.');
  if(row.length||cell)rows.push([...row,cell]);
  return rows;
}
export function parseBackup(text:string):Backup{
  const raw=text.replace(/^\uFEFF/,'').trim();
  if(raw.startsWith('{'))return validate(JSON.parse(raw));
  const [heading,version,...rows]=parseCSV(raw);
  if(heading?.join('|')!=='kind|id|English|Spanish|data'||version?.[0]!=='version'||version[1]!=='1')throw Error('Choose a Shift Spanish JSON or CSV backup.');
  const b:Backup={version:1,personal:[],overrides:Object.create(null),learning:{items:Object.create(null),history:[]}};
  for(const [kind,id,,,data] of rows){
    if(!safeId(id))throw Error('Invalid record ID in CSV.');
    const v=JSON.parse(data);
    if(kind==='phrase')b.personal.push(v);
    else if(kind==='override')b.overrides[id]=v;
    else if(kind==='schedule')b.learning.items[id]=v;
    else if(kind==='attempt')b.learning.history.push(v);
    else throw Error('Unrecognized CSV record.');
  }
  return validate(b);
}
