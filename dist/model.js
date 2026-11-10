import { normalizeReleases,validateProjectReleases } from './releases.js';
import { canvasColors,drawingTools,edgeStyles,validBrushWidth,maxStrokePoints,maxClippedStrokePoints } from './canvas-tools.js';
import { stickerIds } from './canvas-stickers.js';
import { validatePersonal } from './personal-model.js';
export const uid = () => globalThis.crypto?.randomUUID?.() || `d-${Date.now()}-${Math.random().toString(36).slice(2)}`;
export const nodeTypes = ['project','note','tasks','links','tags','chart','sticker','text','stroke'];
export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function safeUrl(value) { try { const u = new URL(value); return ['https:','http:'].includes(u.protocol) ? u.href : null; } catch { return null; } }
export const allTasks = project => project.nodes.filter(n => n.type === 'tasks').flatMap(n => n.items.map(item => ({...item,nodeId:n.id})));
const columnNames = {
  ru:{todo:'Запланировано',doing:'В работе',done:'Готово'},
  uk:{todo:'Заплановано',doing:'У роботі',done:'Готово'},
  en:{todo:'Planned',doing:'In progress',done:'Done'}
};
export const boardIcons = ['', 'grid', 'folder', 'check', 'note', 'spark', 'tag', 'clock', 'home'];
export const boardColors = ['#9c9db4','#a78bfa','#60a5fa','#34d399','#fbbf24','#fb923c','#f87171','#f472b6'];
const defaultBoardNames={ru:'Основная доска',uk:'Основна дошка',en:'Main board'};
export const activeBoard = project => project.boards?.find(b=>b.id===project.activeBoard)||project.boards?.[0];
export const boardColumns = (project,boardId=activeBoard(project)?.id) => project.columns.filter(c=>(c.boardId||project.activeBoard)===boardId);
export function createBoard(name,icon='',color=boardColors[0]) {
  if(typeof name!=='string'||!name.trim()||name.trim().length>200||!boardIcons.includes(icon)||!boardColors.includes(color))return null;
  return {id:uid(),name:name.trim(),icon,color};
}
export function addBoard(project,name,icon='',color=boardColors[0],lang='ru') {
  const board=createBoard(name,icon,color);if(!board)return null;
  project.boards.push(board);project.activeBoard=board.id;
  project.columns.push(...Object.values(columnNames[lang]||columnNames.ru).map(name=>createColumn(name,board.id)));
  return board;
}
export function updateBoard(project,id,name,icon,color) {
  const board=project.boards.find(b=>b.id===id);
  if(!board||typeof name!=='string'||!name.trim()||name.trim().length>200||!boardIcons.includes(icon)||!boardColors.includes(color))return false;
  Object.assign(board,{name:name.trim(),icon,color});return true;
}
export function deleteBoard(project,id,lang='ru'){
  if(!project.boards.some(board=>board.id===id))return false;
  const columns=new Set(boardColumns(project,id).map(column=>column.id));
  project.boards=project.boards.filter(board=>board.id!==id);
  project.columns=project.columns.filter(column=>!columns.has(column.id));
  for(const node of project.nodes.filter(node=>node.type==='tasks'))node.items=node.items.filter(item=>!columns.has(item.columnId));
  for(const release of project.releases||[])if(release.scopeBoardId===id)release.scopeBoardId='';
  if(!project.boards.length)addBoard(project,defaultBoardNames[lang]||defaultBoardNames.ru,'',boardColors[0],lang);
  if(project.activeBoard===id)project.activeBoard=project.boards[0].id;
  return true;
}
export function moveBoard(project,boardId,beforeId=null){
  const from=project.boards.findIndex(board=>board.id===boardId);
  if(from<0||boardId===beforeId||beforeId!==null&&!project.boards.some(board=>board.id===beforeId)||(project.boards[from+1]?.id??null)===beforeId)return false;
  const [board]=project.boards.splice(from,1),to=beforeId===null?project.boards.length:project.boards.findIndex(board=>board.id===beforeId);
  project.boards.splice(to,0,board);return true;
}
export function columnStatus(name) {
  const normalized=name.trim().toLocaleLowerCase();
  return ['todo','doing','done'].find(status=>Object.values(columnNames).some(names=>names[status].toLocaleLowerCase()===normalized)) || null;
}
export const createColumn = (name,boardId) => ({id:uid(),name:name.trim().slice(0,200),...(boardId?{boardId}:{})});
export function statusColumn(project,status,lang='ru',boardId=project.activeBoard) {
  let column=boardColumns(project,boardId).find(c=>columnStatus(c.name)===status);
  if(!column){column=createColumn((columnNames[lang]||columnNames.ru)[status],boardId);project.columns.push(column);}
  return column;
}
export const taskStatus=(item,column)=>item.completed===true?'done':item.completed===false?(columnStatus(column.name)==='doing'?'doing':'todo'):columnStatus(column.name)||'todo';
export function normalizeBoards(state) {
  for(const p of state.projects){
    normalizeReleases(p);
    p.boards ??= [createBoard(defaultBoardNames[state.lang]||defaultBoardNames.ru)];
    if(!p.boards.some(b=>b.id===p.activeBoard))p.activeBoard=p.boards[0].id;
    p.columns ??= Object.values(columnNames[state.lang]||columnNames.ru).map(name=>createColumn(name,p.activeBoard));
    for(const column of p.columns)column.boardId ??= p.activeBoard;
    for(const n of p.nodes.filter(n=>n.type==='tasks'))for(const item of n.items){
      const column=p.columns.find(c=>c.id===item.columnId)||statusColumn(p,item.status,state.lang);
      item.columnId=column.id;
      item.status=taskStatus(item,column);
    }
    const nextOrder=new Map();
    for(const item of allTasks(p))if(Number.isFinite(item.order))nextOrder.set(item.columnId,Math.max(nextOrder.get(item.columnId)||0,item.order+1));
    for(const n of p.nodes.filter(n=>n.type==='tasks'))for(const item of n.items)if(!Number.isFinite(item.order)){
      item.order=nextOrder.get(item.columnId)||0;nextOrder.set(item.columnId,item.order+1);
    }
  }
  return state;
}
export const columnTasks=(project,columnId)=>allTasks(project).filter(i=>i.columnId===columnId).sort((a,b)=>(a.order??0)-(b.order??0));
export function moveTask(project,nodeId,taskId,columnId,before=null) {
  const item=project.nodes.find(n=>n.id===nodeId&&n.type==='tasks')?.items.find(i=>i.id===taskId);
  const column=project.columns.find(c=>c.id===columnId);
  if(!item||!column)return false;
  if(before?.taskId===taskId&&before?.nodeId===nodeId)return item.columnId===columnId;
  const destination=columnTasks(project,columnId).filter(i=>!(i.id===taskId&&i.nodeId===nodeId));
  const index=before?destination.findIndex(i=>i.id===before.taskId&&i.nodeId===before.nodeId):destination.length;
  if(index<0)return false;
  const sourceId=item.columnId;
  item.columnId=column.id;item.status=taskStatus(item,column);
  destination.splice(index+(before?.after?1:0),0,{...item,nodeId});
  for(const [order,entry] of destination.entries())project.nodes.find(n=>n.id===entry.nodeId).items.find(i=>i.id===entry.id).order=order;
  if(sourceId&&sourceId!==columnId)for(const [order,entry] of columnTasks(project,sourceId).entries())project.nodes.find(n=>n.id===entry.nodeId).items.find(i=>i.id===entry.id).order=order;
  return true;
}
export function setTaskCompleted(project,nodeId,taskId,done){
  const item=project.nodes.find(n=>n.id===nodeId&&n.type==='tasks')?.items.find(i=>i.id===taskId);
  const source=project.columns.find(c=>c.id===item?.columnId);if(!item||!source)return false;
  item.completed=done;item.status=taskStatus(item,source);
  return true;
}
export function validTaskDate(value){
  if(value==='')return true;
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const date=new Date(`${value}T00:00:00Z`);return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;
}
export function validTaskDetails(item){
  return (item.order===undefined||Number.isSafeInteger(item.order)&&item.order>=0)&&
    (item.completed===undefined||typeof item.completed==='boolean')&&
    (item.previousColumnId===undefined||string(item.previousColumnId,100))&&
    (item.description===undefined||string(item.description,20000))&&
    (item.startDate===undefined||validTaskDate(item.startDate))&&
    (item.endDate===undefined||validTaskDate(item.endDate))&&
    !(item.startDate&&item.endDate&&item.startDate>item.endDate)&&
    (item.todos===undefined||Array.isArray(item.todos)&&item.todos.length<=200&&
      item.todos.every(todo=>todo&&string(todo.id,100)&&todo.id&&string(todo.text,1000)&&todo.text.trim()&&typeof todo.done==='boolean')&&
      new Set(item.todos.map(todo=>todo.id)).size===item.todos.length);
}
export function renameColumn(project,columnId,name) {
  const column=project.columns.find(c=>c.id===columnId),trimmed=name.trim();
  if(!column||!trimmed||trimmed.length>200)return false;
  column.name=trimmed;
  for(const n of project.nodes.filter(n=>n.type==='tasks'))for(const item of n.items){
    if(item.columnId===columnId)item.status=taskStatus(item,column);
  }
  return true;
}
export function deleteColumn(project,columnId,targetId,replacementName) {
  const source=project.columns.find(c=>c.id===columnId);if(!source)return false;
  const boardId=source.boardId||project.activeBoard;
  const tasks=columnTasks(project,columnId);
  let target;
  if(tasks.length){
    target=boardColumns(project,boardId).find(c=>c.id===targetId&&c.id!==columnId);
    if(!target){
      if(boardColumns(project,boardId).length!==1||targetId||typeof replacementName!=='string'||!replacementName.trim()||replacementName.trim().length>200)return false;
      target=createColumn(replacementName,boardId);project.columns.push(target);
    }
    for(const item of tasks)moveTask(project,item.nodeId,item.id,target.id);
  }
  project.columns=project.columns.filter(c=>c.id!==columnId);
  return true;
}
export function progress(project) { const tasks=allTasks(project),done=tasks.filter(t=>t.status==='done').length; return {total:tasks.length,done,percent:tasks.length ? Math.round(done/tasks.length*100) : 0}; }
export function boardProgress(project){
  const columnBoards=new Map(project.columns.map(c=>[c.id,c.boardId||project.activeBoard]));
  const counts=new Map((project.boards||[]).map(board=>[board.id,{total:0,done:0}]));
  for(const item of allTasks(project)){
    const count=counts.get(columnBoards.get(item.columnId));if(!count)continue;
    count.total++;if(item.status==='done')count.done++;
  }
  return (project.boards||[]).map(board=>({...board,...counts.get(board.id)}));
}
export function seed() {
  const now=new Date().toISOString();
  return normalizeBoards({version:1,lang:'ru',theme:'light',activeProject:'studio',projects:[{
    id:'studio',name:'Личная студия',description:'Пространство для идей, которые хочется воплотить.',color:'#8b6cef',updatedAt:now,
    nodes:[
      {id:'idea',type:'note',title:'Идея и позиционирование',body:'Создавать полезные цифровые продукты для креативных людей.\n\nФокус на простоте, эстетике и реальной пользе.\n\nЛичная студия как пространство для устойчивого роста.',tags:['Идеи'],x:66,y:55,width:300,updatedAt:now},
      {id:'steps',type:'tasks',title:'Первые шаги',items:[{id:'t1',text:'Собрать требования и гипотезы',status:'done'},{id:'t2',text:'Сделать прототип главного экрана',status:'doing'},{id:'t3',text:'Показать первым пользователям',status:'todo'}],tags:[],x:735,y:72,width:310,updatedAt:now},
      {id:'center',type:'project',title:'Личная студия',body:'Пространство для идей, заметок, задач и вдохновения. Всё, что помогает двигаться вперёд.',tags:['Дизайн','Запуск'],x:410,y:290,width:300,updatedAt:now},
      {id:'refs',type:'links',title:'Вдохновение',links:[{title:'Are.na — коллекции идей',url:'https://www.are.na/'},{title:'Awwwards — цифровой дизайн',url:'https://www.awwwards.com/'},{title:'Excalidraw — визуальные мысли',url:'https://excalidraw.com/'}],tags:[],x:32,y:425,width:310,updatedAt:now},
      {id:'progress',type:'chart',title:'Прогресс проекта',tags:[],x:812,y:370,width:282,updatedAt:now},
      {id:'directions',type:'tags',title:'Ключевые направления',tags:['Дизайн','Исследование','Запуск'],x:480,y:600,width:282,updatedAt:now}
    ],edges:[{id:'e1',from:'idea',to:'center'},{id:'e2',from:'center',to:'steps'},{id:'e3',from:'refs',to:'center'},{id:'e4',from:'center',to:'progress'},{id:'e5',from:'center',to:'directions'}]
  },{
    id:'website',name:'Новый сайт',description:'От первой идеи до красивого запуска.',color:'#70a79c',updatedAt:now,
    nodes:[{id:'web-center',type:'project',title:'Новый сайт',body:'Личный сайт с портфолио, проектами и историями о работе.',tags:['Веб','Портфолио'],x:400,y:220,width:300,updatedAt:now},{id:'web-note',type:'note',title:'Что хочется рассказать',body:'Кто я и что создаю.\nЛучшие проекты и процесс работы.\nСпособ связаться и обсудить идею.',tags:['Контент'],x:50,y:70,width:300,updatedAt:now},{id:'web-tasks',type:'tasks',title:'До запуска',items:[{id:'w1',text:'Выбрать структуру сайта',status:'done'},{id:'w2',text:'Подготовить кейсы',status:'todo'},{id:'w3',text:'Сверстать первую версию',status:'todo'}],tags:[],x:770,y:80,width:300,updatedAt:now}],edges:[{id:'we1',from:'web-note',to:'web-center'},{id:'we2',from:'web-center',to:'web-tasks'}]
  }]});
}
function string(v,max=20000) { return typeof v==='string' && v.length<=max; }
export function validateState(s) {
  if(!s || s.version!==1 || !['ru','uk','en'].includes(s.lang) || !['light','dark','system'].includes(s.theme) || !Array.isArray(s.projects) || !s.projects.length || s.projects.length>200) return false;
  if(s.personal!==undefined && !validatePersonal(s.personal)) return false;
  const projectIds=new Set();
  for(const p of s.projects) {
    if(!p || !string(p.id,100) || projectIds.has(p.id) || !string(p.name,200) || !string(p.description,20000) || !/^#[0-9a-f]{6}$/i.test(p.color) || !Array.isArray(p.nodes) || p.nodes.length>2000 || !Array.isArray(p.edges) || p.edges.length>10000) return false;
    if(p.pinned!==undefined && typeof p.pinned!=='boolean') return false;
    if(p.canvasLocked!==undefined && typeof p.canvasLocked!=='boolean') return false;
    const boardIds=new Set();
    if(p.boards!==undefined){
      if(!Array.isArray(p.boards)||!p.boards.length)return false;
      for(const b of p.boards){if(!b||!string(b.id,100)||!b.id||boardIds.has(b.id)||!string(b.name,200)||!b.name.trim()||!boardIcons.includes(b.icon)||!boardColors.includes(b.color))return false;boardIds.add(b.id);}
      if(!boardIds.has(p.activeBoard))return false;
    }else if(p.activeBoard!==undefined)return false;
    const columnIds=new Set();
    if(p.columns!==undefined){
      if(!Array.isArray(p.columns))return false;
      for(const c of p.columns){if(!c||!string(c.id,100)||!c.id||columnIds.has(c.id)||!string(c.name,200)||!c.name.trim()||(c.boardId!==undefined&&!boardIds.has(c.boardId)))return false;columnIds.add(c.id);}
    }
    projectIds.add(p.id); const ids=new Set();
    for(const n of p.nodes) {
      if(!n || !string(n.id,100) || ids.has(n.id) || !nodeTypes.includes(n.type) || !string(n.title,200) || !Number.isFinite(n.x) || !Number.isFinite(n.y) || Math.abs(n.x)>100000 || Math.abs(n.y)>100000 || !Number.isFinite(n.width) || n.width<(n.type==='stroke'?1:n.type==='sticker'?96:180) || n.width>(n.type==='stroke'?20000:600) || !Array.isArray(n.tags) || n.tags.length>100 || !n.tags.every(t=>string(t,100))) return false;
      if(n.canvasPinned!==undefined && typeof n.canvasPinned!=='boolean') return false;
      if(n.type==='sticker' && !stickerIds.includes(n.sticker)) return false;
      if(n.type==='text'&&(!string(n.body,4000)||![undefined,'',...canvasColors].includes(n.ink)||![undefined,'',...canvasColors].includes(n.fill)))return false;
      if(n.type==='stroke'&&(!canvasColors.includes(n.ink)||!drawingTools.includes(n.brush)||
        n.strokeWidth!==undefined&&!validBrushWidth(n.brush,n.strokeWidth)||!Number.isFinite(n.height)||n.height<1||n.height>20000||
        !Array.isArray(n.points)||n.points.length<2||n.points.length>(n.breaks===undefined?maxStrokePoints:maxClippedStrokePoints)||!n.points.every(point=>Array.isArray(point)&&point.length===2&&
          point.every((coordinate,index)=>Number.isFinite(coordinate)&&coordinate>=0&&coordinate<=(index?n.height:n.width)))))return false;
      if(n.type==='stroke'&&n.breaks!==undefined&&(!Array.isArray(n.breaks)||!n.breaks.every((index,i)=>
        Number.isInteger(index)&&index>=(i?n.breaks[i-1]:0)+2&&index<=n.points.length-2)))return false;
      ids.add(n.id);
      if(['note','project'].includes(n.type) && !string(n.body)) return false;
      if(n.type==='tasks' && (!Array.isArray(n.items) || n.items.length>1000 || new Set(n.items.map(i=>i.id)).size!==n.items.length || !n.items.every(i=>i && string(i.id,100) && string(i.text,1000) && ['todo','doing','done'].includes(i.status)))) return false;
      if(n.type==='tasks' && n.items.some(i=>i.columnId!==undefined&&(!string(i.columnId,100)||!columnIds.has(i.columnId))))return false;
      if(n.type==='tasks' && !n.items.every(validTaskDetails))return false;
      if(n.type==='links' && (!Array.isArray(n.links) || n.links.length>100 || !n.links.every(l=>l && string(l.title,500) && string(l.url,2000) && safeUrl(l.url)))) return false;
    }
    const edges=new Set();
    if(!p.edges.every(e=>e && string(e.id,100) && !edges.has(e.id) && (edges.add(e.id),true) && ids.has(e.from) && ids.has(e.to) && e.from!==e.to && (e.style===undefined||edgeStyles.includes(e.style)))) return false;
    if(!validateProjectReleases(p))return false;
  }
  return projectIds.has(s.activeProject);
}
export function reconcileTasks(lines,previous=[]) {
  const used=new Set(); return lines.split('\n').map(x=>x.trim()).filter(Boolean).map(text=>{
    const existing=previous.find(x=>x.text===text&&!used.has(x.id));
    if(existing) {used.add(existing.id); return {...existing};}
    return {id:uid(),text,status:'todo'};
  });
}
export function createNode(type,title,x=400,y=250) {
  return {id:uid(),type,title,x,y,width:300,tags:[],updatedAt:new Date().toISOString(),...(['note','project'].includes(type)?{body:''}:type==='tasks'?{items:[]}:type==='links'?{links:[]}: {})};
}
export function loadState(storage) {
  try { const raw=storage.getItem('dash.workspace.v1'); if(raw) {const state=JSON.parse(raw); if(validateState(state)) return {state:normalizeBoards(state)};return {state:normalizeBoards(seed()),error:true};} } catch {return {state:normalizeBoards(seed()),error:true};}
  return {state:normalizeBoards(seed())};
}
