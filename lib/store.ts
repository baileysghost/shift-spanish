'use client';
import {get,set,del} from 'idb-keyval';
import type {SupabaseClient} from '@supabase/supabase-js';
type Doc={value:any;version:string;baseVersion:string|null;base:any;dirty:boolean};
const same=(a:any,b:any)=>JSON.stringify(a)===JSON.stringify(b);
function identity(x:any){return x&&typeof x==='object'?(x.id??(x.session&&x.at?[x.session,x.at,x.phraseId,x.skill].join(':'):JSON.stringify(x))):JSON.stringify(x)}
export function reconcile(base:any,local:any,remote:any):any{
 if(same(local,base))return remote;if(same(remote,base)||same(local,remote))return local;
 if(Array.isArray(local)&&Array.isArray(remote)){
 const bm=new Map((Array.isArray(base)?base:[]).map((v:any)=>[identity(v),v])),lm=new Map(local.map(v=>[identity(v),v])),rm=new Map(remote.map(v=>[identity(v),v]));
 return Array.from(new Set([...rm.keys(),...lm.keys()])).filter(k=>!bm.has(k)||(lm.has(k)&&rm.has(k))).map(k=>lm.has(k)&&rm.has(k)?reconcile(bm.get(k),lm.get(k),rm.get(k)):(lm.get(k)??rm.get(k)));
 }
 if(local&&remote&&typeof local==='object'&&typeof remote==='object'){
 if(local.card&&remote.card)return new Date(local.card.last_review).getTime()>=new Date(remote.card.last_review).getTime()?local:remote;
 const merged:Record<string,unknown>={};for(const k of new Set([...Object.keys(remote),...Object.keys(local)])){
 if(base&&k in base&&(!(k in local)||!(k in remote)))continue;
 merged[k]=k in local&&k in remote?reconcile(base?.[k],local[k],remote[k]):(local[k]??remote[k]);}return merged;
 }
 return local;
}
export class StudyStore {
 docs:Record<string,Doc>={};private writes=Promise.resolve();private syncing=false;private active=true;
 constructor(public uid:string,private db:SupabaseClient|null,private change:()=>void,private status:(s:string)=>void){}
 async load(){if(this.uid!=='guest')this.docs=await get('shift:'+this.uid)||{};this.change()}
 read=(k:string)=>this.docs[k]?.value;
 private persist(){if(this.uid==='guest'||!this.active)return Promise.resolve();const snap=structuredClone(this.docs);this.writes=this.writes.catch(()=>{}).then(()=>set('shift:'+this.uid,snap));return this.writes;}
 save=(key:string,value:any)=>{if(!this.active)return;const prior=this.docs[key];this.docs[key]={value,version:crypto.randomUUID(),baseVersion:prior?.baseVersion??null,base:prior?.base??null,dirty:true};this.change();void this.persist().then(()=>this.sync()).catch(()=>this.status('Device storage unavailable'));};
 async close(clear=false){this.active=false;await this.writes.catch(()=>{});if(clear)await del('shift:'+this.uid);}
 async sync(){
 if(!this.active||this.syncing||!this.db||this.uid==='guest'||!navigator.onLine)return;
 this.syncing=true;
 try{
 const db=this.db;const {data,error}=await db.from('study_documents').select('key,value,version').eq('user_id',this.uid);if(error)throw error;if(!this.active)return;
 for(const d of data||[]){const old=this.docs[d.key];if(!old?.dirty)this.docs[d.key]={value:d.value,base:d.value,baseVersion:d.version,version:d.version,dirty:false};}
 for(const key of Object.keys(this.docs)){if(!this.active)return;const doc=this.docs[key];if(!doc.dirty)continue;
 const remote=data?.find(d=>d.key===key);const value=remote&&remote.version!==doc.baseVersion?reconcile(doc.base,doc.value,remote.value):doc.value;
 const payload={user_id:this.uid,key,value,version:doc.version,updated_at:new Date().toISOString()};
 const result=remote?await db.from('study_documents').update(payload).eq('user_id',this.uid).eq('key',key).eq('version',remote.version).select('version').maybeSingle():await db.from('study_documents').insert(payload).select('version').single();
 if(result.error||!result.data)throw new Error('Concurrent update');
 if(this.docs[key].version===doc.version)this.docs[key]={value,base:value,baseVersion:doc.version,version:doc.version,dirty:false};
 else this.docs[key]={...this.docs[key],base:value,baseVersion:doc.version};
 }
 await this.persist();if(this.active){this.change();this.status('Synced');}
 }catch{if(this.active)this.status('Saved on device · sync pending')}finally{this.syncing=false;}
 }
}
