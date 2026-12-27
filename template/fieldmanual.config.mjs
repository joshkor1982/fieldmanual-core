// Every fact that makes this site this site: its name, its words, its marks,
// its shelves and the features it turns on. The engine lives in
// fieldmanual-core; this file and src/theme.css are what the core reads. The
// core's README lists every key.
export default {
  site: '{{SITE_URL}}',
  port: {{PORT}},
  title: {{TITLE_JS}},
  shortName: '{{SHORT_NAME}}',
  description: {{DESCRIPTION_JS}},
  wordmark: { lead: {{WORDMARK_LEAD_JS}}, accent: {{WORDMARK_ACCENT_JS}} },
  home: {
    headline: {{DESCRIPTION_JS}},
    ways: [{ shelf: {{FIRST_SHELF_JS}}, label: {{FIRST_SHELF_LABEL_JS}} }],
  },
  logo: {
    light: '/mark.svg',
    dark: '/mark_dark.svg',
    docsLight: './src/assets/mark.svg',
    docsDark: './src/assets/mark_dark.svg',
  },
  favicon: '/favicon.svg',
  // The still images of the turning book, shown until it starts to turn.
  hero: { light: '/mark.svg', dark: '/mark_dark.svg' },
  themeColor: { light: '#ffffff', dark: '{{PAGE_DARK}}' },
  codeColors: {
    dark: { background: '#161b22', ink: '#e6edf3', comment: '#9198a1', keyword: '#ff7b72', string: '#a5d6ff', number: '#79c0ff', name: '#d2a8ff' },
    light: { background: '#f6f8fa', ink: '#1f2328', comment: '#59636e', keyword: '#cf222e', string: '#0a3069', number: '#0550ae', name: '#8250df' },
  },
  covers: {
    brand: {{TITLE_UPPER_JS}},
    edition: 'FIRST EDITION',
    series: 'FIELD MANUAL SERIES',
    foot: 'LOCAL EDITION',
    palettes: {
      dark: { bg: '{{INK}}', ink: '#f2f2ef', soft: '#c2c4c6', line: '{{LINE_DARK}}', rule: '{{ACCENT}}' },
      light: { bg: '{{PAPER_LIGHT}}', ink: '{{INK}}', soft: '#4a5568', line: '{{LINE_LIGHT}}', rule: '{{ACCENT}}' },
    },
  },
  shelves: {{SHELVES_JS}},
  topics: {
    // Manuals that are not where a fact is learned.
    skip: '^(index)$',
    // The manuals each flash card deck draws on, for its Learn More keys.
    decks: { basics: ['getting_started'] },
  },
  commandWords: ['npx', 'npm', 'git'],
  nav: { side: { label: 'About', href: '/about/' } },
  sidebar: { after: [{ slug: 'about' }] },
  footer: { links: [{ label: 'About', href: '/about/' }] },
  features: {
    games: true,
    flashcards: true,
    onepagers: true,
    knowledge: true,
    llms: true,
    changelog: true,
    complete: true,
  },
};
