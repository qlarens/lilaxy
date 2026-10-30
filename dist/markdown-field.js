import { esc } from './model.js';
import { icon } from './icons.js';
export function markdownField(value,t){
  const tool=(command,label,content)=>`<button type="button" class="icon-button md-tool" data-md="${command}" title="${esc(t(label))}" aria-label="${esc(t(label))}" disabled>${content}</button>`;
  return `<div class="md-description"><label for="task-description">${t('taskDescription')}</label><div class="md-field" aria-busy="true">
    <div class="md-toolbar" role="toolbar" aria-label="${t('mdFormatting')}">
      <select class="md-block" data-md-block aria-label="${t('mdTextStyle')}" disabled>${[['paragraph','mdParagraph'],['h1','mdHeading1'],['h2','mdHeading2'],['h3','mdHeading3']].map(([v,k])=>`<option value="${v}">${t(k)}</option>`).join('')}</select><span class="md-divider"></span>
      ${tool('bold','mdBold','<b>B</b>')}${tool('italic','mdItalic','<i>I</i>')}${tool('strike','mdStrike','<s>S</s>')}${tool('code','mdCode',icon('code'))}<span class="md-divider"></span>
      ${tool('bulletList','mdBulletList',icon('listBullets'))}${tool('orderedList','mdOrderedList',icon('listNumbers'))}${tool('blockquote','mdQuote',icon('quote'))}${tool('codeBlock','mdCodeBlock',icon('codeBlock'))}
      ${tool('link','mdLink',icon('link'))}${tool('image','mdImage',icon('image'))}${tool('rule','mdRule',icon('minus'))}<span class="md-toolbar-spacer"></span>${tool('source','mdSource','<span class="md-source-icon">M↓</span>')}
    </div>
    <div class="md-link-panel" hidden><input type="url" data-md-url aria-label="${t('mdURL')}" placeholder="https://…" disabled/><input data-md-label aria-label="${t('mdLinkText')}" placeholder="${t('mdLinkText')}" maxlength="1000" disabled/><div><button type="button" class="text-button" data-md-apply>${t('add')}</button><button type="button" class="text-button" data-md-cancel>${t('cancel')}</button></div></div>
    <div class="md-visual" hidden></div><textarea id="task-description" name="description" class="md-source" rows="6" maxlength="20000" placeholder="${t('taskDescriptionHint')}" aria-label="${t('taskDescription')}">${esc(value||'')}</textarea>
    <div class="md-status"><span data-md-mode>${t('mdLoading')}</span><span data-md-count></span></div>
  </div><p class="md-error" role="alert" hidden>${t('mdTooLong')}</p></div>`;
}
export function bindMarkdownField(root,t){
  const field=root.querySelector('.md-field');
  import('./markdown-editor.js').then(({mountMarkdownEditor})=>{
    if(root.open&&field.isConnected)mountMarkdownEditor(root,t);
  }).catch(()=>{if(field.isConnected){field.removeAttribute('aria-busy');field.querySelector('[data-md-mode]').textContent=t('mdFallback');}});
}
