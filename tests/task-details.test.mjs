import test from 'node:test';
import assert from 'node:assert/strict';
import {seed,normalizeBoards,validateState,loadState,createNode,createColumn,moveTask,columnTasks,setTaskCompleted,addBoard,boardColumns,progress,reconcileTasks,validTaskDate} from '../dist/model.js';
import {boardView} from '../dist/views.js';
import {taskFields,taskBadges} from '../dist/task-details.js';
import {translate} from '../dist/i18n.js';
const t=k=>translate('ru',k);
function fixture(){
  const state=seed(),p=state.projects[0],a=p.nodes.find(n=>n.type==='tasks'),b=createNode('tasks','Второй список');p.nodes.push(b);
  const column=p.columns[0];
  for(const item of a.items)moveTask(p,a.id,item.id,column.id);
  b.items.push({id:'other',text:'Другая задача',status:'todo'});moveTask(p,b.id,'other',column.id);
  return {state,p,a,b,column};
}
test('tasks from multiple checklists can be inserted between any neighbors and retain their source identity',()=>{
  const {state,p,a,b,column}=fixture(),ids=()=>columnTasks(p,column.id).map(i=>i.id);
  assert.deepEqual(ids(),['t1','t2','t3','other']);
  assert.equal(moveTask(p,b.id,'other',column.id,{nodeId:a.id,taskId:'t2'}),true);
  assert.deepEqual(ids(),['t1','other','t2','t3']);
  moveTask(p,a.id,'t3',column.id,{nodeId:a.id,taskId:'t1'});assert.deepEqual(ids(),['t3','t1','other','t2']);
  const target=p.columns[1];moveTask(p,b.id,'other',target.id);moveTask(p,a.id,'t1',target.id,{nodeId:b.id,taskId:'other'});
  assert.deepEqual(columnTasks(p,target.id).map(i=>i.id),['t1','other']);
  assert.deepEqual(a.items.map(i=>i.id),['t1','t2','t3']);assert.equal(b.items[0].id,'other');
  assert.equal(validateState(state),true);assert.deepEqual(loadState({getItem:()=>JSON.stringify(state)}).state,state);
});
test('insertion identifies tasks by both checklist and task ID, and rejects a missing destination without mutation',()=>{
  const {state,p,a,b,column}=fixture();b.items.push({id:'t2',text:'Повторный ID в другом списке',status:'todo'});moveTask(p,b.id,'t2',column.id);
  moveTask(p,a.id,'t3',column.id,{nodeId:b.id,taskId:'t2'});
  assert.equal(columnTasks(p,column.id).at(-2).id,'t3');assert.equal(columnTasks(p,column.id).at(-1).nodeId,b.id);
  const before=JSON.stringify(state);assert.equal(moveTask(p,a.id,'t1',column.id,{nodeId:b.id,taskId:'missing'}),false);assert.equal(JSON.stringify(state),before);
});
test('legacy tasks acquire a stable column order without losing status, text, or metadata',()=>{
  const {state,p,a,column}=fixture();a.items[0].description='Сохранить';for(const n of p.nodes.filter(n=>n.type==='tasks'))for(const i of n.items)delete i.order;
  const original=a.items.map(({order,...i})=>i);normalizeBoards(state);
  assert.deepEqual(a.items.map(({order,...i})=>i),original);assert.deepEqual(columnTasks(p,column.id).map(i=>i.text),['Собрать требования и гипотезы','Сделать прототип главного экрана','Показать первым пользователям','Другая задача']);
  const once=JSON.stringify(state);normalizeBoards(state);assert.equal(JSON.stringify(state),once);
});
test('completion and reopening retain the task’s column and order independently of the active board',()=>{
  const {state,p,a,column}=fixture(),first=p.activeBoard;addBoard(p,'Другая доска');
  assert.equal(setTaskCompleted(p,a.id,'t1',true),true);assert.equal(a.items[0].status,'done');assert.equal(progress(p).done,1);
  assert.equal(p.columns.find(c=>c.id===a.items[0].columnId).boardId,first);assert.equal(a.items[0].columnId,column.id);assert.equal(a.items[0].order,0);normalizeBoards(state);assert.equal(a.items[0].status,'done');assert.deepEqual(loadState({getItem:()=>JSON.stringify(state)}).state,state);
  setTaskCompleted(p,a.id,'t1',false);assert.equal(a.items[0].columnId,column.id);assert.equal(progress(p).done,0);
  assert.equal(validateState(state),true);assert.ok(boardColumns(p).every(c=>c.id!==a.items[0].columnId));
});
test('description, calendar dates, checklist states and ordering survive persistence and canvas checklist editing',()=>{
  const {state,a}=fixture(),item=a.items[0];Object.assign(item,{description:'Контекст\nПодробности',startDate:'2026-10-30',endDate:'2026-11-02',todos:[{id:'sub-1',text:'Первый шаг',done:true},{id:'sub-2',text:'Второй шаг',done:false}]});
  assert.equal(validateState(state),true);assert.deepEqual(loadState({getItem:()=>JSON.stringify(state)}).state,state);
  const edited=reconcileTasks(a.items.map(i=>i.text).reverse().join('\n'),a.items);assert.deepEqual(edited.find(i=>i.id===item.id),item);
});
test('invalid task metadata is rejected rather than silently imported',()=>{
  for(const metadata of [{completed:'yes'},{order:-1},{order:0.5},{description:42},{startDate:'2026-02-30'},{endDate:'tomorrow'},{startDate:'2026-11-02',endDate:'2026-10-30'},{todos:[{id:'x',text:'A',done:'yes'}]},{todos:[{id:'x',text:'A',done:true},{id:'x',text:'B',done:false}]},{todos:[{id:'x',text:' ',done:false}]}]){
    const state=seed();Object.assign(state.projects[0].nodes.find(n=>n.type==='tasks').items[0],metadata);assert.equal(validateState(state),false,JSON.stringify(metadata));
  }
  assert.equal(validTaskDate('2024-02-29'),true);assert.equal(validTaskDate('2026-02-29'),false);assert.equal(validTaskDate(''),true);
});
test('the board groups completed tasks first while preserving order in each group',()=>{
  const {p,a,b,column}=fixture();
  setTaskCompleted(p,a.id,'t2',true);setTaskCompleted(p,b.id,'other',true);
  const rendered=()=>[...boardView(p,{search:''},t).matchAll(/data-task-id="([^"]+)"/g)].map(match=>match[1]);
  assert.deepEqual(rendered(),['t2','other','t1','t3']);
  moveTask(p,a.id,'t2',column.id,{nodeId:b.id,taskId:'other',after:true});
  assert.deepEqual(rendered(),['other','t2','t1','t3']);
  setTaskCompleted(p,a.id,'t2',false);
  assert.deepEqual(rendered(),['other','t1','t3','t2']);
});
test('task controls and detail badges are accessible, compact, and escape all user content',()=>{
  const {p,a}=fixture(),item=a.items[0];Object.assign(item,{description:'<img src=x>',startDate:'2026-10-30',endDate:'2026-11-02',todos:[{id:'x',text:'<script>alert(1)</script>',done:true}]});item.text='<img src=x onerror=alert(1)>';
  const html=boardView(p,{search:''},t),fields=taskFields(item,t),badges=taskBadges(item,t);
  for(const markup of [html,fields,badges]){assert.ok(!markup.includes('<img'));assert.ok(!markup.includes('<script>'));}
  assert.ok(html.includes('task-card-open'));assert.ok(html.includes('type="checkbox"'));assert.ok(html.includes('Отметить выполненной'));assert.ok(!html.includes('data-task-column'));
  assert.equal((badges.match(/class="task-badge"/g)||[]).length,4);assert.ok(badges.includes('1/1'));assert.ok(fields.includes('type="date"'));
});
