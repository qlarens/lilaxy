import {Editor} from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import {Markdown} from '@tiptap/markdown';
import Image from '@tiptap/extension-image';
import {safeMarkdownURL,cleanMarkdownDocument,formatMarkdown} from '../dist/markdown-tools.js';
import {coloredTextContent,parseColoredText,serializeColoredText,normalizeLegacyColors} from '../dist/text-colors.js';
import {colorMarks} from './color-marks.js';
import {mountColorMenu} from './color-menu.js';

const plainKit=StarterKit.configure({
  blockquote:false,bold:false,bulletList:false,code:false,codeBlock:false,heading:false,horizontalRule:false,
  italic:false,link:false,listItem:false,listKeymap:false,orderedList:false,strike:false,underline:false
});
const SafeImage=Image.extend({
  renderHTML({HTMLAttributes}){return ['img',{...HTMLAttributes,src:safeMarkdownURL(HTMLAttributes.src,true)?HTMLAttributes.src:null,loading:'lazy',referrerpolicy:'no-referrer'}];}
});
export function mountMarkdownEditor(root,field,t){
  const source=field.querySelector('textarea'),surface=field.querySelector('.md-visual'),toolbar=field.querySelector('.md-toolbar'),block=field.querySelector('[data-md-block]'),panel=field.querySelector('.md-link-panel'),url=field.querySelector('[data-md-url]'),label=field.querySelector('[data-md-label]'),error=field.nextElementSibling;
  const form=field.closest('form'),plain=field.classList.contains('md-plain'),limit=source.maxLength,required=source.required;
  let sourceMode=false,insertKind='link',range=null,refresh=()=>{};
  const editor=new Editor({
    element:surface,extensions:[...(plain?[plainKit]:[StarterKit.configure({heading:{levels:[1,2,3]},underline:false,link:{openOnClick:false,isAllowedUri:value=>safeMarkdownURL(value)}}),SafeImage.configure({allowBase64:false}),Markdown.configure({markedOptions:{gfm:true,breaks:true}})]),...colorMarks],content:'',
    editorProps:{attributes:{id:source.id+'-visual',role:'textbox','aria-label':source.getAttribute('aria-label'),'aria-multiline':'true','aria-required':String(required),'data-placeholder':source.placeholder,spellcheck:'true'},handleTextInput(view,from,to,text){
      if(view.composing||text!=='"'||editor.isActive('code')||editor.isActive('codeBlock'))return false;
      const position=view.state.doc.resolve(from),previous=position.parent.textBetween(Math.max(0,position.parentOffset-1),position.parentOffset);
      const quote=!previous||/[\s([{«—]/u.test(previous)?'«':'»';
      view.dispatch(view.state.tr.insertText(quote,from,to));
      return true;
    },handlePaste:(_view,event)=>{
      const text=event.clipboardData?.getData('text/plain');
      if(plain){
        if(!event.clipboardData?.getData('text/html'))return false;
        event.preventDefault();
        if(text)editor.view.pasteText(text);
        return true;
      }
      if(text&&!event.clipboardData.getData('text/html')&&/(?:^|\n)(?:#{1,3} |[-*] |\d+\. |>|```)|\*\*|`[^`]+`/.test(text)){
        event.preventDefault();editor.commands.insertContent(cleanMarkdownDocument(editor.markdown.parse(text)).content);return true;
      }
      return false;
    }},
    onUpdate:({editor:active})=>{source.value=plain?serializeColoredText(active.getJSON()):active.getMarkdown();refresh();},onSelectionUpdate:()=>refresh()
  });
  const readMarkdown=()=>cleanMarkdownDocument(editor.markdown.parse(normalizeLegacyColors(source.value)));
  editor.commands.setContent(plain?parseColoredText(source.value):readMarkdown(),{emitUpdate:false});
  const colors=toolbar.querySelector('[data-md=colors]');
  const colorMenu=mountColorMenu(root,editor,t,()=>sourceMode,colors);
  const closePanel=()=>{panel.hidden=true;url.disabled=true;label.disabled=true;url.setCustomValidity('');};
  const update=()=>{
    field.querySelector('[data-md-count]').textContent=source.value.length>limit*.9?`${source.value.length}/${limit}`:'';
    editor.view.dom.classList.toggle('is-editor-empty',editor.isEmpty && editor.state.doc.firstChild?.type.name==='paragraph');
    const empty=required&&!coloredTextContent(source.value).trim();
    error.hidden=source.value.length<=limit&&(!empty||error.hidden);
    error.textContent=empty?t('requiredText'):t('mdFieldTooLong').replace('{limit}',limit);
    for(const button of toolbar.querySelectorAll('[data-md]')){
      const key=button.dataset.md;
      if(key==='colors'){button.disabled=sourceMode;continue;}
      button.setAttribute('aria-pressed',String(key==='source'?sourceMode:!sourceMode&&editor.isActive(key)));
    }
    if(block&&!sourceMode)block.value=editor.isActive('heading')?`h${editor.getAttributes('heading').level}`:'paragraph';
  };
  refresh=update;
  const switchMode=showSource=>{
    colorMenu.close();closePanel();sourceMode=showSource;source.hidden=!sourceMode;surface.hidden=sourceMode;
    field.previousElementSibling.htmlFor=sourceMode?source.id:editor.view.dom.id;
    if(!sourceMode)editor.commands.setContent(readMarkdown(),{emitUpdate:false});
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
    if(command==='colors'){colorMenu.toggle(e);return;}
    if(command==='link'||command==='image'){openPanel(command);return;}
    if(sourceMode){formatSource(command);return;}
    const chain=editor.chain().focus();
    const actions={bold:'toggleBold',italic:'toggleItalic',strike:'toggleStrike',code:'toggleCode',bulletList:'toggleBulletList',orderedList:'toggleOrderedList',blockquote:'toggleBlockquote',codeBlock:'toggleCodeBlock',rule:'setHorizontalRule'};
    chain[actions[command]]?.().run();update();
  });
  block?.addEventListener('change',()=>{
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
    if(plain||!(e.ctrlKey||e.metaKey))return;
    if(e.key.toLowerCase()==='k'){e.preventDefault();e.stopPropagation();openPanel('link');}
    if(sourceMode&&['b','i'].includes(e.key.toLowerCase())){e.preventDefault();formatSource(e.key.toLowerCase()==='b'?'bold':'italic');}
  });
  const validate=e=>{
    if(source.value.length<=limit&&(!required||coloredTextContent(source.value).trim()))return;
    e.preventDefault();
    e.stopImmediatePropagation();
    error.hidden=false;
    update();
    (sourceMode?source:editor.view.dom).focus();
  };
  form.addEventListener('submit',validate,true);
  const dispose=()=>{
    if(root.open&&field.isConnected)return;
    colorMenu.destroy();editor.destroy();
    root.removeEventListener('close',dispose);
    form.removeEventListener('submit',validate,true);
  };
  root.addEventListener('close',dispose);
  source.hidden=true;source.required=false;surface.hidden=false;
  field.previousElementSibling.htmlFor=editor.view.dom.id;
  toolbar.querySelectorAll('button,select').forEach(e=>e.disabled=false);
  field.removeAttribute('aria-busy');field.querySelector('[data-md-mode]').textContent=plain?'':t('mdVisualMode');update();
}
