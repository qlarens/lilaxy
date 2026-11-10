import {textPalette,displayTextColor} from './color-palette.js';

export const edgeStyles=['solid','dash','longDash','dot'];
export const drawingTools=['marker','highlighter'];
export const inkTools=[...drawingTools,'eraser'];
export const maxStrokePoints=1500;
export const maxClippedStrokePoints=8000;
export const brushWidths={
  marker:{min:2,initial:5,max:24},
  highlighter:{min:8,initial:20,max:56}
};
export function validBrushWidth(tool,width){
  const brush=Object.hasOwn(brushWidths,tool)&&brushWidths[tool];
  return !!brush&&Number.isInteger(width)&&width>=brush.min&&width<=brush.max;
}
export const canvasColors=textPalette.map(color=>color.key);
const lookup=key=>textPalette.find(color=>color.key===key);
export const drawingColor=key=>lookup(key)?.fill||'';
export function canvasColor(key,mark='textColor'){
  const color=lookup(key);
  return color?displayTextColor(mark==='textColor'?color.ink:color.fill,mark):'';
}
export function smoothStroke(points,zoom){
  const maxShift=1.2/zoom;
  return points.map(([x,y],index)=>{
    if(!index||index===points.length-1)return points[index];
    const [px,py]=points[index-1],[nx,ny]=points[index+1];
    const ax=x-px,ay=y-py,bx=nx-x,by=ny-y;
    if(ax*bx+ay*by<0)return points[index];
    const dx=(bx-ax)*.22,dy=(by-ay)*.22;
    const shift=Math.hypot(dx,dy);
    if(!shift)return points[index];
    const ratio=Math.min(1,maxShift/shift);
    return [Math.round((x+dx*ratio)*1000)/1000,Math.round((y+dy*ratio)*1000)/1000];
  });
}

export function strokePath(points,breaks){
  if(!points.length)return '';
  if(breaks!==undefined){
    const starts=new Set([0,...breaks]);
    return points.map((point,index)=>(starts.has(index)?'M':'L')+point.join(',')).join(' ');
  }
  const segments=[`M${points[0].join(',')}`];
  for(let i=1;i<points.length-1;i++){
    const [x,y]=points[i],[nextX,nextY]=points[i+1];
    segments.push(`Q${x},${y} ${(x+nextX)/2},${(y+nextY)/2}`);
  }
  if(points.length>1)segments.push(`L${points.at(-1).join(',')}`);
  return segments.join(' ');
}
export function strokeArt(points,color,tool,width,breaks,withHit=false){
  const highlighter=tool==='highlighter';
  const thickness=validBrushWidth(tool,width)?width:brushWidths[tool].initial;
  const path=strokePath(points,breaks);
  const hit=withHit?`<path class="ink-hit" d="${path}" fill="none" stroke="transparent"
    stroke-linecap="round" stroke-linejoin="round" style="--ink-width:${thickness}px"/>`:'';
  return hit+`<path class="ink-line" d="${path}" fill="none"
    style="stroke:${lookup(color)?.light||'currentColor'}" stroke-width="${thickness}"
    stroke-opacity="${highlighter ? .55 : 1}" stroke-linecap="${highlighter?'butt':'round'}" stroke-linejoin="${highlighter?'bevel':'round'}"/>`;
}
