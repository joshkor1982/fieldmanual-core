// The terminal a Builder shows for a scenario that runs something: which
// scenarios get one, what the prompt types, and how a message prints line by
// line. The fixture pack is checked too, the way the pack checker checks a
// site's packs, so a scenario always types a command the pack holds.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  commandLines, commandOf, cronLines, fillLine, programOf, requestLines, runLines, runsInTerminal, sentences, shellLines, transcript,
} from '../src/lib/builder_terminal.mjs';
import { webPack } from './builder_fixture.mjs';

const PACKS = [webPack()];

// A scenario of our own: two parts, one link, and whatever the test adds.
const scen = (extra = {}, start = {}) => ({
  verb: '', output: '',
  parts: [{ id: 'a', kind: 'Laptop', name: 'client', yaml: 'x: 1', ...start }, { id: 'b', kind: 'Server', name: 'web', yaml: 'y: 2' }],
  links: [{ id: 'l', from: 'a', to: 'b', rules: [], ok: 'ok' }],
  route: ['l'],
  ...extra,
});

test('a scenario that runs something plays in a terminal, and a diagram does not', () => {
  assert.equal(runsInTerminal(scen()), false);
  assert.equal(runsInTerminal(scen({ output: 'Response' })), false);
  assert.equal(runsInTerminal(scen({ output: 'Review Result', verb: 'Submit Review' })), false);
  assert.equal(runsInTerminal(scen({ verb: 'Run Script' })), true);
  assert.equal(runsInTerminal(scen({}, { kind: 'Terminal' })), true);
  for (const output of ['Terminal', 'Tool Output', 'CI Log', 'Server Logs', 'Workflow Run', 'backup.log', 'git log']) {
    assert.equal(runsInTerminal(scen({ verb: 'Apply', output })), true, output);
  }
});

test('a scenario that names its own command types it', () => {
  const withCommand = { ...PACKS[0].scenarios[0], command: 'curl http://{{client.host}}/' };
  assert.equal(commandOf(withCommand).own, true);
  for (const s of PACKS.flatMap((p) => p.scenarios)) assert.equal(commandOf(s).own, undefined, s.key);
});

test('shell lines: $ marks the commands, a backslash carries a command on', () => {
  const part = { kind: 'Terminal', yaml: '# note\n$ curl -fsSLO {{src}} \\\n    --retry 2\nsome output\n$ ls' };
  assert.deepEqual(shellLines(part), [
    { text: 'curl -fsSLO {{src}} \\', cont: false }, { text: '--retry 2', cont: true }, { text: 'ls', cont: false },
  ]);
});

test('shell lines without $: every line that reads as a command, and a blank only in a Terminal', () => {
  assert.deepEqual(shellLines({ kind: 'Laptop', yaml: '# laptop\nip link set eth0 up\n\n./run.sh\n{{ignore}}' }), [
    { text: 'ip link set eth0 up', cont: false }, { text: './run.sh', cont: false },
  ]);
  assert.deepEqual(shellLines({ kind: 'Terminal', yaml: '# Who else sets it?\n{{search}}' }), [{ text: '{{search}}', cont: false }]);
  // A backslash on the last line has nothing to carry on to.
  assert.deepEqual(shellLines({ kind: 'Laptop', yaml: 'echo hi \\' }), [{ text: 'echo hi \\', cont: false }]);
});

test('a crontab line runs its command field, and a CI step its run: line', () => {
  assert.deepEqual(cronLines({ yaml: '# min hour\n0 2 * * * /opt/backup.sh {{redir}}\n\n5 4 * * *' }), [{ text: '/opt/backup.sh {{redir}}', cont: false }]);
  assert.deepEqual(runLines({ yaml: 'steps:\n  - run: ./check.sh {{chain}} ./deploy.sh\n  - run: >\n      long\n  - run: |' }), [{ text: './check.sh {{chain}} ./deploy.sh', cont: false }]);
});

test('a client part on the route sends its request line, and a YAML key is not a command', () => {
  assert.deepEqual(requestLines({ kind: 'Laptop', yaml: '# A laptop calls the app.\ncurl http://{{host}}:{{port}}/' }), [{ text: 'curl http://{{host}}:{{port}}/', cont: false }]);
  assert.deepEqual(requestLines({ kind: 'Laptop', yaml: 'version: 1\nkind: client\n  - name: web' }), []);
  assert.deepEqual(requestLines({ kind: 'Server', yaml: 'curl http://web/' }), []);
  const s = scen({}, { kind: 'Laptop', yaml: 'curl http://{{host}}/' });
  assert.deepEqual(commandOf(s), { part: 'a', lines: [{ text: 'curl http://{{host}}/', cont: false }] });
});

test('the command comes from the route start, then a script, then the verb, then the result', () => {
  assert.deepEqual(commandOf(scen({}, { lang: 'Shell', yaml: 'dig shop.example.com A' })), { part: 'a', lines: [{ text: 'dig shop.example.com A', cont: false }] });
  assert.deepEqual(commandOf(scen({}, { lang: 'crontab', yaml: '30 2 * * * /opt/import.sh' })).lines, [{ text: '/opt/import.sh', cont: false }]);
  assert.deepEqual(commandOf(scen({}, { yaml: 'steps:\n  - run: make' })).lines, [{ text: 'make', cont: false }]);
  // The scenario's own language counts when the part names none.
  assert.equal(commandOf(scen({ lang: 'Shell' }, { yaml: 'ping -c 1 10.0.0.1' })).part, 'a');
  const script = (name) => scen({}, { kind: 'Script', name }).parts;
  assert.equal(commandOf(scen({ parts: script('backup.sh') })).lines[0].text, './backup.sh');
  assert.equal(commandOf(scen({ parts: script('report.py') })).lines[0].text, 'python3 report.py');
  assert.equal(commandOf(scen({ verb: 'Run git commit' })).lines[0].text, 'git commit');
  assert.equal(commandOf(scen({ verb: 'Run app.py' })).lines[0].text, 'python3 app.py');
  assert.equal(commandOf(scen({ verb: 'Run main.rb now' })).lines[0].text, 'main.rb now');
  assert.equal(commandOf(scen({ output: 'git status' })).lines[0].text, 'git status');
  // A one-word verb, a story verb and an output name are not commands: there is no command at all, never a # comment.
  for (const extra of [{ verb: 'Run curl' }, { verb: 'Run the Night' }, { verb: 'Push Commit', output: 'Tool Output' }, { output: 'git log' }]) {
    assert.deepEqual(commandOf(scen(extra)), { part: null, lines: [] });
  }
  assert.deepEqual(commandOf(scen({ verb: undefined, route: [] })).lines, []);
});

test('the command is found wherever the route meets the part that runs it, not only at its start', () => {
  const s = scen({
    parts: [
      { id: 'img', kind: 'Image', name: 'web', yaml: 'image: web' },
      { id: 'verify', kind: 'Verify Step', name: 'cosign verify', lang: 'GitHub Actions', yaml: '- run: cosign verify {{ref}}' },
    ],
    links: [{ id: 'l', from: 'img', to: 'verify', rules: [], ok: 'ok' }],
  });
  assert.deepEqual(commandOf(s), { part: 'verify', lines: [{ text: 'cosign verify {{ref}}', cont: false }] });
  // A route that names a link the scenario lacks is walked as far as it goes.
  assert.deepEqual(commandOf({ ...s, route: ['gone', 'l'] }).part, 'verify');
});

test('a pack\'s own command comes first, as given, a line or a list of lines', () => {
  assert.deepEqual(commandOf(scen({ command: 'systemctl restart web' })), { part: null, lines: [{ text: 'systemctl restart web', cont: false }], own: true });
  assert.deepEqual(commandLines(['make deploy \\', '  TARGET=shop', '', 'make status']), [
    { text: 'make deploy \\', cont: false }, { text: 'TARGET=shop', cont: true }, { text: 'make status', cont: false },
  ]);
  assert.deepEqual(commandLines('a\n\nb'), [{ text: 'a', cont: false }, { text: 'b', cont: false }]);
  assert.deepEqual(commandLines(undefined), []);
  // A line written with its prompt loses it, so the terminal never shows $ $.
  assert.deepEqual(commandLines(['$ git status', '  $ make list']), [{ text: 'git status', cont: false }, { text: 'make list', cont: false }]);
});

test('the terminal names the program a command runs', () => {
  const L = (...texts) => texts.map((text) => ({ text, cont: false }));
  assert.equal(programOf(L('sudo systemctl restart shop')), 'systemctl');
  assert.equal(programOf(L('export TF_VAR_x=1', 'terraform plan')), 'terraform');
  assert.equal(programOf(L('cd ../pr-52', 'git log')), 'git');
  assert.equal(programOf(L('GIT_DIR=a git status')), 'git');
  assert.equal(programOf(L('/opt/backup.sh >> /var/log/x')), 'backup.sh');
  assert.equal(programOf(L('for i in 1 2; do')), 'bash');
  assert.equal(programOf(L('{{cmd}} notes.txt', 'git add .')), 'git');
  assert.equal(programOf([{ text: 'curl a \\', cont: false }, { text: 'make b', cont: true }]), 'curl');
  assert.equal(programOf(L('{{search}}')), null);
  assert.equal(programOf([]), null);
});

test('a run prints the tool\'s lines first, then the explanation as # comments', () => {
  const s = { success: 'It works. All three servers answer.', stdout: ['HTTP/1.1 200 OK', 'hello'] };
  const states = {
    a: { state: 'ok', why: 'fine' },
    b: { state: 'bad', why: 'The port is wrong.', err: 'curl: (7) Failed to connect to web port 81' },
    c: { state: 'bad', why: 'No server matches.', err: ['line one', 'line two'] },
    d: { state: 'unset', why: 'x' },
  };
  assert.deepEqual(transcript(s, states, { done: true }, ['a'], true), [
    { type: 'out', text: 'HTTP/1.1 200 OK' }, { type: 'out', text: 'hello' }, { type: 'note', text: '# It works.' }, { type: 'note', text: '# All three servers answer.' },
  ]);
  assert.deepEqual(transcript(s, states, { done: false, stoppedAt: 'b' }, ['a', 'b'], false), [
    { type: 'err', text: 'curl: (7) Failed to connect to web port 81' }, { type: 'note', text: '# The port is wrong.' },
  ]);
  // A part or a value missing prints nothing: the page never runs such a send.
  assert.deepEqual(transcript(s, states, { done: false, stoppedAt: 'd' }, ['d'], false), []);
  // The route got through, but a line off the route is broken: its error prints.
  assert.deepEqual(transcript(s, states, { done: true }, ['a', 'c', 'gone'], false), [
    { type: 'err', text: 'line one' }, { type: 'err', text: 'line two' }, { type: 'note', text: '# No server matches.' },
  ]);
  // Two red lines: only the one where the trace stops prints its error, never every red line on the board.
  const stopped = transcript(s, states, { done: false, stoppedAt: 'b' }, ['a', 'b', 'c'], false);
  assert.deepEqual(stopped.filter((l) => l.type === 'err').map((l) => l.text), ['curl: (7) Failed to connect to web port 81']);
  assert.ok(!stopped.some((l) => /No server matches|line one/.test(l.text)));
  // The route got through and two lines off it are broken: the first one prints, alone.
  const offRoute = transcript(s, states, { done: true }, ['a', 'b', 'c'], false);
  assert.deepEqual(offRoute.map((l) => l.type), ['err', 'note']);
  assert.deepEqual(transcript(s, { a: { state: 'ok' } }, { done: true }, ['a'], false), []);
  // With no stdout and no err, only the explanation prints.
  assert.deepEqual(transcript({ success: 'Done.' }, { a: { state: 'bad', why: 'Wrong.' } }, { done: false, stoppedAt: 'a' }, ['a'], false), [{ type: 'note', text: '# Wrong.' }]);
  // Output keeps its blank lines: the gap between HTTP headers and the body is part of what curl prints.
  assert.deepEqual(transcript({ success: 'Done.', stdout: ['HTTP/1.1 200 OK', '', 'body'] }, {}, { done: true }, [], true).map((l) => l.text), ['HTTP/1.1 200 OK', '', 'body', '# Done.']);
});

test('a command line fills in with picked values, given values, and blanks', () => {
  const part = { id: 'term', given: { tool: 'sha256sum' } };
  assert.deepEqual(fillLine('{{tool}} {{file}} -q', part, { 'term.file': 'tool.tar.gz' }), [
    { type: 'value', text: 'sha256sum' }, { type: 'text', text: ' ' }, { type: 'value', text: 'tool.tar.gz' }, { type: 'text', text: ' -q' },
  ]);
  assert.deepEqual(fillLine('x {{y}}', part, {}), [{ type: 'text', text: 'x ' }, { type: 'blank', text: '___' }]);
  assert.deepEqual(fillLine('{{y}}', null, {}), [{ type: 'blank', text: '___' }]);
  // A pack's own command names a blank by its part: {{part.field}}.
  const parts = [{ id: 'proxy', given: { port: '80' } }, { id: 'client' }];
  assert.deepEqual(fillLine('curl {{client.host}}:{{proxy.port}} {{nope.x}}', null, { 'client.host': 'web' }, parts).map((p) => p.text), ['curl ', 'web', ':', '80', ' ', '___']);
});

// A lowercase word after a period, as in a domain name or a tool's output, does not start a sentence.
test('a message splits into sentences that join back into it', () => {
  const text = 'Plan: 1 to add, 0 to change. The plan shows # local_file.motd will be created. status: NOERROR. shop.example.com. 3600 IN A';
  assert.deepEqual(sentences(text), ['Plan: 1 to add, 0 to change.', 'The plan shows # local_file.motd will be created. status: NOERROR. shop.example.com.', '3600 IN A']);
  assert.equal(sentences(text).join(' '), text);
  assert.deepEqual(sentences(''), []);
  assert.deepEqual(sentences(undefined), []);
});

for (const pack of PACKS) {
  for (const scenario of pack.scenarios) {
    test(`${pack.key}/${scenario.key}: the prompt types only what the pack holds, and never a # comment`, () => {
      const { part, lines } = commandOf(scenario);
      assert.ok(lines.length > 0, 'the fixture types a request');
      for (const line of lines) assert.doesNotMatch(line.text, /^#/, line.text);
      const owner = part && scenario.parts.find((p) => p.id === part);
      const words = [scenario.verb || 'Send Request', scenario.output, ...scenario.parts.map((p) => `${p.name} ${p.yaml}`)].join('\n');
      for (const line of lines) {
        // Every blank in a line belongs to the part it came from.
        for (const m of line.text.matchAll(/\{\{(\w+)\}\}/g)) assert.ok(owner && owner.yaml.includes(m[0]), `${m[0]} in ${line.text}`);
        const bare = line.text.replace(/^(\.\/|python3 )/, '');
        assert.ok(words.includes(bare), `${line.text} is not in the pack`);
      }
    });
  }
}

test('a scenario that names its own command types exactly that, with no prompt of its own and no doubled $', () => {
  const { own, lines } = commandOf(scen({ command: ['$ curl http://web/', 'curl -I http://web/'] }));
  assert.equal(own, true);
  for (const l of lines) assert.doesNotMatch(l.text, /^\$ /, l.text);
  // A shell card that mixes $ lines with their output still yields only the commands, when the pack names no command.
  const card = { id: 'k', kind: 'Terminal', name: 'admin-shell', lang: 'Shell', yaml: '$ systemctl status web\nActive: active (running)\nMain PID: 812\n$ systemctl {{look}}' };
  const s = { parts: [card, { id: 'p', kind: 'Server', name: 'web', yaml: 'x: 1' }], links: [{ id: 'l', from: 'k', to: 'p', rules: [] }], route: ['l'] };
  assert.deepEqual(commandOf(s).lines.map((l) => l.text), ['systemctl status web', 'systemctl {{look}}']);
  assert.deepEqual(commandOf({ ...s, command: 'journalctl -u web' }).lines.map((l) => l.text), ['journalctl -u web']);
});
