import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock3,
  Coins,
  Copy,
  Smartphone,
  XCircle,
} from 'lucide-react';
import {
  type AppLanguage,
  type TopupRequest,
  type UserProfile,
} from '../types';
import type { CreateTopupInput } from '../utils/topupLogic';
import { getTranslations } from '../utils/i18n';
import {
  formatPaymentAccountDisplay,
  getEffectiveCoinPackages,
  getEffectivePaymentAccounts,
  resolvePaymentProviderLabel,
} from '../utils/storeConfig';
import { doesRecordBelongToUser } from '../utils/userWalletDb';

interface CoinTopupModalProps {
  userProfile: UserProfile;
  topupRequests: TopupRequest[];
  lang?: AppLanguage;
  onClose: () => void;
  onSubmitTopupRequest: (input: CreateTopupInput) => TopupRequest;
}

export function CoinTopupModal({
  userProfile,
  topupRequests,
  lang = 'my',
  onClose,
  onSubmitTopupRequest,
}: CoinTopupModalProps) {
  const paymentAccounts = useMemo(
    () => getEffectivePaymentAccounts(userProfile.paymentAccounts),
    [userProfile.paymentAccounts]
  );
  const coinPackages = useMemo(
    () => getEffectiveCoinPackages(userProfile.coinPackages),
    [userProfile.coinPackages]
  );
  const [selectedPkgId, setSelectedPkgId] = useState<string>(
    () => coinPackages[1]?.id || coinPackages[0]?.id || 'c1'
  );
  const [paymentProviderId, setPaymentProviderId] = useState<string>(
    () => paymentAccounts[0]?.id || 'kpay'
  );
  const [transactionRef, setTransactionRef] = useState('');
  const [submittedRequest, setSubmittedRequest] = useState<TopupRequest | null>(null);
  const [copied, setCopied] = useState(false);

  const t = getTranslations(lang);
  const selectedPkg =
    coinPackages.find((pkg) => pkg.id === selectedPkgId) || coinPackages[0];
  const activeAccountObj =
    paymentAccounts.find((acc) => acc.id === paymentProviderId) ||
    paymentAccounts[0] || { id: '', providerName: '', accountNumber: '', accountName: '' };
  const activeAccountDisplay = formatPaymentAccountDisplay(activeAccountObj);
  const activeCopyText = activeAccountObj.accountNumber.trim() || activeAccountDisplay;

  const userRecentRequests = useMemo(
    () =>
      topupRequests
        .filter((req) => doesRecordBelongToUser(req, userProfile))
        .slice(0, 4),
    [topupRequests, userProfile]
  );

  const handleCopy = () => {
    try {
      navigator.clipboard?.writeText(activeCopyText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* ignore */
    }
  };

  const handleSubmitTopup = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedRef = transactionRef.trim();
    if (!cleanedRef || !activeAccountObj.accountNumber.trim()) return;
    const req = onSubmitTopupRequest({
      buyerTelegramId: userProfile.telegramId,
      buyerTelegramUsername: userProfile.username,
      buyerFullName: userProfile.fullName,
      coins: selectedPkg.coins,
      priceKyat: selectedPkg.priceKyat,
      provider: activeAccountObj.id,
      transactionRef: cleanedRef,
    });
    setSubmittedRequest(req);
    setTransactionRef('');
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

      <div className="relative z-10 w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-white/20 bg-slate-900/95 p-6 text-slate-100 shadow-2xl backdrop-blur-2xl max-h-[90vh] overflow-y-auto">
        <div className="mx-auto mb-4 h-1 w-12 rounded-full bg-slate-700 sm:hidden" />

        {submittedRequest ? (
          <div className="py-8 text-center space-y-4" data-testid="topup-pending-confirmation">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/35">
              <Clock3 className="h-8 w-8" />
            </div>
            <h3 className="text-xl font-bold tracking-tight text-white">{t.topupPendingTitle}</h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              {t.topupPendingSubPrefix}{' '}
              <span className="font-mono font-bold text-amber-300">
                +{submittedRequest.coins} Coins
              </span>{' '}
              {t.topupPendingSubSuffix}
            </p>
            <div className="rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">{t.topupPendingRefLabel}</span>
                <span className="font-mono font-bold text-cyan-300">
                  {submittedRequest.requestNumber}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Slip / Ref:</span>
                <span className="font-mono text-white">{submittedRequest.transactionRef}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">{lang === 'en' ? 'Status:' : 'အခြေအနေ:'}</span>
                <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                  {t.topupStatusPending}
                </span>
              </div>
            </div>
            <div className="pt-3">
              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-2xl bg-gradient-to-r from-amber-500 to-orange-600 py-3.5 text-sm font-semibold text-white shadow-lg active:scale-95 transition-all cursor-pointer"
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
                <h3 className="text-lg font-bold tracking-tight text-white">{t.topupTitle}</h3>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-3 py-1 font-mono text-xs font-semibold text-amber-300 border border-amber-500/25">
                <Coins className="h-3.5 w-3.5" />
                {t.checkoutBalancePrefix} {userProfile.balanceCoins}
              </span>
            </div>

            <div className="mt-5 space-y-5">
              {/* Package selector */}
              <div className="space-y-2">
                <label className="block text-xs font-medium text-slate-300">{t.topupSelectPkg}</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5" data-testid="topup-coin-packages">
                  {coinPackages.map((pkg) => {
                    const active = selectedPkg.id === pkg.id;
                    return (
                      <button
                        key={pkg.id}
                        type="button"
                        onClick={() => setSelectedPkgId(pkg.id)}
                        className={`flex flex-col items-center rounded-2xl border p-3 transition-all cursor-pointer ${
                          active
                            ? 'border-amber-500 bg-amber-500/15 shadow-lg shadow-amber-500/10 text-white'
                            : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        <span className="font-mono text-base font-bold text-amber-300 flex items-center gap-1">
                          <Coins className="h-4 w-4" /> {pkg.coins}
                        </span>
                        <span className="mt-1 font-mono text-xs font-semibold">
                          {pkg.priceKyat.toLocaleString()} {t.topupCurrency}
                        </span>
                        {pkg.bonus && <span className="mt-0.5 text-[9px] text-cyan-300">{pkg.bonus}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Payment provider buttons (owner-editable) */}
              <div className="space-y-2">
                <label className="block text-xs font-medium text-slate-300">{t.topupSelectMethod}</label>
                <div className="grid grid-cols-2 gap-3" data-testid="topup-payment-methods">
                  {paymentAccounts.map((acc, idx) => {
                    const isSelected = activeAccountObj.id === acc.id;
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => setPaymentProviderId(acc.id)}
                        className={`flex items-center justify-center gap-2 rounded-2xl border p-3 transition-all cursor-pointer font-semibold text-sm ${
                          isSelected
                            ? idx % 2 === 0
                              ? 'border-cyan-500 bg-cyan-500/20 text-white shadow-md'
                              : 'border-indigo-500 bg-indigo-500/20 text-white shadow-md'
                            : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        <Smartphone
                          className={`h-4 w-4 shrink-0 ${
                            idx % 2 === 0 ? 'text-cyan-400' : 'text-indigo-400'
                          }`}
                        />
                        <span className="truncate">{acc.providerName}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Transfer details box */}
              <div className="rounded-2xl border border-amber-500/30 bg-amber-950/20 p-4 space-y-3">
                <div className="flex items-center justify-between text-xs text-amber-300 font-semibold">
                  <span>{t.topupTransferTo}</span>
                  <span className="font-mono">
                    {selectedPkg.priceKyat.toLocaleString()} {t.topupCurrency}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-950 px-3 py-2.5">
                  <div className="min-w-0">
                    <p
                      data-testid="topup-active-account"
                      className="truncate font-mono text-xs font-semibold text-white"
                    >
                      {activeAccountDisplay}
                    </p>
                    <p className="text-[10.5px] text-slate-400">{activeAccountObj.providerName}</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-white/20 cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>{copied ? t.topupCopiedBtn : t.topupCopyBtn}</span>
                  </button>
                </div>
              </div>

              {/* Transaction Ref Input */}
              <form onSubmit={handleSubmitTopup} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-300">{t.topupRefLabel}</label>
                  <input
                    type="text"
                    required
                    data-testid="topup-ref-input"
                    value={transactionRef}
                    onChange={(e) => setTransactionRef(e.target.value)}
                    placeholder={t.topupRefPlaceholder}
                    className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 font-mono text-sm text-white placeholder:text-slate-600 focus:border-amber-500 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  data-testid="topup-submit-btn"
                  disabled={!activeAccountObj.accountNumber.trim()}
                  className="w-full rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-indigo-600 py-3.5 text-sm font-bold text-white shadow-xl shadow-amber-500/20 active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-40"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {t.topupSubmitPrefix}
                    {selectedPkg.coins}
                    {t.topupSubmitMid}
                    {t.topupSubmitSuffix}
                  </span>
                </button>
              </form>

              {/* Recent Top-up Requests List */}
              {userRecentRequests.length > 0 && (
                <div className="space-y-2 border-t border-white/10 pt-4">
                  <p className="text-xs font-semibold text-slate-300">{t.topupRecentTitle}</p>
                  <div className="space-y-2">
                    {userRecentRequests.map((req) => (
                      <div
                        key={req.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-mono font-bold text-white">
                            {req.requestNumber} · +{req.coins} Coins
                          </p>
                          <p className="font-mono text-[10.5px] text-slate-400">
                            {resolvePaymentProviderLabel(req.provider, paymentAccounts)} · Ref {req.transactionRef}
                          </p>
                        </div>
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            req.status === 'approved'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : req.status === 'rejected'
                              ? 'bg-rose-500/20 text-rose-300'
                              : 'bg-amber-500/20 text-amber-300'
                          }`}
                        >
                          {req.status === 'approved' ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : req.status === 'rejected' ? (
                            <XCircle className="h-3 w-3" />
                          ) : (
                            <Clock3 className="h-3 w-3" />
                          )}
                          <span>
                            {req.status === 'approved'
                              ? t.topupStatusApproved
                              : req.status === 'rejected'
                              ? t.topupStatusRejected
                              : t.topupStatusPending}
                          </span>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
