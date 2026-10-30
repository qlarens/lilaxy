import test from 'node:test';
import assert from 'node:assert/strict';
import {seed,addBoard,moveBoard,boardColors,boardProgress,validateState,loadState} from '../dist/model.js';
import {createRelease,publishRelease,boardReleaseSummaries} from '../dist/releases.js';
import {cardBody,boardView} from '../dist/views.js';
import {mountBoardTabDrag} from '../dist/board-interactions.js';
import {translate} from '../dist/i18n.js';
const t=key=>translate('ru',key);

test('board order persists and drives tabs, task cards and release summaries while preserving content and selection',()=>{
  const state=seed(),p=state.projects[0],first=p.boards[0];first.name='PRPG Plugin';
  const second=addBoard(p,'PRPG RP','folder',boardColors[2]),third=addBoard(p,'Website','note',boardColors[3]);
  for(const board of p.boards){const release=createRelease(p,{name:'v1.0',scopeBoardId:board.id});publishRelease(p,release.id,'# '+board.name,'');}
  p.activeBoard=second.id;const before=JSON.stringify(state),content=structuredClone(p),other=structuredClone(state.projects[1]);
  assert.equal(moveBoard(p,third.id,first.id),true);
  assert.deepEqual(p.boards.map(board=>board.name),['Website','PRPG Plugin','PRPG RP']);
  assert.equal(p.activeBoard,second.id);assert.deepEqual(p.nodes,content.nodes);assert.deepEqual(p.columns,content.columns);assert.deepEqual(p.releases,content.releases);assert.deepEqual(state.projects[1],other);
  assert.deepEqual(boardProgress(p).map(board=>board.name),['Website','PRPG Plugin','PRPG RP']);
  assert.deepEqual(boardReleaseSummaries(p).map(board=>board.name),['Website','PRPG Plugin','PRPG RP']);
  const body=cardBody(p.nodes.find(n=>n.type==='tasks'),p,t),tabs=boardView(p,{search:'',releaseFilter:''},t);
  assert.ok(body.indexOf('Website')<body.indexOf('PRPG Plugin'));assert.ok(body.indexOf('PRPG Plugin')<body.indexOf('PRPG RP'));
  assert.ok(tabs.indexOf('title="Website"')<tabs.indexOf('title="PRPG Plugin"'));
  assert.equal(validateState(state),true);assert.deepEqual(loadState({getItem:()=>JSON.stringify(state)}).state,state);
  assert.deepEqual(JSON.parse(before).projects[0],content);
});

test('moving a board to the end works, while invalid and redundant destinations do not mutate data',()=>{
  const p=seed().projects[0],first=p.boards[0],second=addBoard(p,'Second'),third=addBoard(p,'Third');
  const before=JSON.stringify(p);
  for(const args of [['missing',null],[first.id,'missing'],[first.id,first.id],[first.id,second.id],[third.id,null]])assert.equal(moveBoard(p,...args),false);
  assert.equal(JSON.stringify(p),before);assert.equal(moveBoard(p,first.id,null),true);assert.deepEqual(p.boards.map(board=>board.id),[second.id,third.id,first.id]);
});

function fixture(context){
  globalThis.cancelAnimationFrame=()=>{};globalThis.requestAnimationFrame=()=>1;
  context.after(()=>{delete globalThis.cancelAnimationFrame;delete globalThis.requestAnimationFrame;});
  const classes=()=>{const values=new Set();return {add:(...names)=>names.forEach(name=>values.add(name)),remove:(...names)=>names.forEach(name=>values.delete(name)),contains:name=>values.has(name)};};
  const tabs=['a','b','c'].map((id,index)=>({dataset:{id},classList:classes(),getBoundingClientRect:()=>({left:index*130,right:index*130+120,width:120})}));
  for(const tab of tabs)tab.closest=selector=>selector==='.board-tab'?tab:null;
  const handlers=new Map(),moves=[],root={classList:classes(),scrollLeft:0,querySelectorAll:()=>tabs,contains:target=>tabs.includes(target),ownerDocument:{elementFromPoint:()=>tabs[2]},getBoundingClientRect:()=>({left:0,right:400}),addEventListener:(name,fn)=>handlers.set(name,fn),removeEventListener:name=>handlers.delete(name)};
  const dispose=mountBoardTabDrag(root,{onMove:(...args)=>moves.push(args)});
  const emit=(name,values={})=>{const event={target:tabs[0],pointerType:'mouse',button:0,clientX:270,clientY:10,dataTransfer:{setData(){}},preventDefault(){this.prevented=true;},stopPropagation(){},stopImmediatePropagation(){this.stopped=true;},...values};handlers.get(name)?.(event);return event;};
  return {root,tabs,moves,emit,dispose};
}

test('board tab drag commits on drop, suppresses switching after drag and cleans up cancelled gestures',context=>{
  const f=fixture(context);f.emit('drop');assert.deepEqual(f.moves,[]);
  f.emit('pointerdown');f.emit('dragstart');f.emit('dragover');assert.deepEqual(f.moves,[]);
  assert.equal(f.tabs[2].classList.contains('board-drop-before'),true);
  f.emit('drop');assert.deepEqual(f.moves,[['a','c']]);assert.equal(f.root.classList.contains('is-reordering'),false);
  const click=f.emit('click');assert.equal(click.prevented,true);assert.equal(click.stopped,true);
  f.emit('pointerdown');f.emit('dragstart');f.emit('dragover',{clientX:390});assert.equal(f.tabs[2].classList.contains('board-drop-after'),true);
  f.emit('dragend');assert.equal(f.moves.length,1);assert.equal(f.tabs[0].classList.contains('being-dragged'),false);
  f.emit('pointerdown');f.emit('dragstart');f.dispose();assert.equal(f.root.classList.contains('is-reordering'),false);
});

test('keyboard reordering respects tab boundaries and touch gestures do not initiate mouse dragging',context=>{
  const f=fixture(context);
  f.emit('pointerdown',{pointerType:'touch'});assert.equal(f.emit('dragstart').prevented,true);
  f.emit('keydown',{target:f.tabs[0],altKey:true,key:'ArrowLeft'});assert.deepEqual(f.moves,[]);
  f.emit('keydown',{target:f.tabs[1],altKey:true,key:'ArrowLeft'});f.emit('keydown',{target:f.tabs[1],altKey:true,key:'ArrowRight'});
  assert.deepEqual(f.moves,[['b','a'],['b',null]]);f.dispose();
});
