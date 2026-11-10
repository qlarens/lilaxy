export function createOnboarding(t,navigate){
  const steps=[
    ['canvas','.canvas-viewport','tourCanvas'],
    ['canvas','.canvas-toolbar','tourTools'],
    ['notes','.view-tabs [data-view="notes"]','tourDocuments'],
    ['tasks','.view-tabs [data-view="tasks"]','tourTasks'],
    ['versions','.view-tabs [data-view="versions"]','tourVersions'],
    ['personalCalendar','.life-page-head [data-life="event"]','tourCalendar'],
    ['personalWork','.life-page-head [data-life="job"]','tourWork'],
    ['canvas','.topbar [data-action="help"]','tourHelp']
  ];
  let index=-1,panel,target,previous;
  function refresh(){
    if(index<0)return;
    const next=document.querySelector(steps[index][1]);
    if(next===target)return;
    target?.classList.remove('tour-highlight');
    target=next;target?.classList.add('tour-highlight');
    const bounds=target?.getBoundingClientRect();
    panel.classList.toggle('tour-panel-top',!!bounds&&bounds.top>innerHeight/2);
  }
  function stop(){
    index=-1;
    target?.classList.remove('tour-highlight');target=null;
    panel?.remove();panel=null;
    if(previous?.isConnected)previous.focus({preventScroll:true});
  }
  function show(step){
    if(step>=steps.length){stop();return;}
    index=step;
    navigate(steps[index][0]);
    panel.querySelector('[data-tour-count]').textContent=(index+1)+' / '+steps.length;
    panel.querySelector('[data-tour-copy]').textContent=t(steps[index][2]);
    panel.querySelector('[data-tour-prev]').disabled=index===0;
    panel.querySelector('[data-tour-next]').textContent=t(index===steps.length-1?'done':'tourNext');
    refresh();
  }
  function start(){
    if(panel)stop();
    previous=document.activeElement;
    panel=document.createElement('aside');panel.className='workspace-tour';
    panel.setAttribute('aria-label',t('tourTitle'));
    panel.innerHTML=`<div class="workspace-tour-heading"><strong></strong><span data-tour-count></span></div>
      <p data-tour-copy aria-live="polite"></p><div class="workspace-tour-actions">
      <button type="button" class="text-button" data-tour-close></button>
      <button type="button" class="secondary-button" data-tour-prev></button>
      <button type="button" class="primary-button" data-tour-next></button></div>`;
    panel.querySelector('strong').textContent=t('tourTitle');
    panel.querySelector('[data-tour-close]').textContent=t('tourSkip');
    panel.querySelector('[data-tour-prev]').textContent=t('tourPrevious');
    panel.querySelector('[data-tour-close]').onclick=stop;
    panel.querySelector('[data-tour-prev]').onclick=()=>show(index-1);
    panel.querySelector('[data-tour-next]').onclick=()=>show(index+1);
    panel.addEventListener('keydown',event=>{
      if(event.key==='Escape'){event.preventDefault();event.stopPropagation();stop();}
    });
    document.body.append(panel);
    show(0);panel.querySelector('[data-tour-next]').focus({preventScroll:true});
  }
  return {start,refresh};
}
