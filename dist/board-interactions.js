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
