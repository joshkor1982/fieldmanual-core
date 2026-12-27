// The core's entry point. A site's astro.config.mjs imports fieldManual from
// here and passes it the site's config and the Starlight integration.
export { fieldManual } from './src/integration.mjs';
export { resolveConfig } from './src/config.mjs';
