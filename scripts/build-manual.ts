/**
 * Writes docs/manual-en.md and docs/manual-bn.md from the same objects the
 * Help page renders.
 *
 * A manual kept in two places is a manual that disagrees with itself within a
 * month, and the version an owner prints is the one that will be wrong. So the
 * files are generated, never edited: `npm run manual`.
 */

import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { manualEn } from '../lib/help/en';
import { manualBn } from '../lib/help/bn';
import type { Manual } from '../lib/help/types';

const HEADINGS = {
  en: { where: 'Where do I find this?', task: 'I want to…', go: 'Go here' },
  bn: { where: 'এটি কোথায় পাব?', task: 'আমি চাই…', go: 'এখানে যান' },
} as const;

/**
 * Section numbers in the reader's own digits.
 *
 * The Bangla manual used ১ ২ ৩ before the numbers were moved out of the
 * section titles, and a Bangla manual counting in 1 2 3 reads like a draft.
 */
function num(value: number, lang: 'en' | 'bn'): string {
  const plain = String(value);
  if (lang !== 'bn') return plain;
  const bn = '০১২৩৪৫৬৭৮৯';
  return plain.replace(/\d/g, (d) => bn[Number(d)]);
}

/** `|` would end a Markdown table cell early. Nothing else needs escaping. */
function cell(text: string): string {
  return text.replace(/\|/g, '\\|');
}

function render(manual: Manual, lang: 'en' | 'bn'): string {
  const h = HEADINGS[lang];
  const out: string[] = [];

  out.push(`# ${manual.title}`, '');
  out.push(`*${manual.subtitle}*`, '');
  out.push(`> ${manual.lead}`, '');

  out.push(`## ${h.where}`, '');
  out.push(`| ${h.task} | ${h.go} |`, '| --- | --- |');
  for (const row of manual.where) {
    out.push(`| ${cell(row.task)} | ${cell(row.go)} |`);
  }
  out.push('');

  // Numbered here, not in the data. A section inserted in the middle used to
  // mean renumbering fourteen titles in two languages by hand, which is how
  // numbering drifts.
  manual.sections.forEach((section, index) => {
    out.push(`## ${num(index + 1, lang)}. ${section.title}`, '');
    out.push(section.intro, '');

    if (section.steps) {
      section.steps.forEach((step, i) => out.push(`${i + 1}. ${step}`));
      out.push('');
    }

    if (section.notes) {
      for (const note of section.notes) out.push(`> - ${note}`);
      out.push('');
    }
  });

  out.push('---', '');
  out.push(
    lang === 'en'
      ? '*Generated from `lib/help/en.ts` by `npm run manual`. Edit that file, not this one.*'
      : '*`lib/help/bn.ts` থেকে `npm run manual` দিয়ে তৈরি। এই ফাইল নয়, ওই ফাইলটি সম্পাদনা করুন।*',
  );

  return out.join('\n') + '\n';
}

const docs = join(process.cwd(), 'docs');
mkdirSync(docs, { recursive: true });

for (const [lang, manual] of [
  ['en', manualEn],
  ['bn', manualBn],
] as const) {
  const path = join(docs, `manual-${lang}.md`);
  const body = render(manual, lang);
  writeFileSync(path, body, 'utf8');
  console.log(
    `${path}  ${manual.sections.length} sections, ${manual.where.length} lookup rows, ${body.length} chars`,
  );
}
