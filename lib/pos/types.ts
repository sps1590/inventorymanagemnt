import type {
  BusinessType,
  Customer,
  VMenuAvailability,
  VProductStock,
} from '@/lib/types/database';

/**
 * Everything the till needs to sell, in one shape.
 *
 * This is a contract rather than a convenience. The POS is normally rendered on
 * the server, which hands it these props; with no connection the same component
 * is rendered from a copy kept on the device. Both paths pass this exact
 * object, so the offline till cannot quietly become a different, poorer till —
 * if a new setting starts affecting a sale, it has to be added here, and the
 * cached copy gets it too.
 */
export interface PosSettings {
  fefoStrict: boolean;
  blockExpired: boolean;
  showLocation: boolean;
  bakiEnabled: boolean;
  receiptWidth: string;
  receiptFooterEn: string;
  receiptFooterBn: string;
  /**
   * The shop's own WhatsApp number, as the shop gave it.
   *
   * It does not choose who the message is sent from — a `wa.me` link always
   * sends from the account signed in on the device, and nothing free can
   * change that. It is here so the till can show which account *should* be
   * signed in, and so the message can carry the shop's number for a customer
   * who wants to reply to the shop rather than to whoever was on the till.
   */
  whatsappNumber: string;
}

export interface PosShop {
  name: string;
  phone: string | null;
  address: string | null;
}

export interface PosData {
  businessType: BusinessType;
  products: VProductStock[];
  menu: VMenuAvailability[];
  customers: Customer[];
  settings: PosSettings;
  shop: PosShop;
}
