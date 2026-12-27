// The code colors for the manuals: one light and one dark theme, each color
// readable on its code background.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CODE_THEMES } from '../../src/lib/code_themes.mjs';

// WCAG 2 relative luminance and contrast ratio of two #rrggbb colors.
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test('there is one dark theme and one light theme, named for the site', () => {
  assert.deepEqual(CODE_THEMES.map((t) => [t.name, t.type]), [['ufm-dark', 'dark'], ['ufm-light', 'light']]);
});

test('every color in a theme is at least 5 to 1 against its code background', () => {
  for (const theme of CODE_THEMES) {
    const background = theme.colors['editor.background'];
    assert.match(background, /^#[0-9a-f]{6}$/);
    const colors = new Set([theme.colors['editor.foreground'], ...theme.settings.map((s) => s.settings.foreground).filter(Boolean)]);
    assert.ok(colors.size >= 5, `${theme.name} uses ${colors.size} colors`);
    for (const color of colors) {
      const ratio = contrast(color, background);
      assert.ok(ratio >= 5, `${theme.name}: ${color} on ${background} is ${ratio.toFixed(2)} to 1`);
    }
  }
});

test('the first rule sets the background and the plain ink, and later rules each name their scopes', () => {
  for (const theme of CODE_THEMES) {
    const [base, ...rules] = theme.settings;
    assert.equal(base.scope, undefined);
    assert.deepEqual(base.settings, { background: theme.colors['editor.background'], foreground: theme.colors['editor.foreground'] });
    for (const rule of rules) assert.ok(Array.isArray(rule.scope) && rule.scope.length > 0, theme.name);
    assert.ok(rules.some((r) => r.scope.includes('comment') && r.settings.fontStyle === 'italic'), `${theme.name} sets comments in italic`);
  }
});
