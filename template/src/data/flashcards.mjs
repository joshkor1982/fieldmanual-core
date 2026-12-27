// Flash card decks. A row is [name, group, answer, logo, note]. The game shows
// the name and asks which of four answers says what it does; the three wrong
// answers come from other cards, so a deck needs at least four cards.
const basics = [
  ['fieldmanual.config.mjs', 'file', 'Holds every fact that differs between sites, from the title to the shelves', '', 'The core reads it at build time and stops the build with a message that names any wrong key.'],
  ['src/theme.css', 'file', 'Sets every color the site uses, for the light and the dark theme', '', 'The core stylesheet refers to colors only through the custom properties this file sets.'],
  ['src/data/onepagers/', 'folder', 'Holds one JSON brief per manual, each fitted to one printed page', '', 'The file name matches the manual slug, and the checker holds the word budgets.'],
  ['public/covers/', 'folder', 'Holds the light and dark cover image of every manual', '', 'The covers command draws them from each manual title and description.'],
];

const shape = (rows) => rows.map(([name, group, answer, logo = '', note = '']) => ({ name, group, answer, logo, note }));

export const DECKS = [
  { key: 'basics', section: 'This Library', title: 'Library Basics', blurb: 'The files and folders a site is made of.', prompt: 'What does this hold?', cards: shape(basics) },
];
