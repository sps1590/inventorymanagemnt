/**
 * A picture of the screen each section is about.
 *
 * Held apart from the manual text, like the routes, because an image path is
 * not a sentence to translate. But the *picture* is: a Bangla-speaking
 * shopkeeper looking at an English screenshot has to translate the buttons in
 * their head before the picture helps at all, which defeats the point of
 * showing one. So each screen is captured twice, and the Bangla manual gets
 * the Bangla app.
 *
 * The other four languages fall back to English, the same compromise the
 * manual text makes and for the same reason: these two are the ones written
 * and checked by someone who speaks them.
 *
 * A missing entry is not an error — that section simply renders without a
 * picture. Files live in `public/help/` and `public/help/bn/`.
 */
const SECTIONS = [
  'account',
  'baki',
  'customers',
  'dashboard',
  'employees',
  'expenses',
  'first-sale',
  'inventory',
  'reports',
  'settings',
  'stock-in',
  'vendors',
] as const;

export const HELP_SHOTS: Record<string, string> = Object.fromEntries(
  SECTIONS.map((id) => [id, `/help/${id}.jpg`]),
);

export const HELP_SHOTS_BN: Record<string, string> = Object.fromEntries(
  SECTIONS.map((id) => [id, `/help/bn/${id}.jpg`]),
);

/** The screenshot for a section in the reader's language, if there is one. */
export function helpShot(sectionId: string, locale: string): string | null {
  const table = locale === 'bn' ? HELP_SHOTS_BN : HELP_SHOTS;
  return table[sectionId] ?? null;
}
