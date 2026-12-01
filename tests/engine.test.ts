import test from 'node:test';
import assert from 'node:assert/strict';
import {daily,dueSkill,emptyLearning,matches,mastery,priority,record,summary,type Attempt,type Phrase} from '../lib/engine';
const time=Date.UTC(2026,9,1,12);
const phrase:Phrase={id:'r001',en:'Behind you!',es:'¡Atrás!',category:'Kitchen',difficulty:1};
const phrases=Array.from({length:20},(_,i)=>({...phrase,id:'r'+String(i+1).padStart(3,'0')}));
const attempt:Attempt={session:'one',phraseId:'r001',skill:'writing',mode:'Speak It',at:time,ms:4000,correct:true,hints:0,independent:true,timed:false};
test('FSRS persists scheduling dates and history across serialization',()=>{
  const first=record(emptyLearning(),attempt);
  assert.equal(first.xp,12);
  const stored=JSON.parse(JSON.stringify(first.learning));
  const {card}=stored.items['r001:writing'];
  assert.ok(card.stability>0&&card.difficulty>0);
  assert.equal(dueSkill(stored,'r001',Date.parse(card.due)),'writing');
  const second=record(stored,{...attempt,session:'two',at:Date.parse(card.due)+1});
  assert.equal(second.learning.items['r001:writing'].card.reps,2);
});
test('retries and early successes retain history without increasing XP or advancing cards',()=>{
  const first=record(emptyLearning(),attempt);
  for(const extra of [{at:time+86400000},{session:'two',at:time+10}]){
    const repeated=record(first.learning,{...attempt,...extra});
    assert.equal(repeated.learning.history.length,2);
    assert.equal(repeated.xp,0);
    assert.deepEqual(repeated.learning.items,first.learning.items);
  }
});
test('speed practice never advances mastery; supported responses stay skill-specific',()=>{
  const timed=record(emptyLearning(),{...attempt,timed:true,mode:'Speed Round'});
  assert.equal(timed.xp,0);assert.equal(Object.keys(timed.learning.items).length,0);
  const listening=record(timed.learning,{...attempt,skill:'listening',independent:false});
  assert.equal(listening.xp,4);assert.deepEqual(listening.learning.items['r001:listening'].independentDays,[]);
  assert.equal(mastery(listening.learning,'r001'),false);
});
test('three independent days are needed for mastery; failure schedules a fresh review',()=>{
  let state=emptyLearning();
  for(let day=0;day<4;day++){
    state=record(state,{...attempt,session:String(day),at:time+day*45*86400000}).learning;
    if(day<2)assert.equal(mastery(state,'r001'),false);
  }
  assert.equal(mastery(state,'r001'),true);
  const failed=record(state,{...attempt,at:time+365*86400000,session:'last',correct:false});
  assert.equal(mastery(failed.learning,'r001'),false);assert.equal(failed.learning.items['r001:writing'].wrong,1);
});
test('adaptive list orders due before urgent, caps daily introductions and measures observed progress',()=>{
  let state=record(emptyLearning(),attempt).learning;
  const group=phrases.map((p,i)=>({...p,urgent:i===4}));
  assert.deepEqual(priority(group,state,time+86400000).slice(0,2).map(p=>p.id),['r001','r005']);
  assert.ok(daily(group,state,5,3,time).length<=3);
  state=record(state,{...attempt,session:'b',phraseId:'r002',skill:'listening',independent:false,correct:false}).learning;
  const s=summary(state,group,time+86400000);
  assert.equal(s.studied,2);assert.equal(s.due,2);assert.equal(s.accuracy,100);assert.equal(s.listening,0);
  assert.ok(s.retention>=0&&s.retention<=100);
});
test('answer checks tolerate punctuation and acute accents, preserve ñ and accept curated alternatives',()=>{
  assert.ok(matches('Como estas?',['¿Cómo estás?']));
  assert.ok(matches('¡Aguas!',['¡Cuidado!','¡Aguas!']));
  assert.ok(!matches('ano',['año']));
});
