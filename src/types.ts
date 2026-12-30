export interface ProductItem {
  id: string;
  category: 'telegram' | 'stars' | 'ton' | 'crypto' | 'boost' | (string & {});
  name: string;
  subtitle: string;
  priceUsd: number;
  priceMmk?: number;
  priceTon: number;
  priceCoins: number;
  badge?: string;
  popular?: boolean;
  imageKeyword: string;
  description: string;
  features: string[];
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  productName: string;
  category: string;
  buyerUserKey?: string;
  buyerTelegramUsername: string;
  buyerTelegramId: string;
  targetUsernameOrNumber: string;
  amountUsd: number;
  amountMmk?: number;
  amountTon: number;
  amountCoins: number;
  paymentMethod: 'coin' | 'ton' | 'usdt' | 'telegram-stars';
  status: 'pending' | 'completed' | 'cancelled';
  createdAt: string;
  notes?: string;
}

export interface StoreStats {
  totalRevenueUsd: number;
  totalRevenueMmk?: number;
  totalOrders: number;
  activeProducts: number;
  completedRate: number;
}

export type WallpaperPreset = 'aurora' | 'sunset' | 'ocean' | 'emerald' | 'midnight' | 'custom';
export type AppLanguage = 'my' | 'en';
export type StatAccent = 'emerald' | 'cyan' | 'indigo' | 'amber' | 'rose';

export interface TopStatItem {
  id: string;
  labelMy: string;
  labelEn: string;
  value?: string;
  accent: StatAccent;
  builtinKey?: 'revenue' | 'orders' | 'products' | 'rate';
}

export interface StoreCategoryItem {
  id: string;
  labelMy: string;
  labelEn: string;
  isBuiltin?: boolean;
}

export interface PaymentAccountItem {
  id: string;
  providerName: string;
  accountNumber: string;
  accountName: string;
}

export interface BannedUserRecord {
  id: string;
  telegramId?: string;
  username?: string;
  fullName?: string;
  reason?: string;
  bannedAt: string;
}

export interface TopupRequest {
  id: string;
  requestNumber: string;
  buyerUserKey?: string;
  buyerTelegramId: string;
  buyerTelegramUsername: string;
  buyerFullName: string;
  coins: number;
  priceKyat: number;
  provider: string;
  transactionRef: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  reviewedAt?: string;
  note?: string;
}

export interface UserPersonalSettings {
  userKey: string;
  telegramId: string;
  username: string;
  fullName: string;
  phone: string;
  language: AppLanguage;
  photoUrl?: string;
  updatedAt: string;
}

export interface UserProfile {
  telegramId: string;
  username: string;
  fullName: string;
  balanceCoins: number;
  balanceTon: number;
  balanceStars: number;
  phone: string;
  isOwner: boolean;
  supportLink: string;
  supportGroupLink?: string;
  storeName: string;
  storeLogoEmoji: string;
  storeLogoImageUrl?: string;
  photoUrl?: string;
  wallpaperPreset?: WallpaperPreset;
  wallpaperImageUrl?: string;
  loginBgPreset?: WallpaperPreset;
  loginBgImageUrl?: string;
  language?: AppLanguage;
  ownerPasswordHash?: string;
  ownerStatsItems?: TopStatItem[];
  storeCategories?: StoreCategoryItem[];
  paymentAccounts?: PaymentAccountItem[];
  coinPackages?: CoinTopupPackage[];
  bannedUsers?: BannedUserRecord[];
}

export interface CoinTopupPackage {
  id: string;
  coins: number;
  priceKyat: number;
  bonus?: string;
}

export const COIN_PACKAGES: CoinTopupPackage[] = [
  { id: 'c1', coins: 100, priceKyat: 3500 },
  { id: 'c2', coins: 300, priceKyat: 10000, bonus: '၁၀% ပိုရသည်' },
  { id: 'c3', coins: 600, priceKyat: 19000, bonus: '၁၅% ပိုရသည်' },
  { id: 'c4', coins: 1200, priceKyat: 36000, bonus: '၂၀% ပိုရသည်' },
  { id: 'c5', coins: 3000, priceKyat: 85000, bonus: '၃၀% ပိုရသည် (VIP)' },
];

export interface UserWalletRecord {
  userKey: string;
  telegramId: string;
  username: string;
  fullName: string;
  balanceCoins: number;
  balanceTon: number;
  balanceStars: number;
  updatedAt: string;
}

export interface CoinLedgerEntry {
  id: string;
  txKey: string;
  userKey: string;
  telegramId: string;
  username: string;
  delta: number;
  balanceBefore: number;
  balanceAfter: number;
  kind: 'topup_approve' | 'owner_adjust' | 'purchase' | 'refund';
  refId?: string;
  note?: string;
  createdAt: string;
}

