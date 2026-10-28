import { icon } from './icons.js';
import { esc } from './model.js';
import { typeIcons, button } from './views.js';
export function openDialog({title,subtitle='',body,footer='',onSubmit,t,danger=false}) {
  const dialog=document.querySelector('#editor'),previous=document.activeElement;
  dialog.innerHTML=`<form id="editor-form"><div class="dialog-top"><span class="dialog-brand">${icon('canvas')} DASH</span>${button('close-dialog','close',t('close'))}</div><h2>${esc(title)}</h2>${subtitle?`<p class="dialog-subtitle">${esc(subtitle)}</p>`:''}<div class="dialog-body">${body}</div><div class="dialog-footer">${footer||`<button type="button" class="secondary-button" data-action="close-dialog">${t('cancel')}</button><button type="submit" class="${danger?'danger-button':'primary-button'}">${t('save')}${icon('arrow')}</button>`}</div></form>`;
  if(!dialog.open)dialog.showModal();
  dialog.querySelector('form').addEventListener('submit',e=>{e.preventDefault();if(dialog.querySelector('form').reportValidity())onSubmit?.(new FormData(e.target),dialog);});
  dialog.onclose=()=>{previous?.isConnected&&previous.focus();};
  dialog.onclick=e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}};
  requestAnimationFrame(()=>dialog.querySelector('[autofocus]')?.focus());
}
export function nodeFields(n,t) {
  const content=['note','project'].includes(n.type)?`<label>${t('content')}<textarea name="body" rows="7" maxlength="20000" placeholder="${t('emptyHint')}">${esc(n.body)}</textarea></label>`:n.type==='tasks'?`<label>${t('checklist')}<textarea name="items" rows="7" maxlength="20000">${esc(n.items.map(i=>i.text).join('\n'))}</textarea><small>${t('checkedHint')}</small></label>`:n.type==='links'?`<label>${t('links')}<textarea name="links" rows="6" maxlength="20000" placeholder="Dash | https://example.com">${esc(n.links.map(l=>`${l.title} | ${l.url}`).join('\n'))}</textarea></label>`:'';
  return `<div class="editor-type">${icon(typeIcons[n.type])}${t(n.type==='tasks'?'taskList':n.type==='links'?'linkList':n.type==='tags'?'tagList':n.type)}</div><label>${t('title')}<input name="title" value="${esc(n.title)}" maxlength="200" required autofocus autocomplete="off"/></label>${content}<label>${t('tags')}<input name="tags" value="${esc(n.tags.join(', '))}" maxlength="2000" placeholder="${esc(t('tags'))}"/></label>`;
}
export const projectFields=(p,t)=>`<label>${t('projectName')}<input name="name" value="${esc(p.name||'')}" maxlength="200" required autofocus autocomplete="off"/></label><label>${t('description')}<textarea name="description" rows="3" maxlength="20000">${esc(p.description||'')}</textarea></label><label>${t('palette')}<input type="color" name="color" value="${p.color||'#8b6cef'}"/></label>`;
