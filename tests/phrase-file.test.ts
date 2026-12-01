import test from 'node:test';
import assert from 'node:assert/strict';
import {record,emptyLearning} from '../lib/engine';
import {serializeBackup,parseBackup,type Backup} from '../lib/phrase-file';
const phrase={id:'own-one',en:'"Coffee", please.\nThanks!',es:'Un café, por favor.\n¡Gracias!',difficulty:1,category:'Food',personal:true};
const {learning}=record(emptyLearning(),{
  session:'testsession',phraseId:phrase.id,skill:'recall',mode:'practice',at:Date.now(),ms:2000,correct:true,hints:0,independent:true,timed:false,
});
const backup:Backup={version:1,personal:[phrase],overrides:{r012:{favorite:true}},learning};
for(const format of ['json','csv'] as const)test(format+' round-trip preserves bilingual text, flags and FSRS scheduling',()=>{
 const restored=parseBackup(serializeBackup(backup,format));
 assert.deepEqual(JSON.parse(JSON.stringify(restored)),JSON.parse(JSON.stringify(backup)));
});
test('rejects malformed data without changing saved phrases',()=>{
 assert.throws(()=>parseBackup(JSON.stringify({...backup,personal:[{...phrase,es:42}]})));
 assert.throws(()=>parseBackup(JSON.stringify({...backup,learning:{items:{'x:recall':{card:{}}},history:[]}})));
 assert.throws(()=>parseBackup('not a backup'));
});
test('protects spreadsheet formula fields and restores literal text',()=>{
 const data={...backup,personal:[{...phrase,en:'=1+1'}]};
 const csv=serializeBackup(data,'csv');assert.ok(csv.includes('"\'=1+1"'));
 assert.equal(parseBackup(csv).personal[0].en,'=1+1');
});
