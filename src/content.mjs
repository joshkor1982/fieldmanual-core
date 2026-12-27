// The content collections every field manual uses. A site's
// src/content.config.ts re-exports these in one line:
//
//   export { collections } from 'fieldmanual-core/content';
//
// A site whose manuals carry front matter of their own adds those fields with
// `fieldManualCollections`, so the build checks them too:
//
//   import { z } from 'astro/zod';
//   import { fieldManualCollections } from 'fieldmanual-core/content';
//   export const collections = fieldManualCollections({ extend: z.object({ reviewed: z.string().optional() }) });
import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { docsLoader, i18nLoader } from '@astrojs/starlight/loaders';
import { docsSchema, i18nSchema } from '@astrojs/starlight/schema';

// The fields the core reads from a manual's front matter.
const coreFields = z.object({
  // The shelf a manual sits on (`shelves` in fieldmanual.config.mjs). A
  // book names it on its index page only.
  category: z.string().optional(),
  // The part of a book a chapter belongs to, from the book's parts.
  part: z.string().optional(),
  // What the cover prints, when it differs from the title and description.
  cover_title: z.string().optional(),
  cover_subtitle: z.string().optional(),
  cover_dek: z.string().optional(),
  maturity: z.enum(['outline', 'in-progress']).optional(),
});

export function fieldManualCollections({ extend } = {}) {
  const fields = extend ? coreFields.extend(extend.shape) : coreFields;
  return {
    // Interface labels, from the site's src/content/i18n/.
    i18n: defineCollection({ loader: i18nLoader(), schema: i18nSchema() }),
    docs: defineCollection({ loader: docsLoader(), schema: docsSchema({ extend: fields }) }),
  };
}

export const collections = fieldManualCollections();
