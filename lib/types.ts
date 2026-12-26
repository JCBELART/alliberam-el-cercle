export type WineType = 'BLANC' | 'NEGRE';

export type OrderStatus =
  | 'pending_payment'
  | 'pending_bizum'
  | 'pending_whatsapp'
  | 'paid'
  | 'confirmed'
  | 'shipped'
  | 'cancelled'
  | 'refunded';

export type PaymentMethod = 'stripe' | 'bizum' | 'whatsapp';

export interface CustomerData {
  name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  postalCode: string;
  country: string;
}

export interface InvoiceData {
  name: string;
  taxId: string;
  address: string;
  city: string;
  postalCode: string;
}

export interface OrderItem {
  labelId: string;
  labelName: string;
  wineType: WineType;
  serial: number;
  batch: number;
  token: string;
}

export interface Order {
  id: string;
  createdAt: string;
  updatedAt: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  customer: CustomerData;
  invoice: InvoiceData | null;
  quantities: Record<string, number>;
  wineTypes: Record<string, WineType>;
  items: OrderItem[];
  subtotal: number;
  shipping: number;
  total: number;
  currency: 'EUR';
  personalizedName: string | null;
  acceptsTerms: boolean;
  marketingConsent: boolean;
  stripeSessionId?: string;
  stripePaymentIntentId?: string;
  /** Transportista elegido por el cliente en la web general (Packlink). */
  shippingChoice?: {
    optionId: string;
    carrier: string;
    name: string;
    kind: 'home' | 'pickup';
    priceCents: number;
    transitHours: number | null;
    verified: boolean;
  };
  /** Referencia del borrador de envío creado en Packlink tras el pago. */
  packlinkShipmentReference?: string;
  /** URL de la etiqueta de Packlink, si estaba disponible al crear el borrador. */
  packlinkLabelUrl?: string;
  packlinkShipmentCreatedAt?: string;
  /** Último error al crear el envío (no cambia el estado del pedido). */
  packlinkShipmentError?: string;
  /** Número fiscal correlatiu (sèrie A) assignat en emetre la factura. */
  invoiceNumber?: string;
  invoiceIssuedAt?: string;
  /** Número de la factura rectificativa (sèrie R) d'un reembossament. */
  creditNoteNumber?: string;
  creditNoteIssuedAt?: string;
  /** Historial de rectificatives (un reembossament parcial pot generar-ne més d'una). */
  creditNotes?: Array<{
    number: string;
    amount: number;
    issuedAt: string;
    reference: string;
  }>;
  /** Import reembossat en cèntims (pot ser parcial). */
  refundedAmount?: number;
  /** Últim error de pagament informat per Stripe (no canvia l'estat). */
  lastPaymentError?: string;
  paidAt?: string;
  confirmedAt?: string;
  shippedAt?: string;
  cancelledAt?: string;
  refundedAt?: string;
  /** Últim correu enviat al client (factura o certificat). */
  emailSentAt?: string;
  /** Factura enviada en registrar la comanda (canal WhatsApp). */
  invoiceEmailSentAt?: string;
  /** Certificat enviat en confirmar la comanda. */
  certificateEmailSentAt?: string;
  emailError?: string;
  adminNotes?: string;
  /** Marca de supressió de dades personals (RGPD). */
  dataErasure?: {
    requestedAt?: string;
    executedAt: string;
    actor: string;
  };
}

export interface OrderSummary {
  id: string;
  createdAt: string;
  updatedAt: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  customerName: string;
  customerEmail: string;
  total: number;
  bottleCount: number;
  batch: number | null;
  serialFrom: number | null;
  serialTo: number | null;
  emailSentAt?: string;
}

export interface CampaignState {
  campaignId: string;
  batch: number;
  batchSize: number;
  soldInBatch: number;
  totalSold: number;
  /**
   * Números de sèrie ja emesos en aquesta tirada. Normalment coincideix amb
   * soldInBatch, però es descompta quan es reposa una ampolla anul·lada perquè
   * cap número de certificat es pugui emetre dues vegades.
   */
  serialsIssued?: number;
  salesOpen: boolean;
  updatedAt: string;
}

export interface TokenRecord {
  token: string;
  orderId: string;
  labelId: string;
  labelName: string;
  wineType: WineType;
  serial: number;
  batch: number;
  ownerName: string;
  createdAt: string;
}

export interface Lead {
  id: string;
  createdAt: string;
  name: string;
  email: string;
  phone?: string;
  source: string;
  consent: boolean;
}

export interface StockInfo {
  available: number;
  total: number;
  batch: number;
  sold: number;
  totalSold: number;
  salesOpen: boolean;
}
