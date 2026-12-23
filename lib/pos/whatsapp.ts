/**
 * Sending the receipt to the customer's phone.
 *
 * Nobody wants a printed slip any more, and the shops this serves do not own a
 * thermal printer worth the paper. They own a phone with WhatsApp on it.
 *
 * This uses a `wa.me` deep link rather than the WhatsApp Business API, for two
 * reasons and only one of them is money:
 *
 *   1. The Business API bills per conversation. This product is free to the
 *      shops that use it, so nothing in it may be metered.
 *   2. The message then comes **from the shop's own number** — the number the
 *      customer just bought from, already in their contacts — instead of from
 *      a platform sender they have never heard of. A shopkeeper would choose
 *      this even if the API were free.
 *
 * The cost is honest: it is one tap, not silent automation. The link opens
 * WhatsApp with the receipt already written; the shopkeeper presses send.
 */

/** Bangladesh. The shops are here; a `+` prefix overrides it (see below). */
const DEFAULT_COUNTRY_CODE = '880';

/**
 * Turns what a cashier typed into what `wa.me` needs: digits only, with a
 * country code, no `+`.
 *
 * `01732120360` → `8801732120360`. A number typed with `+` or `00` is taken as
 * already international and its own country code is kept, so a customer
 * visiting from India or the Gulf still works.
 *
 * Returns null for anything too short to be a phone number, so the caller can
 * simply not offer the button rather than build a link to nowhere.
 */
export function toWhatsappNumber(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const international = trimmed.startsWith('+') || trimmed.startsWith('00');
  let digits = trimmed.replace(/\D/g, '');

  if (trimmed.startsWith('00')) digits = digits.slice(2);

  if (!international) {
    // A local Bangladeshi mobile is 11 digits beginning 01.
    if (digits.startsWith('0')) digits = DEFAULT_COUNTRY_CODE + digits.slice(1);
    else if (!digits.startsWith(DEFAULT_COUNTRY_CODE)) {
      digits = DEFAULT_COUNTRY_CODE + digits;
    }
  }

  // Shortest plausible international number is 8 digits; longest is 15 (E.164).
  if (digits.length < 8 || digits.length > 15) return null;
  return digits;
}

/**
 * How many cart lines still fit in a readable message.
 *
 * Past this, the lines are dropped and a link to the receipt page goes instead.
 * WhatsApp collapses a long message behind "Read more", so a forty-line grocery
 * run arrives as a wall of text the customer has to expand to find the total —
 * which is the one thing they actually wanted to see.
 */
const MAX_LINES_IN_MESSAGE = 8;

export interface InvoiceMessageInput {
  shopName: string;
  /** Empty for a sale still held on the device: no invoice number exists yet. */
  invoiceNo: string;
  soldAt: string;
  lines: Array<{ name: string; qty: string; lineTotal: string }>;
  total: string;
  paid: string;
  due: string;
  /**
   * Whether anything is actually owed. A boolean rather than parsing `due`,
   * because the formatted amount may carry Bangla or Arabic digits — reading a
   * number back out of it would quietly decide that ৳৫০০ is nothing owed.
   */
  hasDue: boolean;
  /**
   * Where the full receipt can be opened. Absent for a sale still held on the
   * device: the shop's books have not seen it, so there is no page to open and
   * a link would 404 in the customer's hand.
   */
  link?: string | null;
  /**
   * The shop's own WhatsApp number, if it set one.
   *
   * Worth a line because the message may well arrive from a staff member's
   * handset — the link sends from whichever account is signed in on the till
   * device, so without this the customer has no way back to the shop itself.
   */
  shopWhatsapp?: string | null;
  labels: {
    title: string;
    invoiceNo: string;
    date: string;
    total: string;
    paid: string;
    due: string;
    /** "12 items" — stands in for the lines when the cart is long. */
    itemCount: string;
    viewReceipt: string;
    shopWhatsapp: string;
  };
}

/**
 * The receipt as a message.
 *
 * A short cart is written out in full: the customer sees everything without
 * tapping anything, which matters on a phone with no data left. A long one
 * sends the totals and a link, because a message nobody reads to the end is
 * worse than a link they can choose to open.
 *
 * The totals are always in the message itself, link or no link. The amount is
 * the part a customer checks at the counter, and it must not be behind a tap,
 * a page load, or a connection they may not have.
 */
export function invoiceMessage(input: InvoiceMessageInput): string {
  const { labels, link } = input;

  const head = [
    `*${input.shopName}*`,
    labels.title,
    input.invoiceNo ? `${labels.invoiceNo}: ${input.invoiceNo}` : null,
    `${labels.date}: ${input.soldAt}`,
  ].filter(Boolean);

  // Long cart and somewhere to send them: one line saying how much was bought.
  // Long cart and no link — a held sale — keeps the lines, because then the
  // message is the only receipt that exists.
  const tooLong = input.lines.length > MAX_LINES_IN_MESSAGE;
  const body =
    tooLong && link
      ? [labels.itemCount]
      : input.lines.map((l) => `• ${l.name} × ${l.qty} = ${l.lineTotal}`);

  const foot = [
    `*${labels.total}: ${input.total}*`,
    `${labels.paid}: ${input.paid}`,
  ];
  // Only mention what is owed when something is. A line reading "Due: 0" on a
  // cash sale invites a question the shopkeeper then has to answer.
  if (input.hasDue) foot.push(`${labels.due}: ${input.due}`);

  const tail: string[] = [];
  if (link) tail.push('', `${labels.viewReceipt}: ${link}`);
  if (input.shopWhatsapp) {
    tail.push('', `${labels.shopWhatsapp}: ${input.shopWhatsapp}`);
  }

  return [...head, '', ...body, '', ...foot, ...tail].join('\n');
}

/** The address of a sale's own receipt page. */
export function receiptUrl(origin: string, saleId: string): string {
  return `${origin.replace(/\/$/, '')}/i/${saleId}`;
}

export function whatsappUrl(number: string, message: string): string {
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}
