// The container command's flags: the defaults come from the site's config and
// version, and a wrong flag is refused before anything is built.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { containerOptions } from '../src/container.mjs';

const config = { shortName: 'myfm' };
const quiet = (fn) => {
  const keep = console.error;
  console.error = () => {};
  try { return fn(); } finally { console.error = keep; }
};

test('the image is named for the site and tagged with its version', () => {
  assert.deepEqual(containerOptions([], config, '1.2.3'), { image: 'myfm', tag: '1.2.3', engine: 'docker', build: true });
});

test('flags replace the defaults', () => {
  const options = containerOptions(['--image', 'registry.example.test/team/site', '--tag', '2.0.0', '--engine', 'podman', '--no-build'], config, '1.2.3');
  assert.deepEqual(options, { image: 'registry.example.test/team/site', tag: '2.0.0', engine: 'podman', build: false });
});

test('an unknown flag is refused', () => {
  assert.equal(quiet(() => containerOptions(['--push'], config, '1.0.0')), null);
});

test('a flag with no value is refused', () => {
  assert.equal(quiet(() => containerOptions(['--tag'], config, '1.0.0')), null);
  assert.equal(quiet(() => containerOptions(['--tag', '--no-build'], config, '1.0.0')), null);
});

test('an engine other than docker or podman is refused', () => {
  assert.equal(quiet(() => containerOptions(['--engine', 'sh'], config, '1.0.0')), null);
});

test('a name or tag that is not valid is refused', () => {
  assert.equal(quiet(() => containerOptions(['--image', 'Bad Name'], config, '1.0.0')), null);
  assert.equal(quiet(() => containerOptions(['--tag', 'a b'], config, '1.0.0')), null);
});
