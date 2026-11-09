import test from 'node:test';
import assert from 'node:assert/strict';
import {MarkdownManager,Markdown} from '@tiptap/markdown';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import {formatMarkdown,safeMarkdownURL,cleanMarkdownDocument} from '../dist/markdown-tools.js';
import {markdownField} from '../dist/markdown-field.js';
import {translate} from '../dist/i18n.js';
import {seed,loadState} from '../dist/model.js';
import {colorMarks} from '../src/color-marks.js';
import {coloredTextContent,parseColoredText,renderColoredText,serializeColoredText,normalizeLegacyColors,renderNotePreview} from '../dist/text-colors.js';
const manager=()=>new MarkdownManager({extensions:[StarterKit.configure({underline:false}),Image,Markdown,...colorMarks]});

test('lists with inline placeholders from the reference survive a Markdown round trip',()=>{
  const md=['%prisonevo_rank%','%prisonevo_level%','%prisonevo_rank_name%','%prisonevo_level_name%','%prisonevo_broken_blocks%','%prisonevo_mined_blocks%'].map(s=>'- `'+s+'`').join('\n');
  const parser=manager(),doc=parser.parse(md);
  assert.equal(doc.content[0].type,'bulletList');assert.equal(doc.content[0].content.length,6);
  assert.ok(doc.content[0].content.every(item=>item.content[0].content[0].marks[0].type==='code'));
  assert.equal(parser.serialize(doc),md);
});
test('headings, formatting, links, quotes, code blocks and images retain structure and persist as description text',()=>{
  const md='## Heading\n\n**Bold**, *italic* and ~~strike~~.\n\n1. First\n2. Second\n\n> Quote\n\n```js\nconst value = 1;\n```\n\n[Docs](https://example.com)\n\n![Preview](https://example.com/a.png)';
  const parser=manager(),doc=parser.parse(md),roundTrip=parser.serialize(doc);
  assert.deepEqual(parser.parse(roundTrip),doc);
  const state=seed(),item=state.projects[0].nodes.find(n=>n.type==='tasks').items[0];item.description=roundTrip;
  assert.equal(loadState({getItem:()=>JSON.stringify(state)}).state.projects[0].nodes.find(n=>n.type==='tasks').items[0].description,roundTrip);
});
test('source formatting preserves selected text, toggles emphasis and formats only selected lines',()=>{
  const bold=formatMarkdown('before value after',7,12,'bold');assert.equal(bold.value,'before **value** after');
  assert.equal(formatMarkdown(bold.value,bold.start,bold.end,'bold').value,'before value after');
  assert.equal(formatMarkdown('one\ntwo\nthree',0,8,'bulletList').value,'- one\n- two\nthree');
  assert.equal(formatMarkdown('title',0,5,'h2').value,'## title');
  const code=formatMarkdown('`value`',0,7,'code');assert.equal(code.value,'`` `value` ``');
  assert.equal(manager().parse(code.value).content[0].content[0].text,'`value`');
});
test('unsafe link and image protocols are removed from parsed editor content',()=>{
  for(const url of ['javascript:alert(1)','java\nscript:alert(1)','data:text/html,<script>','file:///secret','//example.com/x'])assert.equal(safeMarkdownURL(url),false,url);
  for(const url of ['https://example.com/a','http://localhost/a','/images/a.png','#section','mailto:hello@example.com'])assert.equal(safeMarkdownURL(url),true,url);
  assert.equal(safeMarkdownURL('mailto:hello@example.com',true),false);
  const doc={type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'safe',marks:[{type:'link',attrs:{href:'javascript:alert(1)'}}]}]},{type:'image',attrs:{src:'data:image/svg+xml,evil',alt:'Image'}}]};
  const clean=cleanMarkdownDocument(doc);assert.deepEqual(clean.content[0].content[0].marks,[]);assert.equal(clean.content[1].type,'paragraph');
});
test('the field escapes imported content and exposes a labelled toolbar in every interface language',()=>{
  for(const lang of ['ru','uk','en']){
    const t=k=>translate(lang,k),html=markdownField('</textarea><img src=x onerror=alert(1)>',t);
    assert.ok(!html.includes('<img'));assert.ok(html.includes('&lt;/textarea&gt;'));assert.ok(html.includes('role="toolbar"'));
    assert.ok(html.includes(`aria-label="${t('mdCode')}"`));assert.ok(html.includes('name="description"'));assert.ok(html.includes('data-md="source"'));
  }
});

test('text color, highlight and Markdown emphasis survive editing the same fragment',()=>{
  const parser=manager();
  const source='Hello **<span style="color:#ad405a"><mark style="background-color:#fbe47c">world</mark></span>**!';
  const value=parser.serialize(parser.parse(source));
  const marks=parser.parse(value).content[0].content[1].marks;
  assert.deepEqual(Object.fromEntries(marks.map(mark=>[mark.type,mark.attrs?.color])),{
    bold:undefined,textColor:'#ad405a',textHighlight:'#fbe47c'
  });
  assert.equal(parser.serialize(parser.parse(value)),value);
});

test('colored plain text round-trips with punctuation and newlines, and escapes imported HTML',()=>{
  const source='**literal**\n<span style="color:#ad405a;background-color:#fbe47c;">A &amp; &lt;B&gt;</span>\n';
  const doc=parseColoredText(source);
  assert.equal(doc.content[1].content[0].marks.length,2);
  assert.equal(serializeColoredText(doc),source);
  assert.equal(coloredTextContent(source),'**literal**\nA & <B>\n');
  assert.equal(renderColoredText(source),source);
  const unsafe='<span style="color:#ad405a;" onclick="alert(1)"><img src=x></span>';
  assert.ok(!renderColoredText(unsafe).includes('<'));
});

test('legacy note colors survive the rich editor and stay safe in note previews',()=>{
  const source='<span style="color:#94334f;background-color:#fcecf1;">A *literal* &amp; &lt;B&gt;</span>';
  const parser=manager(),doc=parser.parse(normalizeLegacyColors(source));
  const [text]=doc.content[0].content;
  assert.equal(text.text,'A *literal* & <B>');
  assert.deepEqual(Object.fromEntries(text.marks.map(mark=>[mark.type,mark.attrs.color])),
    {textColor:'#94334f',textHighlight:'#fcecf1'});
  const html=renderNotePreview(parser.serialize(doc));
  assert.match(html,/color:var\(--md-ink-rose/);
  assert.match(html,/background-color:var\(--md-fill-rose/);
  assert.ok(!renderNotePreview('<mark style="background-color:#fcecf1"><img src=x></mark>').includes('<img'));
});
