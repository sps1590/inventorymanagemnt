import { en, type Dictionary } from './en';
import { bn } from './bn';
import { hi } from './hi';
import { ur } from './ur';
import { ar } from './ar';
import { ne } from './ne';

/**
 * Every shipped language, keyed by BCP-47 code.
 *
 * `en` defines the key shape; the rest are typed as `Dictionary`, so adding a
 * key to English without translating it is a compile error in five files
 * rather than a silent English string in front of a shopkeeper.
 *
 * Script and direction metadata lives in `lib/i18n/locales.ts`, not here —
 * this module is strings only.
 */
export const dictionaries = { en, bn, hi, ur, ar, ne };

export { en, bn, hi, ur, ar, ne };
export type { Dictionary };
