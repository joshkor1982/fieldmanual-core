// Where in the library a game item or a flash card comes from. After an answer
// the Learn More key opens the manual at that section.
//
// The manuals are split at their headings. An item is matched to the section
// that holds its exact command, flag or term; when none does, to the section
// that shares the most uncommon words with it. Sections of the manuals a deck
// names count for more. An item nothing matches gets no key.
//
// The site's config supplies the topic map: `topics.skip` names the manuals
// that are not where a fact is learned (practice pages, the overview), and
// `topics.decks` names the manuals each flash card deck draws on.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import GithubSlugger from 'github-slugger';
import config from 'virtual:fieldmanual/config';
import { docsDir } from './shelves.mjs';

const DOCS = docsDir(config.root);
const SKIP = new RegExp(config.topics.skip);
// The manuals each deck draws on, as the first part of a page's path.
export const DECK_MANUALS = config.topics.decks;
const STOP = new Set('that this with from into then than when what which will your have does only each must them they their there after before about because while where would could should other these those under over more most some such also very been being were make made uses used using need needs every still never always first next same many much just like well both show shows keep keeps takes take gives give'.split(' '));

const plain = (s) => s.replace(/`([^`]*)`/g, '$1').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\*{1,2}([^*]+)\*{1,2}/g, '$1').replace(/(?<![A-Za-z0-9])_{1,2}([^_]+)_{1,2}(?![A-Za-z0-9])/g, '$1').trim();
const words = (s) => (s.toLowerCase().match(/[a-z][a-z0-9]{3,}/g) ?? []).filter((w) => !STOP.has(w));

let corpus = null;
function load() {
  if (corpus) return corpus;
  const out = [];
  const read = (path, url, root) => {
    const slugger = new GithubSlugger();
    let fence = false, cur = null;
    for (const line of readFileSync(path, 'utf8').replace(/^---[\s\S]*?\n---\n/, '').split('\n')) {
      if (/^\s*(```|~~~)/.test(line)) fence = !fence;
      const h = !fence && line.match(/^(#{2,4})\s+(.*?)\s*#*$/);
      if (h) { cur = { url: `${url}#${slugger.slug(plain(h[2]))}`, root, text: `${plain(h[2])}\n`, title: plain(h[2]).toLowerCase() }; out.push(cur); } else if (cur) cur.text += `${line}\n`;
    }
  };
  if (existsSync(DOCS)) for (const name of readdirSync(DOCS).sort()) {
    if (SKIP.test(name)) continue;
    const path = join(DOCS, name);
    if (statSync(path).isDirectory()) { for (const f of readdirSync(path).sort()) if (f.endsWith('.md')) read(join(path, f), `/docs/${name}/${f.replace(/\.md$/, '')}/`, name); }
    else if (name.endsWith('.md')) read(path, `/docs/${name.replace(/\.md$/, '')}/`, name.replace(/\.md$/, ''));
  }
  const df = new Map();
  for (const s of out) { s.lower = s.text.toLowerCase(); s.words = new Set(words(s.text)); for (const w of s.words) df.set(w, (df.get(w) ?? 0) + 1); }
  out.df = df;
  corpus = out;
  return out;
}

// `exact` are strings to find verbatim (a command, a flag, a term); `prose` is
// the rest of the item's text; `prefer` are the manuals that count for more.
export function manualRef(exact, prose, prefer = []) {
  const secs = load();
  const phrases = [...new Set(exact.filter(Boolean).map((p) => p.toLowerCase().trim()).filter((p) => p.length >= 3))];
  const want = new Set(words([...exact, prose].join(' ')));
  let best = null, bestScore = 0;
  for (const s of secs) {
    let score = 0;
    for (const p of phrases) if (s.lower.includes(p)) score += (4 + Math.min(p.length, 40) / 4) * (s.title.includes(p) ? 2 : 1);
    for (const w of want) if (s.words.has(w)) score += Math.log(1 + secs.length / secs.df.get(w)) * (s.title.includes(w) ? 2 : 1);
    if (prefer.includes(s.root)) score *= 1.6;
    if (score > bestScore) { bestScore = score; best = s; }
  }
  return best && bestScore >= 6 ? best.url : '';
}

// Code-like tokens in free text: flags, paths, field names, things with digits.
const codeish = (s) => s.match(/--?[a-z][\w-]+|[\w.-]*[_./:=][\w./:=-]*\w|\b[A-Z][a-z]+[A-Z]\w*/g) ?? [];

export function gameRef(kind, item) {
  if (!item) return '';
  if (kind === 'sort') return manualRef([item[1]], `${item[0]} ${item[2]}`, [String(item[1]).toLowerCase().split(' ')[0]]);
  if (kind === 'builder') {
    const cmd = item.tiles ?? [...item.base, ...(item.flags ?? [])];
    return manualRef([cmd.join(' '), cmd.slice(0, 3).join(' '), cmd.slice(0, 2).join(' '), ...cmd.filter((w) => w.startsWith('-'))], `${item.prompt} ${item.why}`, [cmd[0]]);
  }
  if (kind === 'fault') {
    const fix = item.fix.trim(), bad = (item.lines[item.bad] ?? '').trim();
    return manualRef([fix, bad, fix.split(/[:=\s]/)[0], ...codeish(item.why)], `${item.title} ${item.context} ${item.why}`);
  }
  if (kind === 'order') return manualRef([item.title, ...codeish(item.steps.join(' '))], `${item.steps.join(' ')} ${item.why}`);
  const text = item.stages.map((s) => `${s.ask} ${s.options.filter((o) => o[1]).map((o) => `${o[0]} ${o[2]}`).join(' ')}`).join(' ');
  return manualRef([item.title, ...codeish(`${text} ${item.stages.map((s) => s.evidence).join(' ')}`).slice(0, 12)], text);
}

// A deck with no manuals of its own in the topic map gets no key.
export const cardRef = (deck, card) => !DECK_MANUALS[deck] ? '' : manualRef([card.name, ...codeish(card.answer)], `${card.answer} ${card.note ?? ''}`, DECK_MANUALS[deck] ?? []);
