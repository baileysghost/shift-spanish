import test from 'node:test';
import assert from 'node:assert/strict';
import {reconcile} from '../lib/store';
test('concurrent edits preserve phrases from both devices and confirmed deletions',()=>{
 const base=[{id:'a',en:'Hi'},{id:'b',en:'Yes'}],local=[{id:'b',en:'Yep'},{id:'c',en:'Bye'}],remote=[...base,{id:'d',en:'Thanks'}];
 assert.deepEqual(reconcile(base,local,remote).sort((a:{id:string},b:{id:string})=>a.id.localeCompare(b.id)),[{id:'b',en:'Yep'},{id:'c',en:'Bye'},{id:'d',en:'Thanks'}]);
});
test('independent fields merge and repeated synchronization is idempotent',()=>{
 const v=reconcile({goal:5,sound:false},{goal:10,sound:false},{goal:5,sound:true});assert.deepEqual(v,{goal:10,sound:true});assert.deepEqual(reconcile(v,v,v),v);
});
