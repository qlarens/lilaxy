let suppressBoardTabClickUntil=0;
export function mountBoardTabDrag(container,{onMove}){
  if(!container)return ()=>{};
  let source=null,allowed=false,point=null,beforeId=null,valid=false,frame=0;
  const listeners=[],tabs=()=>[...container.querySelectorAll('.board-tab')];
  const clearMarker=()=>tabs().forEach(tab=>tab.classList.remove('board-drop-before','board-drop-after'));
  const place=()=>{
    clearMarker();valid=false;
    if(!point)return;
    const hit=container.ownerDocument.elementFromPoint(point.x,point.y);
    if(!hit||!container.contains(hit))return;
    if(hit.closest('.board-tab')===source){beforeId=source.dataset.id;valid=true;return;}
    const others=tabs().filter(tab=>tab!==source),distance=tab=>{const r=tab.getBoundingClientRect();return Math.max(r.left-point.x,0,point.x-r.right);};
    if(!others.length)return;
    const target=others.reduce((best,tab)=>distance(tab)<distance(best)?tab:best),r=target.getBoundingClientRect(),after=point.x>r.left+r.width/2;
    beforeId=after?(others[others.indexOf(target)+1]?.dataset.id??null):target.dataset.id;valid=true;
    target.classList.add(after?'board-drop-after':'board-drop-before');
  };
  const clean=()=>{cancelAnimationFrame(frame);frame=0;clearMarker();source?.classList.remove('being-dragged');source=null;point=null;allowed=false;valid=false;container.classList.remove('is-reordering');};
  const scroll=()=>{
    if(!source||!point)return;
    const r=container.getBoundingClientRect(),old=container.scrollLeft;
    container.scrollLeft+=point.x<r.left+32?-10:point.x>r.right-32?10:0;
    if(container.scrollLeft!==old)place();
    frame=requestAnimationFrame(scroll);
  };
  const listen=(name,fn,capture=false)=>{container.addEventListener(name,fn,capture);listeners.push([name,fn,capture]);};
  listen('pointerdown',e=>{allowed=e.button===0&&e.pointerType==='mouse'&&!!e.target.closest('.board-tab');});
  listen('dragstart',e=>{
    const tab=e.target.closest('.board-tab');if(!tab||!allowed){e.preventDefault();return;}
    source=tab;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',tab.dataset.id);
    source.classList.add('being-dragged');container.classList.add('is-reordering');
  });
  listen('dragover',e=>{if(!source)return;e.preventDefault();e.dataTransfer.dropEffect='move';point={x:e.clientX,y:e.clientY};place();if(!frame)frame=requestAnimationFrame(scroll);});
  listen('dragleave',e=>{if(!container.contains(e.relatedTarget)){point=null;valid=false;clearMarker();cancelAnimationFrame(frame);frame=0;}});
  listen('drop',e=>{
    if(!source)return;e.preventDefault();e.stopPropagation();point={x:e.clientX,y:e.clientY};place();
    const id=source.dataset.id,destination=beforeId,commit=valid&&id!==destination;
    suppressBoardTabClickUntil=performance.now()+250;clean();if(commit)onMove(id,destination);
  });
  listen('dragend',()=>{if(source)suppressBoardTabClickUntil=performance.now()+250;clean();});
  listen('click',e=>{if(performance.now()<suppressBoardTabClickUntil){e.preventDefault();e.stopImmediatePropagation();}},true);
  listen('keydown',e=>{
    const tab=e.target.closest('.board-tab');if(!tab||!e.altKey||!['ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault();const items=tabs(),index=items.indexOf(tab);
    if(e.key==='ArrowLeft'&&index>0)onMove(tab.dataset.id,items[index-1].dataset.id);
    if(e.key==='ArrowRight'&&index<items.length-1)onMove(tab.dataset.id,items[index+2]?.dataset.id??null);
  });
  return ()=>{clean();for(const args of listeners)container.removeEventListener(...args);};
}

// Pan only empty board space; task dragging and controls retain their own gestures.
export function mountBoardPan(board){
  let pointer=null;
  const finish=()=>{
    const id=pointer?.id;
    pointer=null;
    board.classList.remove('is-panning');
    if(id!==undefined&&board.hasPointerCapture(id))board.releasePointerCapture(id);
  };
  board.addEventListener('pointerdown',e=>{
    if(e.pointerType!=='mouse'||e.button!==0||!e.isPrimary||e.target.closest('button,a,input,select,textarea,[contenteditable],.kanban-card'))return;
    const area=e.target.closest('.kanban-drop,.board-scroll');
    if(area){
      const r=area.getBoundingClientRect();
      if(e.clientX>=r.left+area.clientLeft+area.clientWidth||e.clientY>=r.top+area.clientTop+area.clientHeight)return;
    }
    pointer={id:e.pointerId,x:e.clientX,y:e.clientY,scroll:board.scrollLeft,panning:false};
  });
  board.addEventListener('pointermove',e=>{
    if(!pointer||pointer.id!==e.pointerId)return;
    if(!(e.buttons&1)){finish();return;}
    const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;
    if(!pointer.panning){
      if(Math.abs(dy)>6&&Math.abs(dy)>Math.abs(dx)){finish();return;}
      if(Math.abs(dx)<6)return;
      pointer.panning=true;
      board.setPointerCapture(e.pointerId);
      board.classList.add('is-panning');
      board.ownerDocument.getSelection()?.removeAllRanges();
    }
    e.preventDefault();
    board.scrollLeft=pointer.scroll-dx;
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture'])board.addEventListener(event,e=>{
    if(pointer?.id===e.pointerId)finish();
  });
  board.addEventListener('pointerleave',()=>{if(!pointer?.panning)finish();});
  board.addEventListener('dragstart',e=>{if(pointer?.panning)e.preventDefault();else finish();});
}

export function captureBoardScroll(board){
  return board?{boardId:board.dataset.board,x:board.scrollLeft,y:board.scrollTop,columns:[...board.querySelectorAll('.kanban-drop')].map(list=>({id:list.closest('[data-column]').dataset.column,y:list.scrollTop}))}:null;
}
export function restoreBoardScroll(board,snapshot){
  if(!board||!snapshot||board.dataset.board!==snapshot.boardId)return;
  board.scrollLeft=snapshot.x;board.scrollTop=snapshot.y;
  const positions=new Map(snapshot.columns.map(c=>[c.id,c.y]));
  for(const list of board.querySelectorAll('.kanban-drop'))list.scrollTop=positions.get(list.closest('[data-column]').dataset.column)||0;
}

let suppressClickUntil=0;
export function mountTaskDrag(board,{onOpen,onMove,isDoneInColumn}){
 let pointer=null,source=null,list=null,point=null,before=null,frame=0,ghost=null;
 const doc=board.ownerDocument,marker=doc.createElement('div');
 marker.className='task-insert-marker';marker.setAttribute('aria-hidden','true');
 const place=()=>{
   const column=point?doc.elementFromPoint(point.x,point.y)?.closest('.kanban-column'):null;
   board.querySelectorAll('.drag-over').forEach(col=>col.classList.toggle('drag-over',col===column));
   if(!column||!board.contains(column)){list=null;marker.remove();return;}
   column.classList.add('drag-over');list=column.querySelector('.kanban-drop');
   const cards=[...list.querySelectorAll('.kanban-card')].filter(card=>card!==source);
   const done=isDoneInColumn(source.dataset.node,source.dataset.taskId,column.dataset.column);
   const group=cards.filter(card=>card.classList.contains('task-is-done')===done);
   const next=group.find(card=>{const r=card.getBoundingClientRect();return point.y<r.top+r.height/2;});
   const reference=next||group.at(-1);
   before=reference?{nodeId:reference.dataset.node,taskId:reference.dataset.taskId,after:!next}:null;
   const anchor=next||(done?cards.find(card=>!card.classList.contains('task-is-done')):null)||list.querySelector('.add-kanban-task');
   if(marker.parentNode!==list||marker.nextElementSibling!==anchor)list.insertBefore(marker,anchor);
 };
 const clean=()=>{
   const id=pointer?.id;pointer=null;
   cancelAnimationFrame(frame);frame=0;marker.remove();ghost?.remove();ghost=null;source?.classList.remove('being-dragged');
   board.classList.remove('is-task-dragging');board.querySelectorAll('.drag-over').forEach(col=>col.classList.remove('drag-over'));
   source=null;list=null;point=null;before=null;
   if(id!==undefined&&board.hasPointerCapture(id))board.releasePointerCapture(id);
 };
 const draw=()=>{
   if(!pointer?.active)return;
   ghost.style.transform='translate('+ (point.x-pointer.offsetX)+'px,'+(point.y-pointer.offsetY)+'px) rotate(2deg)';
   place();
   if(list){const r=list.getBoundingClientRect(),b=board.getBoundingClientRect();
     list.scrollTop+=point.y<r.top+36?-10:point.y>r.bottom-36?10:0;
     board.scrollLeft+=point.x<b.left+36?-12:point.x>b.right-36?12:0;
   }
   frame=requestAnimationFrame(draw);
 };
 board.addEventListener('pointerdown',e=>{
   if(e.pointerType!=='mouse'||e.button!==0||!e.isPrimary||e.target.closest('input,label,.kanban-card-top .icon-button'))return;
   const card=e.target.closest('.kanban-card');if(!card)return;
   source=card;const r=card.getBoundingClientRect();
   pointer={id:e.pointerId,x:e.clientX,y:e.clientY,offsetX:e.clientX-r.left,offsetY:e.clientY-r.top,active:false};
 });
 board.addEventListener('pointermove',e=>{
   if(!pointer||pointer.id!==e.pointerId)return;
   if(!(e.buttons&1)){clean();return;}
   if(!pointer.active){
     if(Math.hypot(e.clientX-pointer.x,e.clientY-pointer.y)<6)return;
     pointer.active=true;board.setPointerCapture(e.pointerId);
     ghost=source.cloneNode(true);ghost.classList.add('task-drag-preview');ghost.setAttribute('aria-hidden','true');ghost.inert=true;
     ghost.style.width=source.getBoundingClientRect().width+'px';doc.body.append(ghost);
     source.classList.add('being-dragged');board.classList.add('is-task-dragging');doc.getSelection()?.removeAllRanges();
   }
   e.preventDefault();point={x:e.clientX,y:e.clientY};place();
   if(!frame)frame=requestAnimationFrame(draw);
 });
 board.addEventListener('pointerup',e=>{
   if(!pointer||pointer.id!==e.pointerId)return;
   if(!pointer.active){clean();return;}
   e.preventDefault();point={x:e.clientX,y:e.clientY};place();
   const move=list?{nodeId:source.dataset.node,id:source.dataset.taskId,columnId:list.closest('.kanban-column').dataset.column,before}:null;
   suppressClickUntil=performance.now()+250;clean();
   if(move)onMove(move.nodeId,move.id,move.columnId,move.before);
 });
 for(const event of ['pointercancel','lostpointercapture'])board.addEventListener(event,e=>{if(pointer?.id===e.pointerId)clean();});
 board.addEventListener('pointerleave',()=>{if(pointer&&!pointer.active)clean();});
 board.addEventListener('dragstart',e=>{if(e.target.closest('.kanban-card'))e.preventDefault();});
 board.addEventListener('click',e=>{
   const card=e.target.closest('.kanban-card');if(!card)return;
   if(performance.now()<suppressClickUntil){e.preventDefault();e.stopImmediatePropagation();return;}
   if(!e.target.closest('button,input,label')){e.preventDefault();e.stopPropagation();onOpen(card.dataset.taskId,card.dataset.node);}
 },true);
}
