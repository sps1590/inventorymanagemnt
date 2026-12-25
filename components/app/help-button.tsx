'use client';

import * as React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { BookOpen, HelpCircle, Search } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { manualEn } from '@/lib/help/en';
import { manualBn } from '@/lib/help/bn';
import { sectionForRoute } from '@/lib/help/routes';
import { helpShot } from '@/lib/help/screenshots';
import type { ManualSection } from '@/lib/help/types';

/**
 * Help for the screen you are on, without leaving it.
 *
 * A dialog rather than a link to `/help`, and that is the whole design. The
 * person most likely to press this is halfway through something — a cart part
 * built, a form part filled — and navigating away would throw that work out
 * to answer a question about it. The full manual is one more tap, for when
 * they do want to read it.
 *
 * It opens on the section matching the current route, because somebody
 * pressing Help on the Baki screen is asking about Baki. Everything else is
 * listed underneath, searchable, for when the answer is somewhere else.
 */
export function HelpButton() {
  const { t, locale } = useI18n();
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const [openId, setOpenId] = React.useState<string | null>(null);

  // Bangla for Bangla, English for the rest — the same rule the Help page
  // uses, and for the same reason: a half-translated instruction about money
  // does more damage than an English one.
  const manual = locale === 'bn' ? manualBn : manualEn;

  const hereId = sectionForRoute(pathname);
  const here = manual.sections.find((s) => s.id === hereId) ?? null;

  // Opening the dialog should always land on *this* screen's help, even if
  // the reader wandered off somewhere else last time.
  React.useEffect(() => {
    if (open) {
      setOpenId(hereId);
      setQuery('');
    }
  }, [open, hereId]);

  const needle = query.trim().toLowerCase();
  const matches = needle
    ? manual.sections.filter((s) =>
        [s.title, s.intro, ...(s.steps ?? []), ...(s.notes ?? [])]
          .join(' ')
          .toLowerCase()
          .includes(needle),
      )
    : manual.sections.filter((s) => s.id !== hereId);

  return (
    <>
      <Button
        variant="outline"
        size="icon-sm"
        onClick={() => setOpen(true)}
        title={t.help.helpOnThisPage}
        aria-label={t.help.helpOnThisPage}
      >
        <HelpCircle className="size-4" />
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{here ? here.title : manual.title}</DialogTitle>
            <DialogDescription>
              {here ? t.help.helpOnThisPage : manual.subtitle}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* This screen's help, opened and read for them. */}
            {here && !needle ? <SectionBody section={here} locale={locale} /> : null}

            <div className="space-y-2">
              <label className="relative block">
                <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t.help.searchPlaceholder}
                  className="ps-9"
                />
              </label>

              {needle && matches.length === 0 ? (
                <p className="px-1 py-6 text-center text-sm text-muted-foreground">
                  {t.help.noMatch}
                </p>
              ) : null}

              {!needle ? (
                <p className="px-1 pt-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {t.help.everythingElse}
                </p>
              ) : null}

              {/*
                Everything the manual covers, each one a disclosure. A shop
                with a question the current screen cannot answer should not
                have to guess which page to walk to first.
              */}
              <div className="divide-y divide-border rounded-xl border border-border">
                {matches.map((section) => (
                  <details
                    key={section.id}
                    open={openId === section.id}
                    onToggle={(e) =>
                      setOpenId(e.currentTarget.open ? section.id : null)
                    }
                    className="group"
                  >
                    <summary className="cursor-pointer list-none px-3 py-2.5 text-sm font-medium hover:bg-muted/60 group-open:bg-muted/40">
                      {section.title}
                    </summary>
                    <div className="px-3 pb-3">
                      <SectionBody section={section} locale={locale} />
                    </div>
                  </details>
                ))}
              </div>
            </div>

            <Button asChild variant="outline" className="w-full">
              <Link href="/help" onClick={() => setOpen(false)}>
                <BookOpen className="size-4" />
                {t.help.openFullManual}
              </Link>
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Turns the manual's `**bold**` into real emphasis. */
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

function SectionBody({ section, locale }: { section: ManualSection; locale: string }) {
  const shot = helpShot(section.id, locale);

  return (
    <div className="space-y-3 pt-2">
      <p className="text-sm text-muted-foreground">{section.intro}</p>

      {/*
        The picture before the steps. Somebody lost on a screen recognises it
        faster than they read about it, and matching the picture to what is in
        front of them is how they know they are in the right place.
      */}
      {shot ? (
        <Image
          src={shot}
          alt={section.title}
          width={1280}
          height={800}
          className="w-full rounded-lg border border-border bg-muted"
          sizes="(max-width: 640px) 100vw, 640px"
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
    </div>
  );
}
