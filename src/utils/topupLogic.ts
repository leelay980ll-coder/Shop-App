import type { TopupRequest } from '../types';

export interface CreateTopupInput {
  buyerTelegramId: string;
  buyerTelegramUsername: string;
  buyerFullName: string;
  coins: number;
  priceKyat: number;
  provider: 'kpay' | 'wave';
  transactionRef: string;
}

export function createPendingTopupRequest(input: CreateTopupInput): TopupRequest {
  const cleanRef = input.transactionRef.trim();
  const num = Math.floor(10000 + Math.random() * 90000);
  return {
    id: `topup-${Date.now()}-${num}`,
    requestNumber: `TP-${num}`,
    buyerTelegramId: input.buyerTelegramId,
    buyerTelegramUsername: input.buyerTelegramUsername.replace(/^@/, '').trim() || 'user',
    buyerFullName: input.buyerFullName.trim() || 'Customer',
    coins: Math.max(0, Math.round(input.coins)),
    priceKyat: Math.max(0, Math.round(input.priceKyat)),
    provider: input.provider,
    transactionRef: cleanRef,
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
}

export function approveTopupInList(
  requests: TopupRequest[],
  requestId: string
): { updatedRequests: TopupRequest[]; approvedRequest: TopupRequest | null } {
  let approvedRequest: TopupRequest | null = null;
  const now = new Date().toISOString();

  const updatedRequests = requests.map((req) => {
    if (req.id !== requestId) return req;
    if (req.status !== 'pending') return req;
    approvedRequest = { ...req, status: 'approved', reviewedAt: now };
    return approvedRequest;
  });

  return { updatedRequests, approvedRequest };
}

export function rejectTopupInList(
  requests: TopupRequest[],
  requestId: string,
  note?: string
): TopupRequest[] {
  const now = new Date().toISOString();
  return requests.map((req) => {
    if (req.id !== requestId || req.status !== 'pending') return req;
    return {
      ...req,
      status: 'rejected',
      reviewedAt: now,
      note: note ?? req.note,
    };
  });
}

export function applyCoinDelta(currentBalance: number, delta: number): number {
  const safeCurrent = Number.isFinite(currentBalance) ? currentBalance : 0;
  const safeDelta = Number.isFinite(delta) ? Math.round(delta) : 0;
  return Math.max(0, safeCurrent + safeDelta);
}

export function countPendingTopups(requests: TopupRequest[]): number {
  return requests.reduce((acc, req) => (req.status === 'pending' ? acc + 1 : acc), 0);
}
