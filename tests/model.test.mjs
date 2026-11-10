import test from 'node:test';
import assert from 'node:assert/strict';
import { seed,validateState,loadState,progress,reconcileTasks,safeUrl,esc,createNode } from '../dist/model.js';
import { drawingColor,smoothStroke,strokeArt,strokePath } from '../dist/canvas-tools.js';
import { eraseStrokeParts,joinStrokeParts,strokeParts } from '../dist/canvas-eraser.js';
import { languages } from '../dist/i18n.js';
test('workspace survives an export/import round trip',()=>{const state=seed();assert.equal(validateState(state),true);const restored=loadState({getItem:()=>JSON.stringify(state)});assert.deepEqual(restored.state,state);assert.equal(restored.error,undefined);});
test('corrupt storage returns a usable workspace and reports failure',()=>{const result=loadState({getItem:()=>'{broken'});assert.equal(result.error,true);assert.equal(validateState(result.state),true);assert.equal(loadState({getItem:()=>{throw Error('denied');}}).error,true);});
test('task completion determines actual project progress',()=>{const p=seed().projects[0];assert.deepEqual(progress(p),{total:3,done:1,percent:33});p.nodes.find(n=>n.type==='tasks').items.forEach(i=>i.status='done');assert.equal(progress(p).percent,100);assert.deepEqual(progress({nodes:[]}),{total:0,done:0,percent:0});});
test('editing a checklist keeps the identity and status of existing tasks',()=>{const previous=[{id:'a',text:'Plan',status:'done'},{id:'b',text:'Build',status:'doing'}];const next=reconcileTasks('Build\nPlan\nTest',previous);assert.deepEqual(next.slice(0,2),[previous[1],previous[0]]);assert.equal(next[2].status,'todo');assert.notEqual(next[2].id,'a');assert.equal(new Set(reconcileTasks('Plan\nPlan',previous).map(x=>x.id)).size,2);});
test('import rejects broken links, duplicate identities, unsupported types and invalid coordinates',()=>{
 const changes=[s=>s.projects[0].edges.push({id:'bad',from:'missing',to:'center'}),s=>s.projects[0].nodes.push({...s.projects[0].nodes[0]}),s=>s.projects[0].nodes[0].x=Infinity,s=>s.projects[0].nodes[0].type='script',s=>s.projects[0].color='url(evil)',s=>s.projects[0].nodes.find(n=>n.type==='links').links[0].url='javascript:alert(1)',s=>s.activeProject='missing',s=>s.projects[0].nodes.find(n=>n.type==='tasks').items[0].status='unknown'];
 for(const change of changes){const state=seed();change(state);assert.equal(validateState(state),false);}
});
test('unsafe URLs are rejected and user content is HTML escaped',()=>{for(const url of ['javascript:alert(1)','data:text/html,test','file:///secret','not a url'])assert.equal(safeUrl(url),null);assert.equal(safeUrl('https://example.com'),'https://example.com/');assert.equal(esc('<img src=x onerror="bad">'), '&lt;img src=x onerror=&quot;bad&quot;&gt;');});
test('every interface locale contains the same translation keys',()=>{const expected=Object.keys(languages.ru).sort();for(const locale of Object.values(languages))assert.deepEqual(Object.keys(locale).sort(),expected);});
test('every supported card type can be persisted',()=>{const s=seed();for(const type of ['note','tasks','links','tags','chart','project'])s.projects[0].nodes.push(createNode(type,'Title'));assert.equal(validateState(s),true);});

test('canvas locks and sticker choices survive a workspace round trip',()=>{
  const state=seed(),project=state.projects[0];
  project.canvasLocked=true;
  project.nodes[0].canvasPinned=true;
  const sticker={...createNode('sticker','Rocket'),sticker:'rocket',width:144,canvasPinned:true};
  project.nodes.push(sticker);
  assert.equal(validateState(state),true);
  assert.deepEqual(loadState({getItem:()=>JSON.stringify(state)}).state,state);
  for(const [target,key,value] of [[project,'canvasLocked','true'],[sticker,'canvasPinned',1],[sticker,'sticker','missing']]){
    const previous=target[key];
    target[key]=value;assert.equal(validateState(state),false);
    target[key]=previous;
  }
});

test('canvas text, ink and styled connections survive round trips with bounded data',()=>{
  const state=seed(),project=state.projects[0];
  const text={...createNode('text','Label'),body:'My label',ink:'rose',fill:'amber'};
  const stroke={...createNode('stroke','Marker'),width:40,height:35,ink:'teal',brush:'marker',strokeWidth:13,points:[[12,12],[28,23]]};
  const edge={id:'label-link',from:text.id,to:project.nodes[0].id,style:'longDash'};
  project.nodes.push(text,stroke);project.edges.push(edge);
  assert.equal(validateState(state),true);
  assert.deepEqual(loadState({getItem:()=>JSON.stringify(state)}).state,state);
  for(const [target,key,value] of [[text,'ink','url(unsafe)'],[stroke,'points',[[12,12],[41,12]]],[stroke,'strokeWidth',99],[edge,'style','unknown']]){
    const previous=target[key];target[key]=value;assert.equal(validateState(state),false);target[key]=previous;
  }
});

test('smoothed ink retains endpoints and legacy brushes retain default widths',()=>{
  const points=[[0,0],[4,8],[10,4],[12,0]];
  assert.equal(strokePath(points),'M0,0 Q4,8 7,6 Q10,4 11,2 L12,0');
  assert.match(strokeArt(points,'teal','marker'),/stroke-width="5"/);
  assert.match(strokeArt(points,'teal','highlighter',37),/stroke-width="37"/);
});

test('canvas eraser clips the swept area and preserves separate pieces on subsequent passes',()=>{
  const original=[[[0,0],[100,0]]];
  const split=eraseStrokeParts(original,[50,-30],[50,30],10);
  assert.deepEqual(split,[[[0,0],[40,0]],[[60,0],[100,0]]]);
  assert.equal(eraseStrokeParts(split,[50,0],[50,0],5),null);
  const trimmed=eraseStrokeParts(split,[0,0],[0,0],10);
  assert.deepEqual(trimmed,[[[10,0],[40,0]],[[60,0],[100,0]]]);
  assert.deepEqual(eraseStrokeParts(trimmed,[0,0],[100,0],10),[]);
  const shape=joinStrokeParts(trimmed);
  assert.deepEqual(shape.breaks,[2]);
  assert.equal(strokePath(shape.points,shape.breaks),'M10,0 L40,0 M60,0 L100,0');

  const state=seed(),stroke={...createNode('stroke','Marker'),width:100,height:10,ink:'rose',brush:'marker',...shape};
  state.projects[0].nodes.push(stroke);
  assert.deepEqual(loadState({getItem:()=>JSON.stringify(state)}).state,state);
  for(const breaks of [[1],[2,3],[3],[2.5]]){
    stroke.breaks=breaks;
    assert.equal(validateState(state),false);
  }
});

test('final smoothing reduces small deviations and only the highlighter has flat ends',()=>{
  const points=[[0,0],[8,2],[16,0]];
  const smooth=smoothStroke(points,1);
  assert.deepEqual(smooth,[points[0],[8,1.12],points[2]]);
  const [flattened]=strokeParts(points);
  assert.deepEqual([flattened[0],flattened.at(-1)],[points[0],points[2]]);
  assert.equal(drawingColor('rose'),'#fcecf1');
  assert.match(strokeArt(points,'rose','marker'),/stroke-linecap="round"/);
  assert.match(strokeArt(points,'rose','highlighter'),/stroke-linecap="butt"/);
});
