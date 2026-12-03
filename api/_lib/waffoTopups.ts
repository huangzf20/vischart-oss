import { randomUUID } from 'node:crypto';
import { TaxCategory, verifyWebhook, WaffoPancake, type WebhookEventData } from '@waffo/pancake-ts';
import {
  CREDIT_PACKS,
  isTopupId,
  TOPUP_RETURN_PARAM,
  type CreditPack,
  type TopupMode,
} from '../../src/lib/creditPricing';
import { getEnv, getPublicSupabaseUrl } from './localEnv';
import { getSupabaseAdmin } from './supabaseAdmin';

const EXTERNAL_ID_PREFIX = 'vischart-credit-';
const PRODUCT_ENV: Record<CreditPack['id'], string> = {
  starter: 'WAFFO_PRODUCT_STARTER',
  standard: 'WAFFO_PRODUCT_STANDARD',
  value: 'WAFFO_PRODUCT_VALUE',
};

type WebhookConfig = {
  environment: TopupMode;
  storeId: string;
  publicKey?: string;
};

type CheckoutConfig = WebhookConfig & {
  merchantId: string;
  privateKey: string;
  products: Record<CreditPack['id'], string>;
  returnOrigin: URL;
};

export function getTopupWebhookConfig(): WebhookConfig | null {
  const environment = getEnv('WAFFO_ENVIRONMENT');
  const storeId = getEnv('WAFFO_STORE_ID')?.trim();
  if (
    (environment !== 'prod' && environment !== 'test') ||
    !storeId?.startsWith('STO_')
  ) {
    return null;
  }
  if (environment === 'test') {
    const expected = URL.parse(getEnv('WAFFO_TEST_SUPABASE_ORIGIN') ?? '');
    const actual = URL.parse(getPublicSupabaseUrl() ?? '');
    if (process.env.VERCEL_ENV === 'production' || !expected || expected.origin !== actual?.origin) {
      return null;
    }
  }
  return { environment, storeId };
}

export function getTopupCheckoutConfig(): CheckoutConfig | null {
  if (getEnv('WAFFO_CHECKOUT_ENABLED') !== 'true') return null;
  const webhook = getTopupWebhookConfig();
  const merchantId = getEnv('WAFFO_MERCHANT_ID')?.trim();
  const privateKey = getEnv('WAFFO_PRIVATE_KEY')?.trim();
  const origin = getEnv('WAFFO_RETURN_ORIGIN')?.trim();
  if (!webhook || !merchantId?.startsWith('MER_') || !privateKey || !origin) return null;

  const returnOrigin = URL.parse(origin);
  if (!returnOrigin || returnOrigin.protocol !== 'https:' ||
    returnOrigin.username || returnOrigin.password ||
    returnOrigin.pathname !== '/' || returnOrigin.search || returnOrigin.hash) {
    return null;
  }

  const products = {
    starter: getEnv(PRODUCT_ENV.starter)?.trim() ?? '',
    standard: getEnv(PRODUCT_ENV.standard)?.trim() ?? '',
    value: getEnv(PRODUCT_ENV.value)?.trim() ?? '',
  };
  const ids = CREDIT_PACKS.map(({ id }) => products[id]);
  if (!ids.every((id) => id.startsWith('PROD_')) || new Set(ids).size !== ids.length) return null;
  return { ...webhook, merchantId, privateKey, products, returnOrigin };
}

export async function createCreditCheckout(config: CheckoutConfig, pack: CreditPack, userId: string) {
  const id = randomUUID();
  const productId = config.products[pack.id];
  const { error } = await getSupabaseAdmin().from('credit_topups').insert({
    id,
    user_id: userId,
    environment: config.environment,
    product_id: productId,
    credits: pack.credits,
    subtotal_cents: pack.priceCents,
  });
  if (error) throw new Error(`Could not save the top-up intent: ${error.message}`);

  const successUrl = new URL('/', config.returnOrigin);
  successUrl.searchParams.set(TOPUP_RETURN_PARAM, id);
  const client = new WaffoPancake({
    merchantId: config.merchantId,
    privateKey: config.privateKey.replaceAll('\\n', '\n'),
    fetch: (input, init) =>
      fetch(input, { ...init, signal: AbortSignal.timeout(12_000) }),
  });
  const { checkoutUrl } = await client.checkout.createSession({
    productId,
    currency: 'USD',
    priceSnapshot: {
      amount: (pack.priceCents / 100).toFixed(2),
      taxCategory: TaxCategory.SaaS,
    },
    orderMerchantExternalId: EXTERNAL_ID_PREFIX + id,
    successUrl: successUrl.href,
    expiresInSeconds: 1800,
    allowPromotionCodes: false,
  }, { idempotencyKey: id });
  const url = URL.parse(checkoutUrl);
  if (!url || url.origin !== 'https://pancake.waffo.ai' || !url.pathname.startsWith('/store/')) {
    throw new Error('Waffo returned an unexpected checkout URL.');
  }
  return { checkoutUrl: url.href };
}

type OrderReference = { intentId: string; orderId: string; paymentId: string };
type TopupEvent = OrderReference & (
  | { type: 'payment'; subtotalCents: number; chargedCents: number }
  | { type: 'refund'; refundId: string; refundCents: number }
);

function usdCents(value: unknown): number {
  if (typeof value !== 'string' || !/^\d{1,7}(?:\.\d{1,2}0*)?$/.test(value)) return -1;
  return Math.round(Number(value) * 100);
}

export function parseTopupEvent(
  body: string,
  signature: string | null,
  config: WebhookConfig,
): TopupEvent | null {
  const event = verifyWebhook<WebhookEventData>(body, signature, config);
  if (
    event?.storeId !== config.storeId ||
    event.mode !== config.environment ||
    (event.eventType !== 'order.completed' && event.eventType !== 'refund.succeeded')
  ) {
    return null;
  }

  const data = event.data;
  const reference = data?.orderMerchantExternalId;
  if (typeof reference !== 'string' || !reference.startsWith(EXTERNAL_ID_PREFIX)) return null;
  const intentId = reference.slice(EXTERNAL_ID_PREFIX.length);
  const orderId = data.orderId;
  const paymentId = data.paymentId;
  if (!isTopupId(intentId) || !/^ORD_[a-zA-Z0-9]+$/.test(orderId) ||
    typeof paymentId !== 'string' || !/^PAY_[a-zA-Z0-9]+$/.test(paymentId) ||
    data.currency !== 'USD') {
    throw new Error('Invalid Waffo order details.');
  }
  const order = { intentId, orderId, paymentId };

  if (event.eventType === 'refund.succeeded') {
    const refundCents = usdCents(data.refundedAmount ?? data.amount);
    if (data.refundStatus !== 'succeeded' || refundCents <= 0 ||
      !/^REF_[a-zA-Z0-9]+$/.test(event.eventId)) {
      throw new Error('Invalid Waffo refund details.');
    }
    return { ...order, type: 'refund', refundId: event.eventId, refundCents };
  }

  const subtotalCents = usdCents(data.listPrice?.subtotal);
  const taxCents = usdCents(data.listPrice?.taxAmount);
  const chargedCents = usdCents(data.chargedAmount ?? data.amount ?? data.listPrice?.total);
  if (data.orderStatus !== 'completed' || data.paymentStatus !== 'succeeded' ||
    subtotalCents <= 0 || taxCents < 0 || chargedCents !== subtotalCents + taxCents ||
    chargedCents !== usdCents(data.listPrice?.total) ||
    (data.listPrice?.discountAmount != null && usdCents(data.listPrice.discountAmount) !== 0)) {
    throw new Error('Waffo payment did not match its full USD price.');
  }
  return { ...order, type: 'payment', subtotalCents, chargedCents };
}

export async function applyTopupEvent(event: TopupEvent, environment: TopupMode) {
  const { error } = await getSupabaseAdmin().rpc('apply_waffo_credit_event', {
    p_intent: event.intentId,
    p_environment: environment,
    p_order: event.orderId,
    p_payment: event.paymentId,
    p_payment_subtotal: event.type === 'payment' ? event.subtotalCents : null,
    p_payment_total: event.type === 'payment' ? event.chargedCents : null,
    p_refund: event.type === 'refund' ? event.refundId : null,
    p_refund_amount: event.type === 'refund' ? event.refundCents : null,
  });
  if (error) throw new Error(`Could not settle the Waffo event: ${error.message}`);
}
