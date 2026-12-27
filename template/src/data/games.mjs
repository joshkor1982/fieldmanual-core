// Practice games at /games/. Each game has a `kind` that names the engine in
// the core, and a list of `items` in the shape that engine reads.
//
//   fault    { title, context, lines[], bad (index into lines), why, fix }
//   triage   { title, stages[] }, a stage is { evidence, ask, options[] } and
//            an option is [label, isBest, feedback]
//   builder  { prompt, base[] (words in order), flags[] (any order), extras[], why }
//   sort     [task, tool, why], with the tool one of the game's `tools`
//   order    { title, steps[] (in the right order), why }

const order = [
  {
    title: 'Add a Manual to the Library',
    steps: [
      'Write the page in src/content/docs/docs/',
      'Name its shelf with category in the front matter',
      'Run npx fieldmanual check-links',
      'Run npx fieldmanual covers',
      'Run npm run build',
    ],
    why: 'The shelf comes from the front matter, the links are checked before the covers are drawn, and the build comes last.',
  },
  {
    title: 'Take a New Core Release',
    steps: [
      'Read the core changelog for the new release',
      'Move the fieldmanual-core pin in package.json',
      'Run npm install',
      'Run npm run build',
      'Read the changed pages',
    ],
    why: 'The pin names the release, the install fetches it, and the build shows what changed.',
  },
];

export const GAMES = [
  {
    key: 'put-it-in-order',
    kind: 'order',
    title: 'Put It in Order',
    blurb: 'Put the steps of a task in the order you would do them.',
    lead: 'Move each step up or down until the order is right.',
    round: 0,
    items: order,
  },
];
