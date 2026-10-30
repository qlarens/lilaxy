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
  return board?{boardId:board.dataset.board,x:board.scrollLeft,columns:[...board.querySelectorAll('.kanban-drop')].map(list=>({id:list.closest('[data-column]').dataset.column,y:list.scrollTop}))}:null;
}
export function restoreBoardScroll(board,snapshot){
  if(!board||!snapshot||board.dataset.board!==snapshot.boardId)return;
  board.scrollLeft=snapshot.x;
  const positions=new Map(snapshot.columns.map(c=>[c.id,c.y]));
  for(const list of board.querySelectorAll('.kanban-drop'))list.scrollTop=positions.get(list.closest('[data-column]').dataset.column)||0;
}

let suppressClickUntil=0;
export function mountTaskDrag(board,{onOpen,onMove}){
  let dragged=null,source=null,list=null,point=null,before=null,frame=0;
  const marker=board.ownerDocument.createElement('div');
  marker.className='task-insert-marker';marker.setAttribute('aria-hidden','true');
  const place=()=>{
    if(!list||!point)return;
    const next=[...list.querySelectorAll('.kanban-card')].filter(card=>card!==source).find(card=>{const r=card.getBoundingClientRect();return point.y<r.top+r.height/2;});
    before=next?{nodeId:next.dataset.node,taskId:next.dataset.taskId}:null;
    const anchor=next||list.querySelector('.add-kanban-task');
    if(marker.parentNode!==list||marker.nextElementSibling!==anchor)list.insertBefore(marker,anchor);
  };
  const clean=()=>{
    cancelAnimationFrame(frame);frame=0;marker.remove();source?.classList.remove('being-dragged');
    board.querySelectorAll('.drag-over').forEach(col=>col.classList.remove('drag-over'));
    dragged=null;source=null;list=null;point=null;before=null;
  };
  const autoScroll=()=>{
    if(!dragged)return;
    if(point&&list){
      const r=list.getBoundingClientRect(),b=board.getBoundingClientRect();
      list.scrollTop+=point.y<r.top+36?-10:point.y>r.bottom-36?10:0;
      board.scrollLeft+=point.x<b.left+36?-12:point.x>b.right-36?12:0;
      place();
    }
    frame=requestAnimationFrame(autoScroll);
  };
  board.addEventListener('dragstart',e=>{
    const card=e.target.closest('.kanban-card');if(!card)return;
    if(e.target.closest('input,label,.kanban-card-top .icon-button')){e.preventDefault();return;}
    source=card;dragged={nodeId:card.dataset.node,id:card.dataset.taskId};
    e.dataTransfer.setData('text/plain',JSON.stringify(dragged));e.dataTransfer.effectAllowed='move';
    card.classList.add('being-dragged');frame=requestAnimationFrame(autoScroll);
  });
  board.addEventListener('dragover',e=>{
    if(!dragged)return;
    const column=e.target.closest('.kanban-column');if(!column){list=null;marker.remove();return;}
    e.preventDefault();e.dataTransfer.dropEffect='move';
    board.querySelectorAll('.drag-over').forEach(col=>col.classList.toggle('drag-over',col===column));
    column.classList.add('drag-over');list=column.querySelector('.kanban-drop');point={x:e.clientX,y:e.clientY};place();
  });
  board.addEventListener('drop',e=>{
    if(!dragged)return;e.preventDefault();
    const column=e.target.closest('.kanban-column');
    if(!column){clean();return;}
    list=column.querySelector('.kanban-drop');point={x:e.clientX,y:e.clientY};place();
    const move={...dragged,columnId:column.dataset.column,before};
    suppressClickUntil=performance.now()+250;clean();
    onMove(move.nodeId,move.id,move.columnId,move.before);
  });
  board.addEventListener('dragend',()=>{suppressClickUntil=performance.now()+250;clean();});
  board.addEventListener('dragleave',e=>{if(!board.contains(e.relatedTarget)){list=null;point=null;marker.remove();board.querySelectorAll('.drag-over').forEach(col=>col.classList.remove('drag-over'));}});
  board.addEventListener('click',e=>{
    const card=e.target.closest('.kanban-card');if(!card)return;
    if(performance.now()<suppressClickUntil){e.preventDefault();e.stopImmediatePropagation();return;}
    if(!e.target.closest('button,input,label')){e.preventDefault();e.stopPropagation();onOpen(card.dataset.taskId,card.dataset.node);}
  },true);
}
