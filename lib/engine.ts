import {createEmptyCard, fsrs, Rating, type CardInput} from 'ts-fsrs';

export type Phrase = {id:string; en:string; es:string; category:string; difficulty:number; urgent?:boolean; personal?:boolean; favorite?:boolean; alternatives?:string[]};
export type Skill = 'recall'|'meaning'|'listening'|'writing'|'speaking';
export type Attempt = {session:string; phraseId:string; skill:Skill; mode:string; at:number; ms:number; correct:boolean; hints:number; independent:boolean; timed:boolean; advanced?:boolean};
export type Item = {card:CardInput; right:number; wrong:number; streak:number; independentDays:string[]; lastSession:string};
export type Learning = {items:Record<string,Item>;history:Attempt[]};
export const emptyLearning = ():Learning=>({items:{},history:[]});
const scheduler = fsrs({enable_fuzz:false});
export const dayKey=(at:number)=>new Date(at).toLocaleDateString('en-CA');
export const clean=(s:string)=>s.toLowerCase().replace(/ñ/g,'~').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/~/g,'ñ').replace(/[¿¡!?.,:;"“”()]/g,'').replace(/[’']/g,"'").replace(/\s+/g,' ').trim();
function comparable(value:string){
  return clean(value).replace(/\bi'm\b/g,'i am').replace(/\bwe're\b/g,'we are').replace(/\bcan't\b/g,'cannot').replace(/\bdon't\b/g,'do not');
}
const variants:Record<string,string[]>={
  'atras':['detras de ti','detras','voy atras'],
  'ya se acabo el pollo':['se nos acabo el pollo','se acabo el pollo','ya no hay pollo'],
  'ya esta el arroz':['esta listo el arroz','ya esta listo el arroz'],
  'necesito un cuchillo limpio':['me hace falta un cuchillo limpio'],
};
export function matches(input:string,answers:string[]){
  const candidate=comparable(input);
  if(!candidate)return false;
  return answers.some(answer=>{
    const target=comparable(answer);
    if(target===candidate||variants[target]?.includes(candidate))return true;
    // Polite requests allow por favor before or after the imperative.
    if(target.endsWith(' por favor'))return candidate==='por favor '+target.slice(0,-10);
    if(target.startsWith('por favor '))return candidate===target.slice(10)+' por favor';
    return false;
  });
}
export function shuffled<T>(arr:T[]):T[]{
  const copy=arr.slice();
  for(let i=copy.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[copy[i],copy[j]]=[copy[j],copy[i]]}
  return copy;
}
const id=(p:string,s:Skill)=>p+':'+s;
const dueTime=(item:Item)=>new Date(item.card.due).getTime();
export function record(state:Learning,input:Attempt){
  const key=id(input.phraseId,input.skill),previous=state.items[key];
  const eligible=!input.timed && previous?.lastSession!==input.session && (!previous||dueTime(previous)<=input.at);
  const attempt={...input,advanced:eligible}, history=[...state.history,attempt];
  if(!eligible)return {learning:{...state,history},xp:0};
  const grade=!input.correct?Rating.Again:input.hints||!input.independent?Rating.Hard:Rating.Good;
  const next=scheduler.next(previous?.card??createEmptyCard(input.at),input.at,grade).card;
  const card:CardInput={...next,due:next.due.toISOString(),last_review:next.last_review?.toISOString()};
  const passed=input.correct&&input.independent&&!input.hints;
  const days=new Set(previous?.independentDays||[]);
  if(passed)days.add(dayKey(input.at));
  const item:Item={card,right:(previous?.right||0)+Number(input.correct),wrong:(previous?.wrong||0)+Number(!input.correct),streak:passed?(previous?.streak||0)+1:0,independentDays:[...days],lastSession:input.session};
  return {learning:{items:{...state.items,[key]:item},history},xp:passed?12:input.correct?4:0};
}
function byPhrase(state:Learning){
  const map=new Map<string,[Skill,Item][]>();
  for(const [key,item] of Object.entries(state.items)){
    const at=key.lastIndexOf(':'), p=key.slice(0,at), skill=key.slice(at+1) as Skill;
    const entries=map.get(p)||[];entries.push([skill,item]);map.set(p,entries);
  }
  return map;
}
export function mastery(state:Learning,p:string){
  return (['recall','writing','speaking'] as Skill[]).some(skill=>{
    const item=state.items[id(p,skill)];return item && item.streak>=2 && item.independentDays.length>=3 && item.card.stability>=7;
  });
}
export function priority(phrases:Phrase[],state:Learning,now=Date.now()){
  const index=byPhrase(state), recent=state.history.filter(a=>!a.timed).slice(-20), accuracy=recent.length?recent.filter(a=>a.correct).length/recent.length:0.5;
  const target=accuracy>.85?3:accuracy>.6?2:1;
  return phrases.map((p,i)=>{
    const items=index.get(p.id)||[],nearest=Math.min(...items.map(([,item])=>dueTime(item)));
    const failed=items.reduce((count,[,item])=>count+item.wrong,0);
    const tier=nearest<=now?0:p.urgent?1:failed?2:p.personal?3:!items.length?4:5;
    return {p,i,tier,score:tier===0?nearest:tier===2?-failed:Math.abs(p.difficulty-target)};
  }).sort((a,b)=>a.tier-b.tier||a.score-b.score||a.i-b.i).map(({p})=>p);
}
export function dueSkill(state:Learning,phraseId:string,now=Date.now()):Skill|undefined{
  const options=(['recall','meaning','listening','writing','speaking'] as Skill[]).filter(s=>state.items[id(phraseId,s)]&&dueTime(state.items[id(phraseId,s)])<=now);
  return options.sort((a,b)=>dueTime(state.items[id(phraseId,a)])-dueTime(state.items[id(phraseId,b)]))[0];
}
export function daily(phrases:Phrase[],state:Learning,minutes:number,newLimit:number,now=Date.now()){
  const ordered=priority(phrases,state,now), seen=byPhrase(state), recent=state.history.filter(a=>a.advanced).slice(-20);
  const today=new Set(state.history.filter(a=>a.advanced&&dayKey(a.at)===dayKey(now)).map(a=>a.phraseId));
  const before=new Set(state.history.filter(a=>a.advanced&&dayKey(a.at)!==dayKey(now)).map(a=>a.phraseId));
  const introduced=[...today].filter(p=>!before.has(p)).length;
  const due=ordered.filter(p=>dueSkill(state,p.id,now)).length,capacity=Math.max(2,Math.ceil(minutes*1.6));
  const accuracy=recent.length?recent.filter(a=>a.correct).length/recent.length:.8;
  let newLeft=Math.max(0,Math.min(capacity-due,newLimit-introduced,Math.ceil(minutes/3),accuracy<.65?3:10));
  const candidates=ordered.filter(p=>{
    if(seen.has(p.id))return true;
    if(!newLeft)return false;
    newLeft--;return true;
  });
  // Alternate retrieval contexts while preserving each scheduling priority tier.
  const dueGroup=candidates.filter(p=>dueSkill(state,p.id,now));
  const remaining=candidates.filter(p=>!dueSkill(state,p.id,now));
  const urgent=remaining.filter(p=>p.urgent);
  const rest=remaining.filter(p=>!p.urgent);
  return [...dueGroup,...urgent,...rest].slice(0,capacity);
}
export function summary(state:Learning|undefined,phrases:Phrase[],now=Date.now()){
  const s=state||emptyLearning(),entries=byPhrase(s), valid=new Set(phrases.map(p=>p.id));
  const attempts=s.history.filter(a=>!a.timed&&valid.has(a.phraseId));
  const percent=(a:Attempt[])=>a.length?Math.round(a.filter(x=>x.correct).length*100/a.length):0;
  const stats=new Map<string,Attempt[]>(),categories=new Map(phrases.map(p=>[p.id,p.category]));
  for(const a of attempts){const c=categories.get(a.phraseId)!;const group=stats.get(c)||[];group.push(a);stats.set(c,group)}
  const ranks=[...stats].filter(([,a])=>a.length>=3).sort((a,b)=>percent(a[1])-percent(b[1]));
  const learned=phrases.filter(p=>entries.has(p.id)),restaurant=phrases.filter(p=>/^r\d/i.test(p.id));
  const cards=learned.flatMap(p=>entries.get(p.id)!.map(([,i])=>i.card));
  return {studied:learned.length,mastered:learned.filter(p=>mastery(s,p.id)).length,due:learned.filter(p=>dueSkill(s,p.id,now)).length,listening:percent(attempts.filter(a=>a.skill==='listening')),speaking:percent(attempts.filter(a=>a.skill==='speaking'&&a.independent)),accuracy:percent(attempts.filter(a=>a.independent&&!a.hints)),readiness:restaurant.length?Math.round(100*restaurant.filter(p=>mastery(s,p.id)).length/restaurant.length):0,minutes:Math.round(s.history.reduce((n,a)=>n+a.ms,0)/60000),retention:cards.length?Math.round(100*cards.reduce((n,c)=>n+scheduler.retrievability(c,now),0)/cards.length):0,weak:ranks[0]?.[0]||'',strong:ranks.at(-1)?.[0]||''};
}
