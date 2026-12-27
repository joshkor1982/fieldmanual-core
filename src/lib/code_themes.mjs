// Code colors for the manuals, one theme for each site theme. The colors come
// from `codeColors` in the site's config: keywords, strings, numbers and
// constants, names, and comments. Everything else is plain ink. Pick colors
// that are at least 5:1 on their code background (WCAG 2 formula).
const theme = (name, type, c) => ({
  name,
  type,
  colors: { 'editor.background': c.background, 'editor.foreground': c.ink },
  settings: [
    { settings: { background: c.background, foreground: c.ink } },
    { scope: ['comment', 'punctuation.definition.comment'], settings: { foreground: c.comment, fontStyle: 'italic' } },
    { scope: ['keyword', 'storage', 'keyword.operator.word', 'variable.language', 'entity.name.tag.css', 'markup.deleted', 'invalid'], settings: { foreground: c.keyword } },
    { scope: ['string', 'markup.inserted', 'markup.inline.raw', 'constant.other.symbol', 'string.regexp'], settings: { foreground: c.string } },
    { scope: ['constant.numeric', 'constant.language', 'constant.character', 'constant.other.option', 'support.constant', 'variable.parameter.option'], settings: { foreground: c.number } },
    { scope: ['entity.name', 'entity.other.attribute-name', 'support.function', 'support.class', 'support.type', 'meta.function-call entity.name.function', 'markup.heading', 'markup.underline.link'], settings: { foreground: c.name } },
    { scope: ['keyword.operator', 'punctuation', 'string.unquoted.argument', 'string.unquoted.plain'], settings: { foreground: c.ink } },
    { scope: ['markup.bold'], settings: { fontStyle: 'bold' } },
    { scope: ['markup.italic'], settings: { fontStyle: 'italic' } },
  ],
});

// The dark theme comes first, as Expressive Code expects.
export const codeThemes = (config) => [
  theme(`${config.shortName}-dark`, 'dark', config.codeColors.dark),
  theme(`${config.shortName}-light`, 'light', config.codeColors.light),
];
