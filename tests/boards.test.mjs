import test from 'node:test';
import assert from 'node:assert/strict';
import {seed,loadState,validateState,normalizeBoards,activeBoard,boardColumns,boardIcons,boardColors,createColumn,createBoard,addBoard,updateBoard,columnStatus,moveTask,renameColumn,deleteColumn,statusColumn,progress} from '../dist/model.js';
import {boardView,boardMark} from '../dist/views.js';
import {boardFields} from '../dist/dialogs.js';
import {translate} from '../dist/i18n.js';
const t=key=>translate('ru',key);

test('existing columns migrate into a single board without changing identities, statuses, or order',()=>{
  const legacy=seed();
  for(const p of legacy.projects){delete p.boards;delete p.activeBoard;for(const c of p.columns)delete c.boardId;}
  const before=structuredClone(legacy),result=loadState({getItem:()=>JSON.stringify(legacy)});
  assert.equal(result.error,undefined);
  for(const [index,p] of result.state.projects.entries()){
    assert.equal(p.boards.length,1);assert.equal(activeBoard(p).name,'Основная доска');
    assert.deepEqual(p.nodes,before.projects[index].nodes);
    assert.deepEqual(p.columns.map(({boardId,...column})=>column),before.projects[index].columns);
    assert.ok(p.columns.every(c=>c.boardId===p.activeBoard));
  }
  assert.equal(validateState(result.state),true);
  const snapshot=JSON.stringify(result.state);normalizeBoards(result.state);assert.equal(JSON.stringify(result.state),snapshot);
});

test('migration preserves a deliberately empty set of columns',()=>{
  const state=seed(),p=state.projects[0];for(const n of p.nodes.filter(n=>n.type==='tasks'))n.items=[];p.columns=[];delete p.boards;delete p.activeBoard;
  const restored=loadState({getItem:()=>JSON.stringify(state)});
  assert.equal(restored.error,undefined);assert.deepEqual(restored.state.projects[0].columns,[]);assert.equal(restored.state.projects[0].boards.length,1);
});

test('each board starts with independent columns and shows only its own tasks and destinations',()=>{
  const state=seed(),p=state.projects[0],first=activeBoard(p),firstColumns=structuredClone(p.columns),n=p.nodes.find(n=>n.type==='tasks');
  const second=addBoard(p,'Работа','folder',boardColors[2]);
  assert.equal(activeBoard(p).id,second.id);assert.deepEqual(boardColumns(p,first.id),firstColumns);
  assert.deepEqual(boardColumns(p).map(c=>c.name),['Запланировано','В работе','Готово']);
  const own=boardColumns(p),item={id:'second-task',text:'Задача второй доски',status:'todo'};n.items.push(item);moveTask(p,n.id,item.id,own[0].id);
  const html=boardView(p,{search:''},t);
  assert.ok(html.includes(item.text));assert.ok(!html.includes(n.items[0].text));
  for(const column of firstColumns){assert.ok(!html.includes(`data-column="${column.id}"`));assert.ok(!html.includes(`<option value="${column.id}"`));}
  assert.equal((html.match(/class="kanban-column"/g)||[]).length,3);
  assert.ok(html.includes('draggable="true"'));
  assert.equal((html.match(/class="add-kanban-task"/g)||[]).length,3);
  p.activeBoard=first.id;const original=boardView(p,{search:''},t);assert.ok(!original.includes(item.text));assert.ok(original.includes(n.items[0].text));
  assert.equal(validateState(state),true);
});

test('special column behavior and canvas completion stay inside the task’s board',()=>{
  const state=seed(),p=state.projects[0],first=activeBoard(p),n=p.nodes.find(n=>n.type==='tasks'),done=boardColumns(p).find(c=>columnStatus(c.name)==='done');
  renameColumn(p,done.id,'Архив');const second=addBoard(p,'Другая доска');
  const replacement=statusColumn(p,'done','ru',first.id);
  assert.equal(replacement.boardId,first.id);assert.notEqual(replacement.id,boardColumns(p,second.id).find(c=>columnStatus(c.name)==='done').id);
  moveTask(p,n.id,n.items[0].id,replacement.id);normalizeBoards(state);
  assert.equal(n.items[0].columnId,replacement.id);assert.equal(progress(p).done,1);assert.equal(p.activeBoard,second.id);
  const secondDone=boardColumns(p).find(c=>columnStatus(c.name)==='done');renameColumn(p,secondDone.id,'Идеи');
  assert.equal(n.items[0].status,'done');
});

test('deleting a column cannot transfer tasks into a different board',()=>{
  const state=seed(),p=state.projects[0],first=activeBoard(p),source=boardColumns(p)[0],n=p.nodes.find(n=>n.type==='tasks');
  for(const item of n.items)moveTask(p,n.id,item.id,source.id);
  for(const c of [...boardColumns(p)].filter(c=>c.id!==source.id))deleteColumn(p,c.id);
  const second=addBoard(p,'Вторая'),foreign=boardColumns(p)[0],before=JSON.stringify(state);
  assert.equal(deleteColumn(p,source.id,foreign.id),false);assert.equal(JSON.stringify(state),before);
  assert.equal(deleteColumn(p,source.id,null,'Сохранённые задачи'),true);normalizeBoards(state);
  const replacement=boardColumns(p,first.id)[0];assert.equal(replacement.name,'Сохранённые задачи');assert.ok(n.items.every(i=>i.columnId===replacement.id));
  assert.equal(boardColumns(p,second.id).length,3);assert.equal(validateState(state),true);
});

test('name, optional icon and palette color can be changed without affecting tasks or columns',()=>{
  const state=seed(),p=state.projects[0],board=activeBoard(p),columns=structuredClone(p.columns),nodes=structuredClone(p.nodes);
  assert.equal(updateBoard(p,board.id,'Личные дела','spark',boardColors[5]),true);
  assert.equal(board.name,'Личные дела');assert.equal(board.icon,'spark');assert.equal(board.color,boardColors[5]);
  assert.deepEqual(p.columns,columns);assert.deepEqual(p.nodes,nodes);
  let mark=boardMark(board);assert.ok(mark.includes(`color:${boardColors[5]}`));assert.ok(mark.includes('<svg'));assert.ok(!mark.includes('board-dot'));
  updateBoard(p,board.id,'Личные дела','',boardColors[6]);mark=boardMark(board);
  assert.ok(mark.includes('board-dot'));assert.ok(mark.includes(`color:${boardColors[6]}`));assert.ok(!mark.includes('<svg'));
  assert.equal(validateState(state),true);
});

test('all supported icons and palette colors survive export and reload, including the selected board',()=>{
  const state=seed(),p=state.projects[0];
  for(const [i,icon] of boardIcons.entries())addBoard(p,`Доска ${i}`,icon,boardColors[i%boardColors.length]);
  const secondProject=structuredClone(state.projects[1]);
  assert.equal(validateState(state),true);const restored=loadState({getItem:()=>JSON.stringify(state)});
  assert.equal(restored.error,undefined);assert.deepEqual(restored.state,state);assert.equal(activeBoard(restored.state.projects[0]).name,'Доска 8');assert.deepEqual(restored.state.projects[1],secondProject);
});

test('invalid board edits and creation leave state unchanged',()=>{
  const state=seed(),p=state.projects[0],board=activeBoard(p),before=JSON.stringify(state);
  for(const args of [[' ','',boardColors[0]],['x'.repeat(201),'',boardColors[0]],['Имя','script',boardColors[0]],['Имя','','url(evil)']]){
    assert.equal(createBoard(...args),null);assert.equal(addBoard(p,...args),null);assert.equal(updateBoard(p,board.id,...args),false);assert.equal(JSON.stringify(state),before);
  }
});

test('import rejects damaged board metadata and membership',()=>{
  const changes=[s=>s.projects[0].boards=[],s=>s.projects[0].boards.push({...s.projects[0].boards[0]}),s=>s.projects[0].activeBoard='missing',s=>s.projects[0].boards[0].icon='script',s=>s.projects[0].boards[0].color='url(evil)',s=>s.projects[0].boards[0].name=' ',s=>s.projects[0].columns[0].boardId='missing'];
  for(const change of changes){const state=seed();change(state);assert.equal(validateState(state),false);}
});

test('board names are escaped and appearance choices have accessible labels and selected values',()=>{
  const state=seed(),p=state.projects[0],board=addBoard(p,'<img src=x onerror=alert(1)>','tag',boardColors[3]);
  const html=boardView(p,{search:''},t),fields=boardFields(board,t);
  for(const markup of [html,fields]){assert.ok(!markup.includes('<img'));assert.ok(markup.includes('&lt;img'));}
  assert.equal((fields.match(/type="radio"/g)||[]).length,boardIcons.length+boardColors.length);
  assert.ok(fields.includes('aria-label="Без иконки"'));assert.ok(fields.includes('value="tag" checked'));assert.ok(fields.includes(`value="${boardColors[3]}" checked`));
});
