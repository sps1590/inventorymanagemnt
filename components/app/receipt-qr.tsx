'use client';

import { QRCodeSVG } from 'qrcode.react';
import { useI18n } from '@/lib/i18n/provider';

/**
 * The receipt, handed over without anyone pressing anything.
 *
 * WhatsApp will not let a link send itself — that is deliberate on their part,
 * and no free route around it exists that does not risk the shop's own number
 * being banned. So the cashier's tap is removed from the other end instead:
 * the customer points their camera at this and walks away with the receipt.
 *
 * It is generated in the page, from a bundled library, not fetched from a QR
 * service. Two reasons, both of which rule a service out: the till has to work
 * with no line at all, and a receipt URL identifies a real purchase — it is
 * not something to hand to a third party on every sale.
 *
 * Rendered as SVG so it stays sharp on a printed receipt and on a phone held
 * up to a shop screen, which is often neither clean nor bright.
 */
export function ReceiptQr({
  url,
  size = 148,
  showCaption = true,
}: {
  url: string;
  size?: number;
  showCaption?: boolean;
}) {
  const { t } = useI18n();

  return (
    <div className="flex flex-col items-center gap-1.5">
      {/*
        White quiet zone around the code, always — a scanner needs the margin,
        and in dark mode the surrounding card is nearly black, which otherwise
        swallows the edge of the pattern and makes it unreadable.
      */}
      <div className="rounded-md bg-white p-2">
        <QRCodeSVG
          value={url}
          size={size}
          level="M"
          marginSize={0}
          bgColor="#ffffff"
          fgColor="#000000"
        />
      </div>

      {showCaption ? (
        <p className="max-w-[16rem] text-center text-xs text-muted-foreground">
          {t.pos.qrCaption}
        </p>
      ) : null}
    </div>
  );
}
