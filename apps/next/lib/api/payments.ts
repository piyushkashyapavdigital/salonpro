import { api, ApiError } from './client';
import type * as T from '../engine/types';

export const paymentsApi = {
  createOrder: (body: { purpose: 'wallet_recharge'; amount: number; offerId?: string }) =>
    api<T.CreateOrderResponse>('/payments/orders', { method: 'POST', body }),
  /** Local mode signs the payment itself; verify through the same route as a real server. */
  payLocal: async (order: T.CreateOrderResponse) => {
    const { orderId, simulatedPaymentId, simulatedSignature } = order.checkout;
    if (!simulatedPaymentId || !simulatedSignature) throw new ApiError(400, 'no_simulation', 'Payment could not be simulated.');
    return api<{ ok: true; status: string }>('/payments/verify', {
      method: 'POST',
      body: { razorpayOrderId: orderId, razorpayPaymentId: simulatedPaymentId, razorpaySignature: simulatedSignature },
    });
  },
};
