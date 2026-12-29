import { EndpointError, tasks } from 'sdk';
import { escapeHtml, quoteBlock } from '../lib/formatters.js';
import {
  adjustUserCoinsByOwner,
  approveTopupById,
  rejectTopupById,
  setOrderStatusById,
  setUserBanStatus,
  upsertTelegramUser,
} from '../lib/storeService.js';

export default async function (input, ctx) {
  const tgUser = ctx?.initData?.user;
  if (!tgUser || !tgUser.id) {
    throw new EndpointError('Telegram authentication required', { code: 'UNAUTHORIZED' });
  }

  const caller = await upsertTelegramUser(tgUser);
  if (!caller || !caller.isOwner) {
    throw new EndpointError('Owner permission required', { code: 'FORBIDDEN' });
  }

  const action = String(input?.action || '').trim();

  if (action === 'adjust_coins') {
    const targetTgId = Number(input?.targetTgId);
    const delta = Math.round(Number(input?.delta) || 0);
    const txKey = String(input?.txKey || '').trim() || undefined;
    if (!Number.isSafeInteger(targetTgId) || targetTgId <= 0 || delta === 0) {
      throw new EndpointError('Valid targetTgId and non-zero delta required', { code: 'INVALID_INPUT' });
    }
    const res = await adjustUserCoinsByOwner(targetTgId, delta, txKey);
    if (!res.ok) {
      throw new EndpointError('Failed to adjust user coins', { code: res.error });
    }
    return { user: res.user, order: res.order, duplicate: Boolean(res.duplicate) };
  }

  if (action === 'approve_topup') {
    const requestId = Number(input?.requestId);
    if (!Number.isSafeInteger(requestId) || requestId <= 0) {
      throw new EndpointError('Valid requestId required', { code: 'INVALID_INPUT' });
    }
    const res = await approveTopupById(requestId);
    if (!res.ok) {
      throw new EndpointError('Top-up request not found or already processed', { code: res.error });
    }
    return { request: res.request, order: res.order, user: res.user };
  }

  if (action === 'reject_topup') {
    const requestId = Number(input?.requestId);
    const note = String(input?.note || 'Owner မှ ငြင်းပယ်ထားပါသည်။');
    if (!Number.isSafeInteger(requestId) || requestId <= 0) {
      throw new EndpointError('Valid requestId required', { code: 'INVALID_INPUT' });
    }
    const res = await rejectTopupById(requestId, note);
    if (!res.ok) {
      throw new EndpointError('Top-up request not found or already processed', { code: res.error });
    }
    return { request: res.request };
  }

  if (action === 'ban_user' || action === 'unban_user') {
    const targetTgId = Number(input?.targetTgId);
    if (!Number.isSafeInteger(targetTgId) || targetTgId <= 0) {
      throw new EndpointError('Valid targetTgId required', { code: 'INVALID_INPUT' });
    }
    const isBanned = action === 'ban_user';
    const reason = String(input?.reason || '');
    const updated = await setUserBanStatus(targetTgId, isBanned, reason);
    return { user: updated };
  }

  if (action === 'update_order_status') {
    const orderId = Number(input?.orderId);
    const status = String(input?.status || '');
    if (!['pending', 'completed', 'cancelled'].includes(status)) {
      throw new EndpointError('Invalid order status', { code: 'INVALID_INPUT' });
    }
    const updated = await setOrderStatusById(orderId, status);
    if (!updated) {
      throw new EndpointError('Order not found', { code: 'NOT_FOUND' });
    }
    try {
      await tasks.enqueue('notifyOwners', {
        html: [
          `🔄 <b>Order ${escapeHtml(updated.orderNumber)} → ${escapeHtml(updated.status.toUpperCase())}</b>`,
          '',
          quoteBlock(`📦 ${escapeHtml(updated.productName)}`),
        ].join('\n'),
      });
    } catch {
      /* non-blocking */
    }
    return { order: updated };
  }

  throw new EndpointError('Unknown owner action', { code: 'UNKNOWN_ACTION' });
}
