import type { OrderRecord, ProductItem, StoreStats } from '../types';

export const INITIAL_PRODUCTS: ProductItem[] = [
  {
    id: 'prod-1',
    category: 'telegram',
    name: 'Telegram ပရီမီယံ (၁ နှစ်)',
    subtitle: 'တရားဝင် လက်ဆောင်လင့်ခ် · ချက်ချင်းရရှိမည်',
    priceUsd: 28.5,
    priceTon: 4.8,
    priceCoins: 580,
    badge: 'အကောင်းဆုံး',
    popular: true,
    imageKeyword: 'telegram_premium_star_gift',
    description:
      '4GB တင်နိုင်ခြင်း၊ ၂ ဆပိုမြန်သော ဒေါင်းလုပ်ဆွဲအား၊ သီးသန့်စတစ်ကာများ၊ အသံကိုစာသားပြောင်းလဲခြင်းနှင့် Verified Profile အပြာရောင်တံဆိပ်ကို ရယူလိုက်ပါ။',
    features: [
      '@BotFather / Gift Link ဖြင့် ချက်ချင်းပို့ပေးသည်',
      'အကောင့်ဝင်စရာမလိုပါ (Username/Link ဖြင့် ပို့သည်)',
      '၁ နှစ်တိတိ တရားဝင် အာမခံချက်',
      '၂၄ နာရီ ဝန်ဆောင်မှု',
    ],
  },
  {
    id: 'prod-2',
    category: 'stars',
    name: 'Telegram စတား (၅၀၀ Stars)',
    subtitle: 'ချန်နယ် Tips နှင့် မီနီအက်ပ်များအတွက်',
    priceUsd: 11.0,
    priceTon: 1.9,
    priceCoins: 220,
    badge: 'ရေပန်းစား',
    popular: true,
    imageKeyword: 'telegram_stars_glow',
    description:
      'ဖန်တီးရှင်များကို အားပေးရန်၊ ပရီမီယံ မီနီအက်ပ်ဝန်ဆောင်မှုများကို ဖွင့်လှစ်ရန် Telegram Stars လက်ကျန်ကို ချက်ချင်းဖြည့်သွင်းပါ။',
    features: [
      'အကောင့်ထဲသို့ ချက်ချင်းဝင်ရောက်မည်',
      'လုံခြုံစိတ်ချရသော တရားဝင်လွှဲပြောင်းမှု',
      'ဘော့နှင့် မီနီအက်ပ်အားလုံးတွင် သုံးနိုင်သည်',
    ],
  },
  {
    id: 'prod-3',
    category: 'stars',
    name: 'Telegram စတား (၂,၅၀၀ Stars)',
    subtitle: 'အထူးပက်ကေ့ချ် · ၁၅% ပိုမိုသက်သာသည်',
    priceUsd: 49.0,
    priceTon: 8.2,
    priceCoins: 980,
    badge: '$8 သက်သာမည်',
    popular: false,
    imageKeyword: 'telegram_stars_mega_bundle',
    description:
      'ချန်နယ်ပိုင်ရှင်များနှင့် ကွန်မြူနတီခေါင်းဆောင်များအတွက် အထူးသင့်လျော်သော စတား အစုအဝေးကြီး။',
    features: [
      'စတား ၂,၅၀၀ ချက်ချင်းထည့်ပေးသည်',
      'VIP ဖောက်သည်ဝန်ဆောင်မှု',
      'လက်ဆောင်ပေးပွဲ တူးလ်များပါဝင်သည်',
    ],
  },
  {
    id: 'prod-4',
    category: 'ton',
    name: 'TON ခရစ်စတယ် (၁၀ TON)',
    subtitle: 'The Open Network · ဓာတ်ငွေ့ခနှင့် ရောင်းဝယ်ရန်',
    priceUsd: 58.0,
    priceTon: 10.0,
    priceCoins: 1150,
    badge: 'ဟော့',
    popular: true,
    imageKeyword: 'ton_crypto_coin_glow',
    description:
      'သင့် Tonkeeper သို့မဟုတ် Telegram ပိုက်ဆံအိတ်သို့ TON ကို တိုက်ရိုက်လွှဲပြောင်းပေးပါသည်။',
    features: [
      'ပိုက်ဆံအိတ်ထဲသို့ ချက်ချင်းရောက်မည်',
      'ဝန်ဆောင်ခ အလွန်သက်သာသည်',
      'ဘလောက်ချိန်းဖြင့် လုံခြုံစွာလွှဲသည်',
    ],
  },
  {
    id: 'prod-5',
    category: 'telegram',
    name: 'ကိုယ်ပိုင် Telegram Bot (Source Code)',
    subtitle: 'အသင့်သုံး ရှော့ပင်း သို့မဟုတ် ကွန်မြူနတီ Bot',
    priceUsd: 85.0,
    priceTon: 14.5,
    priceCoins: 1700,
    badge: 'အထူးရွေးချယ်မှု',
    popular: false,
    imageKeyword: 'telegram_custom_bot_code',
    description:
      'အလိုအလျောက် ပစ္စည်းရောင်းဝယ်နိုင်သော ဘော့စနစ်၊ ငွေပေးချေမှုခလုတ်များနှင့် အက်ဒမင်ဘုတ်အပြည့်အစုံပါဝင်သော ကိုယ်ပိုင်ဘော့ဆော့ဖ်ဝဲ။',
    features: [
      'TypeScript / Node.js ကုတ်အပြည့်အစုံ',
      'ငွေပေးချေမှု ခလုတ်များ အသင့်ပါဝင်',
      'တပ်ဆင်ပုံ အသေးစိတ်လမ်းညွှန်',
      'သက်တမ်းတစ်လျှောက် အခမဲ့ အပ်ဒိတ်',
    ],
  },
  {
    id: 'prod-6',
    category: 'boost',
    name: 'ချန်နယ် Boost (၁ လ · ၄ ခု)',
    subtitle: 'စတိုရီတင်ရန်နှင့် Custom Reactions အတွက်',
    priceUsd: 19.0,
    priceTon: 3.2,
    priceCoins: 380,
    badge: 'မြန်ဆန်',
    popular: false,
    imageKeyword: 'telegram_channel_boost_glow',
    description:
      'သင့်ချန်နယ်ကို အဆင့်မြှင့်တင်ပြီး စတိုရီများတင်ခြင်း၊ စိတ်ကြိုက်အီမိုဂျီများနှင့် မဲဆွယ်မှုများ ပြုလုပ်နိုင်ပါပြီ။',
    features: [
      'Boost ၄ ခု ချက်ချင်းကျရောက်မည်',
      'ရက် ၃၀ တိတိ အကျုံးဝင်သည်',
      'စိတ်ချရသော Boost အကောင့်များ',
    ],
  },
];

export const INITIAL_ORDERS: OrderRecord[] = [
  {
    id: 'ord-101',
    orderNumber: 'TG-94821',
    productName: 'Telegram ပရီမီယံ (၁ နှစ်)',
    category: 'telegram',
    buyerTelegramUsername: 'kyaw_zin_win',
    buyerTelegramId: '98471022',
    targetUsernameOrNumber: '@kyaw_zin_win',
    amountUsd: 28.5,
    amountTon: 4.8,
    amountCoins: 580,
    paymentMethod: 'coin',
    status: 'completed',
    createdAt: new Date(Date.now() - 36 * 60 * 1000).toISOString(),
    notes: 'Coin ဖြင့် ဝယ်ယူပြီး လက်ဆောင်လင့်ခ် ပို့ပြီးပါပြီ။',
  },
];

export const INITIAL_STATS: StoreStats = {
  totalRevenueUsd: 1425.5,
  totalOrders: 48,
  activeProducts: 6,
  completedRate: 98.2,
};
