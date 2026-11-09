import { esc } from './model.js';
import { displayTextColor } from './color-palette.js';

export const colorStyles = { textColor: 'color', textHighlight: 'background-color' };
export const safeTextColor = value => /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : '';

// Only the spans written by the editor are interpreted. Everything else stays plain text.
const span = /<span style="(color:#[0-9a-f]{6};)?(background-color:#[0-9a-f]{6};)?">([^<>\r\n]*)<\/span>/gi;
const entities = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };

function runs(value) {
  const result = [];
  let end = 0;
  for (const match of value.matchAll(span)) {
    const [, color, highlight, content] = match;
    if (!color && !highlight) continue;
    if (match.index > end) result.push({ text: value.slice(end, match.index) });
    result.push({
      text: content.replace(/&(?:amp|lt|gt|quot|#39);/g, entity => entities[entity]),
      textColor: safeTextColor(color?.slice(-8, -1)),
      textHighlight: safeTextColor(highlight?.slice(-8, -1))
    });
    end = match.index + match[0].length;
  }
  if (end < value.length) result.push({ text: value.slice(end) });
  return result;
}

function styled(text, colors) {
  const style = Object.entries(colorStyles).map(([name, property]) =>
    safeTextColor(colors[name]) ? `${property}:${safeTextColor(colors[name])};` : '').join('');
  return style && text ? `<span style="${style}">${esc(text)}</span>` : text;
}

export function renderColoredText(value = '') {
  return runs(value).map(run => {
    const style = Object.entries(colorStyles).filter(([name]) => run[name]).map(([name, property]) => `${property}:${displayTextColor(run[name], name)};`).join('');
    return style ? `<span style="${style}">${esc(run.text)}</span>` : esc(run.text);
  }).join('');
}

// The rich editor uses separate Markdown marks for ink and highlight.
export function normalizeLegacyColors(value) {
  return value.replace(span, (original, ink, fill, content) => {
    if (!ink && !fill) return original;
    const text = content.replace(/&(?:amp|lt|gt|quot|#39);/g, entity => entities[entity])
      .replace(/[\\`*_{}\[\]()#+.!~<>&|]/g, '\\$&');
    const colored = ink ? `<span style="${ink.slice(0, -1)}">${text}</span>` : text;
    return fill ? `<mark style="${fill.slice(0, -1)}">${colored}</mark>` : colored;
  });
}

const markdownColor = /<span style="color:(#[0-9a-f]{6})">([\s\S]*?)<\/span>|<mark style="background-color:(#[0-9a-f]{6})">([\s\S]*?)<\/mark>/gi;
export function renderNotePreview(value) {
  let html = '', end = 0;
  for (const match of value.matchAll(markdownColor)) {
    const [, ink, colored, fill, highlighted] = match;
    const style = ink ? 'color:' + displayTextColor(ink, 'textColor') : 'background-color:' + displayTextColor(fill, 'textHighlight');
    html += renderColoredText(value.slice(end, match.index));
    html += `<span style="${style}">${renderNotePreview(ink ? colored : highlighted)}</span>`;
    end = match.index + match[0].length;
  }
  return html + renderColoredText(value.slice(end));
}

export const coloredTextContent = (value = '') => runs(value).map(run => run.text).join('');

export function parseColoredText(value) {
  return {
    type: 'doc',
    content: value.split(/\r\n?|\n/).map(line => ({
      type: 'paragraph',
      content: runs(line).filter(run => run.text).map(run => ({
        type: 'text', text: run.text,
        marks: Object.keys(colorStyles).filter(name => run[name]).map(type => ({ type, attrs: { color: run[type] } }))
      }))
    }))
  };
}

export function serializeColoredText(doc) {
  return doc.content.map(paragraph => (paragraph.content || []).map(node => {
    if (node.type === 'hardBreak') return '\n';
    const colors = Object.fromEntries((node.marks || []).map(mark => [mark.type, mark.attrs?.color]));
    return styled(node.text || '', colors);
  }).join('')).join('\n');
}
