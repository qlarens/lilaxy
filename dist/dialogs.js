import { brandMark } from './brand.js';
import { icon } from './icons.js';
import { esc, boardIcons, boardColors } from './model.js';
import { typeIcons, button, boardMark } from './views.js';
import { markdownField, bindMarkdownField } from './markdown-field.js';
export function openDialog({title,subtitle='',body,footer='',onSubmit,t,danger=false,wide=false}) {
  const dialog=document.querySelector('#editor'),previous=document.activeElement;
  dialog.classList.toggle('dialog-wide',wide);
  dialog.setAttribute('aria-labelledby','editor-title');
  dialog.innerHTML=`<form id="editor-form"><div class="dialog-scroll"><div class="dialog-top"><span class="dialog-brand">${brandMark()} Lilaxy</span>${button('close-dialog','close',t('close'))}</div><h2 id="editor-title" tabindex="-1">${esc(title)}</h2>${subtitle?`<p class="dialog-subtitle">${esc(subtitle)}</p>`:''}<div class="dialog-body">${body}</div></div><div class="dialog-footer">${footer||`<button type="button" class="secondary-button" data-action="close-dialog">${t('cancel')}</button><button type="submit" class="${danger?'danger-button':'primary-button'}">${t('save')}${icon('arrow')}</button>`}</div></form>`;
  const mobile=matchMedia('(max-width:760px)').matches;
  const heading=dialog.querySelector('#editor-title');
  const focus=mobile?heading:dialog.querySelector('[autofocus]');
  if(mobile){
    dialog.querySelector('[autofocus]')?.removeAttribute('autofocus');
    heading.setAttribute('autofocus','');
  }
  if(!dialog.open)dialog.showModal();
  focus?.focus({preventScroll:true});
  dialog.scrollTop=0;dialog.querySelector('.dialog-scroll').scrollTop=0;
  bindMarkdownField(dialog,t);
  dialog.querySelector('form').addEventListener('submit',e=>{e.preventDefault();if(dialog.querySelector('form').reportValidity())onSubmit?.(new FormData(e.target),dialog);});
  dialog.onclose=()=>{previous?.isConnected&&previous.focus({preventScroll:true});};
  dialog.onclick=e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}};
}
export function nodeFields(n,t) {
  const content=['note','project'].includes(n.type)?markdownField(n.body,t,{name:'body',label:'content',hint:'emptyHint',plain:n.type==='project'}):n.type==='tasks'?`<label>${t('checklist')}<textarea name="items" rows="7" maxlength="20000">${esc(n.items.map(i=>i.text).join('\n'))}</textarea><small>${t('checkedHint')}</small></label>`:n.type==='links'?`<label>${t('links')}<textarea name="links" rows="6" maxlength="20000" placeholder="Lilaxy | https://example.com">${esc(n.links.map(l=>`${l.title} | ${l.url}`).join('\n'))}</textarea></label>`:'';
  return `<div class="editor-type">${icon(typeIcons[n.type])}${t(n.type==='tasks'?'taskList':n.type==='links'?'linkList':n.type==='tags'?'tagList':n.type)}</div><label>${t('title')}<input name="title" value="${esc(n.title)}" maxlength="200" required autofocus autocomplete="off"/></label>${content}<label>${t('tags')}<input name="tags" value="${esc(n.tags.join(', '))}" maxlength="2000" placeholder="${esc(t('tags'))}"/></label>`;
}
export const projectFields=(p,t)=>`<label>${t('projectName')}<input name="name" value="${esc(p.name||'')}" maxlength="200" required autofocus autocomplete="off"/></label>${markdownField(p.description,t,{label:'description',hint:'description',plain:true})}<label>${t('palette')}<input type="color" name="color" value="${p.color||'#8b6cef'}"/></label>`;
export function boardFields(board,t) {
  const iconLabels=['noBoardIcon','boardIconGrid','boardIconFolder','boardIconCheck','boardIconNote','boardIconSpark','boardIconTag','boardIconClock','boardIconHome'];
  const colorLabels=['boardColorGray','boardColorPurple','boardColorBlue','boardColorGreen','boardColorYellow','boardColorOrange','boardColorRed','boardColorPink'];
  return `<label>${t('boardName')}<input name="name" value="${esc(board.name)}" maxlength="200" required autofocus autocomplete="off"/></label><fieldset class="board-picker"><legend>${t('boardIcon')}</legend><div class="board-icon-choices">${boardIcons.map((name,i)=>`<label class="board-choice-label" title="${t(iconLabels[i])}"><input type="radio" name="icon" value="${name}" ${name===board.icon?'checked':''} aria-label="${t(iconLabels[i])}"/><span class="board-icon-choice">${name?icon(name):'<i class="board-dot"></i>'}</span></label>`).join('')}</div></fieldset><fieldset class="board-picker"><legend>${t('boardColor')}</legend><div class="board-color-choices">${boardColors.map((color,i)=>`<label class="board-choice-label" title="${t(colorLabels[i])}"><input type="radio" name="color" value="${color}" ${color===board.color?'checked':''} aria-label="${t(colorLabels[i])}"/><span class="board-color-choice" style="--swatch:${color}"></span></label>`).join('')}</div></fieldset><p class="column-hint">${t('boardAppearanceHint')}</p><div class="board-preview" aria-label="${t('boardPreview')}">${boardMark(board)}<span>${esc(board.name||t('newBoard'))}</span></div>`;
}
