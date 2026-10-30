const layoutKey='dash.versions.layout';
export function loadReleaseLayout(storage){try{return storage.getItem(layoutKey)==='list'?'list':'grid';}catch{return 'grid';}}
export function saveReleaseLayout(storage,value){try{storage.setItem(layoutKey,value==='list'?'list':'grid');}catch{/* Keep the selected view usable in this session. */}}

// Shared insertion logic for cards and rows; only visible versions are targets.
export function releaseDropTarget(cards,point,layout){
  if(!cards.length)return null;
  const distance=r=>Math.max(r.left-point.x,0,point.x-r.right)**2+Math.max(r.top-point.y,0,point.y-r.bottom)**2;
  const target=cards.reduce((best,card)=>distance(card.rect)<distance(best.rect)?card:best),r=target.rect;
  const after=layout==='list'?point.y>r.top+r.height/2:point.x>r.left+r.width/2||point.y>r.bottom;
  const index=cards.indexOf(target);
  return {targetId:target.id,after,beforeId:after?(cards[index+1]?.id??null):target.id};
}

let suppressClickUntil=0;
export function mountReleaseDrag(container,{onMove}){
  if(!container)return ()=>{};
  const screen=container.closest('.release-screen'),listeners=[];
  let source=null,allowed=false,insertion=null,point=null,frame=0;
  const cards=()=>[...container.querySelectorAll('[data-release-id]')];
  const clearMarker=()=>cards().forEach(card=>card.classList.remove('release-drop-before','release-drop-after'));
  const place=()=>{
    clearMarker();
    if(!point)return;
    const target=container.ownerDocument.elementFromPoint(point.x,point.y);
    if(!target||!container.contains(target)){insertion=null;return;}
    if(target.closest('[data-release-id]')===source){insertion={beforeId:source.dataset.releaseId};return;}
    insertion=releaseDropTarget(cards().filter(card=>card!==source).map(card=>({id:card.dataset.releaseId,rect:card.getBoundingClientRect()})),point,container.dataset.layout);
    if(insertion)cards().find(card=>card.dataset.releaseId===insertion.targetId)?.classList.add(insertion.after?'release-drop-after':'release-drop-before');
  };
  const clean=()=>{
    cancelAnimationFrame(frame);frame=0;point=null;insertion=null;allowed=false;clearMarker();
    source?.classList.remove('being-dragged');source=null;container.classList.remove('is-reordering');
  };
  const autoScroll=()=>{
    if(!source||!point)return;
    const r=screen.getBoundingClientRect(),old=screen.scrollTop;
    screen.scrollTop+=point.y<r.top+48?-12:point.y>r.bottom-48?12:0;
    if(screen.scrollTop!==old)place();
    frame=requestAnimationFrame(autoScroll);
  };
  const listen=(name,handler,capture=false)=>{container.addEventListener(name,handler,capture);listeners.push([name,handler,capture]);};
  listen('pointerdown',e=>{
    const control=e.target.closest('button,a,input,select,textarea');
    allowed=e.button===0&&e.pointerType==='mouse'&&!!e.target.closest('[data-release-id]')&&(!control||control.matches('.release-open,[data-release-drag]'));
  });
  listen('dragstart',e=>{
    const card=e.target.closest('[data-release-id]');
    if(!card||!allowed){e.preventDefault();return;}
    source=card;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',card.dataset.releaseId);
    card.classList.add('being-dragged');container.classList.add('is-reordering');
  });
  listen('dragover',e=>{
    if(!source)return;
    e.preventDefault();e.dataTransfer.dropEffect='move';point={x:e.clientX,y:e.clientY};place();
    if(!frame)frame=requestAnimationFrame(autoScroll);
  });
  listen('dragleave',e=>{if(!container.contains(e.relatedTarget)){point=null;insertion=null;clearMarker();cancelAnimationFrame(frame);frame=0;}});
  listen('drop',e=>{
    if(!source)return;
    e.preventDefault();e.stopPropagation();point={x:e.clientX,y:e.clientY};place();
    const id=source.dataset.releaseId,before=insertion?.beforeId,valid=!!insertion;
    suppressClickUntil=performance.now()+250;clean();
    if(valid&&id!==before)onMove(id,before);
  });
  listen('dragend',()=>{if(source)suppressClickUntil=performance.now()+250;clean();});
  listen('click',e=>{if(performance.now()<suppressClickUntil){e.preventDefault();e.stopImmediatePropagation();}},true);
  listen('keydown',e=>{
    const handle=e.target.closest('[data-release-drag]');
    if(!handle||!e.altKey||!['ArrowUp','ArrowDown'].includes(e.key))return;
    e.preventDefault();const visible=cards(),card=handle.closest('[data-release-id]'),index=visible.indexOf(card);
    if(e.key==='ArrowUp'&&index>0)onMove(card.dataset.releaseId,visible[index-1].dataset.releaseId);
    if(e.key==='ArrowDown'&&index<visible.length-1)onMove(card.dataset.releaseId,visible[index+2]?.dataset.releaseId??null);
  });
  return ()=>{clean();for(const args of listeners)container.removeEventListener(...args);};
}
