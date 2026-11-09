import { orderedProjects } from './project-order.js';
import { icon } from './icons.js';
import { esc } from './model.js';
import { personalNav } from './personal-views.js';
import { brandMark } from './brand.js';

export const sidebarPreferenceKey='dash.sidebar.minimised';
export function loadSidebarPreference(storage){
  try{return storage.getItem(sidebarPreferenceKey)==='true';}catch{return false;}
}
export function saveSidebarPreference(storage,minimised){
  try{storage.setItem(sidebarPreferenceKey,String(minimised));}catch{/* Keep the current session usable when storage is unavailable. */}
}
export function loadWorkspaceMode(storage){
  try{return storage.getItem('dash.workspace.mode')==='personal'?'personal':'projects';}catch{return 'projects';}
}
export function saveWorkspaceMode(storage,mode){
  try{storage.setItem('dash.workspace.mode',mode);}catch{/* Keep the current session usable when storage is unavailable. */}
}

export function sidebarView(state,ui,t,button){
  const personal=ui.mode==='personal';
  const navItem=(view,name)=>`<button class="nav-item ${ui.view===view?'active':''}" data-action="navigate" data-view="${view}" title="${t(view)}" aria-label="${t(view)}" ${ui.view===view?'aria-current="page"':''}>${icon(name)}<span class="sidebar-label">${t(view)}</span>${ui.view===view?'<span class="active-dot"></span>':''}</button>`;
  return `<aside id="sidebar" class="sidebar ${ui.mobileSidebar?'mobile-open':''} ${ui.sidebarMinimised?'is-minimised':''}" aria-label="${t('sidebar')}">
    <div class="sidebar-header">
      <a class="brand" href="#" data-action="navigate" data-view="${personal?'personalToday':'canvas'}" aria-label="Lilaxy">${brandMark()}<span class="brand-wordmark">Lilaxy</span></a>
      <button type="button" class="icon-button sidebar-toggle" data-action="minimise-sidebar" title="${t(ui.sidebarMinimised?'expandSidebar':'minimiseSidebar')}" aria-label="${t(ui.sidebarMinimised?'expandSidebar':'minimiseSidebar')}" aria-expanded="${!ui.sidebarMinimised}" aria-controls="sidebar">${icon('panelCollapse')}</button>
    </div>
    <div class="workspace-mode" role="group" aria-label="${t('modeLabel')}">${[['projects','folder','projects'],['personal','heart','personalLife']].map(([mode,symbol,label])=>`<button type="button" data-action="workspace-mode" data-value="${mode}" aria-pressed="${ui.mode===mode}" aria-label="${t(label)}" title="${t(label)}">${icon(symbol)}<span>${t(label)}</span></button>`).join('')}</div>
    ${personal ? `<nav class="main-nav" aria-label="${t('personalLife')}">${personalNav.map(([view,symbol])=>navItem(view,symbol)).join('')}</nav>` : `
    <button class="workspace-button" data-action="projects-menu" title="${t('selectProject')}" aria-label="${t('workspace')}: ${t('selectProject')}"><span class="workspace-avatar">${brandMark()}</span><span class="sidebar-label workspace-copy"><strong>${t('workspace')}</strong><small>Lilaxy workspace</small></span>${icon('down','workspace-chevron')}</button>
    <nav class="main-nav" aria-label="${t('workspace')}">${navItem('overview','home')}${navItem('projects','folder')}${navItem('notes','note')}${navItem('tasks','check')}${navItem('versions','versions')}<div class="nav-divider"></div>${navItem('canvas','canvas')}</nav>
    <div class="project-list-title"><span class="sidebar-label">${t('myProjects')}</span>${button('new-project','plus',t('newProject'))}</div>
    <div class="project-list">${orderedProjects(state).map(p=>`<button class="project-item ${p.id===state.activeProject?'active':''}" data-action="switch-project" data-id="${esc(p.id)}" data-project-id="${esc(p.id)}" data-pinned="${!!p.pinned}" draggable="true" aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown" title="${esc(p.name)}" aria-label="${esc(p.name)}" aria-pressed="${p.id===state.activeProject}" style="--project-color:${p.color}"><span class="project-dot"></span><span class="sidebar-label project-name">${esc(p.name)}</span><span class="project-monogram" aria-hidden="true">${esc(Array.from(p.name.trim())[0]||'D')}</span>${p.id===state.activeProject?icon('chevron','project-chevron'):''}</button>`).join('')}</div>
    <button class="new-project-sidebar" data-action="new-project" title="${t('newProject')}" aria-label="${t('newProject')}">${icon('plus')}<span class="sidebar-label">${t('newProject')}</span></button>`}
    <div class="sidebar-bottom">
      <div class="sidebar-preferences">
        <div class="preference-row"><span>${t('theme')}</span><div class="segmented theme-switch">${['light','dark','system'].map((th,i)=>`<button data-action="theme" data-value="${th}" class="${state.theme===th?'active':''}" aria-label="${t(th)}" title="${t(th)}" aria-pressed="${state.theme===th}">${icon(['sun','moon','monitor'][i])}</button>`).join('')}</div></div>
        <div class="preference-row"><span>${t('language')}</span><div class="segmented lang-switch">${[['en','EN','English'],['ru','RU','Русский'],['uk','UA','Українська']].map(([lang,label,title])=>`<button data-action="language" data-value="${lang}" title="${title}" lang="${lang}" aria-pressed="${state.lang===lang}" class="${state.lang===lang?'active':''}">${label}</button>`).join('')}</div></div>
      </div>
      <div class="sidebar-version">Lilaxy · 1.3.5</div>
      <div class="compact-preferences">
        ${button('theme-menu',state.theme==='system'?'monitor':state.theme==='dark'?'moon':'sun',`${t('theme')}: ${t(state.theme)}`)}
        <button class="icon-button compact-language" data-action="language-menu" title="${t('language')}" aria-label="${t('language')}">${state.lang==='uk'?'UA':state.lang.toUpperCase()}</button>
      </div>
      <div class="user-row"><button class="user-avatar" data-action="account-settings" title="${t('settings')}" aria-label="${t('settings')}">L</button><div class="sidebar-label user-copy"><strong>${t(personal?'personalLife':'workspace')}</strong><span>${t('localOnly')}</span></div>${button('account-settings','more',t('accountSettings'))}</div>
    </div>
  </aside><button class="sidebar-scrim ${ui.mobileSidebar?'visible':''}" data-action="sidebar" aria-label="${t('close')}"></button>`;
}
