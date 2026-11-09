const stickers = {
  star: {
    shape:'M64 11c5 0 8 4 11 10l10 21 24 4c10 1 13 10 6 17L98 80l4 24c2 11-5 15-14 10l-24-12-24 12c-9 5-16 1-14-10l4-24-17-17c-7-7-4-16 6-17l24-4 10-21c3-6 6-10 11-10Z',
    color:'#ffd35a',
    detail:'<path fill="#ff9b64" d="M28 61c5 1 8 4 8 7s-5 5-10 3-7-4-6-6 4-5 8-4Zm72 0c-5 1-8 4-8 7s5 5 10 3 7-4 6-6-4-5-8-4Z"/><path d="M43 61q5-6 10 0m22 0q5-6 10 0M56 75q8 10 16 0" fill="none" stroke="#211d29" stroke-width="4"/>'
  },
  ghost: {
    shape:'M19 67c0-30 17-50 45-50s45 20 45 50v32c0 6-7 10-12 6l-9-7-11 9c-4 3-9 3-13-1l-9-8-9 8c-4 4-9 4-13 1l-10-7c-3-2-4-5-4-9Z',
    color:'#c9b5ff',
    detail:'<path d="M39 71c-4-9-1-23 8-29" fill="none" stroke="#eee5ff" stroke-width="6"/><ellipse cx="54" cy="67" rx="4" ry="7" fill="#211d29"/><ellipse cx="80" cy="67" rx="4" ry="7" fill="#211d29"/><path d="M63 77q4 5 8 0" fill="none" stroke="#211d29" stroke-width="3"/><ellipse cx="46" cy="80" rx="6" ry="3" fill="#ef9aba"/><ellipse cx="88" cy="80" rx="6" ry="3" fill="#ef9aba"/>'
  },
  rocket: {
    shape:'M109 15c-27-6-51 6-64 29-15-1-26 8-31 22l21 6 12 13c-9 5-14 16-15 30 14-1 25-6 30-15l13 12 8-21c15-8 24-22 28-37 4-15 3-28-2-39Z',
    color:'#e6eaff',
    detail:'<path d="M48 86c-7 5-12 14-14 27 12-2 22-6 28-14Z" fill="#ffac58" stroke="#211d29" stroke-width="3"/><path d="M46 45c-14-2-25 8-31 20l20 6Zm37 46-20 8 12 12Z" fill="#f2779b" stroke="#211d29" stroke-width="3"/><path d="M86 17c8-3 16-3 22-1 3 7 4 15 3 23Z" fill="#f2779b" stroke="#211d29" stroke-width="3"/><circle cx="78" cy="50" r="13" fill="#76d6e4" stroke="#211d29" stroke-width="4"/><path d="m72 50 5-5M44 79l12-11" fill="none" stroke="#211d29" stroke-width="3"/>'
  },
  coffee: {
    shape:'M30 21h60c8 0 12 5 12 12v9h7c8 0 13 5 13 13 0 13-11 21-24 21l-2 13c-2 13-12 21-25 21H52c-14 0-23-8-26-21L16 43c-2-13 4-22 14-22Z',
    color:'#ffb8aa',
    detail:'<path d="M98 49h11q7 0 6 7-1 10-17 12Z" fill="#fff" stroke="#211d29" stroke-width="3"/><ellipse cx="59" cy="34" rx="37" ry="11" fill="#9a5548" stroke="#211d29" stroke-width="4"/><path d="M60 87 44 72c-10-12 8-20 16-9 8-11 26-3 16 9Z" fill="#f55e86" stroke="#211d29" stroke-width="3"/><path d="M37 47q14 5 25 4" stroke="#ffe1cf" stroke-width="4" fill="none"/>'
  },
  planet: {
    shape:'M25 54a40 40 0 0 1 73-18c13-1 22 0 25 7 4 8-4 18-19 27a40 40 0 0 1-72 25c-14 1-23-1-26-8-3-8 3-17 19-27Z',
    color:'#91e2ce',
    detail:'<path d="M32 53c12-19 30-24 47-19" fill="none" stroke="#d8fff0" stroke-width="6"/><path d="M24 58c-12 8-21 19-17 28 7 15 59-1 88-16 19-10 31-19 27-27-2-5-12-7-24-6l4 10c7 0 11 0 12 1 0 3-14 13-35 22-25 11-51 17-61 14-3-1 1-7 9-13Z" fill="#f9c85d" stroke="#211d29" stroke-width="3"/><path d="M54 52q4-5 8 0m13-4q4-5 8 0m-17 9q4 4 8-1" stroke="#211d29" stroke-width="3" fill="none"/>'
  },
  cat: {
    shape:'M20 58 19 26c0-10 6-12 13-6l19 16q13-3 26 0l19-16c7-6 13-4 13 6l-1 32c9 9 11 20 8 30-5 19-24 25-53 25s-48-6-53-25c-3-10-1-21 9-30Z',
    color:'#ffbe77',
    detail:'<path d="m29 29 15 14-14 7Zm70 0L84 43l14 7Z" fill="#ec8e9c" stroke="#211d29" stroke-width="3"/><path d="M38 72q5-5 10 0m32 0q5-5 10 0M60 78h8l-4 4Zm4 4q-4 8-10 2m10-2q4 8 10 2" fill="none" stroke="#211d29" stroke-width="3.5"/><path d="m21 79 11 2m-11 7 11-1m75-8-11 2m11 7-11-1" stroke="#211d29" stroke-width="2.5" fill="none"/>'
  }
};

export const stickerIds = Object.keys(stickers);
export function stickerArt(id) {
  if (!Object.hasOwn(stickers,id)) return '';
  const {shape,color,detail}=stickers[id];
  return `<svg viewBox="-2 -2 132 132" aria-hidden="true" focusable="false" stroke-linecap="round" stroke-linejoin="round"><path d="${shape}" fill="white" stroke="white" stroke-width="10"/><path d="${shape}" fill="${color}" stroke="#211d29" stroke-width="4"/>${detail}</svg>`;
}
