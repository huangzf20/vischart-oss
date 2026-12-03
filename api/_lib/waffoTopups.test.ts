import { generateKeyPairSync, sign } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { parseTopupEvent } from './waffoTopups';

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const config = {
  environment: 'test' as const,
  publicKey: publicKey.export({ type: 'spki', format: 'pem' }),
  storeId: 'STO_vischart',
};
const intentId = 'fe9b539b-b273-4217-b25f-eef138a303fb';
const payment = {
  eventType: 'order.completed',
  eventId: 'PAY_123',
  mode: 'test',
  storeId: 'STO_vischart',
  data: {
    orderMerchantExternalId: `vischart-credit-${intentId}`,
    orderId: 'ORD_123',
    orderStatus: 'completed',
    paymentId: 'PAY_123',
    paymentStatus: 'succeeded',
    currency: 'USD',
    chargedAmount: '9.71',
    listPrice: { subtotal: '8.99', total: '9.71', taxAmount: '0.72', discountAmount: '0.00' },
  },
};

function signed(payload: object) {
  const raw = JSON.stringify(payload);
  const time = Date.now();
  const signature = sign('RSA-SHA256', Buffer.from(`${time}.${raw}`), privateKey);
  return { raw, header: `t=${time},v1=${signature.toString('base64')}` };
}

describe('Waffo credit top-up events', () => {
  it('returns the order reference, verified subtotal and actual charge from a successful payment', () => {
    const { raw, header } = signed(payment);
    expect(parseTopupEvent(raw, header, config)).toEqual({
      intentId, orderId: 'ORD_123', paymentId: 'PAY_123',
      type: 'payment', subtotalCents: 899, chargedCents: 971,
    });
  });

  it('rejects a modified body even if it contains a valid order reference', () => {
    const { raw, header } = signed(payment);
    expect(() => parseTopupEvent(raw.replace('9.71', '0.00'), header, config)).toThrow();
  });

  it('ignores valid events for other environments, stores and orders outside the app', () => {
    for (const payload of [
      { ...payment, mode: 'prod' },
      { ...payment, storeId: 'STO_other' },
      { ...payment, data: { ...payment.data, orderMerchantExternalId: undefined } },
    ]) {
      const { raw, header } = signed(payload);
      expect(parseTopupEvent(raw, header, config)).toBeNull();
    }
  });

  it.each([
    { chargedAmount: '0.00' },
    { currency: 'EUR' },
    { paymentStatus: 'failed' },
    { listPrice: { ...payment.data.listPrice, discountAmount: '0.01' } },
    { listPrice: { ...payment.data.listPrice, taxAmount: '1.00' } },
  ])('rejects a non-qualifying top-up payment (%j)', (overrides) => {
    const { raw, header } = signed({ ...payment, data: { ...payment.data, ...overrides } });
    expect(() => parseTopupEvent(raw, header, config)).toThrow();
  });

  it('uses the business refund ID and the actual amount for partial refunds', () => {
    const { raw, header } = signed({
      ...payment,
      eventType: 'refund.succeeded',
      eventId: 'REF_123',
      data: { ...payment.data, refundStatus: 'succeeded', refundedAmount: '1.25' },
    });
    expect(parseTopupEvent(raw, header, config)).toEqual({
      intentId, orderId: 'ORD_123', paymentId: 'PAY_123',
      type: 'refund', refundId: 'REF_123', refundCents: 125,
    });
  });
  it('accepts the signed legacy refund amount when the channel omits refundedAmount', () => {
    const { raw, header } = signed({
      ...payment,
      eventType: 'refund.succeeded',
      eventId: 'REF_123',
      data: { ...payment.data, refundStatus: 'succeeded', amount: '1.25' },
    });
    expect(parseTopupEvent(raw, header, config)).toMatchObject({
      type: 'refund', refundId: 'REF_123', refundCents: 125,
    });
  });
});
