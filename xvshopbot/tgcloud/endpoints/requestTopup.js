import { api, db, EndpointError } from 'sdk';
import { eq } from 'sdk/db';
import { botUsers } from '../schema.js';
import {
  getCallerInfo, getMiniAppStore, getTopupsList, isCallerBanned,
  sanitizeText, sanitizeTopupRecord, saveTopupsList,
} from '../lib/miniappStore.js';

export default async function (input, ctx) {
  const caller = await getCallerInfo(ctx);
  if (!caller) throw new EndpointError('Telegram user verification required', { code: 'UNAUTHORIZED' });
  const store = await getMiniAppStore();
  if (isCallerBanned(caller, store.storeConfig.bannedUsers)) {
    throw new EndpointError('This account is banned from the store', { code: 'USER_BANNED' });
  }
  const transactionRef = sanitizeText(String(input?.transactionRef || ''), 120);
  if (!transactionRef) throw new EndpointError('Transaction reference is required', { code: 'BAD_REQUEST' });
  const coins = Math.round(Number(input?.coins) || 0);
  const priceKyat = Math.round(Number(input?.priceKyat) || 0);
  if (coins <= 0 || priceKyat < 0) throw new EndpointError('Invalid coin package', { code: 'BAD_REQUEST' });
  const req = sanitizeTopupRecord({
    id: sanitizeText(String(input?.id || `top-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`), 80),
    requestNumber: sanitizeText(String(input?.requestNumber || ''), 60) || `TOP-${Math.floor(10000 + Math.random() * 90000)}`,
    buyerUserKey: `id:${caller.tgId}`, buyerTelegramId: String(caller.tgId),
    buyerTelegramUsername: caller.username || String(caller.tgId), buyerFullName: caller.fullName,
    coins, priceKyat, provider: sanitizeText(String(input?.provider || 'kpay'), 60),
    transactionRef, status: 'pending', createdAt: new Date().toISOString(),
  });
  const existing = await getTopupsList();
  await saveTopupsList(existing.some((r) => r.id === req.id) ? existing : [req, ...existing]);
  try {
    const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const owners = await db.select().from(botUsers).where(eq(botUsers.isOwner, true)).all();
    const who = caller.username ? `@${caller.username}` : caller.fullName;
    for (const owner of owners) {
      await api.sendMessage({
        chat_id: owner.tgId,
        text: `💰 <b>New Coin Top-up Request #${esc(req.requestNumber)}</b>\n👤 ${esc(who)}\n🪙 +${req.coins} Coins (${req.priceKyat.toLocaleString()} MMK)\n💳 ${esc(req.provider.toUpperCase())} · Ref: <code>${esc(req.transactionRef)}</code>`,
        parse_mode: 'HTML',
      });
    }
  } catch {}
  return { ok: true, request: req };
}
