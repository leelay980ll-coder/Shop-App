import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Coins,
  MessageCircle,
  Sparkles,
} from 'lucide-react';
import { getTranslations } from '../utils/i18n';
import { formatMmk, getProductMmk } from '../utils/storeConfig';
import type { AppLanguage, OrderRecord, ProductItem, UserProfile } from '../types';

interface CheckoutModalProps {
  product: ProductItem | null;
  userProfile: UserProfile;
  lang?: AppLanguage;
  onClose: () => void;
  onDeductCoins: (coins: number) => boolean;
  onCompleteOrder: (orderData: {
    productId?: string;
    productName: string;
    category: string;
    buyerTelegramUsername: string;
    buyerTelegramId: string;
    targetUsernameOrNumber: string;
    amountUsd: number;
    amountMmk?: number;
    amountTon: number;
    amountCoins: number;
    paymentMethod: 'coin' | 'ton' | 'usdt' | 'telegram-stars';
    notes?: string;
  }) => OrderRecord;
}

export function CheckoutModal({
  product,
  userProfile,
  lang = 'my',
  onClose,
  onDeductCoins,
  onCompleteOrder,
}: CheckoutModalProps) {
  const [targetAccount, setTargetAccount] = useState(
    userProfile.username ? `@${userProfile.username}` : ''
  );
  const [insufficientError, setInsufficientError] = useState(false);
  const [successOrderNumber, setSuccessOrderNumber] = useState<string | null>(null);

  useEffect(() => {
    setTargetAccount(userProfile.username ? `@${userProfile.username}` : '');
    setInsufficientError(false);
    setSuccessOrderNumber(null);
  }, [product?.id, userProfile.username]);

  if (!product) return null;

  const t = getTranslations(lang);

  const handlePayWithCoin = () => {
    setInsufficientError(false);
    const success = onDeductCoins(product.priceCoins);
    if (!success) {
      setInsufficientError(true);
      return;
    }

    const created = onCompleteOrder({
      productId: product.id,
      productName: product.name,
      category: product.category,
      buyerTelegramUsername: userProfile.username,
      buyerTelegramId: userProfile.telegramId,
      targetUsernameOrNumber: targetAccount || `@${userProfile.username}`,
      amountUsd: product.priceUsd,
      amountMmk: getProductMmk(product),
      amountTon: product.priceTon,
      amountCoins: product.priceCoins,
      paymentMethod: 'coin',
      notes: `Coin · ${targetAccount}`,
    });
    setSuccessOrderNumber(created.orderNumber);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <button
        type="button"
        aria-label={t.closeAria}
        onClick={onClose}
        className="fixed inset-0 bg-black/70 backdrop-blur-md cursor-pointer transition-opacity"
      />

      <div className="relative z-10 w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-white/20 bg-slate-900/90 p-6 text-slate-100 shadow-2xl backdrop-blur-2xl max-h-[90vh] overflow-y-auto">
        <div className="mx-auto mb-4 h-1 w-12 rounded-full bg-slate-700 sm:hidden" />

        {successOrderNumber ? (
          <div className="py-8 text-center space-y-4">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
              <CheckCircle2 className="h-8 w-8 animate-bounce" />
            </div>
            <h3 className="text-xl font-bold tracking-tight text-white">{t.checkoutSuccessTitle}</h3>
            <p className="text-sm text-slate-300">
              {t.checkoutSuccessSubPrefix}{' '}
              <span className="font-mono font-semibold text-cyan-300">{successOrderNumber}</span>{' '}
              {t.checkoutSuccessSubSuffix}
            </p>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-left text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-400">{t.checkoutProductLabel}</span>
                <span className="font-medium text-white">{product.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">{t.checkoutRecipientLabel}</span>
                <span className="font-mono text-cyan-300">{targetAccount}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">{t.checkoutAmountLabel}</span>
                <span className="font-mono font-bold text-amber-300 flex items-center gap-1">
                  <Coins className="h-3.5 w-3.5" /> {product.priceCoins} Coins
                </span>
              </div>
            </div>

            <div className="pt-4">
              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-2xl bg-gradient-to-r from-cyan-500 to-indigo-600 py-3.5 text-sm font-semibold text-white shadow-lg shadow-cyan-500/25 active:scale-95 transition-all cursor-pointer"
              >
                {t.backToStoreBtn}
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={t.checkoutBackAria}
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <h3 className="text-lg font-bold tracking-tight text-white">{t.checkoutTitle}</h3>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-3.5 py-1 font-mono text-xs font-semibold text-amber-300 border border-amber-500/25">
                <Coins className="h-3.5 w-3.5" />
                {t.checkoutBalancePrefix} {userProfile.balanceCoins} Coins
              </span>
            </div>

            <div className="mt-5 space-y-5">
              {/* Product summary card */}
              <div className="flex items-center gap-4 rounded-2xl border border-white/10 bg-white/5 p-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500/30 to-indigo-500/30 border border-white/10 text-amber-300">
                  <Sparkles className="h-6 w-6" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-white">{product.name}</p>
                  <p className="mt-0.5 text-xs text-slate-400">{product.subtitle}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-mono text-base font-bold text-amber-300">{product.priceCoins} Coins</p>
                  <p className="font-mono text-xs text-slate-400">{formatMmk(getProductMmk(product))}</p>
                </div>
              </div>

              {/* Delivery target input auto-linked to Telegram account */}
              <div className="space-y-1.5">
                <label htmlFor="target-input" className="block text-xs font-medium text-slate-300">
                  {t.checkoutTargetLabel}
                </label>
                <div className="relative">
                  <MessageCircle className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    id="target-input"
                    type="text"
                    value={targetAccount}
                    onChange={(e) => setTargetAccount(e.target.value)}
                    placeholder="@username"
                    className="w-full rounded-2xl border border-white/10 bg-slate-950/60 py-3 pl-10 pr-4 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                  />
                </div>
                <p className="text-[11px] text-slate-400">
                  {t.checkoutTargetHintPrefix}
                  <span className="text-cyan-300">@{userProfile.username}</span>
                  {t.checkoutTargetHintSuffix}
                </p>
              </div>

              {insufficientError && (
                <div className="rounded-2xl border border-rose-500/30 bg-rose-950/30 p-3.5 text-xs text-rose-300 flex items-center justify-between">
                  <span>
                    ❌ {t.checkoutInsufficientPrefix} {userProfile.balanceCoins} Coins)
                  </span>
                </div>
              )}

              <div className="pt-2">
                <button
                  type="button"
                  onClick={handlePayWithCoin}
                  className="w-full rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-indigo-600 py-4 text-sm font-bold text-white shadow-xl shadow-amber-500/20 active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-2"
                >
                  <Coins className="h-4 w-4" />
                  <span>
                    {t.checkoutBuyBtnPrefix}
                    {product.priceCoins}
                    {t.checkoutBuyBtnSuffix}
                  </span>
                </button>
                <p className="mt-2.5 text-center text-[11px] text-slate-400">{t.checkoutNote}</p>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

