import test from 'node:test';
import assert from 'node:assert/strict';
import { seed,loadState,validateState,normalizeBoards,createColumn,columnStatus,moveTask,renameColumn,deleteColumn,statusColumn,progress,reconcileTasks } from '../dist/model.js';
import { boardView } from '../dist/views.js';
import { translate } from '../dist/i18n.js';

const fixture=()=>{const state=seed(),p=state.projects[0],n=p.nodes.find(n=>n.type==='tasks');return {state,p,n};};

test('legacy workspaces migrate without losing task identity, order or status',()=>{
  const state=seed();
  for(const p of state.projects){delete p.columns;for(const n of p.nodes.filter(n=>n.type==='tasks'))for(const item of n.items)delete item.columnId;}
  const original=structuredClone(state),result=loadState({getItem:()=>JSON.stringify(state)});
  assert.equal(result.error,undefined);
  for(const [index,p] of result.state.projects.entries()){
    assert.deepEqual(p.columns.map(c=>c.name),['Запланировано','В работе','Готово']);
    for(const [j,n] of p.nodes.entries())if(n.type==='tasks'){
      assert.deepEqual(n.items.map(({columnId,...item})=>item),original.projects[index].nodes[j].items);
      for(const item of n.items)assert.equal(columnStatus(p.columns.find(c=>c.id===item.columnId).name),item.status);
    }
  }
  assert.equal(validateState(result.state),true);
  const snapshot=JSON.stringify(result.state);normalizeBoards(result.state);assert.equal(JSON.stringify(result.state),snapshot);
});

test('renaming a populated column updates progress and preserves its cards',()=>{
  const {state,p,n}=fixture(),column=createColumn('Идеи');p.columns.push(column);
  for(const item of n.items)moveTask(p,n.id,item.id,column.id);
  const before=structuredClone(n.items);
  assert.equal(progress(p).done,0);
  for(const [name,status,done] of [['Готово','done',3],['В работе','doing',0],['Запланировано','todo',0],['Идеи','todo',0]]){
    assert.equal(renameColumn(p,column.id,name),true);
    assert.deepEqual(n.items.map(i=>[i.id,i.text,i.columnId]),before.map(i=>[i.id,i.text,i.columnId]));
    assert.ok(n.items.every(i=>i.status===status));assert.equal(progress(p).done,done);
  }
  assert.equal(validateState(state),true);
  assert.equal(renameColumn(p,column.id,'   '),false);assert.equal(column.name,'Идеи');
});

test('duplicate special names remain separate destinations for tasks',()=>{
  const {state,p,n}=fixture(),first=createColumn('Готово'),second=createColumn('Готово');p.columns.push(first,second);
  const item=n.items[2];
  assert.equal(moveTask(p,n.id,item.id,first.id),true);assert.equal(item.status,'done');
  assert.equal(moveTask(p,n.id,item.id,second.id),true);assert.equal(item.columnId,second.id);
  assert.equal(renameColumn(p,first.id,'Архив'),true);assert.equal(item.status,'done');
  assert.equal(moveTask(p,'missing',item.id,first.id),false);assert.equal(moveTask(p,n.id,item.id,'missing'),false);
  assert.equal(validateState(state),true);
});

test('custom columns and membership survive save, import, checklist edits and undo snapshots',()=>{
  const {state,p,n}=fixture(),column=createColumn('Длинные идеи <img src=x onerror=alert(1)>',p.activeBoard);p.columns.push(column);
  moveTask(p,n.id,n.items[0].id,column.id);
  const saved=JSON.stringify(state),restored=loadState({getItem:()=>saved}).state;
  assert.deepEqual(restored,state);
  n.items=reconcileTasks(n.items.map(i=>i.text).reverse().join('\n')+'\nНовая задача',n.items);
  normalizeBoards(state);
  assert.equal(n.items.find(i=>i.id===restored.projects[0].nodes.find(n=>n.type==='tasks').items[0].id).columnId,column.id);
  assert.equal(n.items.at(-1).status,'todo');assert.ok(n.items.at(-1).columnId);
  assert.deepEqual(loadState({getItem:()=>saved}).state,restored);
  const html=boardView(p,{search:''},key=>translate('ru',key));
  assert.ok(html.includes('&lt;img'));assert.ok(!html.includes('<img'));assert.ok(!html.includes('data-task-column='));assert.ok(html.includes('data-action="edit-task"'));
  assert.equal(validateState(state),true);
});

test('canvas completion can restore a missing special column without losing other tasks',()=>{
  const {state,p,n}=fixture(),done=p.columns.find(c=>columnStatus(c.name)==='done');renameColumn(p,done.id,'Архив');
  const archiveTask=n.items[0],target=statusColumn(p,'done','ru');
  assert.notEqual(target.id,done.id);moveTask(p,n.id,n.items[2].id,target.id);
  normalizeBoards(state);assert.equal(archiveTask.columnId,done.id);assert.equal(archiveTask.status,'todo');assert.equal(progress(p).done,1);
});

test('column recognition is stable across locales and tolerant of case and spaces',()=>{
  for(const name of ['Готово',' Done ','ГОТОВО'])assert.equal(columnStatus(name),'done');
  for(const name of ['Запланировано','Заплановано','Planned'])assert.equal(columnStatus(name),'todo');
  for(const name of ['В работе','У роботі','In progress'])assert.equal(columnStatus(name),'doing');
  for(const name of ['Идеи','Готово!','Not Done',''])assert.equal(columnStatus(name),null);
});

test('import rejects invalid columns and dangling membership references',()=>{
  const changes=[s=>s.projects[0].columns=[],s=>s.projects[0].columns.push({...s.projects[0].columns[0]}),s=>s.projects[0].columns[0].name=' ',s=>s.projects[0].columns[0].name='x'.repeat(201),s=>s.projects[0].columns[0]=null,s=>s.projects[0].nodes.find(n=>n.type==='tasks').items[0].columnId='missing'];
  for(const change of changes){const state=seed();change(state);assert.equal(validateState(state),false);}
});

test('large numbers of columns are supported independently per project',()=>{
  const {state,p}=fixture();for(let i=0;i<350;i++)p.columns.push(createColumn(`Колонка ${i}`,p.activeBoard));
  assert.equal(validateState(state),true);assert.equal(state.projects[1].columns.length,3);
  assert.deepEqual(loadState({getItem:()=>JSON.stringify(state)}).state,state);
});

test('any column type can be deleted while its tasks move to the selected destination',()=>{
  for(const name of ['Запланировано','В работе','Готово','Идеи']){
    const {state,p,n}=fixture(),source=createColumn(name),destination=p.columns.find(c=>columnStatus(c.name)==='doing');
    p.columns.push(source);moveTask(p,n.id,n.items[0].id,source.id);
    const before=n.items.map(i=>[i.id,i.text]),otherProject=structuredClone(state.projects[1]);
    assert.equal(deleteColumn(p,source.id,destination.id),true);
    normalizeBoards(state);
    assert.ok(!p.columns.some(c=>c.id===source.id));
    assert.deepEqual(n.items.map(i=>[i.id,i.text]),before);
    assert.equal(n.items[0].columnId,destination.id);assert.equal(n.items[0].status,'doing');
    assert.equal(validateState(state),true);assert.deepEqual(state.projects[1],otherProject);
    assert.deepEqual(loadState({getItem:()=>JSON.stringify(state)}).state,state);
  }
});

test('deleting a duplicate name affects only the selected column, including tasks hidden by search',()=>{
  const {state,p,n}=fixture(),first=createColumn('Готово'),second=createColumn('Готово');p.columns.push(first,second);
  moveTask(p,n.id,n.items[0].id,first.id);moveTask(p,n.id,n.items[1].id,second.id);moveTask(p,n.id,n.items[2].id,first.id);
  const destination=createColumn('Архив');p.columns.push(destination);
  assert.equal(deleteColumn(p,first.id,destination.id),true);normalizeBoards(state);
  assert.equal(n.items[1].columnId,second.id);assert.equal(n.items[1].status,'done');
  for(const item of [n.items[0],n.items[2]]){assert.equal(item.columnId,destination.id);assert.equal(item.status,'todo');}
  assert.equal(progress(p).done,1);
});

test('the final empty column can be deleted and stays deleted after reloading',()=>{
  const {state,p,n}=fixture();n.items=[];
  for(const column of [...p.columns])assert.equal(deleteColumn(p,column.id),true);
  normalizeBoards(state);assert.deepEqual(p.columns,[]);assert.equal(validateState(state),true);
  const restored=loadState({getItem:()=>JSON.stringify(state)}).state;assert.deepEqual(restored,state);
  const html=boardView(p,{search:''},key=>translate('ru',key));assert.ok(html.includes('Колонок пока нет'));assert.ok(html.includes('data-action="new-column"'));assert.ok(!html.includes('class="kanban-column"'));
  n.items=reconcileTasks('Новая задача',n.items);normalizeBoards(state);
  assert.equal(p.columns.length,1);assert.equal(columnStatus(p.columns[0].name),'todo');assert.equal(n.items[0].columnId,p.columns[0].id);
});

test('deleting the last populated column preserves every task in an explicitly named replacement',()=>{
  const {state,p,n}=fixture(),source=p.columns[0];
  for(const item of n.items)moveTask(p,n.id,item.id,source.id);
  for(const column of [...p.columns].filter(c=>c.id!==source.id))deleteColumn(p,column.id);
  const before=JSON.stringify(state);
  assert.equal(deleteColumn(p,source.id,null,'Готово'),true);normalizeBoards(state);
  assert.equal(p.columns.length,1);assert.notEqual(p.columns[0].id,source.id);assert.equal(progress(p).done,3);
  assert.ok(n.items.every(i=>i.columnId===p.columns[0].id));assert.equal(validateState(state),true);
  assert.deepEqual(loadState({getItem:()=>before}).state,JSON.parse(before));
});

test('invalid deletion destinations leave the workspace untouched',()=>{
  const {state,p,n}=fixture(),source=p.columns.find(c=>c.id===n.items[0].columnId),before=JSON.stringify(state);
  for(const args of [['missing'],[source.id,source.id],[source.id,'missing'],[source.id]]){
    assert.equal(deleteColumn(p,...args),false);assert.equal(JSON.stringify(state),before);
  }
  for(const column of [...p.columns].filter(c=>c.id!==source.id)){
    for(const item of n.items)moveTask(p,n.id,item.id,source.id);
    deleteColumn(p,column.id);
  }
  const final=JSON.stringify(state);
  for(const name of [undefined,'   ','x'.repeat(201)]){assert.equal(deleteColumn(p,source.id,null,name),false);assert.equal(JSON.stringify(state),final);}
});

test('every column exposes its menu regardless of its type or filtered card count',()=>{
  const {p}=fixture();p.columns.push(createColumn('Идеи <test>'));
  const html=boardView(p,{search:'no matching task'},key=>translate('ru',key));
  assert.equal((html.match(/data-action="column-menu"/g)||[]).length,p.columns.length);
  assert.ok(html.includes('Меню колонки: Идеи &lt;test&gt;'));
});
