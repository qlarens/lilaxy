import { esc,uid,columnStatus,columnTasks,validTaskDetails } from './model.js';
import { icon } from './icons.js';

export function taskBadges(task,t){
  const badge=(name,label,content='')=>`<span class="task-badge" role="img" title="${esc(label)}" aria-label="${esc(label)}">${icon(name)}${content}</span>`;
  const todos=task.todos||[],done=todos.filter(i=>i.done).length;
  return `<div class="task-badges">${task.description?badge('note',t('taskDescription')):''}${task.startDate?badge('calendarStart',`${t('startDate')}: ${task.startDate}`):''}${task.endDate?badge('calendarEnd',`${t('endDate')}: ${task.endDate}`):''}${todos.length?badge('listChecks',`${t('subtasks')}: ${done}/${todos.length}`,`<span>${done}/${todos.length}</span>`):''}</div>`;
}
function todoRow(todo,t){
  return `<div class="task-todo-row" data-todo-id="${esc(todo.id)}"><input type="checkbox" class="todo-done" ${todo.done?'checked':''} aria-label="${t('completeSubtask')}"/><input class="todo-text" value="${esc(todo.text)}" maxlength="1000" aria-label="${t('subtaskTitle')}" placeholder="${t('subtaskTitle')}"/><button type="button" class="icon-button" data-remove-todo aria-label="${t('removeSubtask')}" title="${t('removeSubtask')}">${icon('close')}</button></div>`;
}
export function taskFields(task,columns,t){
  return `<label>${t('taskTitle')}<input name="text" maxlength="1000" required autofocus value="${esc(task.text||'')}"/></label>
    <div class="task-status-fields"><label class="task-complete-label"><input type="checkbox" name="completed" ${task.status==='done'?'checked':''}/><span>${t('taskCompleted')}</span></label><label>${t('column')}<select name="columnId">${columns.map(c=>`<option value="${esc(c.id)}" data-status="${columnStatus(c.name)||'todo'}" ${task.columnId===c.id?'selected':''}>${esc(c.name)}</option>`).join('')}</select></label></div>
    <label>${t('taskPosition')}<select name="before"></select></label>
    <label>${t('taskDescription')}<textarea name="description" rows="3" maxlength="20000" placeholder="${t('taskDescriptionHint')}">${esc(task.description||'')}</textarea></label>
    <div class="task-dates"><label>${t('startDate')}<input type="date" name="startDate" value="${esc(task.startDate||'')}"/></label><label>${t('endDate')}<input type="date" name="endDate" value="${esc(task.endDate||'')}"/></label></div>
    <fieldset class="task-todos"><legend>${t('subtasks')} <span class="task-todo-count"></span></legend><div class="task-todo-list">${(task.todos||[]).map(todo=>todoRow(todo,t)).join('')}</div><button type="button" class="text-button" data-add-todo>${icon('plus')}${t('addSubtask')}</button></fieldset>`;
}
export function bindTaskFields(root,t,project,task){
  const list=root.querySelector('.task-todo-list'),start=root.querySelector('[name=startDate]'),end=root.querySelector('[name=endDate]');
  const update=()=>{
    const rows=[...list.children];
    root.querySelector('.task-todo-count').textContent=rows.length?`${rows.filter(r=>r.querySelector('.todo-done').checked).length}/${rows.length}`:'';
    root.querySelector('[data-add-todo]').disabled=rows.length>=200;
    end.min=start.value;start.max=end.value;
    end.setCustomValidity(start.value&&end.value&&start.value>end.value?t('invalidTaskDates'):'');
  };
  root.querySelector('[data-add-todo]').addEventListener('click',e=>{
    if(list.children.length>=200)return;
    list.insertAdjacentHTML('beforeend',todoRow({id:uid(),text:'',done:false},t));
    list.lastElementChild.querySelector('.todo-text').focus();update();
  });
  list.addEventListener('click',e=>{const remove=e.target.closest('[data-remove-todo]');if(remove){const next=remove.closest('.task-todo-row').nextElementSibling;remove.closest('.task-todo-row').remove();(next?.querySelector('.todo-text')||root.querySelector('[data-add-todo]')).focus();update();}});
  const positions=initial=>{
    const items=columnTasks(project,root.querySelector('[name=columnId]').value),index=items.findIndex(i=>i.id===task.id&&i.nodeId===task.nodeId);
    root.querySelector('[name=before]').innerHTML=`<option value="">${t('taskPositionLast')}</option>`+items.filter(i=>!(i.id===task.id&&i.nodeId===task.nodeId)).map(i=>`<option value="${esc(JSON.stringify({taskId:i.id,nodeId:i.nodeId}))}" ${initial&&index>=0&&items[index+1]===i?'selected':''}>${t('insertBeforeTask')}: ${esc(i.text)}</option>`).join('');
  };
  root.querySelector('[name=columnId]').addEventListener('change',e=>{root.querySelector('[name=completed]').checked=e.target.selectedOptions[0].dataset.status==='done';positions(false);});
  positions(true);
  root.addEventListener('input',update);root.addEventListener('change',update);update();
}
export function readTaskFields(root,form){
  const task={text:form.get('text').trim(),description:form.get('description').trim(),startDate:form.get('startDate'),endDate:form.get('endDate'),todos:[...root.querySelectorAll('.task-todo-row')].map(row=>({id:row.dataset.todoId,text:row.querySelector('.todo-text').value.trim(),done:row.querySelector('.todo-done').checked})).filter(todo=>todo.text)};
  return validTaskDetails(task)?task:null;
}
