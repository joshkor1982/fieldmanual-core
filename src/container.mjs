// The `fieldmanual container` command: build the site in the current folder,
// then build its files into a container image. The Dockerfile and the web
// server's config live in the core's container/ folder; the site's dist/ is
// handed to the build as a named context, so the site carries no Dockerfile.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const USAGE = 'Usage: fieldmanual container [--image name] [--tag version] [--engine docker|podman] [--no-build]';

// Read the flags. Returns null and prints the problem when one is wrong.
export function containerOptions(args, config, version) {
  const options = { image: config.shortName, tag: version, engine: 'docker', build: true };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--no-build') { options.build = false; continue; }
    const key = { '--image': 'image', '--tag': 'tag', '--engine': 'engine' }[arg];
    const value = args[i + 1];
    if (!key || value === undefined || value.startsWith('--')) {
      console.error(`fieldmanual: container does not take "${arg}"${key ? ' without a value' : ''}.\n${USAGE}`);
      return null;
    }
    options[key] = value;
    i++;
  }
  if (!['docker', 'podman'].includes(options.engine)) {
    console.error(`fieldmanual: --engine must be docker or podman, not "${options.engine}".`);
    return null;
  }
  if (!/^[a-z0-9][a-z0-9._\/:-]*$/.test(options.image) || !/^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(options.tag)) {
    console.error(`fieldmanual: "${options.image}:${options.tag}" is not a valid image name and tag.`);
    return null;
  }
  return options;
}

function run(command, args) {
  const result = spawnSync(command, args, { cwd: process.cwd(), stdio: 'inherit' });
  if (result.error) {
    console.error(`fieldmanual: could not run ${command}: ${result.error.message}`);
    return 2;
  }
  return result.status ?? 1;
}

export function buildContainer(args, config, core) {
  const site = process.cwd();
  const pkg = join(site, 'package.json');
  const version = existsSync(pkg) ? (JSON.parse(readFileSync(pkg, 'utf8')).version ?? '0.1.0') : '0.1.0';
  const options = containerOptions(args, config, version);
  if (!options) return 2;
  if (options.build) {
    const built = run('npm', ['run', 'build']);
    if (built !== 0) return built;
  }
  if (!existsSync(join(site, 'dist', 'index.html'))) {
    console.error('fieldmanual: dist/index.html is missing. Build the site first, or run without --no-build.');
    return 2;
  }
  const name = `${options.image}:${options.tag}`;
  const status = run(options.engine, [
    'build', '--build-context', `site=${join(site, 'dist')}`, '-t', name, join(core, 'container'),
  ]);
  if (status === 0) console.log(`\nBuilt ${name}. Try it: ${options.engine} run --rm -p 8080:8080 ${name}`);
  return status;
}
