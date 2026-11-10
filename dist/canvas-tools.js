import {textPalette,displayTextColor} from './color-palette.js';

export const edgeStyles=['solid','dash','longDash','dot'];
export const drawingTools=['marker','highlighter'];
export const inkTools=[...drawingTools,'eraser'];
export const brushWidths={
  marker:{min:2,initial:5,max:24},
  highlighter:{min:8,initial:20,max:56}
};
export function validBrushWidth(tool,width){
  const brush=Object.hasOwn(brushWidths,tool)&&brushWidths[tool];
  return !!brush&&Number.isInteger(width)&&width>=brush.min&&width<=brush.max;
}
const drawingPalette={rose:'#ef316c',amber:'#f39700',green:'#16ba65',teal:'#00b3c1',
  blue:'#2588ff',violet:'#9854ff',gray:'#7e8ba2'};
export const drawingColor=key=>Object.hasOwn(drawingPalette,key)?drawingPalette[key]:'';
export const canvasColors=textPalette.map(color=>color.key);
const lookup=key=>textPalette.find(color=>color.key===key);
export function canvasColor(key,mark='textColor'){
  const color=lookup(key);
  return color?displayTextColor(mark==='textColor'?color.ink:color.fill,mark):'';
}
export function strokePath(points){
  if(!points.length)return '';
  const segments=[`M${points[0].join(',')}`];
  for(let i=1;i<points.length-1;i++){
    const [x,y]=points[i],[nextX,nextY]=points[i+1];
    segments.push(`Q${x},${y} ${(x+nextX)/2},${(y+nextY)/2}`);
  }
  if(points.length>1)segments.push(`L${points.at(-1).join(',')}`);
  return segments.join(' ');
}
export function strokeArt(points,color,tool,width){
  const highlighter=tool==='highlighter';
  const thickness=validBrushWidth(tool,width)?width:brushWidths[tool].initial;
  return `<path d="${strokePath(points)}" fill="none"
    style="stroke:${drawingColor(color)||'currentColor'}" stroke-width="${thickness}"
    stroke-opacity="${highlighter ? .55 : 1}" stroke-linecap="round" stroke-linejoin="round"/>`;
}
