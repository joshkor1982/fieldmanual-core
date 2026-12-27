// The shelves as the pages see them: the site's config, read through the
// virtual module the integration provides, applied to the site's manuals.
import config from 'virtual:fieldmanual/config';
import { readLibrary } from './shelves.mjs';

export const { MANUALS, CATEGORIES, sidebarEntry, chaptersOf } = readLibrary(config.root, config.shelves, config.sidebar);
