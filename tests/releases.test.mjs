import test from 'node:test';
import assert from 'node:assert/strict';
import {seed,createColumn,createNode,normalizeBoards,loadState,validateState} from '../dist/model.js';
import {columnReleaseHint,previewColumnReleases,importColumnReleases,createRelease,updateRelease,removeRelease,releaseTasks,releaseProgress,buildChangelog,saveReleaseDraft,publishRelease,defaultTaskRelease,regenerateReleaseReport,projectReleaseSummary,boardReleaseSummaries,moveRelease} from '../dist/releases.js';
import {versionsView,releaseEditorFields,releaseImportFields} from '../dist/release-views.js';
import {boardView,cardBody} from '../dist/views.js';
import {translate} from '../dist/i18n.js';
const t=key=>translate('ru',key);
function fixture(){
  const state=seed(),p=state.projects[0],board=p.boards[0],n=p.nodes.find(n=>n.type==='tasks');
  const release=createColumn('RELEASE: ver. 1.1.5',board.id),revisions=createColumn('REVISIONS: ver. 1.1.5',board.id),patch=createColumn('BUG_FIX Patch: ver. 1.1.6',board.id);p.columns.push(release,revisions,patch);
  n.items[0].columnId=release.id;n.items[0].completed=true;
  n.items[1].columnId=revisions.id;n.items[1].completed=false;
  n.items[2].columnId=patch.id;n.items[2].completed=true;
  Object.assign(n.items[0],{description:'## Контекст\n\n- `value`',startDate:'2026-10-30',endDate:'2026-11-02',todos:[{id:'todo',text:'Проверка',done:true}]});
  normalizeBoards(state);return {state,p,board,n,release,revisions,patch};
}
test('legacy release column names are recognized conservatively, including revisions and patches',()=>{
  assert.deepEqual(columnReleaseHint('RELEASE: ver. 1.1.5'),{name:'v1.1.5',type:'feature'});
  assert.deepEqual(columnReleaseHint(' revisions: VERSION 1.1.5 '),{name:'v1.1.5',type:'improvement'});
  assert.deepEqual(columnReleaseHint('BUG_FIX Patch: ver. 0.1.1'),{name:'v0.1.1',type:'fix'});
  assert.equal(columnReleaseHint('Идеи к 1.1.5'),null);assert.equal(columnReleaseHint('RELEASE: ver. ...'),null);
  assert.equal(columnReleaseHint('релиз v1.2.0-beta.1').name,'v1.2.0-beta.1');
});
test('preview is read-only and release/revisions group within their own board',()=>{
  const {state,p,board}=fixture(),other={id:'other-board',name:'Website',icon:'',color:'#9c9db4'};p.boards.push(other);p.columns.push(createColumn('RELEASE: ver. 1.1.5',other.id));
  const before=JSON.stringify(state),groups=previewColumnReleases(p);assert.equal(JSON.stringify(state),before);
  assert.equal(groups.length,3);assert.equal(groups.find(g=>g.boardId===board.id&&g.name==='v1.1.5').columns.length,2);
  assert.equal(groups.find(g=>g.boardId===other.id).taskCount,0);
});
test('column migration preserves task identities, positions and all rich metadata without copying tasks',()=>{
  const {state,p,n}=fixture(),before=structuredClone(state),groups=previewColumnReleases(p);
  const result=importColumnReleases(p,groups.map(g=>g.key));assert.deepEqual(result,{created:2,linked:3,skipped:0});
  assert.equal(p.releases.length,2);assert.equal(p.nodes.length,before.projects[0].nodes.length);
  for(const [index,item] of n.items.entries()){
    const {releaseId,changeType,...oldFields}=item;assert.deepEqual(oldFields,before.projects[0].nodes.find(x=>x.id===n.id).items[index]);assert.ok(releaseId);assert.ok(changeType);
  }
  assert.deepEqual(p.columns.map(({releaseId,...c})=>c),before.projects[0].columns);
  assert.deepEqual(p.boards,before.projects[0].boards);assert.deepEqual(state.projects[1],before.projects[1]);
  assert.equal(n.items[0].releaseId,n.items[1].releaseId);assert.notEqual(n.items[0].releaseId,n.items[2].releaseId);
  assert.equal(p.releases[0].status,'planned');assert.equal(validateState(state),true);
  assert.deepEqual(loadState({getItem:()=>JSON.stringify(state)}).state,state);
});
test('repeating migration is idempotent and respects renamed versions and existing task assignments',()=>{
  const {p,n}=fixture(),manual=createRelease(p,{name:'Other version'});n.items[1].releaseId=manual.id;
  const result=importColumnReleases(p,previewColumnReleases(p).map(g=>g.key));assert.equal(result.linked,2);assert.equal(result.skipped,1);assert.equal(n.items[1].releaseId,manual.id);
  const imported=p.releases.find(r=>r.name==='v1.1.5');updateRelease(p,imported.id,{...imported,name:'v1.1.5 — Исправления'});
  const before=JSON.stringify(p);assert.deepEqual(importColumnReleases(p,previewColumnReleases(p).map(g=>g.key)),{created:0,linked:0,skipped:0});assert.equal(JSON.stringify(p),before);
});
test('new tasks inherit mapped column versions while explicit filters and no-version overrides win',()=>{
  const {p,release}=fixture();importColumnReleases(p,previewColumnReleases(p).map(g=>g.key));
  const mapped=p.columns.find(c=>c.id===release.id).releaseId,another=p.releases.find(r=>r.id!==mapped).id;
  assert.equal(defaultTaskRelease(p,release.id),mapped);assert.equal(defaultTaskRelease(p,release.id,another),another);assert.equal(defaultTaskRelease(p,release.id,'unassigned'),'');
});
test('changelog includes completed tasks only and uses public wording and change groups',()=>{
  const {p,n}=fixture();importColumnReleases(p,previewColumnReleases(p).map(g=>g.key));
  const version=p.releases.find(r=>r.name==='v1.1.5');n.items[0].releaseNote='Понятное описание для игроков';
  const md=buildChangelog(p,version.id,t);assert.ok(md.includes('## Добавлено'));assert.ok(md.includes('Понятное описание для игроков'));assert.ok(!md.includes(n.items[1].text));
  assert.deepEqual(releaseProgress(p,version.id),{done:1,total:2,percent:50});assert.equal(releaseTasks(p,version.id).length,2);
});
test('recorded release notes retain their saved text until explicitly regenerated',()=>{
  const {state,p,n}=fixture();importColumnReleases(p,previewColumnReleases(p).map(g=>g.key));const version=p.releases[0];
  assert.equal(saveReleaseDraft(p,version.id,'# Final report'),true);assert.equal(publishRelease(p,version.id,'# Final report','2026-10-30'),true);
  const snapshot=JSON.stringify(version.published);n.items[0].text='Changed';n.items[0].completed=false;n.items.splice(1,1);normalizeBoards(state);
  assert.equal(JSON.stringify(version.published),snapshot);assert.notEqual(buildChangelog(p,version.id,t),'# Final report');assert.equal(saveReleaseDraft(p,version.id,'Overwrite'),false);assert.equal(publishRelease(p,version.id,'Again','2026-10-31'),false);
  assert.equal(validateState(state),true);assert.deepEqual(loadState({getItem:()=>JSON.stringify(state)}).state,state);
});

test('regenerating a released report includes edited and newly completed tasks and preserves release identity and date',()=>{
  const {state,p,n}=fixture();importColumnReleases(p,previewColumnReleases(p).map(g=>g.key));const version=p.releases[0];
  publishRelease(p,version.id,'# Previous report','2026-10-20');const previous=structuredClone(version);
  n.items[0].text='Изменённая задача';n.items[0].releaseNote='Исправлен аукцион';n.items[0].changeType='fix';
  n.items[1].completed=true;n.items[1].releaseNote='Добавлена история';n.items[1].changeType='feature';normalizeBoards(state);
  assert.equal(regenerateReleaseReport(p,version.id,t),true);
  assert.ok(version.published.markdown.includes('## Исправлено\n\n- Исправлен аукцион'));
  assert.ok(version.published.markdown.includes('## Добавлено\n\n- Добавлена история'));
  assert.equal(version.reportDraft,version.published.markdown);assert.equal(version.published.entries.length,2);
  assert.equal(version.status,'released');assert.equal(version.releasedOn,previous.releasedOn);assert.equal(version.published.date,previous.published.date);assert.equal(version.id,previous.id);
  n.items[0].completed=false;n.items.splice(1,1);normalizeBoards(state);regenerateReleaseReport(p,version.id,t);
  assert.deepEqual(version.published.entries,[]);assert.ok(!version.published.markdown.includes('Исправлен аукцион'));
  assert.equal(validateState(state),true);assert.deepEqual(loadState({getItem:()=>JSON.stringify(state)}).state,state);
  const html=versionsView(p,{releaseId:version.id,search:'',releaseDrafts:{}},t);
  assert.ok(html.includes('data-action="generate-release-report"'));assert.ok(html.includes(t('generateReleaseReport')));
});

test('oversized regenerated reports leave the saved release untouched',()=>{
  const {p,n}=fixture();importColumnReleases(p,previewColumnReleases(p).map(g=>g.key));const version=p.releases[0];
  publishRelease(p,version.id,'# Saved','2026-10-20');
  for(let i=0;i<60;i++)n.items.push({...n.items[0],id:'long-'+i,text:'x'.repeat(1000)});
  const before=JSON.stringify(p);assert.equal(regenerateReleaseReport(p,version.id,t),false);assert.equal(JSON.stringify(p),before);
});

test('released dates can be corrected or marked unknown without changing the report or release status',()=>{
  const {state,p}=fixture(),version=createRelease(p,{name:'v2.0'});
  assert.equal(publishRelease(p,version.id,'# Notes',''),true);assert.equal(validateState(state),true);
  const report=version.published.markdown;
  assert.equal(updateRelease(p,version.id,{...version,releasedOn:'2026-10-18'}),true);
  assert.equal(version.published.date,'2026-10-18');assert.equal(version.releasedOn,'2026-10-18');
  const before=JSON.stringify(version);assert.equal(updateRelease(p,version.id,{...version,releasedOn:'2026-02-30'}),false);assert.equal(JSON.stringify(version),before);
  assert.equal(updateRelease(p,version.id,{...version,releasedOn:''}),true);assert.equal(version.published.date,'');assert.equal(version.status,'released');assert.equal(version.published.markdown,report);
  regenerateReleaseReport(p,version.id,t);assert.equal(version.releasedOn,'');assert.equal(version.published.date,'');
  const html=versionsView(p,{releaseId:version.id,search:'',releaseDrafts:{}},t);assert.ok(html.includes('Дата выпуска: Неизвестно'));
  assert.ok(versionsView(p,{releaseId:'',search:'',releaseDrafts:{}},t).includes('Дата выпуска: Неизвестно'));
  assert.ok(releaseEditorFields(version,p,t).includes('name="unknownReleaseDate" checked'));
  assert.equal(validateState(state),true);assert.deepEqual(loadState({getItem:()=>JSON.stringify(state)}).state,state);
});

test('project canvas summarizes every version and the latest release independently of manual display order',()=>{
  const {p}=fixture(),project=p.nodes.find(n=>n.type==='project');
  assert.deepEqual(projectReleaseSummary(p),{total:0,latest:null,released:false});assert.ok(cardBody(project,p,t).includes('Нет выпусков'));
  const scopeBoardId=p.boards[0].id,older=createRelease(p,{name:'v1.9.0',scopeBoardId}),newer=createRelease(p,{name:'v1.10.0',scopeBoardId}),planned=createRelease(p,{name:'v2.0.0',scopeBoardId});
  assert.equal(projectReleaseSummary(p).latest.id,planned.id);
  publishRelease(p,older.id,'# old','2026-10-20');publishRelease(p,newer.id,'# new','2026-10-20');
  assert.equal(projectReleaseSummary(p).latest.id,newer.id);moveRelease(p,newer.id,older.id);assert.equal(projectReleaseSummary(p).latest.id,newer.id);
  updateRelease(p,newer.id,{...newer,releasedOn:''});assert.equal(projectReleaseSummary(p).latest.id,newer.id);
  const summary=projectReleaseSummary(p);assert.equal(summary.total,3);assert.equal(summary.released,true);
  const html=cardBody(project,p,t);assert.ok(html.includes('Последние выпуски'));assert.ok(html.includes('v1.10.0'));assert.ok(!html.includes('Всего версий'));assert.ok(html.includes('data-action="open-release"'));
  assert.ok(!cardBody(p.nodes.find(n=>n.type==='note'),p,t).includes('canvas-release-summary'));
});

test('canvas releases are grouped by board scope, column links and actual task membership without leaking unrelated versions',()=>{
  const {state,p,n}=fixture(),plugin=p.boards[0];plugin.name='PRPG Plugin';
  const extra=['PRPG RP','Website','Empty','Only plans'].map((name,index)=>({id:'board-'+index,name,icon:'',color:'#9c9db4'}));p.boards.push(...extra);
  const [rp,web,empty,plans]=extra,rpColumn=createColumn('Работа',rp.id),webColumn=createColumn('Работа',web.id);p.columns.push(rpColumn,webColumn);
  const released=(name,scopeBoardId='')=>{const release=createRelease(p,{name,scopeBoardId});publishRelease(p,release.id,'# notes','');return release;};
  released('v1.1.3',plugin.id);const pluginLatest=released('v1.1.4',plugin.id);createRelease(p,{name:'v1.1.5',scopeBoardId:plugin.id});
  const rpLatest=released('v7.0.0'),shared=released('v0.3.0');released('v99.0.0');createRelease(p,{name:'v2.0.0',scopeBoardId:plans.id});
  Object.assign(n.items[0],{releaseId:rpLatest.id,columnId:rpColumn.id});Object.assign(n.items[1],{releaseId:shared.id,columnId:rpColumn.id});Object.assign(n.items[2],{releaseId:shared.id,columnId:webColumn.id});
  const before=JSON.stringify(state),rows=boardReleaseSummaries(p);assert.equal(JSON.stringify(state),before);
  assert.deepEqual(rows.map(row=>[row.name,row.latest?.name||null]),[['PRPG Plugin','v1.1.4'],['PRPG RP','v7.0.0'],['Website','v0.3.0'],['Only plans',null]]);
  assert.ok(!rows.some(row=>row.boardId===empty.id));moveRelease(p,pluginLatest.id,null);assert.deepEqual(boardReleaseSummaries(p),rows);
  const mapped=released('v0.4.0');webColumn.releaseId=mapped.id;assert.equal(boardReleaseSummaries(p).find(row=>row.boardId===web.id).latest.id,mapped.id);
  plugin.name='<img src=x onerror=alert(1)>';const html=cardBody(p.nodes.find(node=>node.type==='project'),p,t);
  assert.ok(!html.includes('<img'));assert.ok(html.includes('PRPG RP:'));assert.ok(html.includes('Нет выпусков'));assert.ok(!html.includes('v99.0.0'));
  assert.equal(validateState(state),true);
});

test('version totals live in the versions page and count the whole project even when searching',()=>{
  const {p}=fixture(),ui={releaseId:'',releaseLayout:'list',search:'no matching version'};
  assert.ok(versionsView(p,ui,t).includes('Всего версий: <strong>0</strong>'));
  createRelease(p,{name:'v1.0'});createRelease(p,{name:'v2.0'});
  assert.ok(versionsView(p,ui,t).includes('Всего версий: <strong>2</strong>'));
  assert.ok(!cardBody(p.nodes.find(n=>n.type==='project'),p,t).includes('Всего версий'));
});
test('version board selection combines with search in both layouts and tolerates a removed board',()=>{
  const {p,board}=fixture();
  const other={...board,id:'other',name:'<Доска 2>'},empty={...board,id:'empty',name:'Пустая доска'};
  p.boards.push(other,empty);
  const first=createRelease(p,{name:'v1.0',scopeBoardId:board.id});
  const second=createRelease(p,{name:'v2.0',goal:'Обновление',scopeBoardId:other.id});
  const shared=createRelease(p,{name:'v3.0'});
  const before=JSON.stringify(p);
  const ids=html=>[...html.matchAll(/data-release-id="([^"]+)"/g)].map(match=>match[1]);
  for(const releaseLayout of ['grid','list']){
    const ui={releaseId:'',search:'',releaseLayout,releaseBoardFilter:''};
    assert.deepEqual(ids(versionsView(p,ui,t)),[first.id,second.id,shared.id]);
    ui.releaseBoardFilter=other.id;
    let html=versionsView(p,ui,t);
    assert.deepEqual(ids(html),[second.id]);
    assert.ok(html.includes('value="other" selected>&lt;Доска 2&gt;'));
    assert.ok(!html.includes('<Доска 2>'));
    assert.ok(html.includes('Всего версий: <strong>3</strong>'));
    ui.search='ОБНОВЛЕНИЕ';
    assert.deepEqual(ids(versionsView(p,ui,t)),[second.id]);
    ui.search='v1.0';
    html=versionsView(p,ui,t);
    assert.deepEqual(ids(html),[]);
    assert.ok(html.includes(t('noResults')));
    assert.ok(html.includes(t('versionsFilterEmptyHint')));
    ui.search='';ui.releaseBoardFilter=empty.id;
    assert.deepEqual(ids(versionsView(p,ui,t)),[]);
    ui.releaseBoardFilter='deleted-board';
    assert.deepEqual(ids(versionsView(p,ui,t)),[first.id,second.id,shared.id]);
  }
  assert.equal(JSON.stringify(p),before);
});
test('deleting a version unlinks columns and tasks without deleting content, and note deletion removes only the stale link',()=>{
  const {state,p,n}=fixture();importColumnReleases(p,previewColumnReleases(p).map(g=>g.key));const version=p.releases[0];version.noteIds=['idea'];
  p.nodes=p.nodes.filter(n=>n.id!=='idea');p.edges=p.edges.filter(e=>e.from!=='idea'&&e.to!=='idea');normalizeBoards(state);assert.deepEqual(version.noteIds,[]);
  const counts={columns:p.columns.length,tasks:n.items.length};removeRelease(p,version.id);assert.deepEqual({columns:p.columns.length,tasks:n.items.length},counts);assert.ok(n.items.every(i=>i.releaseId!==version.id));assert.ok(p.columns.every(c=>c.releaseId!==version.id));assert.equal(validateState(state),true);
});
test('import validation rejects malformed releases, dates, snapshots and dangling references',()=>{
  for(const change of [p=>p.releases.push({...p.releases[0]}),p=>p.releases[0].targetDate='2026-02-30',p=>p.releases[0].status='unknown',p=>p.releases[0].status='released',p=>p.releases[0].noteIds=['missing'],p=>p.columns[0].releaseId='missing',p=>p.nodes.find(n=>n.type==='tasks').items[0].releaseId='missing',p=>p.nodes.find(n=>n.type==='tasks').items[0].changeType='unknown']){
    const {state,p}=fixture();createRelease(p,{name:'v2'});change(p);assert.equal(validateState(state),false);
  }
  const {p}=fixture(),before=JSON.stringify(p);assert.equal(createRelease(p,{name:' '}),null);assert.equal(createRelease(p,{name:'x',targetDate:'2026-02-30'}),null);assert.equal(JSON.stringify(p),before);
});
test('version filters show assigned, unassigned or all tasks while release views escape user text',()=>{
  const {p,n}=fixture();importColumnReleases(p,previewColumnReleases(p).map(g=>g.key));const version=p.releases[0];version.name='<img src=x onerror=alert(1)>';version.goal='<script>alert(1)</script>';
  const filtered=boardView(p,{search:'',releaseFilter:version.id},t);assert.ok(filtered.includes(n.items[0].text));assert.ok(filtered.includes(n.items[1].text));assert.ok(!filtered.includes(n.items[2].text));
  const unassigned=boardView(p,{search:'',releaseFilter:'unassigned'},t);assert.ok(!unassigned.includes('class="task-card-open"'));
  for(const markup of [filtered,versionsView(p,{search:'',releaseId:version.id,releaseDrafts:{}},t),releaseEditorFields(version,p,t),releaseImportFields(p,t)]){assert.ok(!markup.includes('<img'));assert.ok(!markup.includes('<script>'));}
});
