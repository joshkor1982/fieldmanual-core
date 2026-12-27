#!/usr/bin/env node
// The fieldmanual command. Every command except `new` works on the site in the
// current folder: it loads that site's fieldmanual.config.mjs, checks it, and
// runs the matching tool from the core with the config passed along.
//
//   fieldmanual new [folder]          make a new site from the starter
//   fieldmanual check-links           check links and anchors between manuals
//   fieldmanual check-onepagers [..]  check one-pagers against their budgets
//   fieldmanual check-builders        check the builder packs in src/data/builders/
//   fieldmanual covers [slug ..]      render manual covers into public/covers/
//   fieldmanual import-book <dir> ..  import an AsciiDoc house book
//   fieldmanual print-onepagers [..]  print one-pagers to PDF from a running site
//   fieldmanual container [..]        build the site into a container image
//   fieldmanual deploy <target> [..]  write the files that run the container
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolveConfig } from '../src/config.mjs';
import { newSite } from '../src/starter.mjs';
import { buildContainer } from '../src/container.mjs';
import { writeDeploy } from '../src/deploy.mjs';
import { checkSiteBuilders } from '../src/lib/builder_check.mjs';

const CORE = join(dirname(fileURLToPath(import.meta.url)), '..');

const TOOLS = {
  'check-links': 'check_links.py',
  'check-onepagers': 'check_onepagers.py',
  covers: 'build_covers.py',
  'import-book': 'import_book.py',
  'print-onepagers': 'print_onepagers.py',
};

const HELP = `Usage: fieldmanual <command> [arguments]

Commands that work on the site in the current folder:
  check-links                 check every link and anchor between manuals
  check-onepagers [name ...]  check one-pagers against their word budgets
  check-builders              check every builder pack: each scenario's solution
                              solves it, its rules can fail, its links resolve
  covers [slug ...]           render the light and dark cover of each manual
  import-book <dir> --shelf <key> [--order N]
                              import an AsciiDoc house book as a book of pages
  print-onepagers [--save]    print each one-pager to PDF from the running site
  container [--image name] [--tag 0.1.0] [--engine docker|podman] [--no-build]
                              build the site, then build it into a container
                              image that serves it on port 8080 as a user that
                              is not root
  deploy <static|helm|uds|podman> [--tag 0.1.0] [--out folder]
                              write the files that put the site somewhere, from
                              the config's deploy section:
                                static  no container: any web server, or
                                        GitHub Pages
                                helm    plain Kubernetes
                                uds     a UDS cluster, as a Zarf package
                                podman  one host, as a systemd service

Command that makes a site:
  new [folder] [--name "My Field Manual"] [--short-name myfm]
      [--description "..."] [--ink #1b2a41] [--accent #c0392b]
      [--highlight #4fc3f7] [--shelves "guides:Guides,labs:Labs"]
      [--port 4321] [--core <npm dependency spec>] [--yes]
`;

async function loadSiteConfig() {
  const file = join(process.cwd(), 'fieldmanual.config.mjs');
  if (!existsSync(file)) {
    console.error(`fieldmanual: no fieldmanual.config.mjs in ${process.cwd()}. Run this command from the site folder.`);
    process.exit(2);
  }
  const mod = await import(pathToFileURL(file).href);
  try {
    return resolveConfig(mod.default);
  } catch (error) {
    console.error(error.message);
    process.exit(2);
  }
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  if (!command || command === 'help' || command === '--help' || command === '-h') {
    process.stdout.write(HELP);
    return 0;
  }
  if (command === 'new') return newSite(args, CORE);
  if (command === 'deploy') return writeDeploy(args, await loadSiteConfig(), CORE);
  if (command === 'container') return buildContainer(args, await loadSiteConfig(), CORE);
  if (command === 'check-builders') {
    await loadSiteConfig();
    const { files, problems } = await checkSiteBuilders(process.cwd());
    for (const p of problems) console.error(p);
    console.log(problems.length ? `${problems.length} problems in ${files.length} builder packs` : `${files.length} of ${files.length} builder packs pass`);
    return problems.length ? 1 : 0;
  }
  const tool = TOOLS[command];
  if (!tool) {
    console.error(`fieldmanual: no command named "${command}".\n`);
    process.stderr.write(HELP);
    return 2;
  }
  const config = await loadSiteConfig();
  const result = spawnSync('python3', [join(CORE, 'tools', tool), ...args], {
    cwd: process.cwd(),
    stdio: 'inherit',
    env: { ...process.env, FIELDMANUAL_CONFIG: JSON.stringify(config) },
  });
  if (result.error) {
    console.error(`fieldmanual: could not run python3: ${result.error.message}`);
    return 2;
  }
  return result.status ?? 1;
}

process.exitCode = await main();
