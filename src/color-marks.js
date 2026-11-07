import { Mark } from '@tiptap/core';
import { colorStyles, safeTextColor } from '../dist/text-colors.js';
import { displayTextColor } from '../dist/color-palette.js';

export const colorMarks = Object.entries(colorStyles).map(([name, property]) => {
  const tag = name === 'textColor' ? 'span' : 'mark';
  const pattern = new RegExp(`^<${tag} style="${property}:(#[0-9a-f]{6});?">([\\s\\S]+?)</${tag}>`, 'i');
  return Mark.create({
    name,
    addAttributes: () => ({ color: { default: null } }),
    parseHTML: () => [{
      tag: `${tag}[style]`,
      getAttrs: element => {
        const color = safeTextColor(element.getAttribute('data-text-color')) || safeTextColor(element.getAttribute('style')?.match(new RegExp(`(?:^|;)\\s*${property}\\s*:\\s*(#[0-9a-f]{6})\\s*(?:;|$)`, 'i'))?.[1]);
        return color ? { color } : false;
      }
    }],
    renderHTML: ({ mark }) => {
      const color = safeTextColor(mark.attrs.color);
      return color ? [tag, { style: `${property}:${displayTextColor(color, name)}`, 'data-text-color': color }, 0] : ['span', 0];
    },
    markdownTokenizer: {
      name, level: 'inline',
      start: source => source.indexOf(`<${tag} style="${property}:`),
      tokenize: (source, _tokens, lexer) => {
        const match = source.match(pattern);
        if (!match) return;
        return { type: name, raw: match[0], color: safeTextColor(match[1]), tokens: lexer.inlineTokens(match[2]) };
      }
    },
    parseMarkdown: (token, helpers) => helpers.applyMark(name, helpers.parseInline(token.tokens), { color: token.color }),
    renderMarkdown: (node, helpers) => {
      const content = helpers.renderChildren(node);
      const color = safeTextColor(node.attrs?.color);
      return color ? `<${tag} style="${property}:${color}">${content}</${tag}>` : content;
    }
  });
});
