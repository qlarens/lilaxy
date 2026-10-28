export const uid = () => globalThis.crypto?.randomUUID?.() || `d-${Date.now()}-${Math.random().toString(36).slice(2)}`;
export const nodeTypes = ['project','note','tasks','links','tags','chart'];
export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function safeUrl(value) { try { const u = new URL(value); return ['https:','http:'].includes(u.protocol) ? u.href : null; } catch { return null; } }
export const allTasks = project => project.nodes.filter(n => n.type === 'tasks').flatMap(n => n.items.map(item => ({...item,nodeId:n.id})));
export function progress(project) { const tasks=allTasks(project),done=tasks.filter(t=>t.status==='done').length; return {total:tasks.length,done,percent:tasks.length ? Math.round(done/tasks.length*100) : 0}; }
export function seed() {
  const now=new Date().toISOString();
  return {version:1,lang:'ru',theme:'light',activeProject:'studio',projects:[{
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
  }]};
}
function string(v,max=20000) { return typeof v==='string' && v.length<=max; }
export function validateState(s) {
  if(!s || s.version!==1 || !['ru','uk','en'].includes(s.lang) || !['light','dark','system'].includes(s.theme) || !Array.isArray(s.projects) || !s.projects.length || s.projects.length>200) return false;
  const projectIds=new Set();
  for(const p of s.projects) {
    if(!p || !string(p.id,100) || projectIds.has(p.id) || !string(p.name,200) || !string(p.description,20000) || !/^#[0-9a-f]{6}$/i.test(p.color) || !Array.isArray(p.nodes) || p.nodes.length>2000 || !Array.isArray(p.edges) || p.edges.length>10000) return false;
    projectIds.add(p.id); const ids=new Set();
    for(const n of p.nodes) {
      if(!n || !string(n.id,100) || ids.has(n.id) || !nodeTypes.includes(n.type) || !string(n.title,200) || !Number.isFinite(n.x) || !Number.isFinite(n.y) || Math.abs(n.x)>100000 || Math.abs(n.y)>100000 || !Number.isFinite(n.width) || n.width<180 || n.width>600 || !Array.isArray(n.tags) || n.tags.length>100 || !n.tags.every(t=>string(t,100))) return false;
      ids.add(n.id);
      if(['note','project'].includes(n.type) && !string(n.body)) return false;
      if(n.type==='tasks' && (!Array.isArray(n.items) || n.items.length>1000 || new Set(n.items.map(i=>i.id)).size!==n.items.length || !n.items.every(i=>i && string(i.id,100) && string(i.text,1000) && ['todo','doing','done'].includes(i.status)))) return false;
      if(n.type==='links' && (!Array.isArray(n.links) || n.links.length>100 || !n.links.every(l=>l && string(l.title,500) && string(l.url,2000) && safeUrl(l.url)))) return false;
    }
    const edges=new Set();
    if(!p.edges.every(e=>e && string(e.id,100) && !edges.has(e.id) && (edges.add(e.id),true) && ids.has(e.from) && ids.has(e.to) && e.from!==e.to)) return false;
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
  try { const raw=storage.getItem('dash.workspace.v1'); if(raw) {const state=JSON.parse(raw); if(validateState(state)) return {state};return {state:seed(),error:true};} } catch {return {state:seed(),error:true};}
  return {state:seed()};
}
