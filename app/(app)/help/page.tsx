import { requireTenant } from '@/lib/auth/session';
import { getTranslations } from '@/lib/i18n';
import { Card, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { PageHeader } from '@/components/app/common';
import Image from 'next/image';
import { helpShot } from '@/lib/help/screenshots';
import { manualEn } from '@/lib/help/en';
import { manualBn } from '@/lib/help/bn';

export const metadata = { title: 'Help' };

/**
 * Section numbers in the reader's own digits — the same rule the generated
 * Markdown manual follows, so the screen and the file agree.
 */
function num(value: number, locale: string): string {
  const plain = String(value);
  if (locale !== 'bn') return plain;
  const bn = '০১২৩৪৫৬৭৮৯';
  return plain.replace(/\d/g, (d) => bn[Number(d)]);
}
export const dynamic = 'force-dynamic';

/**
 * Turns the `**bold**` in the manual into real emphasis.
 *
 * The manual names buttons and menu entries constantly — "press **F9**",
 * "**Settings → Shop setup**" — and a wall of unemphasised prose is exactly
 * what an owner looking for one answer will not read. Only `**` is supported,
 * on purpose: the manual is written by us, so there is nothing to sanitise,
 * and a real Markdown renderer for one feature is not worth the weight.
 */
function emphasise(text: string) {
  return text.split(/\*\*(.+?)\*\*/g).map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold text-foreground">
        {part}
      </strong>
    ) : (
      <span key={i}>{part}</span>
    ),
  );
}

export default async function HelpPage() {
  await requireTenant('/help');
  const { t, locale } = await getTranslations();

  // Bangla for Bangla, English for everyone else. The other four languages get
  // English rather than a machine translation of instructions about money.
  const manual = locale === 'bn' ? manualBn : manualEn;

  return (
    <div className="space-y-4">
      <PageHeader title={manual.title} description={manual.subtitle} />

      <Card className="print-area">
        <CardContent className="space-y-8 p-5 sm:p-6">
          <p className="rounded-xl border border-ok-border bg-ok-soft px-4 py-3 text-sm text-ok-fg">
            {manual.lead}
          </p>

          {/*
            The "where do I find this?" table first, not last.
            Someone opening Help is usually looking for one thing, not
            reading a manual front to back. On a phone it becomes a stack
            of cards like every other table in the app.
          */}
          <section className="space-y-3">
            <h2 className="text-lg font-semibold tracking-tight">{t.help.whereToFind}</h2>
            <Table stacked>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.help.iWantTo}</TableHead>
                  <TableHead>{t.help.goThere}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {manual.where.map((row) => (
                  <TableRow key={row.task}>
                    <TableCell className="font-medium">{row.task}</TableCell>
                    <TableCell data-label={t.help.goThere} className="text-muted-foreground">
                      {row.go}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </section>

          {manual.sections.map((section, index) => (
            <section key={section.id} id={section.id} className="space-y-3">
              <h2 className="text-lg font-semibold tracking-tight">
                {num(index + 1, locale)}. {section.title}
              </h2>
              <p className="text-sm text-muted-foreground">{section.intro}</p>

              {/*
                A picture of the screen being described. Someone lost in the
                app recognises it faster than they read about it — matching
                the picture to what is in front of them is how they know they
                are in the right place. Never printed: a manual on paper does
                not need twelve screenshots, and the print stylesheet is what
                an owner actually hands to a new helper.
              */}
              {helpShot(section.id, locale) ? (
                <Image
                  src={helpShot(section.id, locale)!}
                  alt={section.title}
                  width={1067}
                  height={717}
                  className="w-full rounded-lg border border-border bg-muted no-print"
                  sizes="(max-width: 768px) 100vw, 720px"
                />
              ) : null}

              {section.steps ? (
                <ol className="space-y-2 text-sm">
                  {section.steps.map((step, i) => (
                    <li key={i} className="flex gap-3">
                      <span
                        className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary"
                        aria-hidden
                      >
                        {i + 1}
                      </span>
                      <span className="leading-relaxed">{emphasise(step)}</span>
                    </li>
                  ))}
                </ol>
              ) : null}

              {section.notes ? (
                <ul className="space-y-1.5 rounded-xl border border-border bg-muted/40 p-3 text-sm text-muted-foreground">
                  {section.notes.map((note, i) => (
                    <li key={i} className="flex gap-2 leading-relaxed">
                      <span aria-hidden>•</span>
                      <span>{emphasise(note)}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
