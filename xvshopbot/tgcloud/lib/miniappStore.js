import { db, eq } from 'sdk/db';
import { botUsers, storeSettings } from '../schema.js';

export const MINIAPP_KEYS = { STORE:'miniapp_store', OWNER_SECRET:'miniapp_owner_secret', WALLETS:'miniapp_wallets', ORDERS:'miniapp_orders', TOPUPS:'miniapp_topups', MEDIA_LOGO:'miniapp_media_logo', MEDIA_WALLPAPER:'miniapp_media_wallpaper', MEDIA_LOGIN_BG:'miniapp_media_login_bg' };
export const MEDIA_KEY_MAP = { storeLogoImageUrl:MINIAPP_KEYS.MEDIA_LOGO, wallpaperImageUrl:MINIAPP_KEYS.MEDIA_WALLPAPER, loginBgImageUrl:MINIAPP_KEYS.MEDIA_LOGIN_BG };
export const DEFAULT_STORE_CONFIG = { supportLink:'https://t.me/myanmar_telegram_store', supportGroupLink:'', storeName:'မြန်မာ Telegram စတိုး', storeLogoEmoji:'💎', storeLogoImageUrl:'', wallpaperPreset:'aurora', wallpaperImageUrl:'', loginBgPreset:'aurora', loginBgImageUrl:'' };
const MMK_PER_COIN = 35, MAX_MEDIA = 450000;
const PRESETS = new Set(['aurora','sunset','ocean','emerald','midnight','custom']);
const STATUSES = new Set(['pending','completed','cancelled']);
const ACCENTS = new Set(['emerald','cyan','indigo','amber','rose']);

export const coinsToMmk = (c) => (Number.isFinite(+c) && +c > 0 ? Math.round(+c * MMK_PER_COIN) : 0);
export const mmkToCoins = (m) => (Number.isFinite(+m) && +m > 0 ? Math.max(0, Math.round(+m / MMK_PER_COIN)) : 0);
export const coinsToEstimatedUsd = (c) => (Number.isFinite(+c) && +c > 0 ? Number((+c * 0.05).toFixed(2)) : 0);
export const sanitizeText = (v, max = 300) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
export const normalizeHandle = (r) => String(r || '').replace(/^@+/, '').trim().toLowerCase();
export const sanitizeImageUrl = (v) => {
  if (typeof v !== 'string') return '';
  const s = v.trim();
  if (/^https?:\/\/[^\s<>"']+$/i.test(s)) return s.slice(0, 1000);
  return /^data:image\/(?:jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(s) && s.length <= MAX_MEDIA ? s : '';
};
export const sanitizeLinkUrl = (v) => {
  if (typeof v !== 'string') return '';
  const s = v.trim();
  if (!s || /\s/.test(s)) return '';
  if (s.startsWith('@')) { const h = s.replace(/^@+/, '').replace(/[^a-zA-Z0-9_/+?=-]/g, ''); return h ? ('https://t.me/' + h).slice(0, 300) : ''; }
  if (/^(?:t\.me|telegram\.me)\//i.test(s)) return ('https://' + s).slice(0, 300);
  return /^https?:\/\/[^\s<>"']+$/i.test(s) ? s.slice(0, 300) : '';
};
export async function readJsonKey(key, fallback) {
  const row = await db.select().from(storeSettings).where(eq(storeSettings.key, key)).get();
  return !row || row.value == null ? fallback : row.value;
}
export async function writeJsonKey(key, value) {
  await db.insert(storeSettings).values({ key, value }).onConflictDoUpdate({ target: storeSettings.key, set: { value } });
}
export async function getCallerInfo(ctx) {
  const u = ctx?.initData?.user, tgId = Number(u?.id);
  if (!Number.isFinite(tgId) || tgId <= 0) return null;
  const username = sanitizeText(u?.username || '', 80);
  const fullName = [u?.first_name, u?.last_name].filter(Boolean).join(' ').trim().slice(0, 120) || username || ('User ' + tgId);
  const ex = await db.select().from(botUsers).where(eq(botUsers.tgId, tgId)).get();
  if (ex) {
    if (ex.username !== username || ex.fullName !== fullName) await db.update(botUsers).set({ username, fullName }).where(eq(botUsers.tgId, tgId));
    return { tgId, username, fullName, isOwner: Boolean(ex.isOwner) };
  }
  await db.insert(botUsers).values({ tgId, username, fullName, isOwner: false });
  return { tgId, username, fullName, isOwner: false };
}
export function sanitizeProduct(r) {
  if (!r || typeof r !== 'object') return null;
  const name = sanitizeText(String(r.name || ''), 160);
  if (!name) return null;
  const rc = +r.priceCoins, rm = +r.priceMmk;
  const priceMmk = Number.isFinite(rm) && rm > 0 ? Math.round(rm) : (Number.isFinite(rc) && rc > 0 ? coinsToMmk(rc) : 0);
  const priceCoins = Number.isFinite(rc) && rc > 0 ? Math.round(rc) : (priceMmk > 0 ? mmkToCoins(priceMmk) : 0);
  return {
    id: sanitizeText(String(r.id || ''), 80) || ('prod-' + Date.now()),
    category: sanitizeText(String(r.category || 'telegram'), 60) || 'telegram',
    name, subtitle: sanitizeText(String(r.subtitle || ''), 200),
    priceUsd: Number.isFinite(+r.priceUsd) && +r.priceUsd >= 0 ? Number((+r.priceUsd).toFixed(2)) : coinsToEstimatedUsd(priceCoins),
    priceMmk, priceTon: Number.isFinite(+r.priceTon) && +r.priceTon >= 0 ? Number((+r.priceTon).toFixed(2)) : 0, priceCoins,
    badge: sanitizeText(String(r.badge || ''), 40) || undefined, popular: Boolean(r.popular),
    imageKeyword: sanitizeText(String(r.imageKeyword || 'telegram_premium_star_gift'), 80),
    description: sanitizeText(String(r.description || ''), 1000),
    features: Array.isArray(r.features) ? r.features.map((f) => sanitizeText(String(f || ''), 180)).filter(Boolean).slice(0, 12) : [],
  };
}
export const sanitizeProducts = (list) => {
  if (!Array.isArray(list)) return [];
  const out = [], seen = new Set();
  for (const x of list) { const c = sanitizeProduct(x); if (c && !seen.has(c.id)) { seen.add(c.id); out.push(c); if (out.length >= 200) break; } }
  return out;
};
export const sanitizeStats = (raw, cnt = 0) => {
  const o = raw && typeof raw === 'object' ? raw : {}, ru = +o.totalRevenueUsd, rm = +o.totalRevenueMmk, to = +o.totalOrders, rt = +o.completedRate;
  return {
    totalRevenueUsd: Number.isFinite(ru) && ru >= 0 ? Number(ru.toFixed(2)) : 0,
    totalRevenueMmk: Number.isFinite(rm) && rm >= 0 ? Math.round(rm) : Math.round((Number.isFinite(ru) && ru > 0 ? ru : 0) * 700),
    totalOrders: Number.isFinite(to) && to >= 0 ? Math.round(to) : 0,
    activeProducts: Math.max(0, Math.round(cnt)),
    completedRate: Number.isFinite(rt) && rt >= 0 && rt <= 100 ? Number(rt.toFixed(1)) : 98.2,
  };
};
export function sanitizePublicConfigPatch(p) {
  if (!p || typeof p !== 'object') return {};
  const o = {};
  if ('storeName' in p) { const n = sanitizeText(p.storeName, 80); if (n) o.storeName = n; }
  if ('storeLogoEmoji' in p) o.storeLogoEmoji = sanitizeText(p.storeLogoEmoji, 16) || '💎';
  if ('supportLink' in p) o.supportLink = sanitizeLinkUrl(p.supportLink);
  if ('supportGroupLink' in p) o.supportGroupLink = sanitizeLinkUrl(p.supportGroupLink);
  if ('wallpaperPreset' in p) o.wallpaperPreset = PRESETS.has(p.wallpaperPreset) ? p.wallpaperPreset : 'aurora';
  if ('loginBgPreset' in p) o.loginBgPreset = PRESETS.has(p.loginBgPreset) ? p.loginBgPreset : 'aurora';
  if (Array.isArray(p.ownerStatsItems)) o.ownerStatsItems = p.ownerStatsItems.filter((s) => s?.id).slice(0, 12).map((s) => ({ id:sanitizeText(String(s.id),60), labelMy:sanitizeText(String(s.labelMy||''),80), labelEn:sanitizeText(String(s.labelEn||''),80), value:sanitizeText(String(s.value||''),60)||undefined, accent:ACCENTS.has(s.accent)?s.accent:'emerald', builtinKey:['revenue','orders','products','rate'].includes(s.builtinKey)?s.builtinKey:undefined }));
  if (Array.isArray(p.storeCategories)) o.storeCategories = p.storeCategories.filter((c) => c?.id).slice(0, 24).map((c) => ({ id:sanitizeText(String(c.id),60), labelMy:sanitizeText(String(c.labelMy||''),60), labelEn:sanitizeText(String(c.labelEn||''),60), isBuiltin:Boolean(c.isBuiltin) }));
  if (Array.isArray(p.paymentAccounts)) o.paymentAccounts = p.paymentAccounts.filter((a) => a?.id).slice(0, 16).map((a) => ({ id:sanitizeText(String(a.id),60), providerName:sanitizeText(String(a.providerName||''),80), accountNumber:sanitizeText(String(a.accountNumber||''),80), accountName:sanitizeText(String(a.accountName||''),80) }));
  if (Array.isArray(p.coinPackages)) o.coinPackages = p.coinPackages.filter((x) => x?.id).slice(0, 20).map((x) => ({ id:sanitizeText(String(x.id),60), coins:Math.max(1,Math.round(+x.coins||0)), priceKyat:Math.max(0,Math.round(+x.priceKyat||0)), bonus:sanitizeText(String(x.bonus||''),80)||undefined }));
  if (Array.isArray(p.bannedUsers)) o.bannedUsers = p.bannedUsers.filter((b) => b && (b.telegramId||b.username)).slice(0, 500).map((b) => ({ id:sanitizeText(String(b.id||('ban-'+Date.now())),60), telegramId:sanitizeText(String(b.telegramId||''),40)||undefined, username:sanitizeText(String(b.username||'').replace(/^@+/,''),80)||undefined, fullName:sanitizeText(String(b.fullName||''),120)||undefined, reason:sanitizeText(String(b.reason||''),240)||undefined, bannedAt:sanitizeText(String(b.bannedAt||new Date().toISOString()),60) }));
  return o;
}
export async function getMiniAppStore() {
  const s = await readJsonKey(MINIAPP_KEYS.STORE, null);
  if (!s || typeof s !== 'object') return { initialized:false, updatedAt:null, storeConfig:{...DEFAULT_STORE_CONFIG}, products:[], stats:sanitizeStats({},0) };
  const products = Array.isArray(s.products) ? s.products : [];
  return { initialized:Boolean(s.initialized), updatedAt:s.updatedAt||null, storeConfig:{...DEFAULT_STORE_CONFIG,...(s.storeConfig||{})}, products, stats:sanitizeStats(s.stats,products.length) };
}
export async function saveMiniAppStore(n) {
  const sc = n.storeConfig || {}, products = sanitizeProducts(n.products);
  const payload = { initialized:true, version:1, updatedAt:new Date().toISOString(), updatedByTgId:n.updatedByTgId||0, storeConfig:{ ...DEFAULT_STORE_CONFIG, ...sc, storeLogoImageUrl:/^https?:\/\//i.test(sc.storeLogoImageUrl||'')?sc.storeLogoImageUrl:'', wallpaperImageUrl:/^https?:\/\//i.test(sc.wallpaperImageUrl||'')?sc.wallpaperImageUrl:'', loginBgImageUrl:/^https?:\/\//i.test(sc.loginBgImageUrl||'')?sc.loginBgImageUrl:'' }, products, stats:sanitizeStats(n.stats,products.length) };
  await writeJsonKey(MINIAPP_KEYS.STORE, payload);
  return payload;
}
export async function getMiniAppMedia() {
  const [l, w, b] = await Promise.all([readJsonKey(MINIAPP_KEYS.MEDIA_LOGO,null), readJsonKey(MINIAPP_KEYS.MEDIA_WALLPAPER,null), readJsonKey(MINIAPP_KEYS.MEDIA_LOGIN_BG,null)]);
  return { storeLogoImageUrl:l?.dataUrl||'', wallpaperImageUrl:w?.dataUrl||'', loginBgImageUrl:b?.dataUrl||'' };
}
export async function applyMediaPatch(patch) {
  if (!patch || typeof patch !== 'object') return;
  for (const [f, k] of Object.entries(MEDIA_KEY_MAP)) if (f in patch) await writeJsonKey(k, { dataUrl:sanitizeImageUrl(patch[f]||''), updatedAt:new Date().toISOString() });
}
export const getOwnerSecretHash = async () => { const r = await readJsonKey(MINIAPP_KEYS.OWNER_SECRET,null); return typeof r?.ownerPasswordHash==='string'?r.ownerPasswordHash:''; };
export const setOwnerSecretHash = async (h) => { const c = sanitizeText(String(h||''),128); if (c) await writeJsonKey(MINIAPP_KEYS.OWNER_SECRET, { ownerPasswordHash:c, updatedAt:new Date().toISOString() }); };
export const getWalletDb = async () => { const s = await readJsonKey(MINIAPP_KEYS.WALLETS,null); return { wallets:s?.wallets&&typeof s.wallets==='object'?s.wallets:{}, ledger:Array.isArray(s?.ledger)?s.ledger:[] }; };
export const saveWalletDb = async (w) => { const n = { wallets:w.wallets||{}, ledger:(w.ledger||[]).slice(0,1000) }; await writeJsonKey(MINIAPP_KEYS.WALLETS, n); return n; };
export const resolveWalletKey = ({ telegramId, username }) => { const id=String(telegramId||'').trim(); if(id) return 'id:'+id; const u=normalizeHandle(username); return u?'u:'+u:'guest'; };
export function findWalletInMap(wallets, { telegramId, username }) {
  const id=String(telegramId||'').trim(), u=normalizeHandle(username);
  if (id && wallets['id:'+id]) return wallets['id:'+id];
  if (u && wallets['u:'+u]) return wallets['u:'+u];
  for (const e of Object.values(wallets)) if ((id && String(e.telegramId||'')===id) || (u && normalizeHandle(e.username)===u)) return e;
  return null;
}
export function applyAtomicWalletTx(wdb, { target, delta, txKey, kind, refId='', note='', allowNegative=false }) {
  const d = Number.isFinite(+delta) ? Math.round(+delta) : 0, key = resolveWalletKey(target);
  if (key === 'guest') return { ok:false, error:'INVALID_USER' };
  const dup = wdb.ledger.find((e) => e.txKey === txKey);
  if (dup) return { ok:true, duplicate:true, state:wdb, entry:dup };
  const wallets = { ...wdb.wallets }, found = findWalletInMap(wallets, target), ck = found?.userKey || key;
  const before = Math.max(0, Number(found?.balanceCoins||0)), rawAfter = before + d;
  if (!allowNegative && rawAfter < 0) return { ok:false, error:'INSUFFICIENT_COINS', balanceBefore:before };
  const after = Math.max(0, rawAfter), now = new Date().toISOString();
  const tid = String(target.telegramId || found?.telegramId || '').trim();
  const tun = String(target.username || found?.username || tid || 'user').replace(/^@+/,'').trim();
  const tfn = String(target.fullName || found?.fullName || tun || 'Telegram User').trim();
  wallets[ck] = { userKey:ck, telegramId:tid, username:tun, fullName:tfn, balanceCoins:after, balanceTon:Number(found?.balanceTon||0), balanceStars:Number(found?.balanceStars||0), updatedAt:now };
  const entry = { id:'led-'+Date.now()+'-'+Math.floor(100+Math.random()*900), txKey, userKey:ck, telegramId:tid, username:tun, delta:d, balanceBefore:before, balanceAfter:after, kind, refId:sanitizeText(String(refId),80), note:sanitizeText(String(note),240), createdAt:now };
  return { ok:true, duplicate:false, wallet:wallets[ck], entry, state:{ wallets, ledger:[entry,...wdb.ledger].slice(0,1000) } };
}
export const getOrdersList = async () => { const s = await readJsonKey(MINIAPP_KEYS.ORDERS,null); return Array.isArray(s?.orders)?s.orders:[]; };
export const saveOrdersList = async (o) => { const t = (Array.isArray(o)?o:[]).slice(0,500); await writeJsonKey(MINIAPP_KEYS.ORDERS,{orders:t}); return t; };
export const getTopupsList = async () => { const s = await readJsonKey(MINIAPP_KEYS.TOPUPS,null); return Array.isArray(s?.requests)?s.requests:[]; };
export const saveTopupsList = async (r) => { const t = (Array.isArray(r)?r:[]).slice(0,500); await writeJsonKey(MINIAPP_KEYS.TOPUPS,{requests:t}); return t; };
export function sanitizeOrderRecord(r) {
  if (!r || typeof r !== 'object') return null;
  const orderNumber = sanitizeText(String(r.orderNumber||''),60), productName = sanitizeText(String(r.productName||''),160);
  if (!orderNumber || !productName) return null;
  const amountCoins = Math.max(0, Math.round(+r.amountCoins||0));
  const amountMmk = +r.amountMmk > 0 ? Math.round(+r.amountMmk) : coinsToMmk(amountCoins);
  return { id:sanitizeText(String(r.id||('ord-'+Date.now())),80), orderNumber, productName, category:sanitizeText(String(r.category||'telegram'),60), buyerUserKey:sanitizeText(String(r.buyerUserKey||''),80), buyerTelegramUsername:sanitizeText(String(r.buyerTelegramUsername||''),80), buyerTelegramId:sanitizeText(String(r.buyerTelegramId||''),40), targetUsernameOrNumber:sanitizeText(String(r.targetUsernameOrNumber||''),160), amountUsd:+r.amountUsd>=0?Number((+r.amountUsd).toFixed(2)):coinsToEstimatedUsd(amountCoins), amountMmk, amountTon:+r.amountTon>=0?Number((+r.amountTon).toFixed(2)):0, amountCoins, paymentMethod:['ton','usdt','telegram-stars'].includes(r.paymentMethod)?r.paymentMethod:'coin', status:STATUSES.has(r.status)?r.status:'pending', createdAt:sanitizeText(String(r.createdAt||new Date().toISOString()),60), notes:sanitizeText(String(r.notes||''),400) };
}
export function sanitizeTopupRecord(r) {
  if (!r || typeof r !== 'object') return null;
  const requestNumber = sanitizeText(String(r.requestNumber||''),60), transactionRef = sanitizeText(String(r.transactionRef||''),120);
  if (!requestNumber || !transactionRef) return null;
  return { id:sanitizeText(String(r.id||('top-'+Date.now())),80), requestNumber, buyerUserKey:sanitizeText(String(r.buyerUserKey||''),80), buyerTelegramId:sanitizeText(String(r.buyerTelegramId||''),40), buyerTelegramUsername:sanitizeText(String(r.buyerTelegramUsername||''),80), buyerFullName:sanitizeText(String(r.buyerFullName||''),120), coins:Math.max(1,Math.round(+r.coins||0)), priceKyat:Math.max(0,Math.round(+r.priceKyat||0)), provider:sanitizeText(String(r.provider||'kpay'),60), transactionRef, status:['approved','rejected'].includes(r.status)?r.status:'pending', createdAt:sanitizeText(String(r.createdAt||new Date().toISOString()),60), reviewedAt:r.reviewedAt?sanitizeText(String(r.reviewedAt),60):undefined, note:sanitizeText(String(r.note||''),300)||undefined };
}
export const isRecordOwnedByCaller = (rec, c) => {
  const rid=String(rec.buyerTelegramId||rec.telegramId||'').trim(), cid=String(c.tgId||'').trim();
  if ((cid&&rid&&cid===rid)||rec.buyerUserKey===('id:'+cid)||rec.userKey===('id:'+cid)) return true;
  const rh=normalizeHandle(rec.buyerTelegramUsername||rec.username), ch=normalizeHandle(c.username);
  return Boolean(ch && rh && ch === rh);
};
export const isCallerBanned = (c, list) => Array.isArray(list) && list.some((b) => (c.tgId&&String(b.telegramId||'')===String(c.tgId)) || (c.username&&normalizeHandle(b.username)===normalizeHandle(c.username)));
export const computeCompletedRate = (orders, fb=98.2) => (!Array.isArray(orders)||!orders.length?fb:Number(((orders.filter((o)=>o.status==='completed').length/orders.length)*100).toFixed(1)));
