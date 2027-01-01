// Flash card decks written as code. Most decks live as JSON, one file per deck
// in src/data/decks/, which the studio edits; the core joins both. A deck here
// is { key, section, title, blurb, prompt, cards }, and a card is
// { name, group, answer, logo, note }. The game shows the name and asks which
// of four answers says what it does; the three wrong answers come from other
// cards, so a deck needs at least four cards.
export const DECKS = [];
