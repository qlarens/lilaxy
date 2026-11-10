import {textPalette,displayTextColor} from './color-palette.js';

export const edgeStyles=['solid','dash','longDash','dot'];
export const drawingTools=['marker','highlighter'];
export const inkTools=[...drawingTools,'eraser'];
const drawingPalette={rose:'#ef316c',amber:'#f39700',green:'#16ba65',teal:'#00b3c1',
  blue:'#2588ff',violet:'#9854ff',gray:'#7e8ba2'};
export const drawingColor=key=>Object.hasOwn(drawingPalette,key)?drawingPalette[key]:'';
export const canvasColors=textPalette.map(color=>color.key);
const lookup=key=>textPalette.find(color=>color.key===key);
export function canvasColor(key,mark='textColor'){
  const color=lookup(key);
  return color?displayTextColor(mark==='textColor'?color.ink:color.fill,mark):'';
}
export function strokeArt(points,color,tool){
  const highlighter=tool==='highlighter';
  return `<polyline points="${points.map(point=>point.join(',')).join(' ')}" fill="none"
    style="stroke:${drawingColor(color)||'currentColor'}" stroke-width="${highlighter?20:5}"
    stroke-opacity="${highlighter ? .55 : 1}" stroke-linecap="round" stroke-linejoin="round"/>`;
}
