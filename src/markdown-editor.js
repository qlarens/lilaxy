import {Editor} from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import {Markdown} from '@tiptap/markdown';
import Image from '@tiptap/extension-image';
import {descriptionLimit,safeMarkdownURL,cleanMarkdownDocument,formatMarkdown} from '../dist/markdown-tools.js';

const instances=new WeakMap();
const SafeImage=Image.extend({
  renderHTML({HTMLAttributes}){return ['img',{...HTMLAttributes,src:safeMarkdownURL(HTMLAttributes.src,true)?HTMLAttributes.src:null,loading:'lazy',referrerpolicy:'no-referrer'}];}
});
export function mountMarkdownEditor(root,t){
  instances.get(root)?.();
  const field=root.querySelector('.md-field'),source=field.querySelector('textarea'),surface=field.querySelector('.md-visual'),toolbar=field.querySelector('.md-toolbar'),block=field.querySelector('[data-md-block]'),panel=field.querySelector('.md-link-panel'),url=field.querySelector('[data-md-url]'),label=field.querySelector('[data-md-label]'),error=root.querySelector('.md-error');
  let sourceMode=false,insertKind='link',range=null,refresh=()=>{};
  const editor=new Editor({
    element:surface,extensions:[StarterKit.configure({heading:{levels:[1,2,3]},underline:false,link:{openOnClick:false,isAllowedUri:value=>safeMarkdownURL(value)}}),SafeImage.configure({allowBase64:false}),Markdown.configure({markedOptions:{gfm:true,breaks:true}})],content:'',
    editorProps:{attributes:{role:'textbox','aria-label':t('taskDescription'),'aria-multiline':'true','data-placeholder':t('taskDescriptionHint'),spellcheck:'true'},handlePaste:(_view,event)=>{
      const text=event.clipboardData?.getData('text/plain');
      if(text&&!event.clipboardData.getData('text/html')&&/(?:^|\n)(?:#{1,3} |[-*] |\d+\. |>|```)|\*\*|`[^`]+`/.test(text)){
        event.preventDefault();editor.commands.insertContent(cleanMarkdownDocument(editor.markdown.parse(text)).content);return true;
      }
      return false;
    }},
    onUpdate:({editor:active})=>{source.value=active.getMarkdown();refresh();},onSelectionUpdate:()=>refresh()
  });
  editor.commands.setContent(cleanMarkdownDocument(editor.markdown.parse(source.value)),{emitUpdate:false});
  const closePanel=()=>{panel.hidden=true;url.disabled=true;label.disabled=true;url.setCustomValidity('');};
  const update=()=>{
    field.querySelector('[data-md-count]').textContent=source.value.length>18000?`${source.value.length}/${descriptionLimit}`:'';
    error.hidden=source.value.length<=descriptionLimit;
    for(const button of toolbar.querySelectorAll('[data-md]')){
      const key=button.dataset.md;button.setAttribute('aria-pressed',String(key==='source'?sourceMode:!sourceMode&&editor.isActive(key)));
    }
    if(!sourceMode)block.value=[1,2,3].find(level=>editor.isActive('heading',{level}))?`h${editor.getAttributes('heading').level}`:'paragraph';
  };
  refresh=update;
  const switchMode=showSource=>{
    closePanel();sourceMode=showSource;source.hidden=!sourceMode;surface.hidden=sourceMode;
    if(!sourceMode)editor.commands.setContent(cleanMarkdownDocument(editor.markdown.parse(source.value)),{emitUpdate:false});
    field.querySelector('[data-md-mode]').textContent=t(sourceMode?'mdSourceMode':'mdVisualMode');
    (sourceMode?source:editor.view.dom).focus();update();
  };
  const formatSource=command=>{
    const next=formatMarkdown(source.value,source.selectionStart,source.selectionEnd,command,t('mdText'));
    source.value=next.value;source.focus();source.setSelectionRange(next.start,next.end);update();
  };
  const openPanel=kind=>{
    insertKind=kind;range=sourceMode?{from:source.selectionStart,to:source.selectionEnd}:{from:editor.state.selection.from,to:editor.state.selection.to};
    panel.hidden=false;url.disabled=false;label.disabled=false;
    url.value=!sourceMode&&kind==='link'?editor.getAttributes('link').href||'':'';
    label.value=sourceMode?source.value.slice(range.from,range.to):editor.state.doc.textBetween(range.from,range.to,' ');
    label.placeholder=t(kind==='image'?'mdImageAlt':'mdLinkText');label.setAttribute('aria-label',label.placeholder);url.focus();
  };
  toolbar.addEventListener('pointerdown',e=>{if(e.target.closest('button'))e.preventDefault();});
  toolbar.addEventListener('click',e=>{
    const button=e.target.closest('[data-md]');if(!button)return;
    const command=button.dataset.md;
    if(command==='source'){switchMode(!sourceMode);return;}
    if(command==='link'||command==='image'){openPanel(command);return;}
    if(sourceMode){formatSource(command);return;}
    const chain=editor.chain().focus();
    const actions={bold:'toggleBold',italic:'toggleItalic',strike:'toggleStrike',code:'toggleCode',bulletList:'toggleBulletList',orderedList:'toggleOrderedList',blockquote:'toggleBlockquote',codeBlock:'toggleCodeBlock',rule:'setHorizontalRule'};
    chain[actions[command]]?.().run();update();
  });
  block.addEventListener('change',()=>{
    if(sourceMode){formatSource(block.value);return;}
    if(block.value==='paragraph')editor.chain().focus().setParagraph().run();else editor.chain().focus().toggleHeading({level:Number(block.value[1])}).run();update();
  });
  field.querySelector('[data-md-cancel]').addEventListener('click',()=>{closePanel();(sourceMode?source:editor.view.dom).focus();});
  field.querySelector('[data-md-apply]').addEventListener('click',()=>{
    const href=url.value.trim(),text=label.value.trim()||t(insertKind==='image'?'mdImageAlt':'mdLinkText');
    if(!safeMarkdownURL(href,insertKind==='image')){url.setCustomValidity(t('mdInvalidURL'));url.reportValidity();return;}
    if(sourceMode){
      const link=`${insertKind==='image'?'!':''}[${text.replace(/[\[\]\\]/g,'\\$&')}](${href.replace(/[()]/g,c=>'\\'+c)})`;
      source.value=source.value.slice(0,range.from)+link+source.value.slice(range.to);source.focus();source.setSelectionRange(range.from+link.length,range.from+link.length);update();
    }else if(insertKind==='image')editor.chain().focus().setTextSelection(range).setImage({src:href,alt:text}).run();
    else editor.chain().focus().insertContentAt(range,{type:'text',text,marks:[{type:'link',attrs:{href}}]}).run();
    closePanel();
  });
  url.addEventListener('input',()=>url.setCustomValidity(''));
  panel.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();field.querySelector('[data-md-apply]').click();}});
  source.addEventListener('input',()=>{source.setCustomValidity('');update();});
  field.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!panel.hidden){e.preventDefault();e.stopPropagation();closePanel();(sourceMode?source:editor.view.dom).focus();return;}
    if(!(e.ctrlKey||e.metaKey))return;
    if(e.key.toLowerCase()==='k'){e.preventDefault();e.stopPropagation();openPanel('link');}
    if(sourceMode&&['b','i'].includes(e.key.toLowerCase())){e.preventDefault();formatSource(e.key.toLowerCase()==='b'?'bold':'italic');}
  });
  const validate=e=>{
    if(!sourceMode)source.value=editor.getMarkdown();
    if(source.value.length>descriptionLimit){e.preventDefault();e.stopImmediatePropagation();switchMode(true);source.setCustomValidity(t('mdTooLong'));source.reportValidity();}
  };
  root.querySelector('form').addEventListener('submit',validate,true);
  const dispose=()=>{editor.destroy();root.removeEventListener('close',dispose);root.querySelector('form')?.removeEventListener('submit',validate,true);instances.delete(root);};
  instances.set(root,dispose);root.addEventListener('close',dispose,{once:true});
  source.hidden=true;surface.hidden=false;toolbar.querySelectorAll('button,select').forEach(e=>e.disabled=false);field.removeAttribute('aria-busy');field.querySelector('[data-md-mode]').textContent=t('mdVisualMode');update();
}
