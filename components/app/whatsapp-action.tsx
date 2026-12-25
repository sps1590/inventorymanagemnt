'use client';

import * as React from 'react';
import { Copy, Send } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { useToast } from '@/components/ui/toast';
import { Button } from '@/components/ui/button';
import { whatsappUrl } from '@/lib/pos/whatsapp';

/**
 * The one way the app hands a message to WhatsApp.
 *
 * It used to be `window.open(url, '_blank', 'noopener,noreferrer')` behind an
 * onClick. That fails silently and often: a pop-up blocker, a browser inside
 * another app, a desktop with no WhatsApp handler — every one of them makes
 * `window.open` return null, and the app threw that null away. The shopkeeper
 * pressed send, nothing happened, and nothing explained why. The receipt did
 * not go, and they had no way to know.
 *
 * A real anchor fixes the common half of that. A link the person clicks is an
 * ordinary navigation, not a scripted pop-up, so blockers leave it alone and
 * embedded browsers handle it the way they handle every other outbound link.
 *
 * `Copy the message` covers the rest. If the device will not open WhatsApp at
 * all, the receipt is still one paste away, and the shopkeeper is not stuck
 * holding a button that does nothing.
 */
export function WhatsappAction({
  number,
  message,
  label,
  variant = 'default',
  size,
  className,
}: {
  number: string;
  message: string;
  label?: string;
  variant?: 'default' | 'outline';
  size?: 'sm' | 'lg';
  className?: string;
}) {
  const { t } = useI18n();
  const toast = useToast();
  const [copied, setCopied] = React.useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      toast.success(t.pos.messageCopied, t.pos.messageCopiedHelp);
      window.setTimeout(() => setCopied(false), 4000);
    } catch {
      // Clipboard refused — over plain http, or the browser said no. Showing
      // the text is the last thing that always works.
      toast.error(t.pos.copyFailed);
    }
  }

  return (
    <div className={className}>
      <div className="flex flex-wrap gap-2">
        {/*
          No usable number means no link worth showing — `wa.me/?text=…`
          opens WhatsApp with nowhere to send it. Copy still works, so the
          message is not lost.
        */}
        {number ? (
        <Button asChild variant={variant} size={size}>
          {/*
            An anchor, not a button with an onClick. This is the whole point:
            the browser treats it as the person following a link.
          */}
          <a href={whatsappUrl(number, message)} target="_blank" rel="noopener noreferrer">
            <Send className="size-4" />
            {label ?? t.pos.sendWhatsapp}
          </a>
        </Button>
        ) : null}

        <Button variant="outline" size={size} onClick={copy} type="button">
          <Copy className="size-4" />
          {copied ? t.pos.messageCopied : t.pos.copyMessage}
        </Button>
      </div>

      {number ? (
        <p className="mt-1.5 text-xs text-muted-foreground">{t.pos.whatsappOpensHelp}</p>
      ) : null}
    </div>
  );
}
