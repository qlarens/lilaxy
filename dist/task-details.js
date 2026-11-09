import { taskReleaseFields } from './release-views.js';
import { markdownField } from './markdown-field.js';
import { esc,uid,validTaskDetails } from './model.js';
import { icon } from './icons.js';

export function taskBadges(task,t,release){
  const badge=(name,label,content='')=>`<span class="task-badge" role="img" title="${esc(label)}" aria-label="${esc(label)}">${icon(name)}${content}</span>`;
  const todos=task.todos||[],done=todos.filter(i=>i.done).length;
  return `<div class="task-badges">${release?`<span class="task-badge task-version-label" title="${esc(release.name)}">${icon('versions')}<span>${esc(release.name)}</span></span>`:''}${task.description?badge('note',t('taskDescription')):''}${task.startDate?badge('calendarStart',`${t('startDate')}: ${task.startDate}`):''}${task.endDate?badge('calendarEnd',`${t('endDate')}: ${task.endDate}`):''}${todos.length?badge('listChecks',`${t('subtasks')}: ${done}/${todos.length}`,`<span>${done}/${todos.length}</span>`):''}</div>`;
}
function todoRow(todo,t){
  return `<div class="task-todo-row" data-todo-id="${esc(todo.id)}"><input type="checkbox" class="todo-done" ${todo.done?'checked':''} aria-label="${t('completeSubtask')}"/><input class="todo-text" value="${esc(todo.text)}" maxlength="1000" aria-label="${t('subtaskTitle')}" placeholder="${t('subtaskTitle')}"/><span class="todo-completed-label">${t('subtaskDone')}</span><button type="button" class="icon-button" data-remove-todo aria-label="${t('removeSubtask')}" title="${t('removeSubtask')}">${icon('close')}</button></div>`;
}
export function taskFields(task,t,p={releases:[],boards:[]}){
  return `<label>${t('taskTitle')}<textarea class="task-title-input" name="text" rows="1" maxlength="1000" required autofocus>${esc(task.text||'')}</textarea></label>
    <label class="task-complete-label"><input type="checkbox" name="completed" ${task.status==='done'?'checked':''}/><span>${t('taskCompleted')}</span></label>
    ${taskReleaseFields(task,p,t)}
    <div class="task-dates"><label>${t('startDate')}<input type="date" name="startDate" value="${esc(task.startDate||'')}"/><span class="task-date-placeholder" aria-hidden="true">—</span></label><label>${t('endDate')}<input type="date" name="endDate" value="${esc(task.endDate||'')}"/><span class="task-date-placeholder" aria-hidden="true">—</span></label></div>
    ${markdownField(task.description,t)}
    <fieldset class="task-todos"><legend>${t('subtasks')} <span class="task-todo-count"></span></legend><div class="task-todo-list">${(task.todos||[]).map(todo=>todoRow(todo,t)).join('')}</div><button type="button" class="text-button" data-add-todo>${icon('plus')}${t('addSubtask')}</button></fieldset>`;
}
export function bindTaskFields(root,t){
  const list=root.querySelector('.task-todo-list'),start=root.querySelector('[name=startDate]'),end=root.querySelector('[name=endDate]');
  const title=root.querySelector('.task-title-input');
  const fitTitle=()=>{
    title.style.height='';
    const borders=title.offsetHeight-title.clientHeight;
    title.style.height=Math.ceil(title.scrollHeight+borders)+'px';
  };
  title.addEventListener('input',fitTitle);
  fitTitle();
  title.setSelectionRange(0,0);
  const update=()=>{
    const rows=[...list.children];
    root.querySelector('.task-todo-count').textContent=rows.length?`${rows.filter(r=>r.querySelector('.todo-done').checked).length}/${rows.length}`:'';
    root.querySelector('[data-add-todo]').disabled=rows.length>=200;
    end.min=start.value;start.max=end.value;
    for(const field of [start,end])field.dataset.empty=String(!field.value);
    end.setCustomValidity(start.value&&end.value&&start.value>end.value?t('invalidTaskDates'):'');
  };
  root.querySelector('[data-add-todo]').addEventListener('click',e=>{
    if(list.children.length>=200)return;
    list.insertAdjacentHTML('beforeend',todoRow({id:uid(),text:'',done:false},t));
    list.lastElementChild.querySelector('.todo-text').focus();update();
  });
  list.addEventListener('click',e=>{const remove=e.target.closest('[data-remove-todo]');if(remove){const next=remove.closest('.task-todo-row').nextElementSibling;remove.closest('.task-todo-row').remove();(next?.querySelector('.todo-text')||root.querySelector('[data-add-todo]')).focus();update();}});
  root.addEventListener('input',update);root.addEventListener('change',update);update();
}
export function readTaskFields(root,form){
  const task={releaseId:form.get('releaseId')||'',changeType:form.get('changeType')||'improvement',releaseNote:(form.get('releaseNote')||'').trim(),text:form.get('text').replace(/[\r\n]+/g,' ').trim(),description:form.get('description').trim(),startDate:form.get('startDate'),endDate:form.get('endDate'),todos:[...root.querySelectorAll('.task-todo-row')].map(row=>({id:row.dataset.todoId,text:row.querySelector('.todo-text').value.trim(),done:row.querySelector('.todo-done').checked})).filter(todo=>todo.text)};
  return validTaskDetails(task)?task:null;
}
