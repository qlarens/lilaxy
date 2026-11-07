// Stored hex values remain portable; display tokens adapt the same saved color to each theme.
export const textPalette = [
  { key: 'rose', ink: '#94334f', light: '#ffb3c7', fill: '#fcecf1', dark: '#35232c' },
  { key: 'amber', ink: '#80520f', light: '#f6d493', fill: '#fcf2dc', dark: '#332c21' },
  { key: 'green', ink: '#236346', light: '#9ee3bd', fill: '#eaf5ee', dark: '#213029' },
  { key: 'teal', ink: '#19636c', light: '#9ddce5', fill: '#e8f5f6', dark: '#203036' },
  { key: 'blue', ink: '#315d9c', light: '#b1d0ff', fill: '#edf3fc', dark: '#242c3b' },
  { key: 'violet', ink: '#67449b', light: '#d5bdff', fill: '#f3edfc', dark: '#2d263b' },
  { key: 'gray', ink: '#545b6a', light: '#d0d4df', fill: '#f0f1f4', dark: '#2c2d34' }
];

export function displayTextColor(color, mark) {
  const value = color?.toLowerCase();
  const entry = textPalette.find(entry => (mark === 'textColor' ? entry.ink : entry.fill) === value);
  return entry ? `var(--md-${mark === 'textColor' ? 'ink' : 'fill'}-${entry.key},${value})` : value;
}
