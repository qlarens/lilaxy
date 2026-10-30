export const releaseStatuses=['planned','in_progress','testing','released'];
export const changeTypes=['feature','improvement','fix'];
const id=()=>globalThis.crypto?.randomUUID?.()||`release-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const tasks=p=>p.nodes.filter(n=>n.type==='tasks').flatMap(n=>n.items.map(item=>({...item,nodeId:n.id})));
const text=(value,max)=>typeof value==='string'&&value.length<=max;
const date=value=>value===''||typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
export const releaseTasks=(p,releaseId)=>tasks(p).filter(item=>item.releaseId===releaseId);
export const releaseScope=(p,release)=>p.boards?.find(b=>b.id===release.scopeBoardId)?.name||'';
export function projectReleaseSummary(p){
  const versions=p.releases||[],released=versions.filter(r=>r.status==='released');
  const candidates=released.length?released:versions,numbers=name=>name.match(/\d+(?:\.\d+)+/)?.[0].split('.').map(Number),useNumbers=candidates.every(r=>numbers(r.name));
  const compareNames=(a,b)=>{
    const left=numbers(a.name),right=numbers(b.name);
    if(useNumbers)for(let i=0;i<Math.max(left.length,right.length);i++){const diff=(left[i]||0)-(right[i]||0);if(diff)return diff;}
    const dateKey=released.length?'releasedOn':'targetDate';
    return a[dateKey].localeCompare(b[dateKey])||a.name.localeCompare(b.name,undefined,{numeric:true,sensitivity:'base'})||a.id.localeCompare(b.id);
  };
  const latest=candidates.reduce((best,r)=>!best||compareNames(r,best)>0?r:best,null);
  return {total:versions.length,latest,released:released.length>0};
}
export function boardReleaseSummaries(p){
  const versions=p.releases||[],known=new Set(versions.map(r=>r.id)),links=new Map((p.boards||[]).map(board=>[board.id,new Set()]));
  const link=(boardId,releaseId)=>{if(known.has(releaseId))links.get(boardId)?.add(releaseId);};
  for(const release of versions)link(release.scopeBoardId,release.id);
  const columnBoards=new Map((p.columns||[]).map(column=>[column.id,column.boardId||p.activeBoard]));
  for(const column of p.columns||[])link(columnBoards.get(column.id),column.releaseId);
  for(const task of tasks(p))link(columnBoards.get(task.columnId),task.releaseId);
  return (p.boards||[]).filter(board=>links.get(board.id).size).map(board=>({boardId:board.id,name:board.name,latest:projectReleaseSummary({...p,releases:versions.filter(r=>r.status==='released'&&links.get(board.id).has(r.id))}).latest}));
}
export function moveRelease(p,releaseId,beforeId=null){
  const from=p.releases.findIndex(r=>r.id===releaseId);
  if(from<0||releaseId===beforeId||beforeId!==null&&!p.releases.some(r=>r.id===beforeId))return false;
  if((p.releases[from+1]?.id??null)===beforeId)return false;
  const [release]=p.releases.splice(from,1),to=beforeId===null?p.releases.length:p.releases.findIndex(r=>r.id===beforeId);
  p.releases.splice(to,0,release);return true;
}
export function defaultTaskRelease(p,columnId,filter=''){
  if(filter==='unassigned')return '';
  if(p.releases.some(r=>r.id===filter))return filter;
  const mapped=p.columns.find(c=>c.id===columnId)?.releaseId;
  return p.releases.some(r=>r.id===mapped)?mapped:'';
}
export function releaseProgress(p,releaseId){const items=releaseTasks(p,releaseId),done=items.filter(i=>i.status==='done').length;return {total:items.length,done,percent:items.length?Math.round(done/items.length*100):0};}
export function normalizeReleases(p){
  p.releases??=[];
  const notes=new Set(p.nodes.filter(n=>['note','links'].includes(n.type)).map(n=>n.id));
  for(const release of p.releases)release.noteIds=release.noteIds.filter(id=>notes.has(id));
}
export function validateProjectReleases(p){
  if(p.releases!==undefined&&(!Array.isArray(p.releases)||p.releases.length>1000))return false;
  const versions=p.releases||[],ids=new Set(),boards=new Set((p.boards||[]).map(b=>b.id)),notes=new Set(p.nodes.filter(n=>['note','links'].includes(n.type)).map(n=>n.id));
  for(const release of versions){
    if(!release||!text(release.id,100)||!release.id||ids.has(release.id)||!text(release.name,200)||!release.name.trim()||!text(release.goal,20000)||!releaseStatuses.includes(release.status)||!date(release.targetDate)||!date(release.releasedOn)||release.scopeBoardId!==''&&!boards.has(release.scopeBoardId)||!Array.isArray(release.noteIds)||release.noteIds.length>200||new Set(release.noteIds).size!==release.noteIds.length||!release.noteIds.every(id=>notes.has(id))||release.reportDraft!==null&&!text(release.reportDraft,50000))return false;
    ids.add(release.id);
    if(release.published!==null){
      const snapshot=release.published;
      if(!snapshot||release.status!=='released'||!text(snapshot.markdown,50000)||!date(snapshot.date)||!Array.isArray(snapshot.entries)||snapshot.entries.length>20000||!snapshot.entries.every(entry=>entry&&text(entry.text,1000)&&changeTypes.includes(entry.type)))return false;
    }else if(release.status==='released')return false;
  }
  for(const c of p.columns||[])if(c.releaseId!==undefined&&c.releaseId!==''&&!ids.has(c.releaseId))return false;
  for(const item of tasks(p))if(item.releaseId!==undefined&&item.releaseId!==''&&!ids.has(item.releaseId)||item.changeType!==undefined&&!changeTypes.includes(item.changeType)||item.releaseNote!==undefined&&!text(item.releaseNote,1000))return false;
  return true;
}
export function createRelease(p,values){
  const release={id:id(),name:typeof values.name==='string'?values.name.trim():'',goal:typeof values.goal==='string'?values.goal.trim():'',status:values.status||'planned',targetDate:values.targetDate||'',releasedOn:'',scopeBoardId:values.scopeBoardId||'',noteIds:values.noteIds||[],reportDraft:null,published:null};
  if(!validateProjectReleases({...p,releases:[...(p.releases||[]),release]}))return null;
  p.releases??=[];p.releases.push(release);return release;
}
export function updateRelease(p,releaseId,values){
  const current=p.releases.find(r=>r.id===releaseId);if(!current)return false;
  const next={...current,name:typeof values.name==='string'?values.name.trim():'',goal:typeof values.goal==='string'?values.goal.trim():'',targetDate:values.targetDate||'',scopeBoardId:values.scopeBoardId||'',noteIds:values.noteIds||[],status:current.published?'released':values.status||'planned'};
  if(current.published&&values.releasedOn!==undefined){next.releasedOn=values.releasedOn;next.published={...current.published,date:values.releasedOn};}
  if(!validateProjectReleases({...p,releases:p.releases.map(r=>r===current?next:r)}))return false;
  Object.assign(current,next);return true;
}
export function removeRelease(p,releaseId){
  if(!p.releases.some(r=>r.id===releaseId))return false;
  p.releases=p.releases.filter(r=>r.id!==releaseId);
  for(const c of p.columns)if(c.releaseId===releaseId)delete c.releaseId;
  for(const n of p.nodes.filter(n=>n.type==='tasks'))for(const item of n.items)if(item.releaseId===releaseId)delete item.releaseId;
  return true;
}
export function columnReleaseHint(name){
  if(typeof name!=='string')return null;
  const match=name.trim().match(/^(release|revisions?|bug[_ -]?fix(?:\s+patch)?|patch|hotfix|релиз|версия|исправления)\s*:?\s*(?:ver(?:sion)?\.?\s*|v\s*)?(\d+(?:\.\d+){1,3}(?:[-+][0-9a-z.-]+)?)\s*$/i);
  if(!match||match[2].length>100)return null;
  return {name:`v${match[2]}`,type:/^(bug|patch|hotfix|исправления)/i.test(match[1])?'fix':/^revisions?/i.test(match[1])?'improvement':'feature'};
}
export function previewColumnReleases(p){
  const groups=new Map(),all=tasks(p);
  for(const column of p.columns){
    const hint=columnReleaseHint(column.name);if(!hint)continue;
    const key=JSON.stringify([column.boardId||p.activeBoard,hint.name.toLowerCase()]);
    if(!groups.has(key))groups.set(key,{key,name:hint.name,boardId:column.boardId||p.activeBoard,columns:[],taskCount:0,unassigned:0,conflicts:0,releaseId:'',ambiguous:false});
    const group=groups.get(key);group.columns.push({id:column.id,name:column.name,type:hint.type});
    if(column.releaseId){if(group.releaseId&&group.releaseId!==column.releaseId)group.ambiguous=true;else group.releaseId=column.releaseId;}
  }
  for(const group of groups.values()){
    const matches=(p.releases||[]).filter(r=>r.scopeBoardId===group.boardId&&r.name.toLowerCase()===group.name.toLowerCase());
    if(!group.releaseId&&matches.length>1)group.ambiguous=true;
    group.releaseId=group.releaseId||matches[0]?.id||'';
    const columns=new Set(group.columns.map(c=>c.id)),items=all.filter(i=>columns.has(i.columnId));
    group.taskCount=items.length;group.unassigned=items.filter(i=>!i.releaseId).length;
    group.conflicts=items.filter(i=>i.releaseId&&i.releaseId!==group.releaseId).length;
    group.pending=group.unassigned>0||group.columns.some(c=>!p.columns.find(column=>column.id===c.id).releaseId);
  }
  return [...groups.values()];
}
export function importColumnReleases(p,selectedKeys){
  const selected=new Set(selectedKeys),result={created:0,linked:0,skipped:0};
  for(const group of previewColumnReleases(p).filter(g=>selected.has(g.key)&&g.pending)){
    if(group.ambiguous){result.skipped+=group.taskCount;continue;}
    const release=p.releases.find(r=>r.id===group.releaseId)||createRelease(p,{name:group.name,scopeBoardId:group.boardId});
    if(!release)continue;if(!group.releaseId)result.created++;
    const sources=new Map(group.columns.map(c=>[c.id,c]));
    for(const column of p.columns)if(sources.has(column.id)&&!column.releaseId)column.releaseId=release.id;
    for(const n of p.nodes.filter(n=>n.type==='tasks'))for(const item of n.items){
      if(!sources.has(item.columnId))continue;
      if(item.releaseId){if(item.releaseId!==release.id)result.skipped++;continue;}
      item.releaseId=release.id;item.changeType??=sources.get(item.columnId).type;result.linked++;
    }
  }
  return result;
}
export function buildChangelog(p,releaseId,t){
  const release=p.releases.find(r=>r.id===releaseId);if(!release)return '';
  const items=releaseTasks(p,releaseId).filter(i=>i.status==='done');
  const blocks=[`# ${release.name}`,release.goal];
  for(const type of changeTypes){const rows=items.filter(i=>(i.changeType||'improvement')===type);if(rows.length)blocks.push(`## ${t('change_'+type)}\n\n`+rows.map(i=>'- '+(i.releaseNote?.trim()||i.text).replace(/\r?\n/g,' ')).join('\n'));}
  return blocks.filter(Boolean).join('\n\n');
}
export function regenerateReleaseReport(p,releaseId,t){
  const release=p.releases.find(r=>r.id===releaseId);if(!release)return false;
  const markdown=buildChangelog(p,releaseId,t);
  if(!text(markdown,50000))return false;
  const next={...release,reportDraft:markdown};
  if(release.published)next.published={...release.published,markdown,entries:releaseTasks(p,releaseId).filter(i=>i.status==='done').map(i=>({text:i.releaseNote?.trim()||i.text,type:i.changeType||'improvement'}))};
  if(!validateProjectReleases({...p,releases:p.releases.map(r=>r===release?next:r)}))return false;
  Object.assign(release,next);return true;
}
export function saveReleaseDraft(p,releaseId,markdown){
  const release=p.releases.find(r=>r.id===releaseId);if(!release||release.published||!text(markdown,50000))return false;
  release.reportDraft=markdown;return true;
}
export function publishRelease(p,releaseId,markdown,publishedOn){
  const release=p.releases.find(r=>r.id===releaseId);if(!release||release.published||!text(markdown,50000)||!date(publishedOn))return false;
  const next={...release,published:{markdown,date:publishedOn,entries:releaseTasks(p,releaseId).filter(i=>i.status==='done').map(i=>({text:i.releaseNote?.trim()||i.text,type:i.changeType||'improvement'}))},status:'released',releasedOn:publishedOn,reportDraft:markdown};
  if(!validateProjectReleases({...p,releases:p.releases.map(r=>r===release?next:r)}))return false;
  Object.assign(release,next);return true;
}
