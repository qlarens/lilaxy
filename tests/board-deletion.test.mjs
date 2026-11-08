import test from 'node:test';
import assert from 'node:assert/strict';
import {seed,addBoard,deleteBoard,validateState,normalizeBoards,boardColumns} from '../dist/model.js';
import {createRelease} from '../dist/releases.js';

test('deleting a populated board removes only its tasks and columns and preserves project versions',()=>{
  const state=seed(),p=state.projects[0],original=p.boards[0].id;
  const removedColumns=new Set(boardColumns(p,original).map(c=>c.id));
  const other=addBoard(p,'Keep me'),columns=structuredClone(boardColumns(p,other.id));
  const release=createRelease(p,{name:'1.0',scopeBoardId:original});
  const before=structuredClone(state);
  assert.equal(deleteBoard(p,original),true);
  assert.deepEqual(boardColumns(p,other.id),columns);
  assert.equal(p.activeBoard,other.id);
  assert.ok(p.nodes.filter(n=>n.type==='tasks').every(n=>n.items.every(i=>!removedColumns.has(i.columnId))));
  assert.equal(p.releases.find(r=>r.id===release.id).scopeBoardId,'');
  assert.equal(validateState(normalizeBoards(state)),true);
  assert.equal(validateState(before),true);
  const snapshot=JSON.stringify(state);assert.equal(deleteBoard(p,'missing'),false);assert.equal(JSON.stringify(state),snapshot);
});

test('deleting the final board creates a valid empty replacement in each language',()=>{
  for(const lang of ['ru','uk','en']){
    const state=seed(),p=state.projects[0],id=p.activeBoard;
    assert.equal(deleteBoard(p,id,lang),true);
    assert.equal(p.boards.length,1);assert.notEqual(p.activeBoard,id);
    assert.equal(p.columns.length,3);
    assert.ok(p.nodes.filter(n=>n.type==='tasks').every(n=>n.items.length===0));
    assert.equal(validateState(normalizeBoards(state)),true);
  }
});
