// Checks for Builder packs, the files a site keeps in src/data/builders. A
// pack passes when every scenario can be solved, every rule can fail with a
// plain reason, every reference names a real part and field, and the board,
// the terminal and the briefing hold what the pages draw. Each check returns
// plain sentences, one per problem; an empty list means the pack is sound.
//
//   checkPack(pack, options)          the problems of one pack
//   checkPacks(entries, options)      the problems of a site's packs together
//   checkSiteBuilders(root, options)  load a site's packs from disk and check them
//
// The options, all optional:
//   file          the pack's file name; the file must be named after the key
//   source        the file's text, checked for long dashes and real domains
//   docExists     (path) => boolean, true when the manual /docs/<path>/ exists;
//                 with it, every topic and Learn More link must name a manual
//   allowDomains  a RegExp of domain names the text may use besides the
//                 example.com, example.net and example.org names
//
// This file holds no page code, so the tests and the command line can run it.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { evaluate, fieldsOf, linkState, solved, startPlaced, startValues, trace, valueOf } from './cluster_game.mjs';
import { canvasProblems, foldColumns, groupProblems, keyOf, packPlaces, settledFor } from './builder_canvas.mjs';
import { routeLinks } from './builder_route.mjs';
import { ICON, iconName } from './builder_icons.mjs';
import { commandOf } from './builder_terminal.mjs';

const DASHES = /[\u2013\u2014]/;
const KEY = /^[a-z][a-z0-9_]*$/;
const SMALL = new Set(['a', 'an', 'and', 'the', 'it', 'in', 'of', 'to', 'for', 'on', 'or', 'by', 'at', 'as']);
const EXAMPLE = /(^|\.)example\.(com|net|org)$/;
const DOMAIN = /[a-z0-9.-]+\.(?:com|net|org|io|dev)\b/gi;
const LEARN = /^\/docs\/([a-z0-9_-]+(?:\/[a-z0-9_-]+)*)\/(?:#[\w-]+)?$/;
const TOPIC = /^[a-z0-9_-]+(?:\/[a-z0-9_-]+)*$/;
// The label of a scenario's fence when it names no zone, as the page draws it.
const zoneLabel = (s) => s.zone ?? 'Cluster';

const isText = (v) => typeof v === 'string' && v.length > 0;
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const asList = (v) => (Array.isArray(v) ? v : [v]);
const why = (rule, get) => (typeof rule.why === 'function' ? rule.why(get) : rule.why);

// Every combination of the choices for a list of fields.
function* combos(choices, refs) {
  if (refs.length === 0) { yield {}; return; }
  const [first, ...rest] = refs;
  for (const value of choices(first)) {
    for (const tail of combos(choices, rest)) yield { [first]: value, ...tail };
  }
}

// The lattice points a route passes, every half cell.
function walk(route) {
  const out = [];
  for (let i = 1; i < route.length; i++) {
    const [a, b] = [route[i - 1], route[i]];
    const steps = Math.round(Math.abs(b[0] - a[0]) * 2 + Math.abs(b[1] - a[1]) * 2);
    for (let k = 0; k <= steps; k++) out.push([a[0] + ((b[0] - a[0]) * k) / steps, a[1] + ((b[1] - a[1]) * k) / steps]);
  }
  return out;
}

// The shape every part, link and rule must have before the other checks can read them.
function shapeProblems(s) {
  const out = [];
  if (!Array.isArray(s.parts) || s.parts.length === 0) out.push('parts is not a list of parts.');
  if (!Array.isArray(s.links)) out.push('links is not a list of connections.');
  if (!Array.isArray(s.route) || s.route.length === 0) out.push('route names no connections.');
  if (!isObject(s.solution)) out.push('solution is not an object of values.');
  if (out.length) return out;
  for (const p of s.parts) {
    if (!isObject(p) || !isText(p.id)) { out.push('a part has no id.'); continue; }
    for (const key of ['kind', 'name']) if (!isText(p[key])) out.push(`part ${p.id} has no ${key}.`);
    if (typeof p.yaml !== 'string') out.push(`part ${p.id} has no config text (yaml).`);
    if (!isObject(p.options)) out.push(`part ${p.id} has no options object.`);
    if (p.given !== undefined && !isObject(p.given)) out.push(`part ${p.id}: given is not an object.`);
  }
  for (const l of s.links) {
    if (!isObject(l) || !isText(l.id)) { out.push('a connection has no id.'); continue; }
    if (!isText(l.from) || !isText(l.to)) out.push(`connection ${l.id} does not name both of its ends.`);
    if (!isText(l.ok)) out.push(`connection ${l.id} has no ok text.`);
    if (!Array.isArray(l.rules)) { out.push(`connection ${l.id} has no list of rules.`); continue; }
    l.rules.forEach((r, n) => {
      if (!isObject(r) || !Array.isArray(r.uses) || !r.uses.every(isText)) out.push(`connection ${l.id} rule ${n} has no list of values it uses.`);
      else if (typeof r.test !== 'function') out.push(`connection ${l.id} rule ${n} has no test function.`);
      else if (!isText(r.why) && typeof r.why !== 'function') out.push(`connection ${l.id} rule ${n} has no why.`);
    });
  }
  return out;
}

// One scenario's problems, each a sentence without the scenario's name.
function scenarioProblems(pack, s, options) {
  const shape = shapeProblems(s);
  if (shape.length) return shape;
  const out = [];
  const say = (msg) => out.push(msg);
  const partOf = (ref) => s.parts.find((p) => p.id === ref.split('.')[0]);
  const fieldOf = (ref) => ref.split('.')[1];
  const isGiven = (ref) => partOf(ref)?.given?.[fieldOf(ref)] !== undefined;
  const refs = s.parts.flatMap((p) => fieldsOf(p).map((f) => `${p.id}.${f}`));
  const editable = refs.filter((ref) => !isGiven(ref));
  const usesOf = (link) => link.rules.flatMap((r) => r.uses);
  const choices = (ref) => (isGiven(ref) ? [partOf(ref).given[fieldOf(ref)]] : partOf(ref)?.options?.[fieldOf(ref)] ?? []);
  const all = () => new Set(s.parts.map((p) => p.id));
  const solutionValues = () => ({ ...startValues(s), ...s.solution });

  // Every reference names a real part and field. Without this the rest cannot run.
  const ids = s.parts.map((p) => p.id), linkIds = s.links.map((l) => l.id), known = new Set(refs);
  if (new Set(ids).size !== ids.length) say('two parts share an id.');
  if (new Set(linkIds).size !== linkIds.length) say('two connections share an id.');
  for (const link of s.links) {
    for (const id of [link.from, link.to, ...(link.needs ?? [])]) if (!ids.includes(id)) say(`connection ${link.id} names part ${id}, which the scenario lacks.`);
    for (const ref of usesOf(link)) if (!known.has(ref)) say(`connection ${link.id} uses ${ref}, which is no blank in any part.`);
  }
  for (const ref of Object.keys(s.solution)) if (!known.has(ref)) say(`the solution sets ${ref}, which is no blank in any part.`);
  for (const ref of editable) if (!(ref in s.solution)) say(`the solution gives no value for ${ref}.`);
  for (const ref of Object.keys(s.solution)) if (known.has(ref) && isGiven(ref)) say(`the solution sets ${ref}, which the part already gives.`);
  for (const id of s.route) if (!linkIds.includes(id)) say(`the route names connection ${id}, which the scenario lacks.`);
  if (out.length) return out;

  // Every field has choices that include the answer, and every blank matters.
  for (const part of s.parts) {
    const fields = fieldsOf(part);
    for (const key of Object.keys(part.options)) if (!fields.includes(key)) say(`${part.id}.${key} has choices but is not in the config text.`);
    for (const key of Object.keys(part.given ?? {})) if (!fields.includes(key)) say(`${part.id}.${key} is given but is not in the config text.`);
    for (const key of fields) {
      const ref = `${part.id}.${key}`;
      if (isGiven(ref)) continue;
      const list = part.options[key];
      if (!Array.isArray(list) || list.length < 2) { say(`${ref} needs at least two choices.`); continue; }
      if (new Set(list).size !== list.length) say(`${ref} repeats a choice.`);
      if (!list.includes(s.solution[ref])) say(`the choices for ${ref} lack the answer ${s.solution[ref]}.`);
    }
  }
  const used = new Set(s.links.flatMap(usesOf));
  for (const ref of editable) if (!used.has(ref)) say(`${ref} matters to no rule, so it is a decoy.`);
  if (!s.parts.some((p) => !p.fixed)) say('the scenario has no part for the player to place.');

  // The solution makes every connection work, and the request gets through.
  const values = solutionValues();
  for (const [id, state] of Object.entries(evaluate(s, all(), values))) {
    if (state.state !== 'ok') say(`with the solution, connection ${id} is ${state.state}: ${state.why}`);
    else if (state.why !== s.links.find((l) => l.id === id).ok) say(`connection ${id} works but does not say its ok text.`);
  }
  const run = trace(s, all(), values);
  if (!run.done) say(`with the solution, the request stops at ${run.stoppedAt}.`);
  else if (JSON.stringify(run.walked) !== JSON.stringify(s.route)) say('with the solution, the request does not walk the whole route.');
  else if (run.why !== s.success) say('a solved run does not say the success text.');
  if (!solved(s, all(), values)) say('the solution does not solve the scenario.');

  // With only the start values, only fully given connections work.
  const start = startValues(s);
  for (const link of s.links) {
    const state = linkState(link, all(), start).state;
    const want = usesOf(link).every(isGiven) ? 'ok' : 'unset';
    if (state !== want) say(`before the player sets anything, connection ${link.id} is ${state}, not ${want}.`);
  }
  if (trace(s, all(), start).done) say('the request gets through before the player sets anything.');

  // The parts the board starts with are the fixed ones; a part not on the board leaves its connections missing.
  const fixed = startPlaced(s);
  for (const part of s.parts.filter((p) => !p.fixed)) {
    if (fixed.has(part.id)) say(`part ${part.id} starts on the board but is not fixed.`);
    const placed = all();
    placed.delete(part.id);
    const touching = s.links.filter((l) => [l.from, l.to, ...(l.needs ?? [])].includes(part.id));
    if (touching.length === 0) say(`part ${part.id} joins no connection.`);
    for (const link of touching) {
      const state = linkState(link, placed, values);
      if (state.state !== 'missing' || state.part !== part.id) say(`without part ${part.id}, connection ${link.id} is ${state.state}, not missing.`);
    }
  }

  // An empty value leaves its connections unset.
  for (const ref of editable) {
    const blank = { ...values, [ref]: '' };
    for (const link of s.links.filter((l) => usesOf(l).includes(ref))) {
      if (linkState(link, all(), blank).state !== 'unset') say(`with ${ref} empty, connection ${link.id} is not unset.`);
    }
  }

  // Every rule can fail on its own, and says why in plain text. A rule that
  // reads only values given by an earlier scenario cannot fail here.
  for (const link of s.links) {
    link.rules.forEach((rule, n) => {
      if (rule.uses.every(isGiven)) return;
      let reached = false;
      for (const combo of combos(choices, rule.uses)) {
        const tried = { ...values, ...combo };
        const get = (ref) => valueOf(tried, ref);
        if (rule.test(get)) continue;
        const state = linkState(link, all(), tried);
        if (state.state !== 'bad') { say(`connection ${link.id} rule ${n} fails on ${JSON.stringify(combo)} but the connection is ${state.state}.`); continue; }
        if (!isText(state.why)) say(`connection ${link.id} rule ${n} fails without a why.`);
        else if (DASHES.test(state.why)) say(`connection ${link.id} rule ${n}: the why uses a long dash.`);
        if (state.why === why(rule, get)) reached = true;
      }
      if (!reached) say(`connection ${link.id} rule ${n} never fails on its own.`);
    });
  }

  // A broken connection on the route stops the request there.
  const breakable = s.links.find((l) => s.route.includes(l.id) && l.rules.some((r) => r.uses.length > 0 && r.uses.every((ref) => !isGiven(ref))));
  if (!breakable) say('no connection on the route has a rule the player can break.');
  else {
    const rule = breakable.rules.find((r) => r.uses.length > 0 && r.uses.every((ref) => !isGiven(ref)));
    const combo = [...combos(choices, rule.uses)].find((c) => linkState(breakable, all(), { ...values, ...c }).state === 'bad');
    if (combo) {
      const broken = { ...values, ...combo };
      const stop = trace(s, all(), broken);
      if (stop.done || stop.state !== 'bad' || stop.stoppedAt !== stop.walked.at(-1) || stop.why !== evaluate(s, all(), broken)[stop.stoppedAt].why) {
        say(`a broken connection ${breakable.id} does not stop the request where it breaks.`);
      }
    }
  }

  // The board: one place per part, inside the grid, an icon for each, and lines that never run under a card.
  const spots = s.parts.map((p) => `${p.x},${p.y}`);
  if (new Set(spots).size !== spots.length) say('two parts share a place on the board.');
  const rows = pack.grows ? 5 : 3;
  for (const part of s.parts) {
    if (!ICON[iconName(part)]) say(`part ${part.id} names no icon the page can draw (${iconName(part)}).`);
    if (!Number.isInteger(part.x) || !Number.isInteger(part.y)) { say(`part ${part.id} has no whole-number place (x, y).`); continue; }
    if (part.x < 1 || part.x > 5 || part.y < 1 || part.y > rows) say(`part ${part.id}: the board is 5 columns (x 1 to 5) by ${rows} rows (y 1 to ${rows}).`);
  }
  // A phone folds the board to two columns that pan; a growing pack's stage may hold one more part.
  if (s.parts.length > (pack.grows ? 9 : 8)) say('the scenario has too many parts for a phone.');
  if (s.parts.every((p) => Number.isInteger(p.x) && Number.isInteger(p.y))) {
    for (const vertical of [false, true]) {
      const cells = Object.fromEntries(s.parts.map((p) => [p.id, vertical ? { c: p.y, r: p.x } : { c: p.x, r: p.y }]));
      const cols = Math.max(...Object.values(cells).map((c) => c.c)), height = Math.max(...Object.values(cells).map((c) => c.r));
      const routes = routeLinks({ cols, rows: height, cells, links: s.links });
      for (const link of s.links) {
        const under = walk(routes[link.id] ?? []).map(([c, r]) => Object.entries(cells).find(([id, cell]) => cell.c === c && cell.r === r && id !== link.from && id !== link.to)).find(Boolean);
        if (under) say(`connection ${link.id} runs under part ${under[0]}${vertical ? ' on a tall screen' : ''}.`);
      }
      const fold = foldColumns(cells, 2);
      const folded = Object.values(fold.cells).map((v) => `${v.c},${v.r}`);
      if (new Set(folded).size !== folded.length) say('two parts share a cell when the board folds for a phone.');
    }
  }

  // The briefing, the title and the labels.
  for (const key of ['title', 'goal', 'story', 'success']) if (!isText(s[key])) say(`the scenario has no ${key}.`);
  if (isText(s.title)) {
    if (/\?/.test(s.title)) say('the title asks a question; state the subject instead.');
    for (const word of s.title.split(' ')) if (!SMALL.has(word) && !/^[A-Z]/.test(word)) say(`the title is not in Title Case: ${word}.`);
  }
  if (!Array.isArray(s.facts) || s.facts.length === 0) say('the briefing lists no facts.');
  for (const key of ['verb', 'output', 'lang']) if (s[key] !== undefined && !(isText(s[key]) && s[key].length <= 24)) say(`${key} is empty or longer than 24 characters.`);
  if (s.zone !== undefined && !(typeof s.zone === 'string' && s.zone.length <= 24)) say('zone is longer than 24 characters.');
  if (!Array.isArray(s.learn) || s.learn.length === 0) say('the scenario has no Learn More links.');
  else for (const link of s.learn) {
    if (!isText(link?.label)) say('a Learn More link has no label.');
    const path = LEARN.exec(link?.href ?? '')?.[1];
    if (!path) say(`the Learn More link ${link?.href} does not point at a manual (/docs/<page>/).`);
    else if (options.docExists && !options.docExists(path)) say(`the Learn More link ${link.href} names no manual.`);
  }

  // The terminal's command, output and errors, and the canvas groups, when present.
  if (s.command !== undefined) {
    if (!(isText(s.command) || (Array.isArray(s.command) && s.command.length > 0 && s.command.every(isText)))) say('command is not a string or a list of strings.');
    else for (const line of asList(s.command).flatMap((l) => l.split('\n'))) {
      if (/^\s*#/.test(line)) say(`the command line ${line} is a comment, not a command.`);
      if (DASHES.test(line)) say('a command line uses a long dash.');
      for (const m of line.matchAll(/\{\{([\w.]+)\}\}/g)) {
        if (!/^\w+\.\w+$/.test(m[1])) say(`${m[0]}: a command names a blank as {{part.field}}.`);
        else if (!known.has(m[1])) say(`${m[0]} in the command names no blank.`);
      }
    }
  }
  if (s.stdout !== undefined) {
    if (!Array.isArray(s.stdout) || !s.stdout.every((l) => typeof l === 'string')) say('stdout is not a list of strings.');
    else if (s.stdout.some((l) => DASHES.test(l))) say('stdout uses a long dash.');
  }
  for (const link of s.links) for (const rule of link.rules) {
    if (rule.err === undefined) continue;
    if (!(isText(rule.err) || (Array.isArray(rule.err) && rule.err.length > 0 && rule.err.every(isText)))) say(`connection ${link.id}: err is not a string or a list of strings.`);
    else if (asList(rule.err).some((l) => DASHES.test(l))) say(`connection ${link.id}: err uses a long dash.`);
  }
  // The prompt types only what the pack holds, and never a # comment.
  const { part: from, lines, own } = commandOf(s);
  for (const line of lines) if (/^#/.test(line.text)) say(`the prompt would type a comment: ${line.text}`);
  if (!own) {
    const owner = from && s.parts.find((p) => p.id === from);
    const words = [s.verb || 'Send Request', s.output, ...s.parts.map((p) => `${p.name} ${p.yaml}`)].join('\n');
    for (const line of lines) {
      for (const m of line.text.matchAll(/\{\{(\w+)\}\}/g)) if (!owner || !owner.yaml.includes(m[0])) say(`${m[0]} in the prompt line ${line.text} belongs to no part it came from.`);
      if (!words.includes(line.text.replace(/^(\.\/|python3 )/, ''))) say(`the prompt line ${line.text} is not in the pack.`);
    }
  }
  for (const part of s.parts) {
    if (part.display !== undefined) {
      if (!(isText(part.display) && part.display.length <= 16 && part.display !== part.name)) say(`part ${part.id}: display is not a short name of 16 characters or fewer.`);
      else if (part.name.length <= part.display.length) say(`part ${part.id}: display is not shorter than the real name.`);
    }
    const kind = part.kind.toLowerCase().trim(), name = String(part.display ?? part.name).toLowerCase().trim();
    if (name === kind || name.startsWith(`${kind} `) || (part.kind === 'Terminal' && /(^| )(shell|terminal)( |$)/.test(name))) {
      say(`part "${part.name}" only repeats its kind "${part.kind}"; name what it is, for example a host name.`);
    }
    if (part.group === undefined) continue;
    if (!(isText(part.group) && part.group.length <= 24)) say(`part ${part.id}: group is not a short name.`);
    if (part.outside) say(`part ${part.id}: a part outside the zone has no group.`);
    if (!zoneLabel(s)) say(`part ${part.id}: a group sits inside a zone, and the scenario has none.`);
  }
  for (const problem of groupProblems(s.parts)) say(problem);
  return out;
}

// What is wrong with one pack, as sentences that start with its file or key.
export function checkPack(pack, options = {}) {
  const name = options.file ?? (isText(pack?.key) ? `${pack.key}.mjs` : 'a pack');
  const out = [];
  const say = (msg) => out.push(`${name}: ${msg}`);
  const attempt = (where, fn) => { try { fn(); } catch (error) { say(`${where}: the check could not run (${error.message}).`); } };
  if (!isObject(pack)) { say('the file exports no PACK object.'); return out; }

  // What the pack says it is.
  if (!isText(pack.key) || !KEY.test(pack.key)) say('the key is not lowercase letters, digits and underscores, starting with a letter.');
  else if (options.file && options.file !== `${pack.key}.mjs`) say(`the file is not named after the pack key (${pack.key}.mjs).`);
  if (!isText(pack.title) || !/^[A-Z]/.test(pack.title)) say('the title does not start with a capital letter.');
  if (!isText(pack.blurb) || pack.blurb.length <= 20 || pack.blurb.length > 110) say('the blurb is not between 21 and 110 characters.');
  if (!Number.isInteger(pack.order)) say('order is not a whole number.');
  if (!Array.isArray(pack.topics) || pack.topics.length === 0) say('the pack names no topics.');
  else for (const slug of pack.topics) {
    if (!isText(slug) || !TOPIC.test(slug)) say(`the topic ${slug} is not a manual's path.`);
    else if (options.docExists && !options.docExists(slug)) say(`the topic ${slug} names no manual.`);
  }
  if (!Array.isArray(pack.scenarios)) { say('scenarios is not a list.'); return out; }
  if (pack.scenarios.length < 4 || pack.scenarios.length > 10) say(`the pack has ${pack.scenarios.length} scenarios; the picker holds 4 to 10.`);
  const keys = pack.scenarios.map((s) => s?.key);
  if (new Set(keys).size !== keys.length) say('two scenarios share a key.');
  if (pack.grows !== undefined && typeof pack.grows !== 'boolean') say('grows is not true or false.');

  pack.scenarios.forEach((s, i) => {
    const where = isText(s?.key) ? s.key : `scenario ${i + 1}`;
    if (!isObject(s)) { say(`${where}: the scenario is not an object.`); return; }
    if (!isText(s.key)) say(`${where}: the scenario has no key.`);
    attempt(where, () => { for (const problem of scenarioProblems(pack, s, options)) say(`${where}: ${problem}`); });
  });
  const sound = pack.scenarios.every((s) => isObject(s) && shapeProblems(s).length === 0);
  if (!sound) return out;

  // Every rule is editable in at least one scenario of the pack. Shared
  // connections are built fresh in each scenario, so they match by id and position.
  attempt('rules', () => {
    const given = (s, ref) => s.parts.find((p) => p.id === ref.split('.')[0])?.given?.[ref.split('.')[1]] !== undefined;
    const editableRules = new Set();
    for (const s of pack.scenarios) for (const link of s.links) link.rules.forEach((rule, n) => { if (rule.uses.some((ref) => !given(s, ref))) editableRules.add(`${link.id}#${n}`); });
    for (const s of pack.scenarios) for (const link of s.links) link.rules.forEach((_, n) => { if (!editableRules.has(`${link.id}#${n}`)) say(`${s.key}: connection ${link.id} rule ${n} is editable in no scenario of the pack.`); });
  });

  // A growing pack keeps every part in one place, and every settled line can be drawn.
  attempt('canvas', () => {
    for (const s of pack.scenarios) for (const p of s.parts) {
      if (p.as === undefined) continue;
      if (!pack.grows) say(`${s.key}: ${p.id} names a shared part (as), and only a growing pack shares parts.`);
      if (!isText(p.as) || !KEY.test(p.as)) say(`${s.key}: ${p.id}: as is not a lowercase name.`);
    }
    if (!pack.grows) return;
    for (const problem of canvasProblems(pack)) say(problem);
    pack.scenarios.forEach((s, i) => {
      const extra = settledFor(pack, i);
      const all = [...s.parts, ...extra.parts];
      const at = packPlaces(all);
      const cols = Math.max(...Object.values(at).map((c) => c.x)), rows = Math.max(...Object.values(at).map((c) => c.y));
      const cells = Object.fromEntries(Object.entries(at).map(([id, { x, y }]) => [id, { c: x, r: y }]));
      const links = [...s.links, ...extra.links];
      const routes = routeLinks({ cols, rows, cells, links });
      for (const link of links) if (!routes[link.id]) say(`${s.key}: connection ${link.id} has no route on the shared canvas.`);
      if (i && all.length < pack.scenarios[i - 1].parts.length) say(`${s.key} shows fewer parts than the scenario before it.`);
      for (const p of extra.parts) if (s.parts.some((q) => keyOf(q) === p.id)) say(`${s.key}: ${p.id} is drawn twice.`);
    });
  });

  // Group labels are short and name groups the pack uses.
  if (pack.groupLabels !== undefined) {
    if (!isObject(pack.groupLabels)) say('groupLabels is not an object.');
    else {
      const groups = new Set(pack.scenarios.flatMap((s) => s.parts.map((p) => p.group)).filter(Boolean));
      for (const [group, label] of Object.entries(pack.groupLabels)) {
        if (!groups.has(group)) say(`groupLabels names ${group}, which no part uses.`);
        if (!(isText(label) && label.length <= 16 && label.length < group.length)) say(`the label of group ${group} is not a shorter name of 16 characters or fewer.`);
      }
    }
  }

  // The text uses no long dashes and names no real domain.
  if (DASHES.test(JSON.stringify(pack))) say('the pack text uses a long dash.');
  if (typeof options.source === 'string') {
    if (DASHES.test(options.source)) say('the file uses a long dash.');
    for (const [domain] of options.source.matchAll(DOMAIN)) {
      const d = domain.toLowerCase();
      if (!EXAMPLE.test(d) && !(options.allowDomains && options.allowDomains.test(d))) say(`the file names a real domain, ${domain}; use example.com or allow the name.`);
    }
  }
  return out;
}

// What is wrong with a site's packs: each pack's own problems, then two packs
// that share a key or an order. `entries` lists { pack, file, source }.
export function checkPacks(entries, options = {}) {
  const out = [];
  for (const { pack, file, source } of entries) out.push(...checkPack(pack, { ...options, file, source }));
  const packs = entries.map((e) => e.pack).filter(isObject);
  const seen = (key) => { const m = new Map(); for (const p of packs) m.set(p[key], (m.get(p[key]) ?? 0) + 1); return [...m].filter(([, n]) => n > 1).map(([v]) => v); };
  for (const key of seen('key')) out.push(`two packs share the key ${key}.`);
  for (const order of seen('order')) out.push(`two packs share the order ${order}.`);
  return out;
}

// Load every pack in a site's src/data/builders and check them all. A manual
// /docs/<path>/ exists when the site has <path>.md, <path>.mdx or a book
// folder <path>/index.md under src/content/docs/docs. The answer lists the
// files found and the problems, which are empty when every pack is sound.
export async function checkSiteBuilders(root, options = {}) {
  const dir = join(root, 'src', 'data', 'builders');
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.mjs')).sort() : [];
  const docs = join(root, 'src', 'content', 'docs', 'docs');
  const docExists = options.docExists ?? ((path) => ['.md', '.mdx', '/index.md', '/index.mdx'].some((end) => existsSync(join(docs, `${path}${end}`))));
  const entries = [], problems = [];
  for (const file of files) {
    const path = join(dir, file);
    try {
      const mod = await import(pathToFileURL(path).href);
      entries.push({ file, pack: mod.PACK, source: readFileSync(path, 'utf8') });
    } catch (error) {
      problems.push(`${file}: the file did not load (${error.message}).`);
    }
  }
  problems.push(...checkPacks(entries, { ...options, docExists }));
  return { files, problems };
}
