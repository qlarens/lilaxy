import test from 'node:test';
import assert from 'node:assert/strict';
import {seed,loadState,validateState} from '../dist/model.js';
import {createRelease,moveRelease,publishRelease} from '../dist/releases.js';
import {loadReleaseLayout,saveReleaseLayout,releaseDropTarget,mountReleaseDrag} from '../dist/release-interactions.js';

test('manual version order survives reload and undo without changing tasks, links or recorded releases',()=>{
  const state=seed(),p=state.projects[0];
  const versions=['v1','v2','v3','v4'].map(name=>createRelease(p,{name}));
  const task=p.nodes.find(n=>n.type==='tasks').items[0];task.releaseId=versions[1].id;
  publishRelease(p,versions[1].id,'# Frozen report','2026-10-30');
  const before=JSON.stringify(state),content=structuredClone(p),byId=new Map(p.releases.map(r=>[r.id,structuredClone(r)]));
  assert.equal(moveRelease(p,versions[3].id,versions[1].id),true);
  assert.deepEqual(p.releases.map(r=>r.name),['v1','v4','v2','v3']);
  assert.equal(moveRelease(p,versions[0].id,null),true);
  assert.deepEqual(p.releases.map(r=>r.name),['v4','v2','v3','v1']);
  for(const release of p.releases)assert.deepEqual(release,byId.get(release.id));
  assert.deepEqual(p.nodes,content.nodes);assert.deepEqual(p.columns,content.columns);
  assert.equal(validateState(state),true);assert.deepEqual(loadState({getItem:()=>JSON.stringify(state)}).state,state);
  assert.deepEqual(JSON.parse(before).projects[0],content);
});

test('invalid and redundant moves leave order intact; hidden versions retain their relative order',()=>{
  const p=seed().projects[0],versions=['shownA','hiddenA','hiddenB','shownB'].map(name=>createRelease(p,{name}));
  const before=JSON.stringify(p);
  for(const args of [['missing',null],[versions[0].id,'missing'],[versions[0].id,versions[0].id],[versions[0].id,versions[1].id],[versions[3].id,null]])assert.equal(moveRelease(p,...args),false);
  assert.equal(JSON.stringify(p),before);
  moveRelease(p,versions[3].id,versions[0].id);
  assert.deepEqual(p.releases.map(r=>r.name),['shownB','shownA','hiddenA','hiddenB']);
});

const rect=(left,top,width=260,height=230)=>({left,top,width,height,right:left+width,bottom:top+height});
test('insertion targets both sides of cards, rows, row gaps and the end of a filtered collection',()=>{
  const cards=[{id:'a',rect:rect(0,0)},{id:'b',rect:rect(278,0)},{id:'c',rect:rect(0,248)}];
  assert.equal(releaseDropTarget(cards,{x:20,y:100},'grid').beforeId,'a');
  assert.equal(releaseDropTarget(cards,{x:230,y:100},'grid').beforeId,'b');
  assert.equal(releaseDropTarget(cards,{x:510,y:100},'grid').beforeId,'c');
  assert.equal(releaseDropTarget(cards,{x:50,y:490},'grid').beforeId,null);
  const rows=[{id:'a',rect:rect(0,0,600,80)},{id:'b',rect:rect(0,90,600,80)}];
  assert.equal(releaseDropTarget(rows,{x:590,y:10},'list').beforeId,'a');
  assert.equal(releaseDropTarget(rows,{x:10,y:65},'list').beforeId,'b');
  assert.equal(releaseDropTarget(rows,{x:20,y:160},'list').beforeId,null);
  assert.equal(releaseDropTarget([],{x:0,y:0},'grid'),null);
});

test('view preference is independent of workspace data and tolerates unavailable storage',()=>{
  const values=new Map(),storage={getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)};
  assert.equal(loadReleaseLayout(storage),'grid');saveReleaseLayout(storage,'list');assert.equal(loadReleaseLayout(storage),'list');
  saveReleaseLayout(storage,'grid');assert.equal(loadReleaseLayout(storage),'grid');
  assert.equal(loadReleaseLayout({getItem:()=>{throw Error();}}),'grid');
  assert.doesNotThrow(()=>saveReleaseLayout({setItem:()=>{throw Error();}},'list'));
});

function dragFixture(layout='grid'){
  const classes=()=>{const values=new Set();return {add:(...names)=>names.forEach(n=>values.add(n)),remove:(...names)=>names.forEach(n=>values.delete(n)),contains:name=>values.has(name)};};
  const cards=['a','b','c'].map((id,index)=>({dataset:{releaseId:id},classList:classes(),getBoundingClientRect:()=>layout==='list'?rect(0,index*90,600,80):rect(index*278,0)}));
  for(const card of cards)card.closest=selector=>selector==='[data-release-id]'?card:null;
  const handle=card=>({closest:selector=>selector==='[data-release-id]'?card:selector==='[data-release-drag]'?handle(card):selector==='button,a,input,select,textarea'?{matches:()=>true}:null});
  const listeners=new Map(),screen={scrollTop:0,getBoundingClientRect:()=>rect(0,0,1000,600)},moves=[];
  const root={dataset:{layout},classList:classes(),closest:()=>screen,querySelectorAll:()=>cards,contains:target=>cards.includes(target),ownerDocument:{elementFromPoint:()=>cards[2]},addEventListener:(name,fn)=>listeners.set(name,fn),removeEventListener:name=>listeners.delete(name)};
  const dispose=mountReleaseDrag(root,{onMove:(...args)=>moves.push(args)});
  const emit=(name,props={})=>{const event={target:handle(cards[0]),button:0,pointerType:'mouse',dataTransfer:{setData(){}},clientX:600,clientY:25,preventDefault(){this.prevented=true;},stopPropagation(){},stopImmediatePropagation(){this.stopped=true;},...props};listeners.get(name)?.(event);return event;};
  return {cards,root,moves,emit,dispose};
}

test('drag commits once on drop, suppresses accidental opening, and cleans up cancellation and navigation',t=>{
  globalThis.cancelAnimationFrame=()=>{};globalThis.requestAnimationFrame=()=>1;
  t.after(()=>{delete globalThis.cancelAnimationFrame;delete globalThis.requestAnimationFrame;});
  const f=dragFixture();
  f.emit('pointerdown');f.emit('dragstart');assert.equal(f.cards[0].classList.contains('being-dragged'),true);
  f.emit('dragover');assert.deepEqual(f.moves,[]);
  f.emit('drop');assert.deepEqual(f.moves,[['a','c']]);assert.equal(f.root.classList.contains('is-reordering'),false);
  const click=f.emit('click');assert.equal(click.prevented,true);assert.equal(click.stopped,true);
  f.emit('pointerdown');f.emit('dragstart');f.emit('dragend');assert.equal(f.moves.length,1);assert.equal(f.cards[0].classList.contains('being-dragged'),false);
  f.emit('pointerdown');f.emit('dragstart');f.dispose();assert.equal(f.cards[0].classList.contains('being-dragged'),false);
});

test('ordinary clicks, settings controls and external drops do not reorder; keyboard can move a version',t=>{
  globalThis.cancelAnimationFrame=()=>{};
  t.after(()=>{delete globalThis.cancelAnimationFrame;});
  const f=dragFixture('list');
  f.emit('pointerdown');f.emit('drop');assert.deepEqual(f.moves,[]);
  const control={closest:selector=>selector==='[data-release-id]'?f.cards[0]:selector==='button,a,input,select,textarea'?{matches:()=>false}:null};
  f.emit('pointerdown',{target:control});assert.equal(f.emit('dragstart').prevented,true);
  f.emit('drop');assert.deepEqual(f.moves,[]);
  f.emit('keydown',{key:'ArrowDown',altKey:true});assert.deepEqual(f.moves,[['a','c']]);
  f.dispose();
});
