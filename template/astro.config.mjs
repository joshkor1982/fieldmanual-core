// @ts-check
// The whole site build: the core turns this site's config into Starlight and
// the library pages. Change the site in fieldmanual.config.mjs, not here.
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import { fieldManual } from 'fieldmanual-core';
import config from './fieldmanual.config.mjs';

export default defineConfig({
  site: config.site,
  integrations: fieldManual(config, { starlight }),
});
