/**
 * The owner's manual, as data.
 *
 * Long-form prose does not belong in the 928-key UI dictionary: those strings
 * are labels, translated as labels, and a six-language dictionary of
 * paragraphs would be unreadable to maintain. The manual is instead one
 * structured object per language, rendered by the Help page and printed to
 * `docs/manual-*.md` by `npm run manual` so the file and the screen cannot
 * drift apart.
 *
 * English and Bangla only, deliberately. The UI ships in six languages, but a
 * manual is where a half-translated sentence does real damage — an owner
 * following wrong instructions about Baki or stock. These two are the ones
 * written by someone who speaks them.
 */

export interface ManualSection {
  /** Anchor id, also the heading id in the generated Markdown. */
  id: string;
  title: string;
  /** One or two sentences before the steps: what this screen is for. */
  intro: string;
  /** Numbered, in the order an owner actually does them. */
  steps?: string[];
  /** Things that are true but not a step — warnings, limits, shortcuts. */
  notes?: string[];
}

export interface WhereRow {
  /** "I want to…" — phrased as the owner would say it, not as a feature. */
  task: string;
  /** Where it is: sidebar entry, then tab or button, in that order. */
  go: string;
}

export interface Manual {
  title: string;
  subtitle: string;
  /** Shown once at the top: the single most useful sentence in the manual. */
  lead: string;
  sections: ManualSection[];
  where: WhereRow[];
}
