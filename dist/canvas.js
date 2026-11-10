import { drawingTools,strokeArt,strokePath } from './canvas-tools.js';
import { esc } from './model.js';
export function mountCanvas({project,ui,onSave,onSelect,onEdit,onConnect,onRemoveEdge,onStroke,onErase,renderStroke,renderEmpty}) {
  const viewport=document.querySelector('#canvas-viewport'),world=document.querySelector('#canvas-world'),svg=document.querySelector('#connections');
  if(!viewport) return {};
  const ink=viewport.querySelector('.canvas-ink-preview'),edgeTools=viewport.querySelector('.canvas-edge-tools');
  const nodes=world.querySelector('#nodes');
  const dashes={dash:'9 6',longDash:'20 9',dot:'1 6'};
  let gesture=null,observer,skipClick=false,pinch=null,pinching=false;
  const touches=new Map();
  const clampZoom=value=>Math.max(.3,Math.min(2,value));
  const elements=()=>[...world.querySelectorAll('.canvas-card')];
  const size=n=>{const el=elements().find(e=>e.dataset.id===n.id);return {width:n.width,height:n.type==='stroke'?n.height:el?.offsetHeight||220};};
  const bounds=()=>{
    if(!project.nodes.length)return {x:0,y:0,width:1000,height:700};
    const x=Math.min(...project.nodes.map(n=>n.x))-55,y=Math.min(...project.nodes.map(n=>n.y))-45;
    return {x,y,width:Math.max(...project.nodes.map(n=>n.x+n.width))-x+55,height:Math.max(...project.nodes.map(n=>n.y+size(n).height))-y+65};
  };
  function drawEdges() {
    svg.innerHTML=project.edges.map(edge=>{
      const a=project.nodes.find(n=>n.id===edge.from),b=project.nodes.find(n=>n.id===edge.to); if(!a||!b)return '';
      const sa=size(a),sb=size(b);let ax=a.x+sa.width/2,ay=a.y+sa.height/2,bx=b.x+sb.width/2,by=b.y+sb.height/2;
      let x1=ax,y1=ay,x2=bx,y2=by,c1x,c1y,c2x,c2y;
      if(Math.abs(ax-bx)>Math.abs(ay-by)*1.1){x1+=ax<bx?sa.width/2:-sa.width/2;x2+=ax<bx?-sb.width/2:sb.width/2;const d=Math.max(40,Math.abs(x2-x1)*.5);c1x=x1+(ax<bx?d:-d);c1y=y1;c2x=x2+(ax<bx?-d:d);c2y=y2;}
      else{y1+=ay<by?sa.height/2:-sa.height/2;y2+=ay<by?-sb.height/2:sb.height/2;const d=Math.max(40,Math.abs(y2-y1)*.5);c1x=x1;c1y=y1+(ay<by?d:-d);c2x=x2;c2y=y2+(ay<by?-d:d);}
      const d=`M${x1},${y1} C${c1x},${c1y} ${c2x},${c2y} ${x2},${y2}`;
      const dash=dashes[edge.style];
      return `<g class="edge ${ui.selectedEdge===edge.id?'edge-selected':''}" data-edge="${esc(edge.id)}"><path class="edge-hit" d="${d}" tabindex="0" role="button" aria-label="${esc(a.title)} → ${esc(b.title)}"/><path class="edge-line" d="${d}" ${dash?`stroke-dasharray="${dash}"`:''}/><circle cx="${x1}" cy="${y1}" r="3.7"/><circle cx="${x2}" cy="${y2}" r="3.7"/></g>`;
    }).join('');
    drawMinimap();positionEdgeTools();
  }
  function positionEdgeTools(){
    if(!edgeTools)return;
    const edge=project.edges.find(item=>item.id===ui.selectedEdge);
    const path=edge&&svg.querySelector(`[data-edge="${CSS.escape(edge.id)}"] .edge-line`);
    edgeTools.hidden=!path;
    if(!path)return;
    const point=path.getPointAtLength(path.getTotalLength()/2),camera=ui.camera;
    const x=point.x*camera.zoom+camera.x,y=point.y*camera.zoom+camera.y;
    const half=edgeTools.offsetWidth/2;
    edgeTools.style.left=Math.max(half+4,Math.min(viewport.clientWidth-half-4,x))+'px';
    edgeTools.style.top=Math.max(edgeTools.offsetHeight+6,Math.min(viewport.clientHeight-4,y-10))+'px';
    edgeTools.querySelector('select').value=edge.style||'solid';
  }
  function chooseEdge(id){
    onSelect(null);
    ui.selectedEdge=id;drawEdges();
  }
  function worldPoint(e){
    const rect=viewport.getBoundingClientRect(),camera=ui.camera;
    const quarter=value=>Math.round(value*4)/4;
    return [quarter((e.clientX-rect.left-camera.x)/camera.zoom),quarter((e.clientY-rect.top-camera.y)/camera.zoom)];
  }
  function sampleInk(event){
    const samples=event.getCoalescedEvents?.()||[];
    const points=gesture.points;
    const count=points.length;
    for(const sample of [...samples,event]){
      if(points.length>=1500)break;
      const point=worldPoint(sample),previous=points.at(-1);
      if(Math.hypot(point[0]-previous[0],point[1]-previous[1])>=.5)points.push(point);
    }
    return points.length!==count;
  }
  function eraseAt(x,y){
    const stroke=document.elementFromPoint(x,y)?.closest('.type-stroke');
    if(!stroke||!nodes.contains(stroke)||stroke.classList.contains('canvas-pinned'))return;
    gesture.removed.add(stroke);
    stroke.classList.add('ink-erasing');
  }
  function restoreErase(){
    if(gesture?.type==='erase')for(const stroke of gesture.removed)stroke.classList.remove('ink-erasing');
  }
  function updateInk(added,removed,edgesChanged){
    const cards=new Map(elements().map(card=>[card.dataset.id,card]));
    for(const id of removed){
      const card=cards.get(id);
      if(card){card.remove();cards.delete(id);}
    }
    for(const {node,index} of added){
      const template=document.createElement('template');
      template.innerHTML=renderStroke(node);
      const card=template.content.firstElementChild;
      const next=project.nodes.slice(index+1).find(item=>cards.has(item.id));
      nodes.insertBefore(card,next?cards.get(next.id):null);
      cards.set(node.id,card);
    }
    const empty=viewport.querySelector('.empty-state');
    if(project.nodes.length)empty?.remove();
    else if(!empty)viewport.insertAdjacentHTML('beforeend',renderEmpty());
    if(edgesChanged)drawEdges();else drawMinimap();
  }
  function drawMinimap(){
    const mini=document.querySelector('#minimap');if(!mini)return;const b=bounds(),factor=Math.min(154/b.width,82/b.height);
    const vx=-ui.camera.x/ui.camera.zoom,vy=-ui.camera.y/ui.camera.zoom;
    mini.innerHTML=`<svg viewBox="0 0 172 100" aria-hidden="true">${project.nodes.map(n=>`<rect x="${9+(n.x-b.x)*factor}" y="${9+(n.y-b.y)*factor}" width="${n.width*factor}" height="${size(n).height*factor}" rx="2" class="${ui.selected===n.id?'mini-selected':''}"/>`).join('')}<rect class="mini-viewport" x="${9+(vx-b.x)*factor}" y="${9+(vy-b.y)*factor}" width="${viewport.clientWidth/ui.camera.zoom*factor}" height="${viewport.clientHeight/ui.camera.zoom*factor}" rx="3"/></svg>`;
  }
  function updateCamera(){
    const c=ui.camera;world.style.transform=`translate(${c.x}px, ${c.y}px) scale(${c.zoom})`;
    viewport.style.backgroundSize=`${24*c.zoom}px ${24*c.zoom}px`;viewport.style.backgroundPosition=`${c.x}px ${c.y}px`;
    document.querySelector('.zoom-value').textContent=`${Math.round(c.zoom*100)}%`;drawMinimap();positionEdgeTools();
  }
  function zoom(delta){
    const c=ui.camera,z=clampZoom(c.zoom+delta),cx=viewport.clientWidth/2,cy=viewport.clientHeight/2;
    c.x=cx-(cx-c.x)*z/c.zoom;c.y=cy-(cy-c.y)*z/c.zoom;c.zoom=z;updateCamera();
  }
  function fit(){const b=bounds(),w=viewport.clientWidth,h=viewport.clientHeight;ui.camera.zoom=Math.min(1,(w-70)/b.width,(h-100)/b.height);ui.camera.zoom=Math.max(.3,ui.camera.zoom);ui.camera.x=(w-b.width*ui.camera.zoom)/2-b.x*ui.camera.zoom;ui.camera.y=(h-b.height*ui.camera.zoom)/2-b.y*ui.camera.zoom-12;updateCamera();}
  function touchCenter(){
    const [a,b]=touches.values(),rect=viewport.getBoundingClientRect();
    return {x:(a.x+b.x)/2-rect.left,y:(a.y+b.y)/2-rect.top,distance:Math.hypot(a.x-b.x,a.y-b.y)};
  }
  function startPinch(){
    const center=touchCenter(),camera=ui.camera;
    pinch={distance:Math.max(1,center.distance),zoom:camera.zoom,
      x:(center.x-camera.x)/camera.zoom,y:(center.y-camera.y)/camera.zoom};
  }
  viewport.addEventListener('pointerdown',e=>{
    if(!touches.size){skipClick=false;pinching=false;}
    if(e.pointerType==='touch'){
      touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(touches.size>=2||pinching){
        if(gesture?.type==='node'){
          const {n,el,x,y}=gesture;n.x=x;n.y=y;
          el.style.left=x+'px';el.style.top=y+'px';drawEdges();
        }
        gesture?.el?.classList.remove('dragging');
        ink.replaceChildren();restoreErase();
        gesture=null;viewport.classList.remove('panning');
        for(const id of touches.keys())viewport.setPointerCapture(id);
        pinching=true;skipClick=true;
        if(touches.size===2)startPinch();
        return;
      }
    }
    if(e.button!==0 || e.target.closest('button,input,a,select'))return;
    if(!project.canvasLocked&&ui.tool==='eraser'){
      gesture={type:'erase',id:e.pointerId,x:e.clientX,y:e.clientY,removed:new Set()};
      eraseAt(e.clientX,e.clientY);
      viewport.setPointerCapture(e.pointerId);
      return;
    }
    if(!project.canvasLocked&&drawingTools.includes(ui.tool)){
      gesture={type:'ink',id:e.pointerId,points:[worldPoint(e)],tool:ui.tool,color:ui.drawColor,width:ui.brushWidths[ui.tool]};
      ink.innerHTML=strokeArt(gesture.points,gesture.color,gesture.tool,gesture.width);
      viewport.setPointerCapture(e.pointerId);
      return;
    }
    if(e.target.closest('.edge-hit'))return;
    const card=e.target.closest('.canvas-card');
    if(card){
      onSelect(card.dataset.id);
      const n=project.nodes.find(n=>n.id===card.dataset.id);
      if(project.canvasLocked||n.canvasPinned||ui.tool==='connect'||!e.target.closest('.card-drag'))return;
      gesture={type:'node',n,el:card,startX:e.clientX,startY:e.clientY,x:n.x,y:n.y};
      card.classList.add('dragging');
    }
    else{gesture={type:'pan',startX:e.clientX,startY:e.clientY,x:ui.camera.x,y:ui.camera.y};viewport.classList.add('panning');}
    gesture.id=e.pointerId;
    viewport.setPointerCapture(e.pointerId);
  });
  viewport.addEventListener('pointermove',e=>{
    if(touches.has(e.pointerId))touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pinching){
      if(pinch&&touches.size>=2){
        const center=touchCenter(),z=clampZoom(pinch.zoom*center.distance/pinch.distance);
        Object.assign(ui.camera,{zoom:z,x:center.x-pinch.x*z,y:center.y-pinch.y*z});
        updateCamera();
      }
      return;
    }
    if(gesture?.id!==e.pointerId)return;
    if(gesture.type==='erase'){
      const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
      const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)/4));
      for(let i=1;i<=steps;i++)eraseAt(gesture.x+dx*i/steps,gesture.y+dy*i/steps);
      gesture.x=e.clientX;gesture.y=e.clientY;
      return;
    }
    if(gesture.type==='ink'){
      if(sampleInk(e))ink.firstElementChild.setAttribute('d',strokePath(gesture.points));
      return;
    }
    const dx=e.clientX-gesture.startX,dy=e.clientY-gesture.startY;gesture.moved=Math.abs(dx)+Math.abs(dy)>3;
    if(gesture.type==='pan'){ui.camera.x=gesture.x+dx;ui.camera.y=gesture.y+dy;updateCamera();}
    else{gesture.n.x=Math.round(gesture.x+dx/ui.camera.zoom);gesture.n.y=Math.round(gesture.y+dy/ui.camera.zoom);gesture.el.style.left=`${gesture.n.x}px`;gesture.el.style.top=`${gesture.n.y}px`;drawEdges();}
  });
  function endGesture(e){
    if(e.type==='lostpointercapture'&&e.target!==viewport)return;
    if(touches.delete(e.pointerId)&&pinching){
      if(touches.size>=2)startPinch();
      else pinch=null;
      return;
    }
    if(gesture?.id!==e.pointerId)return;
    if(gesture.type==='erase'){
      const ids=[...gesture.removed].map(stroke=>stroke.dataset.id);
      restoreErase();gesture=null;skipClick=true;
      if(e.type==='pointerup'&&ids.length)onErase(ids);
      return;
    }
    if(gesture.type==='ink'){
      if(e.type==='pointerup')sampleInk(e);
      const stroke=gesture;gesture=null;ink.replaceChildren();skipClick=true;
      if(e.type==='pointerup'&&stroke.points.length>1)onStroke(stroke);
      return;
    }
    skipClick=gesture.type==='node'||gesture.moved;
    gesture.el?.classList.remove('dragging');viewport.classList.remove('panning');
    if(gesture.type==='node'&&gesture.moved)onSave();
    gesture=null;
  }
  for(const name of ['pointerup','pointercancel','lostpointercapture'])viewport.addEventListener(name,endGesture);
  viewport.addEventListener('click',e=>{
    if(skipClick&&(e.detail||e.pointerType)){
      if(pinching){e.preventDefault();e.stopPropagation();}
      else skipClick=false;
      return;
    }
    if(e.target.closest('button,input,a,select,label'))return;
    const edge=e.target.closest('.edge');
    if(edge&&!project.canvasLocked){chooseEdge(edge.dataset.edge);return;}
    const card=e.target.closest('.canvas-card');if(card&&!project.canvasLocked&&ui.tool==='connect')onConnect(card.dataset.id);
    else if(!card&&!e.target.closest('.edge-hit'))onSelect(null);
  },true);
  viewport.addEventListener('dblclick',e=>{if(project.canvasLocked)return;const card=e.target.closest('.canvas-card');if(card&&!e.target.closest('input,a,button'))onEdit(card.dataset.id);const edge=e.target.closest('.edge');if(edge)onRemoveEdge(edge.dataset.edge);});
  viewport.addEventListener('keydown',e=>{if(project.canvasLocked)return;const edge=e.target.closest('.edge');if(edge&&['Enter',' '].includes(e.key)){e.preventDefault();chooseEdge(edge.dataset.edge);edgeTools.querySelector('select').focus({preventScroll:true});return;}if(edge&&['Delete','Backspace'].includes(e.key)){e.preventDefault();e.stopPropagation();onRemoveEdge(edge.dataset.edge);}if(e.key==='Enter'&&e.target.classList.contains('canvas-card')){e.preventDefault();ui.tool==='connect'?onConnect(e.target.dataset.id):onEdit(e.target.dataset.id);}});
  viewport.addEventListener('wheel',e=>{e.preventDefault();if(e.ctrlKey||e.metaKey)zoom(-e.deltaY*.002);else{ui.camera.x-=e.deltaX;ui.camera.y-=e.deltaY;updateCamera();}},{passive:false});
  observer=new ResizeObserver(()=>{drawEdges();updateCamera();});observer.observe(viewport);elements().filter(e=>!e.classList.contains('type-stroke')).forEach(e=>observer.observe(e));
  drawEdges(); if(!ui.camera.initialized){
    const b=bounds();ui.camera.zoom=viewport.clientWidth<700?.85:Math.max(.75,Math.min(1,(viewport.clientWidth-90)/b.width));
    const center=project.nodes.find(n=>n.type==='project')||project.nodes[0];
    ui.camera.x=viewport.clientWidth<700&&center?viewport.clientWidth/2-(center.x+center.width/2)*ui.camera.zoom:(viewport.clientWidth-b.width*ui.camera.zoom)/2-b.x*ui.camera.zoom;
    ui.camera.y=30-(b.y+25)*ui.camera.zoom;ui.camera.initialized=true;updateCamera();
  }else updateCamera();
  function focus(id){const n=project.nodes.find(n=>n.id===id);if(!n)return;ui.camera.x=viewport.clientWidth/2-(n.x+n.width/2)*ui.camera.zoom;ui.camera.y=viewport.clientHeight/2-(n.y+size(n).height/2)*ui.camera.zoom;updateCamera();}
  return {fit,zoom,focus,drawEdges,updateInk,destroy:()=>observer.disconnect(),center:()=>({x:(viewport.clientWidth/2-ui.camera.x)/ui.camera.zoom-150,y:(viewport.clientHeight/2-ui.camera.y)/ui.camera.zoom-100})};
}
