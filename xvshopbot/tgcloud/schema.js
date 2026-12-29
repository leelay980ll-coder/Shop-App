import { table, integer, text, real, boolean, json, index, sql } from 'sdk/db';

export const botUsers = table(
  'bot_users',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    tgId: integer('tg_id').unique().notNull(),
    username: text('username').default(''),
    fullName: text('full_name').notNull(),
    balanceCoins: integer('balance_coins').notNull().default(0),
    isOwner: boolean('is_owner').notNull().default(false),
    isBanned: boolean('is_banned').notNull().default(false),
    banReason: text('ban_reason').default(''),
    createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(unixepoch())`),
    updatedAt: integer('updated_at', { mode: 'timestamp' }).default(sql`(unixepoch())`),
  },
  (t) => ({
    usernameIdx: index('idx_bot_users_username').on(t.username),
    bannedIdx: index('idx_bot_users_banned').on(t.isBanned),
  })
);

export const products = table(
  'products',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    slug: text('slug').unique().notNull(),
    category: text('category').notNull(),
    name: text('name').notNull(),
    subtitle: text('subtitle').notNull().default(''),
    priceUsd: real('price_usd').notNull().default(0),
    priceTon: real('price_ton').notNull().default(0),
    priceCoins: integer('price_coins').notNull().default(0),
    badge: text('badge').default(''),
    popular: boolean('popular').notNull().default(false),
    description: text('description').notNull().default(''),
    features: json('features').notNull(),
    active: boolean('active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => ({
    categoryIdx: index('idx_products_category').on(t.category, t.active),
  })
);

export const coinPackages = table(
  'coin_packages',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    slug: text('slug').unique().notNull(),
    coins: integer('coins').notNull(),
    priceKyat: integer('price_kyat').notNull(),
    bonus: text('bonus').default(''),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => ({
    sortIdx: index('idx_coin_packages_sort').on(t.sortOrder),
  })
);

export const paymentAccounts = table(
  'payment_accounts',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    slug: text('slug').unique().notNull(),
    providerName: text('provider_name').notNull(),
    accountNumber: text('account_number').notNull(),
    accountName: text('account_name').notNull(),
    active: boolean('active').notNull().default(true),
  }
);

export const orders = table(
  'orders',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    orderNumber: text('order_number').unique().notNull(),
    buyerTgId: integer('buyer_tg_id').notNull(),
    buyerUsername: text('buyer_username').notNull().default(''),
    productSlug: text('product_slug').notNull().default(''),
    productName: text('product_name').notNull(),
    category: text('category').notNull().default('general'),
    amountCoins: integer('amount_coins').notNull().default(0),
    amountUsd: real('amount_usd').notNull().default(0),
    paymentMethod: text('payment_method').notNull().default('coin'),
    targetInfo: text('target_info').notNull().default(''),
    status: text('status').notNull().default('pending'),
    notes: text('notes').default(''),
    createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(unixepoch())`),
  },
  (t) => ({
    buyerIdx: index('idx_orders_buyer').on(t.buyerTgId, t.createdAt),
    statusIdx: index('idx_orders_status').on(t.status),
  })
);

export const topupRequests = table(
  'topup_requests',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    requestNumber: text('request_number').unique().notNull(),
    buyerTgId: integer('buyer_tg_id').notNull(),
    buyerUsername: text('buyer_username').notNull().default(''),
    buyerFullName: text('buyer_full_name').notNull().default(''),
    coins: integer('coins').notNull(),
    priceKyat: integer('price_kyat').notNull(),
    provider: text('provider').notNull(),
    transactionRef: text('transaction_ref').notNull(),
    status: text('status').notNull().default('pending'),
    note: text('note').default(''),
    createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(unixepoch())`),
    reviewedAt: integer('reviewed_at', { mode: 'timestamp' }),
  },
  (t) => ({
    buyerTopupIdx: index('idx_topup_buyer').on(t.buyerTgId),
    statusTopupIdx: index('idx_topup_status').on(t.status),
  })
);

export const storeSettings = table('store_settings', {
  key: text('key').primaryKey(),
  value: json('value').notNull(),
});

export const coinLedger = table(
  'coin_ledger',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    txKey: text('tx_key').unique().notNull(),
    tgId: integer('tg_id').notNull(),
    delta: integer('delta').notNull(),
    balanceBefore: integer('balance_before').notNull(),
    balanceAfter: integer('balance_after').notNull(),
    kind: text('kind').notNull(),
    refId: text('ref_id').notNull().default(''),
    note: text('note').default(''),
    createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(unixepoch())`),
  },
  (t) => ({
    tgCreatedIdx: index('idx_coin_ledger_tg').on(t.tgId, t.createdAt),
  })
);

