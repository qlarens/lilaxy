export const descriptionLimit=20000;
export function safeMarkdownURL(value,image=false){
  if(typeof value!=='string'||/[\u0000-\u0020\u007f]/.test(value))return false;
  if(value.startsWith('/')&&!value.startsWith('//')||!image&&value.startsWith('#'))return true;
  try{const url=new URL(value);return ['http:','https:'].includes(url.protocol)||!image&&url.protocol==='mailto:';}catch{return false;}
}
export function cleanMarkdownDocument(node){
  if(!node||typeof node!=='object')return null;
  if(node.type==='image'&&!safeMarkdownURL(node.attrs?.src,true))return node.attrs?.alt?{type:'paragraph',content:[{type:'text',text:node.attrs.alt}]}:null;
  const result={...node};
  if(node.marks)result.marks=node.marks.filter(mark=>mark.type!=='link'||safeMarkdownURL(mark.attrs?.href));
  if(node.content)result.content=node.content.map(cleanMarkdownDocument).filter(Boolean);
  return result;
}
export function formatMarkdown(source,start,end,command,placeholder='text'){
  const selected=source.slice(start,end)||placeholder;
  const delimiters={bold:'**',italic:'*',strike:'~~',code:'`'};
  if(delimiters[command]){
    let mark=delimiters[command];
    if(command==='code')mark='`'.repeat(Math.max(0,...(selected.match(/`+/g)||[]).map(s=>s.length))+1);
    if(source.slice(start-mark.length,start)===mark&&source.slice(end,end+mark.length)===mark)return {value:source.slice(0,start-mark.length)+source.slice(start,end)+source.slice(end+mark.length),start:start-mark.length,end:end-mark.length};
    const pad=command==='code'&&(/^`|`$/.test(selected)||/^ .+ $/s.test(selected))?' ':'';
    const text=mark+pad+selected+pad+mark;
    return {value:source.slice(0,start)+text+source.slice(end),start:start+mark.length+pad.length,end:start+mark.length+pad.length+selected.length};
  }
  if(command==='codeBlock'||command==='rule'){
    const fence='`'.repeat(Math.max(2,...(selected.match(/`+/g)||[]).map(s=>s.length))+1);
    const text=command==='rule'?'\n\n---\n\n':`\n${fence}\n${selected}\n${fence}\n`;
    return {value:source.slice(0,start)+text+source.slice(end),start:start+text.length,end:start+text.length};
  }
  const from=start===0?0:source.lastIndexOf('\n',start-1)+1,last=end>start&&source[end-1]==='\n'?end-1:end;
  const to=source.indexOf('\n',last)<0?source.length:source.indexOf('\n',last);
  const lines=(source.slice(from,to)||placeholder).split('\n');
  const formatted=lines.map((line,i)=>{
    const plain=line.replace(/^(?:#{1,6}\s+|>\s+|[-*+]\s+|\d+\.\s+)/,'');
    const prefix=command==='bulletList'?'- ':command==='orderedList'?`${i+1}. `:command==='blockquote'?'> ':/^h[1-3]$/.test(command)?'#'.repeat(Number(command[1]))+' ':'';
    return prefix+plain;
  }).join('\n');
  return {value:source.slice(0,from)+formatted+source.slice(to),start:from,end:from+formatted.length};
}
