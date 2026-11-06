import { esc } from './model.js';
import { icon } from './icons.js';
export function markdownField(value,t,{name='description',label='taskDescription',hint='taskDescriptionHint',placeholder=t(hint),limit=20000,plain=false,required=false}={}){
  const tool=(command,label,content)=>`<button type="button" class="icon-button md-tool" data-md="${command}" title="${esc(t(label))}" aria-label="${esc(t(label))}" disabled>${content}</button>`;
  const colorControl=(mark,key,value)=>`<span class="md-color-control"><button type="button" class="md-apply-color" data-md-paint="${mark}" title="${t('mdApplyColor')} · ${t(key)}" disabled>${t(key)}</button><input type="color" data-md-color="${mark}" value="${value}" aria-label="${t(key)}" disabled><button type="button" class="icon-button md-tool" data-md-clear="${mark}" aria-label="${t('mdClearColor')} · ${t(key)}" title="${t('mdClearColor')} · ${t(key)}" disabled>${icon('close')}</button></span>`;
  const id=name==='description'&&!plain?'task-description':`rich-${name}`;
  return `<div class="md-description"><label for="${id}">${t(label)}</label><div class="md-field ${plain?'md-plain':''}" aria-busy="true">
    <div class="md-toolbar" role="toolbar" aria-label="${t('mdFormatting')}">
      ${plain?'':`
      <select class="md-block" data-md-block aria-label="${t('mdTextStyle')}" disabled>${[['paragraph','mdParagraph'],['h1','mdHeading1'],['h2','mdHeading2'],['h3','mdHeading3']].map(([v,k])=>`<option value="${v}">${t(k)}</option>`).join('')}</select><span class="md-divider"></span>
      ${tool('bold','mdBold','<b>B</b>')}${tool('italic','mdItalic','<i>I</i>')}${tool('strike','mdStrike','<s>S</s>')}${tool('code','mdCode',icon('code'))}<span class="md-divider"></span>
      ${tool('bulletList','mdBulletList',icon('listBullets'))}${tool('orderedList','mdOrderedList',icon('listNumbers'))}${tool('blockquote','mdQuote',icon('quote'))}${tool('codeBlock','mdCodeBlock',icon('codeBlock'))}
      ${tool('link','mdLink',icon('link'))}${tool('image','mdImage',icon('image'))}${tool('rule','mdRule',icon('minus'))}<span class="md-divider"></span>`}
      ${colorControl('textColor','mdTextColor','#d23954')}${colorControl('textHighlight','mdHighlightColor','#fbe47c')}
      ${plain?'':`<span class="md-toolbar-spacer"></span>${tool('source','mdSource','<span class="md-source-icon">M↓</span>')}`}
    </div>
    <div class="md-link-panel" hidden><input type="url" data-md-url aria-label="${t('mdURL')}" placeholder="https://…" disabled/><input data-md-label aria-label="${t('mdLinkText')}" placeholder="${t('mdLinkText')}" maxlength="1000" disabled/><div><button type="button" class="text-button" data-md-apply>${t('add')}</button><button type="button" class="text-button" data-md-cancel>${t('cancel')}</button></div></div>
    <div class="md-visual" hidden></div><textarea id="${id}" name="${name}" class="md-source" rows="${plain?3:6}" maxlength="${limit}" placeholder="${esc(placeholder)}" aria-label="${t(label)}" ${required?'required':''}>${esc(value||'')}</textarea>
    <div class="md-status"><span data-md-mode>${t('mdLoading')}</span><span data-md-count></span></div>
  </div><p class="md-error" role="alert" hidden>${t('mdFieldTooLong').replace('{limit}',limit)}</p></div>`;
}
export function bindMarkdownField(root,t){
  const fields=[...root.querySelectorAll('.md-field')];
  if(!fields.length)return;
  import('./markdown-editor.js').then(({mountMarkdownEditor})=>{
    for(const field of fields)if(root.open&&field.isConnected)mountMarkdownEditor(root,field,t);
  }).catch(()=>{
    for(const field of fields)if(field.isConnected){
      field.removeAttribute('aria-busy');field.querySelector('[data-md-mode]').textContent=field.matches('.md-plain')?'':t('mdFallback');
    }
  });
}
