import test from 'node:test';
import assert from 'node:assert/strict';
import {seed,addBoard,boardColumns,boardProgress,createNode,moveTask,setTaskCompleted,normalizeBoards,loadState} from '../dist/model.js';
import {cardBody,nodeCard} from '../dist/views.js';
import {translate} from '../dist/i18n.js';
const t=key=>translate('ru',key);

test('canvas counts every project board, including empty boards and tasks from different source checklists',()=>{
  const state=seed(),p=state.projects[0],first=p.boards[0],extra=createNode('tasks','Другой список');p.nodes.push(extra);
  extra.items.push({id:'additional',text:'Дополнительная задача',status:'todo'});moveTask(p,extra.id,'additional',p.columns[0].id);
  const second=addBoard(p,'Вторая доска'),secondColumn=boardColumns(p)[0];
  moveTask(p,extra.id,'additional',secondColumn.id);setTaskCompleted(p,extra.id,'additional',true);
  const empty=addBoard(p,'Пустая доска');
  assert.deepEqual(boardProgress(p).map(({id,total,done})=>({id,total,done})),[
    {id:first.id,total:3,done:1},{id:second.id,total:1,done:1},{id:empty.id,total:0,done:0}
  ]);
  assert.equal(extra.items[0].columnId,secondColumn.id);
});

test('a completed task remains in its exact position and keeps contributing to the correct board after reload',()=>{
  const state=seed(),p=state.projects[0],n=p.nodes.find(n=>n.type==='tasks'),item=n.items.find(i=>i.status==='doing');
  const location={columnId:item.columnId,order:item.order};
  setTaskCompleted(p,n.id,item.id,true);normalizeBoards(state);
  assert.deepEqual({columnId:item.columnId,order:item.order},location);assert.equal(boardProgress(p)[0].done,2);
  const restored=loadState({getItem:()=>JSON.stringify(state)}).state;assert.equal(boardProgress(restored.projects[0])[0].done,2);
  setTaskCompleted(p,n.id,item.id,false);normalizeBoards(state);
  assert.deepEqual({columnId:item.columnId,order:item.order},location);assert.equal(item.status,'doing');assert.equal(boardProgress(p)[0].done,1);
});

test('canvas task cards contain compact board rows, correct totals and no individual checklist controls',()=>{
  const state=seed(),p=state.projects[0],n=p.nodes.find(n=>n.type==='tasks');addBoard(p,'<img src=x onerror=alert(1)>');
  const body=cardBody(n,p,t),card=nodeCard(n,p,t,null);
  assert.equal((body.match(/class="canvas-board-row"/g)||[]).length,2);
  assert.ok(body.includes('1/3'));assert.ok(body.includes('0/0'));assert.ok(body.includes('&lt;img'));assert.ok(!body.includes('<img'));
  assert.ok(!body.includes('type="checkbox"'));assert.ok(!body.includes(n.items[0].text));assert.ok(!card.includes('card-count'));
  assert.ok(body.includes('data-action="open-board"'));
});
