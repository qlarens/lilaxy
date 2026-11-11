import { brandMark } from './brand.js';
import { updateTimeField } from './time-field.js';
import { createOnboarding } from './onboarding.js';
import { openAccount } from './account.js';
import { languages,readDevicePreferences,publishAccountPreferences,watchDevicePreferences,resolveTheme } from './preferences.js';
import { orderedProjects, moveProject, setProjectPinned } from './project-order.js';
import { mountProjectDrag } from './project-interactions.js';
import { versionsView,releaseEditorFields,releaseImportFields,releaseDateFields } from './release-views.js';
import { loadReleaseLayout,saveReleaseLayout,mountReleaseDrag } from './release-interactions.js';
import { createRelease,updateRelease,removeRelease,moveRelease,previewColumnReleases,importColumnReleases,buildChangelog,regenerateReleaseReport,saveReleaseDraft,publishRelease,releaseProgress,releaseTasks,defaultTaskRelease } from './releases.js';
import { taskFields,bindTaskFields,readTaskFields } from './task-details.js';
import { mountBoardTabDrag,mountBoardPan,mountTaskDrag,captureBoardScroll,restoreBoardScroll } from './board-interactions.js';
import { loadSidebarPreference,saveSidebarPreference,loadWorkspaceMode,saveWorkspaceMode } from './sidebar.js';
import { personalWorkspace } from './personal.js';
import { emptyPersonal,today } from './personal-model.js';
import { translate } from './i18n.js';
import { uid,esc,safeUrl,validateState,createNode,reconcileTasks,normalizeBoards,createColumn,renameColumn,deleteColumn,allTasks,moveTask,statusColumn,columnStatus,boardColumns,boardColors,addBoard,updateBoard,deleteBoard,moveBoard,setTaskCompleted,taskStatus } from './model.js';
import { icon } from './icons.js';
import { shell,canvasView,nodeCard,empty,notesView,boardView,overviewView,button,columnOptions,boardMark } from './views.js';
import { mountCanvas } from './canvas.js';
import { canvasColors,canvasColor,drawingColor,drawingTools,inkTools,edgeStyles,brushWidths,validBrushWidth } from './canvas-tools.js';
import { stickerIds,stickerArt } from './canvas-stickers.js';
import { textPalette } from './color-palette.js';
import { mountTextColorMenu } from './text-color-menu.js';
import { openDialog,nodeFields,projectFields,boardFields } from './dialogs.js';

const account=await openAccount();
let state=account.state,canvasApi={},toastTimer,searchTimer,undoStack=[],pendingImport,releaseDragCleanup,boardTabCleanup,projectDragCleanup,sidebarDragCleanup;
const ui={view:'canvas',search:'',selected:'center',tool:'select',connectFrom:null,mobileSidebar:false,selectedEdge:null,drawColor:'violet',brushWidths:Object.fromEntries(drawingTools.map(tool=>[tool,brushWidths[tool].initial])),releaseId:'',releaseFilter:'',releaseDrafts:{},releaseLayout:loadReleaseLayout(localStorage),sidebarMinimised:loadSidebarPreference(localStorage),storageError:account.loadError,camera:{x:0,y:0,zoom:1,initialized:false}};
ui.mode=loadWorkspaceMode(localStorage);
ui.releaseBoardFilter='';
ui.projectView='canvas';
if(ui.mode==='personal')ui.view='personalToday';
const t=key=>translate(state.lang,key);
const tutorial=createOnboarding(t,view=>{
 const mode=view.startsWith('personal')?'personal':'projects';
 if(ui.mode!==mode)switchMode(mode);
 if(ui.view!==view)navigate(view);
});
let pointerActive=false, dragActive=false;
addEventListener('pointerdown',()=>{pointerActive=true;});
for(const type of ['pointerup','pointercancel','blur'])addEventListener(type,()=>{pointerActive=false;});
addEventListener('dragstart',event=>{if(!event.defaultPrevented)dragActive=true;});
for(const type of ['drop','dragend'])addEventListener(type,()=>{dragActive=false;pointerActive=false;});
const readyForRefresh=()=>!document.hidden&&!pointerActive&&!dragActive&&!dialog()?.open&&!ui.mobileSidebar&&
 !document.querySelector('.popover-menu')&&!document.activeElement?.matches('input,textarea,select,[contenteditable="true"]');
const sharing=account.start(next=>{
 const previous=state.activeProject;
 state=next;undoStack=[];
 if(previous!==state.activeProject||!state.projects.some(p=>p.id===previous)){ui.camera.initialized=false;ui.selected=null;ui.releaseId='';ui.releaseFilter='';ui.releaseBoardFilter='';}
 render();
},readyForRefresh);
const project=()=>state.projects.find(p=>p.id===state.activeProject);
const node=id=>project().nodes.find(n=>n.id===id);
const dialog=()=>document.querySelector('#editor');
const systemTheme=matchMedia('(prefers-color-scheme: dark)');
const personal=personalWorkspace({state:()=>state,t,mutate:mutatePersonal,confirm:confirmAction,redraw:renderView,notify:toast});
function applyTheme(){
 document.documentElement.dataset.theme=resolveTheme(state.theme,systemTheme.matches);
 document.documentElement.lang=state.lang;
 document.title=`Lilaxy — ${t(ui.mode==='personal'?ui.view:'workspace')}`;
 if(!document.hidden&&document.hasFocus())publishAccountPreferences(state);
}
systemTheme.addEventListener('change',applyTheme);
function persist(){account.save(state);ui.storageError=false;applyTheme();}
function applyDeviceChoices(redraw=true){
 if(!document.hasFocus()||!readyForRefresh())return;
 const pending=readDevicePreferences(true);
 const changed=Object.entries(pending).some(([name,value])=>state[name]!==value);
 Object.assign(state,pending);
 publishAccountPreferences(state,Object.keys(pending));
 if(changed){persist();if(redraw)render();}
}
function remember(entry=JSON.stringify(state)){undoStack.push(entry);if(undoStack.length>30)undoStack.shift();}
function mutate(fn,redraw=true){remember();fn();normalizeBoards(state);project().updatedAt=new Date().toISOString();persist();if(redraw)render();}
function mutatePersonal(fn,removed=false){
 remember();state.personal??=emptyPersonal();fn(state.personal);persist();
 const status=document.querySelector('.save-state');
 status?.classList.toggle('error',ui.storageError);
 account.decorate();
 if(removed&&!ui.storageError)toast(t('deleted'),true);
}
function toast(message,undo=false){clearTimeout(toastTimer);const el=document.querySelector('#toast');el.innerHTML=`${icon('check')}<span>${esc(message)}</span>${undo?`<button data-action="undo">${t('undo')}</button>`:''}`;el.classList.add('visible');toastTimer=setTimeout(()=>el.classList.remove('visible'),4500);}
const scrollSelectors=['.main','#view','.content-scroll','.board-tabs','[data-calendar-scroll]','.release-report'];
let renderedScope;
function captureScroll(){
 return {
   scope:renderedScope,
   positions:scrollSelectors.map(selector=>{
     const el=document.querySelector(selector);
     return el&&[el.scrollLeft,el.scrollTop];
   }),
   sidebar:['.sidebar','.project-list'].map(selector=>document.querySelector(selector)?.scrollTop||0),
   board:captureBoardScroll(document.querySelector('.board-scroll'))
 };
}
function restoreScroll(snapshot){
 const scope=JSON.stringify([ui.mode,ui.view,ui.mode==='projects'&&project().id,
   ui.view==='versions'&&ui.releaseId,ui.view==='tasks'&&project().activeBoard]);
 if(scope===snapshot.scope){
   scrollSelectors.forEach((selector,index)=>{
     const el=document.querySelector(selector),position=snapshot.positions[index];
     if(el&&position){el.scrollLeft=position[0];el.scrollTop=position[1];}
   });
   restoreBoardScroll(document.querySelector('.board-scroll'),snapshot.board);
 }
 ['.sidebar','.project-list'].forEach((selector,index)=>{
   const el=document.querySelector(selector);
   if(el)el.scrollTop=snapshot.sidebar[index];
 });
 renderedScope=scope;
 tutorial.refresh();
}
function render(){
 const scroll=captureScroll();
 applyTheme();document.querySelector('#app').innerHTML=shell(state,ui,t);syncSidebar();
 sidebarDragCleanup?.();
 const list=document.querySelector('.project-list');
 sidebarDragCleanup=list?mountProjectDrag(list,reorderProject,'list'):null;
 const add=document.querySelector('.header-actions [data-action="add-menu"]');
 if(add){
   add.setAttribute('aria-label',t('newCard'));
   add.disabled=!!project().canvasLocked;
 }
 renderView(scroll);
 account.decorate();sharing.mark();
}
function syncSidebar(){
 const mobile=matchMedia('(max-width:760px)').matches,minimised=ui.sidebarMinimised&&!mobile,sidebar=document.querySelector('.sidebar');
 sidebar.inert=mobile&&!ui.mobileSidebar;sidebar.classList.toggle('is-minimised',minimised);
 document.querySelector('.main').inert=mobile&&ui.mobileSidebar;
 document.querySelector('.topbar [data-action="sidebar"]').setAttribute('aria-expanded',String(ui.mobileSidebar));
 const toggle=sidebar.querySelector('.sidebar-toggle'),label=t(minimised?'expandSidebar':'minimiseSidebar');
 toggle.setAttribute('aria-expanded',String(!minimised));toggle.setAttribute('aria-label',label);toggle.title=label;
 sidebar.querySelector('.sidebar-preferences').inert=minimised;
 sidebar.querySelector('.compact-preferences').inert=!minimised;
 sidebar.querySelector('.user-row>.icon-button').inert=minimised;
 const newProject=sidebar.querySelector('.project-list-title .icon-button');
 if(newProject)newProject.inert=minimised;
}
matchMedia('(max-width:760px)').addEventListener('change',()=>{ui.mobileSidebar=false;document.querySelector('.sidebar').classList.remove('mobile-open');document.querySelector('.sidebar-scrim').classList.remove('visible');syncSidebar();});
function renderView(scroll=captureScroll()){
  projectDragCleanup?.();projectDragCleanup=null;
  releaseDragCleanup?.();releaseDragCleanup=null;
  boardTabCleanup?.();boardTabCleanup=null;
  canvasApi.destroy?.();const p=project(),view=document.querySelector('#view');
  if(!p.boards.some(board=>board.id===ui.releaseBoardFilter))ui.releaseBoardFilter='';
  if(ui.mode==='personal'){canvasApi={};personal.render(view,ui.view);restoreScroll(scroll);return;}
  view.innerHTML=ui.view==='canvas'?canvasView(p,ui,t):ui.view==='notes'?notesView(p,ui,t):ui.view==='tasks'?boardView(p,ui,t):ui.view==='versions'?versionsView(p,ui,t):overviewView(state,p,ui,t);
  if(ui.view==='canvas'){
    canvasApi=mountCanvas({project:p,ui,onSave:()=>{p.updatedAt=new Date().toISOString();persist();},onSelect:selectNode,onEdit:editNode,onConnect:connectNode,onStroke:saveStroke,onErase:eraseStrokes,
      renderStroke:node=>nodeCard(node,p,t,ui.selected),renderEmpty:()=>empty(t),onRemoveEdge:id=>{mutate(()=>p.edges=p.edges.filter(e=>e.id!==id));toast(t('deleted'),true);}});
    filterCanvas();
  }else canvasApi={};
  const projectsGrid=view.querySelector('.projects-grid');
  if(projectsGrid)projectDragCleanup=mountProjectDrag(projectsGrid,reorderProject);
  if(ui.view==='tasks')bindBoard();
  if(ui.view==='versions')releaseDragCleanup=mountReleaseDrag(view.querySelector('.release-grid'),{onMove:reorderVersion});
  restoreScroll(scroll);
}
function reorderProject(id,beforeId,picker=false){
 const next=structuredClone(state);if(!moveProject(next,id,beforeId))return;
 const list=document.activeElement?.closest('.project-list');
 mutate(()=>{state.projects=next.projects;});
 const menu=picker?openProjectPicker(document.querySelector('[data-action="projects-menu"]')):null;
 const selector=`[data-project-id="${CSS.escape(id)}"]`;
 (menu||document.querySelector(list?'.project-list':'.projects-grid'))?.querySelector(selector)?.focus({preventScroll:true});
}
function openProjectPicker(anchor){
 const items=orderedProjects(state).map(p=>menuItem('switch-project','folder',p.name,'',
   `data-id="${esc(p.id)}" data-project-id="${esc(p.id)}" data-pinned="${!!p.pinned}" draggable="true" aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"`)).join('');
 popover(`<div class="menu-caption">${t('selectProject')}</div>${items}<div class="menu-divider"></div>${menuItem('new-project','plus',t('newProject'))}`,anchor);
 const menu=document.querySelector('.popover-menu');
 menu.classList.add('project-picker');
 mountProjectDrag(menu,(id,before)=>reorderProject(id,before,true),'list');
 return menu;
}
function projectMenu(id,target){
 const p=state.projects.find(p=>p.id===id);if(!p)return;
 const group=orderedProjects(state).filter(item=>!!item.pinned===!!p.pinned),index=group.indexOf(p),extra=`data-id="${esc(id)}"`;
 popover(`${menuItem('edit-project','folder',t('editProject'),'',extra)}${menuItem('pin-project','pushpin',t(p.pinned?'unpinProject':'pinProject'),'',extra)}<div class="menu-divider"></div>${menuItem('move-project','grip',t('moveProjectEarlier'),'',`${extra} data-before="${esc(group[index-1]?.id||'')}" ${index===0?'disabled':''}`)}${menuItem('move-project','grip',t('moveProjectLater'),'',`${extra} data-before="${esc(group[index+2]?.id||'')}" ${index===group.length-1?'disabled':''}`)}`,target);
}
function selectNode(id){ui.selectedEdge=null;ui.selected=id;document.querySelectorAll('.canvas-card').forEach(el=>el.classList.toggle('selected',el.dataset.id===id));canvasApi.drawEdges?.();}
function connectNode(id){if(project().canvasLocked)return;if(!ui.connectFrom){ui.connectFrom=id;selectNode(id);return;}if(ui.connectFrom===id){ui.connectFrom=null;return;}const from=ui.connectFrom;ui.connectFrom=null;
  if(project().edges.some(e=>e.from===from&&e.to===id||e.from===id&&e.to===from)){toast(t('duplicateLink'));return;}
  mutate(()=>project().edges.push({id:uid(),from,to:id}));toast(t('connectedToast'));
}
function filterCanvas(){const query=ui.search.toLocaleLowerCase();let matches=0;document.querySelectorAll('.canvas-card').forEach(el=>{const n=node(el.dataset.id),match=JSON.stringify(n).toLocaleLowerCase().includes(query);el.classList.toggle('search-dimmed',!!query&&!match);if(match)matches++;});const old=document.querySelector('.canvas-search-status');old?.remove();if(query){const div=document.createElement('div');div.className='canvas-search-status';div.textContent=matches?`${matches} ${t('cards')}`:t('noResults');document.querySelector('#canvas-viewport').append(div);}}
function navigate(view){ui.selectedEdge=null;if(view==='versions')ui.releaseId='';if(view==='tasks')ui.releaseFilter='';ui.view=view;ui.search='';ui.mobileSidebar=false;ui.tool='select';ui.connectFrom=null;render();}
function switchMode(mode){
 if(mode===ui.mode)return;
 if(mode==='personal')ui.projectView=ui.view;
 ui.mode=mode;saveWorkspaceMode(localStorage,mode);
 navigate(mode==='personal'?'personalToday':ui.projectView);
 if(mode==='personal')document.querySelector('#view h1').focus();
 else document.querySelector(matchMedia('(max-width:760px)').matches?'.topbar [data-action="sidebar"]':'[data-action="workspace-mode"][data-value="projects"]').focus();
}
function switchProject(id){ui.selectedEdge=null;ui.tool='select';ui.connectFrom=null;ui.releaseId='';ui.releaseFilter='';ui.releaseBoardFilter='';state.activeProject=id;ui.camera={x:0,y:0,zoom:1,initialized:false};ui.selected=null;ui.search='';ui.mobileSidebar=false;ui.view='canvas';persist();render();}
function closeDialog(){dialog().close();}
function freePosition(center,width=300,height=250){
  const heights=new Map([...document.querySelectorAll('.canvas-card')].map(el=>[el.dataset.id,el.offsetHeight]));
  for(let ring=0;ring<12;ring++)for(let dy=-ring;dy<=ring;dy++)for(let dx=-ring;dx<=ring;dx++){
    if(Math.max(Math.abs(dx),Math.abs(dy))!==ring)continue;
    const x=center.x+dx*(width+40),y=center.y+dy*(height+30);
    if(!project().nodes.some(n=>x<n.x+n.width+24&&x+width+24>n.x&&y<n.y+(heights.get(n.id)||250)+24&&y+height+24>n.y))return {x,y};
  }
  return {x:center.x+450,y:center.y+450};
}
function confirmAction(title,text,action,label=t('delete')){openDialog({title,body:`<p class="confirm-copy">${esc(text)}</p>`,footer:`<button type="button" class="secondary-button" data-action="close-dialog">${t('cancel')}</button><button type="submit" class="danger-button">${esc(label)}</button>`,onSubmit:()=>{closeDialog();action();},t});}
function editNode(id,newType){
  if(project().canvasLocked)return toast(t('canvasLocked'));
  const current=id?node(id):null;if(id&&!current||['sticker','stroke'].includes(current?.type))return;
  if(newType==='text'||current?.type==='text'){editCanvasText(current);return;}
  const center=freePosition(canvasApi.center?.()||{x:400,y:250});const n=current||createNode(newType,t(newType==='tasks'?'taskList':newType==='links'?'linkList':newType==='tags'?'tagList':newType),center.x,center.y);
  const connections=project().edges.filter(e=>e.from===n.id||e.to===n.id).map(e=>node(e.from===n.id?e.to:e.from)).filter(Boolean);
  openDialog({title:current?t('edit'):t('newCard'),subtitle:current?`${t('connected')}: ${connections.map(n=>n.title).join(', ')||t('noLinks')}`:'',body:nodeFields(n,t),footer:`${current?`<button type="button" class="danger-text" data-action="delete-node" data-id="${esc(id)}">${icon('trash')}${t('delete')}</button>`:'<span></span>'}<div><button type="button" class="secondary-button" data-action="close-dialog">${t('cancel')}</button><button type="submit" class="primary-button">${t('save')}${icon('arrow')}</button></div>`,t,onSubmit:form=>{
    const title=form.get('title').trim();if(!title){dialog().querySelector('[name="title"]').setCustomValidity(t('nameRequired'));dialog().querySelector('form').reportValidity();return;}
    const values={title,tags:[...new Set(form.get('tags').split(',').map(t=>t.trim()).filter(Boolean))].slice(0,100).map(t=>t.slice(0,100)),updatedAt:new Date().toISOString()};
    if(['note','project'].includes(n.type))values.body=form.get('body');
    if(n.type==='tasks')values.items=reconcileTasks(form.get('items'),n.items).slice(0,1000).map(i=>({...i,text:i.text.slice(0,1000)}));
    if(n.type==='links'){
      const rows=form.get('links').split('\n').map(x=>x.trim()).filter(Boolean);const links=rows.map(row=>{const split=row.indexOf('|');return {title:(split<0?row:row.slice(0,split)).trim(),url:(split<0?row:row.slice(split+1)).trim()};});
      if(links.some(l=>!safeUrl(l.url))){const input=dialog().querySelector('[name="links"]');input.setCustomValidity('https://example.com');input.reportValidity();return;}values.links=links.slice(0,100).map(l=>({title:l.title.slice(0,500),url:l.url.slice(0,2000)}));
    }
    closeDialog();mutate(()=>{if(current)Object.assign(current,values);else project().nodes.push({...n,...values});ui.selected=n.id;});if(!current)canvasApi.focus?.(n.id);toast(t(current?'saved':'added'));
  }});
}
function offerTutorial(){
 const key=account.onboardingKey;
 if(!key)return;
 try{if(localStorage.getItem(key))return;}catch{}
 const offer=()=>{
   if(dialog().open)return;
   try{localStorage.setItem(key,'offered');}catch{}
   openDialog({title:t('tourTitle'),t,body:`<p class="help-copy">${t('tourOffer')}</p>`,
     footer:`<button type="button" class="secondary-button" data-action="close-dialog">${t('tourSkip')}</button>
       <button type="button" class="primary-button" data-action="start-tutorial">${t('tourStart')}</button>`});
 };
 const consent=document.querySelector('#cookie-notice[open]');
 if(consent)consent.addEventListener('close',offer,{once:true});
 else offer();
}
function editCanvasText(current){
  const colors={ink:current?.ink||'',fill:current?.fill||''};
  openDialog({title:t('canvasText'),t,body:`<label>${t('content')}<textarea name="body" rows="5" maxlength="4000" required autofocus>${esc(current?.body||'')}</textarea></label>
    <button type="button" class="secondary-button canvas-text-colors">${icon('text')}${t('canvasTextColors')}</button>`,onSubmit:form=>{
    if(project().canvasLocked)return;
    const body=form.get('body').trim();
    if(!body){
      const input=dialog().querySelector('[name=body]');
      input.setCustomValidity(t('requiredText'));input.reportValidity();return;
    }
    if(!current&&project().nodes.length>=2000)return toast(t('canvasObjectLimit'));
    const {x,y}=current||freePosition(canvasApi.center?.()||{x:400,y:250});
    const item=current||createNode('text',t('canvasText'),x,y);
    const title=body.split('\n')[0].slice(0,200);
    closeDialog();
    mutate(()=>{
      Object.assign(item,{body,title,...colors});
      if(!current)project().nodes.push(item);
      ui.selected=item.id;
    });
    if(!current)canvasApi.focus?.(item.id);
  }});
  const root=dialog(), input=root.querySelector('[name="body"]'), trigger=root.querySelector('.canvas-text-colors');
  const fieldFor=mark=>mark==='textColor'?'ink':'fill';
  function previewColors(){
    input.style.color=canvasColor(colors.ink);
    input.style.backgroundColor=canvasColor(colors.fill,'textHighlight');
  }
  previewColors();
  const palette=mountTextColorMenu(root,t,{
    trigger,label:t('canvasTextColors'),closeOnPick:false,
    readColor(mark){const field=fieldFor(mark);return textPalette.find(entry=>entry.key===colors[field])?.[field];},
    onPick(mark,color,key){colors[fieldFor(mark)]=key||'';previewColors();}
  });
  trigger.addEventListener('click',()=>{
    if(palette.isOpen){palette.close();return;}
    palette.open(()=>{
      const {left,width,top,bottom}=trigger.getBoundingClientRect();
      return {x:left+width/2,top,bottom};
    });
  });
  root.addEventListener('close',palette.destroy,{once:true});
}
function drawingMenu(anchor){
  if(ui.view!=='canvas'||project().canvasLocked)return;
  const tools=inkTools.map(tool=>menuItem('draw-tool',tool==='eraser'?'eraser':'pencil',t('canvas_'+tool),'',
    `data-value="${tool}" aria-pressed="${ui.tool===tool}"`)).join('');
  const colors=canvasColors.map(key=>`<button type="button" class="drawing-swatch" data-action="draw-color" data-value="${key}"
    style="--swatch:${drawingColor(key)}" aria-label="${t('palette'+key)}" title="${t('palette'+key)}" aria-pressed="${ui.drawColor===key}"></button>`).join('');
  const brush=drawingTools.includes(ui.tool)?ui.tool:'marker';
  const {min,max}=brushWidths[brush],width=ui.brushWidths[brush];
  const widthControl=ui.tool==='eraser'?'':`<label class="drawing-width"><span>${t('canvas_'+brush)} · ${t('canvasThickness')}</span>
    <input type="range" data-brush-width="${brush}" min="${min}" max="${max}" value="${width}">
    <output>${width} px</output></label>`;
  popover(`<div class="menu-caption">${t('canvasDraw')}</div>${tools}<div class="drawing-colors">${colors}</div>${widthControl}`,anchor);
  const menu=document.querySelector('#popover .popover-menu');
  menu.classList.add('drawing-menu');
  const below=anchor.getBoundingClientRect().bottom+8;
  menu.style.top=Math.max(8,Math.min(below,innerHeight-menu.offsetHeight-8))+'px';
}
function saveStroke({points,color,tool,width:strokeWidth}){
  const p=project();
  if(p.canvasLocked||p.nodes.length>=2000)return toast(t(p.canvasLocked?'canvasLocked':'canvasObjectLimit'));
  const xs=points.map(point=>point[0]),ys=points.map(point=>point[1]);
  const padding=Math.ceil(strokeWidth/2)+2;
  const x=Math.min(...xs)-padding,y=Math.min(...ys)-padding;
  const width=Math.max(...xs)-x+padding,height=Math.max(...ys)-y+padding;
  if(width>20000||height>20000||Math.abs(x)>100000||Math.abs(y)>100000)return;
  const item={...createNode('stroke',t('canvas_'+tool),x,y),width,height,ink:color,brush:tool,strokeWidth,
    points:points.map(([px,py])=>[px-x,py-y])};
  remember({projectId:p.id,added:[item.id],removed:[],edges:[]});
  const index=p.nodes.push(item)-1;
  finishInkChange(p,[{node:item,index}],[],false);
}
function eraseStrokes(shapes){
  const p=project();
  if(p.canvasLocked)return;
  const removed=[],changed=[],replacements=[];
  p.nodes.forEach((node,index)=>{
    const shape=shapes.get(node.id);
    if(!shape||node.type!=='stroke'||node.canvasPinned)return;
    if(!shape.points.length)removed.push({node,index});
    else {
      changed.push({node,index});
      const points=shape.points.map(point=>point.map((value,axis)=>
        Math.min(axis?node.height:node.width,Math.max(0,Math.round(value*1000)/1000))));
      const replacement={...node,points,breaks:shape.breaks};
      p.nodes[index]=replacement;
      replacements.push({node:replacement,index:index-removed.length});
    }
  });
  if(!removed.length&&!changed.length)return;
  const removedIds=new Set(removed.map(item=>item.node.id));
  const edges=p.edges.filter(edge=>removedIds.has(edge.from)||removedIds.has(edge.to));
  remember({projectId:p.id,added:[],removed,changed,edges});
  removeInk(p,removedIds);
  finishInkChange(p,replacements,[...removedIds],!!edges.length);
}
function removeInk(p,ids){
  p.nodes=p.nodes.filter(node=>!ids.has(node.id));
  p.edges=p.edges.filter(edge=>!ids.has(edge.from)&&!ids.has(edge.to));
  if(p===project()){
    if(ids.has(ui.selected))ui.selected=null;
    if(ids.has(ui.connectFrom))ui.connectFrom=null;
  }
}
function finishInkChange(p,added,removed,edgesChanged){
  p.updatedAt=new Date().toISOString();
  if(p===project()&&ui.view==='canvas'){
    canvasApi.updateInk?.(added,removed,edgesChanged);
    if(ui.search)filterCanvas();
  }
  persist();
}
function deleteNode(id){
  if(project().canvasLocked||!node(id))return;
  confirmAction(t('delete'),t('deleteConfirm'),()=>{
    if(project().canvasLocked||!node(id))return;
    mutate(()=>{
      project().nodes=project().nodes.filter(n=>n.id!==id);
      project().edges=project().edges.filter(e=>e.from!==id&&e.to!==id);
      if(ui.selected===id)ui.selected=null;
      if(ui.connectFrom===id)ui.connectFrom=null;
    });
    toast(t('deleted'),true);
  });
}
function toggleCanvasLock(){
  if(ui.mode!=='projects'||ui.view!=='canvas')return;
  ui.tool='select';ui.connectFrom=null;
  mutate(()=>{project().canvasLocked=!project().canvasLocked;});
  document.querySelector('[data-action="toggle-canvas-lock"]')?.focus({preventScroll:true});
}
function pinCanvasObject(id){
  const item=node(id);
  if(ui.view!=='canvas'||project().canvasLocked||!item)return;
  mutate(()=>{item.canvasPinned=!item.canvasPinned;});
  document.querySelector(`[data-action="pin-canvas-object"][data-id="${CSS.escape(id)}"]`)?.focus({preventScroll:true});
}
function openStickers(){
  if(ui.view!=='canvas'||project().canvasLocked)return;
  const body=`<div class="sticker-picker">${stickerIds.map(id=>`<button type="button" data-action="add-sticker" data-id="${id}">
    ${stickerArt(id)}<span>${t('sticker_'+id)}</span></button>`).join('')}</div>`;
  openDialog({title:t('canvasStickers'),body,footer:`<button type="button" class="secondary-button" data-action="close-dialog">${t('cancel')}</button>`,t});
}
function addSticker(id){
  if(ui.view!=='canvas'||project().canvasLocked||!stickerIds.includes(id))return;
  if(project().nodes.length>=2000)return toast(t('canvasObjectLimit'));
  const width=144,center=canvasApi.center?.()||{x:400,y:250};
  const {x,y}=freePosition({x:center.x+78,y:center.y+28},width,width);
  const item={...createNode('sticker',t('sticker_'+id),x,y),width,sticker:id};
  closeDialog();
  mutate(()=>{project().nodes.push(item);ui.selected=item.id;});
  canvasApi.focus?.(item.id);
  document.querySelector(`.canvas-card[data-id="${CSS.escape(item.id)}"]`)?.focus({preventScroll:true});
  toast(t('added'));
}
function editProject(id){const current=state.projects.find(p=>p.id===id),p=current||{name:'',description:'',color:'#8b6cef'};
  const owner=current&&account.shared(id)?.owner!==false;
  openDialog({title:t(current?'editProject':'newProject'),body:projectFields(p,t)+(owner?`<button type="button" class="secondary-button project-invite" data-action="invite-user" data-id="${esc(id)}">${icon('plus')}${t('inviteUser')}</button>`:''),footer:`${owner?`<button type="button" class="danger-text" data-action="delete-project" data-id="${esc(id)}">${icon('trash')}${t('delete')}</button>`:'<span></span>'}<div><button type="button" class="secondary-button" data-action="close-dialog">${t('cancel')}</button><button type="submit" class="primary-button">${t('save')}${icon('arrow')}</button></div>`,t,onSubmit:form=>{
    const name=form.get('name').trim();if(!name)return;
    closeDialog();mutate(()=>{if(current){Object.assign(current,{name,description:form.get('description'),color:form.get('color')});}else{const id=uid(),center=createNode('project',name,410,230);center.body=form.get('description');state.projects.push({id,name,description:center.body,color:form.get('color'),updatedAt:new Date().toISOString(),nodes:[center],edges:[]});state.activeProject=id;ui.camera.initialized=false;ui.view='canvas';}});toast(t(current?'saved':'created'));
  }});
}
function editBoard(id){
  const current=project().boards.find(b=>b.id===id),board=current||{name:'',icon:'',color:boardColors[0]};
  openDialog({title:t(current?'editBoard':'newBoard'),body:boardFields(board,t),footer:current?`<button type="button" class="danger-text" data-action="delete-board" data-id="${esc(id)}">${icon('trash')}${t('deleteBoard')}</button><div><button type="button" class="secondary-button" data-action="close-dialog">${t('cancel')}</button><button type="submit" class="primary-button">${t('save')}</button></div>`:'',t,onSubmit:form=>{
    const name=form.get('name').trim();if(!name){const input=dialog().querySelector('[name="name"]');input.setCustomValidity(t('nameRequired'));input.reportValidity();return;}
    closeDialog();mutate(()=>{if(current)updateBoard(project(),id,name,form.get('icon'),form.get('color'));else addBoard(project(),name,form.get('icon'),form.get('color'),state.lang);});
    document.querySelector('.board-tab.active')?.scrollIntoView({block:'nearest',inline:'nearest'});toast(t('saved'),true);
  }});
  const form=dialog().querySelector('form'),preview=dialog().querySelector('.board-preview');
  const update=()=>{const values=new FormData(form),color=values.get('color');preview.innerHTML=`${boardMark({icon:values.get('icon'),color})}<span>${esc(values.get('name').trim()||t('newBoard'))}</span>`;if(boardColors.includes(color))dialog().querySelector('.board-icon-choices').style.color=color;};
  form.addEventListener('input',update);form.addEventListener('change',update);update();
}
function removeBoard(id){
  const board=project().boards.find(board=>board.id===id);if(!board)return;
  openDialog({title:t('deleteBoard'),subtitle:board.name,body:`<p class="confirm-copy">${t('deleteBoardConfirm')}</p>`,footer:`<button type="button" class="secondary-button" data-action="close-dialog">${t('cancel')}</button><button type="submit" class="danger-button">${t('deleteBoard')}</button>`,t,onSubmit:()=>{
    closeDialog();mutate(()=>{deleteBoard(project(),id,state.lang);ui.releaseFilter='';});toast(t('deleted'),true);
  }});
}
function switchBoard(id){
  if(!project().boards.some(b=>b.id===id))return;
  project().activeBoard=id;ui.releaseFilter='';ui.search='';persist();render();
  document.querySelector('.board-tab.active')?.focus({preventScroll:true});
}
function editColumn(id){
  const current=project().columns.find(c=>c.id===id);
  openDialog({title:t(current?'renameColumn':'newColumn'),body:`<label>${t('columnName')}<input name="name" maxlength="200" required autofocus autocomplete="off" value="${esc(current?.name||'')}" aria-describedby="column-hint"/></label><p id="column-hint" class="column-hint">${t('columnTypeHint')}</p><p id="column-behavior" class="column-behavior" role="status" aria-live="polite"></p>`,t,onSubmit:form=>{
    const name=form.get('name').trim();if(!name){const input=dialog().querySelector('[name="name"]');input.setCustomValidity(t('nameRequired'));input.reportValidity();return;}
    closeDialog();mutate(()=>{if(current)renameColumn(project(),id,name);else project().columns.push(createColumn(name,project().activeBoard));});
    const focus=[...document.querySelectorAll('.column-title')].find(el=>el.dataset.id===(current?.id||project().columns.at(-1).id));focus?.focus({preventScroll:true});toast(t('saved'),true);
  }});
  const input=dialog().querySelector('[name="name"]'),preview=dialog().querySelector('#column-behavior');
  const update=()=>{const status=columnStatus(input.value);preview.textContent=t(status==='done'?'columnDoneHint':status==='doing'?'columnDoingHint':status==='todo'?'columnTodoHint':'columnCustomHint');};
  input.addEventListener('input',update);update();
}
function removeColumn(id){
  const p=project(),column=p.columns.find(c=>c.id===id);if(!column)return;
  const others=boardColumns(p,column.boardId).filter(c=>c.id!==id),count=allTasks(p).filter(item=>item.columnId===id).length;
  const destination=count?(others.length?`<label>${t('moveColumnTasks')}<select name="targetId" required>${columnOptions({columns:others},others[0].id)}</select></label><p class="column-hint">${t('columnMoveStatusHint')}</p>`:`<p class="column-hint">${t('lastColumnTasksHint')}</p><label>${t('columnName')}<input name="replacementName" value="${esc(t('preservedTasksColumn'))}" maxlength="200" required autofocus autocomplete="off"/></label><p class="column-hint">${t('columnTypeHint')}</p>`):'';
  openDialog({title:t('deleteColumn'),subtitle:column.name,body:`<p class="confirm-copy">${t(count?'deleteColumnKeepTasks':'deleteEmptyColumn')}</p>${count?`<p class="column-hint">${t('taskCount')}: ${count}</p>`:''}${destination}`,footer:`<button type="button" class="secondary-button" data-action="close-dialog">${t('cancel')}</button><button type="submit" class="danger-button">${t('deleteColumn')}</button>`,t,onSubmit:form=>{
    const replacement=form.get('replacementName');
    if(replacement!==null&&!replacement.trim()){const input=dialog().querySelector('[name="replacementName"]');input.setCustomValidity(t('nameRequired'));input.reportValidity();return;}
    closeDialog();mutate(()=>deleteColumn(p,id,form.get('targetId'),replacement));
    const focus=document.querySelector('.board-actions [data-action="new-column"]');focus?.focus({preventScroll:true});toast(t('deleted'),true);
  }});
}
function quickTask(columnId,id,nodeId){
 const n=nodeId?node(nodeId):null,current=n?.items.find(i=>i.id===id);
 const column=project().columns.find(c=>c.id===(current?.columnId||columnId));if(!column)return;
 const draft={releaseId:current?current.releaseId||'':defaultTaskRelease(project(),column.id,ui.releaseFilter),text:'',status:columnStatus(column.name)||'todo',columnId:column.id,...current,nodeId};
 openDialog({title:t(current?'edit':'quickTask'),subtitle:column.name,body:taskFields(draft,t,project()),footer:`${current?`<button type="button" class="danger-text" data-action="delete-task" data-id="${esc(id)}" data-node="${esc(nodeId)}">${icon('trash')}${t('delete')}</button>`:'<span></span>'}<div><button type="button" class="secondary-button" data-action="close-dialog">${t('cancel')}</button><button type="submit" class="primary-button">${t('save')}</button></div>`,t,onSubmit:form=>{
   const values=readTaskFields(dialog(),form);
   if(!values||!values.text){const input=dialog().querySelector('[name=text]');input.setCustomValidity(t('nameRequired'));input.reportValidity();return;}
   const completed=form.has('completed');
   closeDialog();mutate(()=>{
     let owner=n,item=current;
     if(!item){owner=project().nodes.find(n=>n.type==='tasks');if(!owner){owner=createNode('tasks',t('tasks'),750,100);project().nodes.push(owner);}item={id:uid(),status:'todo'};owner.items.push(item);}
     Object.assign(item,values);
     if(!current)moveTask(project(),owner.id,item.id,column.id);
     setTaskCompleted(project(),owner.id,item.id,completed,state.lang);
   });toast(t('saved'));
 }});
 bindTaskFields(dialog(),t);
}
function popover(content,anchor){const el=document.querySelector('#popover');const r=anchor?.getBoundingClientRect()||{right:innerWidth-30,bottom:100};el.innerHTML=`<div class="popover-menu">${content}</div>`;const menu=el.firstElementChild;menu.style.top=`${Math.min(r.bottom+8,innerHeight-360)}px`;menu.style.left=`${Math.max(12,Math.min(r.right-260,innerWidth-280))}px`;if(['theme-menu','language-menu'].includes(anchor?.dataset.action)){menu.dataset.sidebarPreference=anchor.dataset.action;menu.setAttribute('role','group');menu.setAttribute('aria-label',t(anchor.dataset.action==='theme-menu'?'theme':'language'));menu.querySelector('button')?.focus();}}
const menuItem=(action,ic,label,sub='',extra='')=>`<button data-action="${action}" ${extra}>${icon(ic)}<span><strong>${esc(label)}</strong>${sub?`<small>${esc(sub)}</small>`:''}</span></button>`;
function addMenu(anchor){popover(`<div class="menu-caption">${t('shortcuts')}</div>${[['note','note','note'],['tasks','check','taskList'],['links','link','linkList'],['tags','tag','tagList'],['chart','chart','chart'],['text','text','canvasText']].map(([type,ic,label])=>menuItem(`new-${type}`,ic,t(label))).join('')}`,anchor);}
function settingsMenu(anchor){const projects=ui.mode==='projects';popover(`<div class="menu-caption">Lilaxy · ${t('settings')}</div>${projects?`${menuItem('edit-project','folder',t('projectSettings'),'',`data-id="${esc(project().id)}"`)}<div class="menu-divider"></div>`:''}${menuItem('export','download',t('export'),t('personalBackupHint'))}${menuItem('import','upload',t('import'),t('importHint'))}${projects?`<div class="menu-divider"></div>${menuItem('help','help',t('help'),t('helpHint'))}`:''}`,anchor);}
function backupState(){
 const projects=state.projects.filter(project=>account.shared(project.id)?.owner!==false);
 const activeProject=projects.some(p=>p.id===state.activeProject)?state.activeProject:projects[0].id;
 return {...state,projects,activeProject,personal:state.personal??emptyPersonal()};
}
function exportData(){const blob=new Blob([JSON.stringify(backupState(),null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`lilaxy-backup-${new Date().toISOString().slice(0,10)}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast(t('exported'));}
function undo(){
 if(!undoStack.length||ui.view==='canvas'&&project().canvasLocked)return;
 const entry=undoStack.at(-1);
 if(typeof entry==='string'){
   undoStack.pop();state=JSON.parse(entry);ui.releaseDrafts={};ui.camera.initialized=false;persist();render();toast(t('saved'));
   return;
 }
 const p=state.projects.find(item=>item.id===entry.projectId);
 if(!p||p.canvasLocked)return;
 undoStack.pop();
 const edgesChanged=entry.edges.length>0||p.edges.some(edge=>entry.added.includes(edge.from)||entry.added.includes(edge.to));
 removeInk(p,new Set(entry.added));
 for(const {node,index} of entry.removed)p.nodes.splice(index,0,node);
 const changed=entry.changed||[];
 for(const {node,index} of changed)p.nodes[index]=node;
 p.edges.push(...entry.edges);
 finishInkChange(p,[...entry.removed,...changed].sort((a,b)=>a.index-b.index),entry.added,edgesChanged);
}
function setTaskStatus(nodeId,id,status){const item=node(nodeId)?.items.find(i=>i.id===id);if(!item)return;const boardId=project().columns.find(c=>c.id===item.columnId)?.boardId||project().activeBoard;mutate(()=>moveTask(project(),nodeId,id,statusColumn(project(),status,state.lang,boardId).id));}
function setTaskColumn(nodeId,id,columnId,before=null){mutate(()=>moveTask(project(),nodeId,id,columnId,before));}
function bindBoard(){
 const board=document.querySelector('.board-scroll');
 mountBoardPan(board);
 mountTaskDrag(board,{onOpen:(id,nodeId)=>quickTask(null,id,nodeId),onMove:setTaskColumn,
   isDoneInColumn:(nodeId,id,columnId)=>taskStatus(node(nodeId).items.find(task=>task.id===id),project().columns.find(column=>column.id===columnId))==='done'});
 boardTabCleanup=mountBoardTabDrag(document.querySelector('.board-tabs'),{onMove:reorderBoard});
}
function reorderBoard(id,beforeId){
 const p=project(),index=p.boards.findIndex(board=>board.id===id);
 if(index<0||id===beforeId||(p.boards[index+1]?.id??null)===beforeId)return;
 mutate(()=>moveBoard(p,id,beforeId));
 const tabs=document.querySelector('.board-tabs');
 [...(tabs?.querySelectorAll('.board-tab')||[])].find(tab=>tab.dataset.id===id)?.focus({preventScroll:true});
 toast(t('saved'),true);
}

function openRelease(id){
 if(!project().releases.some(r=>r.id===id))return;
 ui.view='versions';ui.releaseId=id;ui.search='';ui.mobileSidebar=false;render();
}
function reorderVersion(id,beforeId){
 const p=project(),index=p.releases.findIndex(r=>r.id===id);
 if(index<0||id===beforeId||(p.releases[index+1]?.id??null)===beforeId)return;
 mutate(()=>moveRelease(p,id,beforeId));
 [...document.querySelectorAll('[data-release-id]')].find(card=>card.dataset.releaseId===id)?.querySelector('[data-release-drag]')?.focus({preventScroll:true});
 toast(t('saved'),true);
}
function editRelease(id){
 const current=project().releases.find(r=>r.id===id),draft=current||{name:'',scopeBoardId:'',noteIds:[],status:'planned'};
 openDialog({title:t(current?'editVersion':'newVersion'),body:releaseEditorFields(draft,project(),t),footer:`${current?`<button type="button" class="danger-text" data-action="delete-release" data-id="${esc(id)}">${icon('trash')}${t('delete')}</button>`:'<span></span>'}<div><button type="button" class="secondary-button" data-action="close-dialog">${t('cancel')}</button><button type="submit" class="primary-button">${t('save')}</button></div>`,t,onSubmit:form=>{
   const values={name:form.get('name'),goal:form.get('goal'),status:form.get('status'),scopeBoardId:form.get('scopeBoardId'),targetDate:form.get('targetDate'),noteIds:form.getAll('noteIds'),...(current?.published?{releasedOn:form.has('unknownReleaseDate')?'':form.get('releasedOn')}:{})};
   if(!values.name.trim()){const input=dialog().querySelector('[name=name]');input.setCustomValidity(t('nameRequired'));input.reportValidity();return;}
   const recordRelease=values.status==='released'&&!current?.published;
   if(recordRelease)values.status=current?.status||'planned';
   let result;closeDialog();mutate(()=>{result=current?updateRelease(project(),id,values):createRelease(project(),values);if(!current&&result){ui.releaseId=result.id;ui.view='versions';ui.search='';}});toast(t(result?'saved':'releaseInvalid'));
   if(result&&recordRelease)confirmPublishRelease(current?.id||result.id);
 }});
 bindReleaseDateFields();
}
function importVersions(){
 const groups=previewColumnReleases(project()),pending=groups.some(g=>g.pending&&!g.ambiguous);
 openDialog({title:t('importVersions'),body:releaseImportFields(project(),t),footer:`<button type="button" class="secondary-button" data-action="close-dialog">${t('cancel')}</button><button type="submit" class="primary-button" ${pending?'':'disabled'}>${t('linkVersions')}</button>`,t,onSubmit:form=>{
   const selected=form.getAll('groups');if(!selected.length)return;
   let result;closeDialog();mutate(()=>{result=importColumnReleases(project(),selected);ui.view='versions';ui.releaseId='';ui.search='';});toast(`${t('releaseLinked')}: ${result.linked}`,true);
 }});
}
function openVersionBoard(id){
 const release=project().releases.find(r=>r.id===id);if(!release)return;
 const first=releaseTasks(project(),id)[0],boardId=project().columns.find(c=>c.id===first?.columnId)?.boardId;
 project().activeBoard=release.scopeBoardId||boardId||project().activeBoard;
 ui.view='tasks';ui.releaseFilter=id;ui.search='';persist();render();
}
function currentReleaseReport(id){
 const release=project().releases.find(r=>r.id===id);
 return release?.published?.markdown??document.querySelector('[data-release-report]')?.value??ui.releaseDrafts[id]??release?.reportDraft??buildChangelog(project(),id,t);
}
function saveVersionReport(id){
 const report=currentReleaseReport(id);if(report.length>50000){toast(t('releaseReportTooLong'));return;}
 mutate(()=>saveReleaseDraft(project(),id,report));toast(t('saved'));
}
async function copyReleaseReport(id){
 try{await navigator.clipboard.writeText(currentReleaseReport(id));toast(t('reportCopied'));}catch{toast(t('reportCopyFailed'));}
}
function downloadReleaseReport(id){
 const release=project().releases.find(r=>r.id===id);if(!release)return;
 const url=URL.createObjectURL(new Blob([currentReleaseReport(id)],{type:'text/markdown;charset=utf-8'})),a=document.createElement('a');
 a.href=url;a.download='Lilaxy-'+release.name.replace(/[^\p{L}\p{N}._-]+/gu,'-')+'.md';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function bindReleaseDateFields(){
 const input=dialog().querySelector('[name=releasedOn]'),unknown=dialog().querySelector('[name=unknownReleaseDate]');
 if(!input||!unknown)return;
 const update=()=>{input.disabled=unknown.checked;input.required=!unknown.checked;};
 unknown.addEventListener('change',update);update();
}
function confirmPublishRelease(id){
 const release=project().releases.find(r=>r.id===id);if(!release||release.published)return;
 const stats=releaseProgress(project(),id),markdown=currentReleaseReport(id),now=new Date(),today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
 if(markdown.length>50000){toast(t('releaseReportTooLong'));return;}
 openDialog({title:t('publishVersion')+' · '+release.name,body:`<p class="column-hint">${t('releasePublishHint')}</p>${releaseDateFields(today,t)}${stats.done<stats.total?`<label class="release-confirm-incomplete"><input type="checkbox" name="acceptIncomplete" required/><span>${t('releaseIncompleteHint')} (${stats.done}/${stats.total})</span></label>`:''}<label>${t('releaseReport')}<textarea readonly rows="8">${esc(markdown)}</textarea></label>`,footer:`<button type="button" class="secondary-button" data-action="close-dialog">${t('cancel')}</button><button type="submit" class="primary-button">${t('publishVersion')}</button>`,t,onSubmit:form=>{
   let success;closeDialog();mutate(()=>{success=publishRelease(project(),id,markdown,form.has('unknownReleaseDate')?'':form.get('releasedOn'));});toast(t(success?'releasePublished':'releaseInvalid'));
 }});
 bindReleaseDateFields();
}

document.addEventListener('click',e=>{
 const life=e.target.closest('[data-life]');
 if(life){document.querySelector('#popover').innerHTML='';personal.click(life);return;}
 const target=e.target.closest('[data-action]');if(!target){if(!e.target.closest('.popover-menu,#editor'))document.querySelector('#popover').innerHTML='';return;}
 e.preventDefault();const a=target.dataset.action,id=target.dataset.id,compactPreference=!!target.closest('[data-sidebar-preference]');document.querySelector('#popover').innerHTML='';
 if(a.startsWith('new-')&&['note','tasks','links','tags','chart','text'].includes(a.slice(4))){editNode(null,a.slice(4));return;}
 switch(a){
  case 'account-settings':account.openSettings();break;
  case 'notifications':sharing.notifications();break;
  case 'invite-user':{const current=state.projects.find(project=>project.id===id);if(current&&account.shared(id)?.owner!==false)sharing.invite(current);break;}
  case 'navigate':navigate(target.dataset.view);if(ui.mode==='personal')document.querySelector('#view h1').focus();break;
  case 'workspace-mode':switchMode(target.dataset.value);break;
  case 'sidebar':ui.mobileSidebar=!ui.mobileSidebar;document.querySelector('.sidebar').classList.toggle('mobile-open',ui.mobileSidebar);document.querySelector('.sidebar-scrim').classList.toggle('visible',ui.mobileSidebar);syncSidebar();document.querySelector(ui.mobileSidebar?'.sidebar .brand':'.topbar [data-action="sidebar"]').focus();break;
  case 'minimise-sidebar':ui.sidebarMinimised=!ui.sidebarMinimised;saveSidebarPreference(localStorage,ui.sidebarMinimised);syncSidebar();break;
  case 'theme-menu':popover(`<div class="menu-caption">${t('theme')}</div>${['light','dark','system'].map((th,i)=>menuItem('theme',['sun','moon','monitor'][i],t(th),state.theme===th?'✓':'',`data-value="${th}" aria-pressed="${state.theme===th}"`)).join('')}`,target);break;
  case 'language-menu':popover(`<div class="menu-caption">${t('language')}</div>${languages.map(([lang,label])=>menuItem('language','globe',label,state.lang===lang?'✓':'',`data-value="${lang}" lang="${lang}" role="menuitemradio" aria-checked="${state.lang===lang}"`)).join('')}`,target);break;
  case 'switch-project':switchProject(id);break;
  case 'projects-menu':openProjectPicker(target);break;
  case 'language':{const compact=compactPreference;state.lang=target.dataset.value;publishAccountPreferences(state,['lang']);persist();render();if(compact)document.querySelector('.compact-preferences [data-action="language-menu"]').focus();break;}
  case 'theme':{const compact=compactPreference;state.theme=target.dataset.value;publishAccountPreferences(state,['theme']);persist();render();if(compact)document.querySelector('.compact-preferences [data-action="theme-menu"]').focus();break;}
  case 'edit-node':editNode(id);break;
  case 'new-project':editProject();break;
  case 'project-menu':projectMenu(id,target);break;
  case 'move-project':reorderProject(id,target.dataset.before||null);break;
  case 'pin-project':{const p=state.projects.find(p=>p.id===id);if(!p)break;mutate(()=>setProjectPinned(state,id,!p.pinned));document.querySelector(`[data-project-id="${CSS.escape(id)}"] [data-action="pin-project"]`)?.focus({preventScroll:true});break;}
  case 'edit-project':editProject(id);break;
  case 'delete-project':if(account.shared(id)?.owner===false)break;if(state.projects.filter(p=>account.shared(p.id)?.owner!==false).length===1){toast(t('lastProject'));break;}confirmAction(t('deleteProject'),t(account.shared(id)?'deleteSharedProjectConfirm':'deleteProjectConfirm'),()=>{const shared=account.shared(id);mutate(()=>{state.projects=state.projects.filter(p=>p.id!==id);state.activeProject=state.projects[0].id;ui.camera.initialized=false;});if(shared)undoStack=[];toast(t('deleted'),!shared);});break;
  case 'delete-node':deleteNode(id);break;
  case 'toggle-canvas-lock':toggleCanvasLock();break;
  case 'pin-canvas-object':pinCanvasObject(id);break;
  case 'open-stickers':openStickers();break;
  case 'add-sticker':addSticker(id);break;
  case 'delete-task':closeDialog();mutate(()=>node(target.dataset.node).items=node(target.dataset.node).items.filter(i=>i.id!==id));toast(t('deleted'),true);break;
  case 'new-release':editRelease();break;
  case 'edit-release':editRelease(id);break;
  case 'open-release':openRelease(id);break;
  case 'open-versions':navigate('versions');break;
  case 'versions-list':ui.releaseId='';render();break;
  case 'release-layout':{const value=target.dataset.value;if(!['grid','list'].includes(value))break;ui.releaseLayout=value;saveReleaseLayout(localStorage,value);renderView();document.querySelector(`.release-layout-switch [data-value="${value}"]`)?.focus({preventScroll:true});break;}
  case 'import-releases':importVersions();break;
  case 'view-release-board':openVersionBoard(id);break;
  case 'generate-release-report':{if(buildChangelog(project(),id,t).length>50000){toast(t('releaseReportTooLong'));break;}let success;mutate(()=>{success=regenerateReleaseReport(project(),id,t);if(success)delete ui.releaseDrafts[id];});toast(t(success?'saved':'releaseInvalid'),success);break;}
  case 'save-release-report':saveVersionReport(id);break;
  case 'copy-release-report':copyReleaseReport(id);break;
  case 'download-release-report':downloadReleaseReport(id);break;
  case 'publish-release':confirmPublishRelease(id);break;
  case 'delete-release':confirmAction(t('deleteVersion'),t('deleteVersionHint'),()=>{mutate(()=>{removeRelease(project(),id);ui.releaseId='';ui.releaseFilter='';});toast(t('deleted'),true);});break;
  case 'new-board':editBoard();break;
  case 'delete-board':removeBoard(id);break;
  case 'edit-board':editBoard(id);break;
  case 'switch-board':switchBoard(id);break;
  case 'open-board':if(project().boards.some(b=>b.id===id)){ui.view='tasks';ui.mobileSidebar=false;ui.tool='select';switchBoard(id);}break;
  case 'new-column':editColumn();break;
  case 'rename-column':editColumn(id);break;
  case 'column-menu':{const column=project().columns.find(c=>c.id===id);if(column)popover(`<div class="menu-caption">${esc(column.name)}</div>${menuItem('rename-column','note',t('renameColumn'),'',`data-id="${esc(id)}"`)}${menuItem('delete-column','trash',t('deleteColumn'),'',`data-id="${esc(id)}"`)}`,target);break;}
  case 'delete-column':removeColumn(id);break;
  case 'quick-task':quickTask(target.dataset.column);break;
  case 'edit-task':quickTask(null,id,target.dataset.node);break;
  case 'close-dialog':closeDialog();break;
  case 'add-menu':addMenu(target);break;
  case 'settings':settingsMenu(target);break;
  case 'tool-select':ui.selectedEdge=null;ui.tool='select';ui.connectFrom=null;renderView();break;
  case 'tool-connect':if(project().canvasLocked)break;ui.selectedEdge=null;ui.tool=ui.tool==='connect'?'select':'connect';ui.connectFrom=null;renderView();break;
  case 'drawing-menu':drawingMenu(target);break;
  case 'draw-tool':case 'draw-color':
    if(ui.view==='canvas'&&!project().canvasLocked){
      if(a==='draw-color'&&canvasColors.includes(target.dataset.value))ui.drawColor=target.dataset.value;
      if(a==='draw-tool'&&inkTools.includes(target.dataset.value))ui.tool=target.dataset.value;
      if(a==='draw-color'&&!drawingTools.includes(ui.tool))ui.tool='marker';
      const hadEdge=ui.selectedEdge;
      ui.selectedEdge=null;ui.connectFrom=null;
      const viewport=document.querySelector('#canvas-viewport');
      viewport.classList.remove('connecting');
      viewport.classList.add('canvas-drawing');
      viewport.classList.toggle('canvas-erasing',ui.tool==='eraser');
      viewport.querySelector('.canvas-instruction span').textContent=t(ui.tool==='eraser'?'canvasEraseHint':'canvasDrawHint');
      viewport.querySelectorAll('[data-action="tool-select"],[data-action="tool-connect"]').forEach(button=>button.setAttribute('aria-pressed','false'));
      const toolButton=viewport.querySelector('[data-action="drawing-menu"]');
      toolButton.setAttribute('aria-pressed','true');
      if(hadEdge)canvasApi.drawEdges?.();
      if(a==='draw-tool')drawingMenu(toolButton);
    }
    break;
  case 'zoom-in':canvasApi.zoom?.(.1);break;
  case 'zoom-out':canvasApi.zoom?.(-.1);break;
  case 'fit':canvasApi.fit?.();break;
  case 'clear-search':ui.search='';document.querySelector('#search').value='';renderView();break;
  case 'export':exportData();break;
  case 'import':if(dialog().open)closeDialog();document.querySelector('#import-file').click();break;
  case 'undo':undo();break;
  case 'start-tutorial':
    dialog().addEventListener('close',()=>tutorial.start(),{once:true});closeDialog();break;
  case 'help':openDialog({title:t('help'),body:`<div class="help-visual">${brandMark()}<span>Lilaxy</span></div><p class="help-copy">${t('helpText')}</p><div class="help-shortcuts"><kbd>Ctrl / ⌘ + K</kbd><kbd>Esc</kbd><kbd>Delete</kbd></div>`,footer:`<button type="button" class="primary-button" data-action="close-dialog">${t('done')}</button><button type="button" class="primary-button" data-action="start-tutorial">${t('tourStart')}</button>`,t});break;
 }
});
document.addEventListener('input',e=>{
 const tool=e.target.dataset.brushWidth,width=Number(e.target.value);
 if(tool&&validBrushWidth(tool,width)){
   ui.brushWidths[tool]=width;
   e.target.nextElementSibling.value=width+' px';
 }
 if(e.target.dataset.releaseReport){ui.releaseDrafts[e.target.dataset.releaseReport]=e.target.value;}
 if(e.target.id==='search'){clearTimeout(searchTimer);ui.search=e.target.value;searchTimer=setTimeout(()=>ui.view==='canvas'?filterCanvas():renderView(),100);}
 if(e.target.validity?.customError)e.target.setCustomValidity('');
});
document.addEventListener('change',e=>{
 if(e.target.matches('select:is([data-time-hour],[data-time-minute],[data-time-period])')){updateTimeField(e.target);return;}
 if(e.target.matches('[data-edge-style]')){
   const edge=project().edges.find(item=>item.id===ui.selectedEdge);
   if(edge&&!project().canvasLocked&&edgeStyles.includes(e.target.value)){
     mutate(()=>{edge.style=e.target.value;});
     document.querySelector('[data-edge-style]')?.focus({preventScroll:true});
   }
   return;
 }
 if(e.target.matches('[data-life-check],[data-life-value]')){personal.change(e.target);return;}
 if(e.target.hasAttribute('data-release-filter')){ui.releaseFilter=e.target.value;renderView();return;}
 if(e.target.hasAttribute('data-release-board-filter')){
   ui.releaseBoardFilter=e.target.value;renderView();
   document.querySelector('[data-release-board-filter]')?.focus({preventScroll:true});
   return;
 }
 const input=e.target;
 if(!input.dataset.task)return;
 const {node:owner,task:id}=input.dataset;
 if(!node(owner)?.items.some(task=>task.id===id))return;
 const board=input.closest('.board-scroll');
 if(!board){mutate(()=>setTaskCompleted(project(),owner,id,input.checked));return;}
 const restoreFocus=input.matches(':focus-visible');
 mutate(()=>setTaskCompleted(project(),owner,id,input.checked),false);
 renderView();
 if(restoreFocus){
   document.querySelector(`input[data-task="${CSS.escape(id)}"][data-node="${CSS.escape(owner)}"]`)?.focus({preventScroll:true});
 }
});
document.querySelector('#import-file').addEventListener('change',async e=>{
 try{const file=e.target.files[0];if(!file)return;if(file.size>15*1024*1024)throw Error();const data=JSON.parse(await file.text());if(!validateState(data))throw Error();const shared=state.projects.filter(project=>account.shared(project.id));
 const projects=data.projects.filter(project=>!project.id.startsWith('shared:'));
 for(const project of shared){const index=projects.findIndex(item=>item.id===project.id);if(index<0)projects.push(project);else projects[index]=project;}
 data.projects=projects;
 if(!projects.some(project=>project.id===data.activeProject))data.activeProject=projects[0]?.id;
 if(!validateState(data)||!projects.some(project=>account.shared(project.id)?.owner!==false))throw Error();
 pendingImport=data;confirmAction(t('import'),t(data.personal?'personalImportConfirm':'importConfirm'),()=>{mutate(()=>{const personal=state.personal;state=pendingImport;if(personal&&!state.personal)state.personal=personal;ui.camera.initialized=false;ui.search='';ui.selected=null;ui.releaseId='';ui.releaseFilter='';ui.releaseDrafts={};});pendingImport=null;toast(t('imported'));},t('replace'));}
 catch{toast(t('invalidImport'));}finally{e.target.value='';}
});
document.addEventListener('keydown',e=>{
 if(document.querySelector('#cookie-notice[open]'))return;
 const editing=e.target.closest?.('input,textarea,select,[contenteditable="true"]');
 const key=e.key.toLowerCase();
 if(e.key==='Escape'){const action=document.querySelector('.popover-menu')?.dataset.sidebarPreference;if(action){e.preventDefault();document.querySelector('#popover').innerHTML='';document.querySelector(`.compact-preferences [data-action="${action}"]`)?.focus();return;}}
 if((e.ctrlKey||e.metaKey)&&key==='k'&&!dialog().open&&ui.mode==='projects'){e.preventDefault();document.querySelector('#search')?.focus();return;}
 if(e.key==='Escape'){if(ui.mobileSidebar){ui.mobileSidebar=false;document.querySelector('.sidebar').classList.remove('mobile-open');document.querySelector('.sidebar-scrim').classList.remove('visible');syncSidebar();document.querySelector('.topbar [data-action="sidebar"]').focus();}ui.tool='select';ui.connectFrom=null;selectNode(null);document.querySelector('#popover').innerHTML='';if(ui.view==='canvas'&&!dialog().open)renderView();}
 if(dialog().open||e.defaultPrevented)return;
 // Fall back to the physical key on non-Latin layouts without taking Ctrl+Y on QWERTZ.
 const undoKey=key==='z'||(e.code==='KeyZ'&&!/^[a-z]$/.test(key));
 if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&undoKey&&(!editing||editing.hasAttribute('data-brush-width'))){
   e.preventDefault();undo();return;
 }
 if(editing)return;
 if((e.key==='Delete'||e.key==='Backspace')&&ui.selected&&ui.view==='canvas'){
   e.preventDefault();deleteNode(ui.selected);
 }
});
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden&&ui.view==='personalToday'&&!dialog().open&&document.querySelector('[data-dashboard-date]')?.dataset.dashboardDate!==today())renderView();
});
applyDeviceChoices(false);
render();
offerTutorial();
watchDevicePreferences(applyDeviceChoices);
if(account.loadError)toast(t('storageError'));
