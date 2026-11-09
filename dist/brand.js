export function brandMark(){
  const mark=new URL('./logo.svg#lilaxy-mark',import.meta.url);
  return '<svg class="brand-mark" viewBox="0 0 29 29" aria-hidden="true"><use href="'+mark.href+'"></use></svg>';
}
