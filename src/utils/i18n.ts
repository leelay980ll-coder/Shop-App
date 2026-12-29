import type { AppLanguage } from '../types';

export interface Translations {
  // Nav
  navStore: string;
  navOrders: string;
  navProfile: string;

  // Header
  topupAria: string;
  ownerAria: string;
  ownerShort: string;
  langToggleLabel: string;

  // Store Hero
  heroBadge: string;
  heroTitleStart: string;
  heroTitleAccent: string;
  heroGreeting: string;
  heroBalancePrefix: string;
  heroBalanceSuffix: string;
  heroCta: string;

  // Catalog
  searchPlaceholder: string;
  emptySearchTitle: string;
  emptySearchSub: string;
  buyNow: string;
  coinsLabel: string;

  // Orders Tab
  ordersTitle: string;
  ordersAccountPrefix: string;
  ordersAccountSuffix: string;
  ordersEmpty: string;
  ordersDeliverTo: string;
  statusCompleted: string;
  statusPending: string;
  statusCancelled: string;

  // Profile Tab
  editBtn: string;
  coinBalanceLabel: string;
  topupShortBtn: string;
  phoneLabel: string;
  accountStatusLabel: string;
  accountVerified: string;
  supportLabel: string;
  languageLabel: string;

  // Profile Edit Modal
  editModalTitle: string;
  editModalSub: string;
  fullNameLabel: string;
  usernameLabel: string;
  cancelBtn: string;
  saveBtn: string;
  closeAria: string;

  // PIN Modal
  pinTitle: string;
  pinSub: string;
  pinPlaceholder: string;
  pinError: string;
  confirmBtn: string;

  // Checkout Modal
  checkoutTitle: string;
  checkoutBackAria: string;
  checkoutBalancePrefix: string;
  checkoutTargetLabel: string;
  checkoutTargetHintPrefix: string;
  checkoutTargetHintSuffix: string;
  checkoutInsufficientPrefix: string;
  checkoutBuyBtnPrefix: string;
  checkoutBuyBtnSuffix: string;
  checkoutNote: string;
  checkoutSuccessTitle: string;
  checkoutSuccessSubPrefix: string;
  checkoutSuccessSubSuffix: string;
  checkoutProductLabel: string;
  checkoutRecipientLabel: string;
  checkoutAmountLabel: string;
  backToStoreBtn: string;

  // Topup Modal
  topupTitle: string;
  topupSelectPkg: string;
  topupCurrency: string;
  topupSelectMethod: string;
  topupTransferTo: string;
  topupCopyBtn: string;
  topupCopiedBtn: string;
  topupRefLabel: string;
  topupRefPlaceholder: string;
  topupSubmitPrefix: string;
  topupSubmitMid: string;
  topupSubmitSuffix: string;
  topupSuccessTitle: string;
  topupSuccessSubPrefix: string;
  topupSuccessSubSuffix: string;

  // Owner Dashboard
  ownerDashTitle: string;
  ownerDashSub: string;
  ownerLogoutBtn: string;
  ownerTabOrders: string;
  ownerTabProducts: string;
  ownerTabAdd: string;
  ownerTabSettings: string;
  ownerOrdersEmpty: string;
  ownerBuyerLabel: string;
  ownerRecipientLabel: string;
  ownerApproveBtn: string;
  ownerMarkPendingBtn: string;
  ownerAddNameLabel: string;
  ownerAddNamePh: string;
  ownerAddPriceLabel: string;
  ownerAddCategoryLabel: string;
  ownerAddBadgeLabel: string;
  ownerAddBadgePh: string;
  ownerAddSubLabel: string;
  ownerAddSubPh: string;
  ownerAddDescLabel: string;
  ownerAddDescPh: string;
  ownerAddSubmitBtn: string;
  ownerAddSuccess: string;
  ownerSettingsShopName: string;
  ownerSettingsLogo: string;
  ownerSettingsSupport: string;
  ownerSettingsLanguage: string;
  ownerSettingsWallpaper: string;
  ownerSettingsRemoveImg: string;
  ownerSettingsUploadImg: string;
  ownerSettingsImgUrlPh: string;
  ownerSettingsStatsTitle: string;
  ownerSettingsStatsAdd: string;
  ownerSettingsStatsPhMy: string;
  ownerSettingsStatsPhEn: string;
  ownerSettingsStatsPhVal: string;
  ownerSettingsStatsReset: string;
  ownerSettingsCatsTitle: string;
  ownerSettingsCatsAdd: string;
  ownerSettingsCatsPhMy: string;
  ownerSettingsCatsPhEn: string;
  ownerSettingsPaymentsTitle: string;
  ownerSettingsPaymentsAdd: string;
  ownerSettingsPaymentsProviderPh: string;
  ownerSettingsPaymentsNumberPh: string;
  ownerSettingsPaymentsHolderPh: string;
  ownerSettingsSaveBtn: string;
  ownerSettingsSavedMsg: string;
  ownerSettingsTunerBtn: string;

  // Login Page
  loginLoadingLabel: string;
  loginReadyLabel: string;
  loginSubtitle: string;
  loginNamePh: string;
  loginUsernamePh: string;
  loginEnterBtn: string;
  loginWaitBtn: string;
  loginTgRequiredTitle: string;
  loginTgRequiredSub: string;
  loginTgOpenBtn: string;
  loginTgVerifiedBadge: string;
  logoutToLoginLabel: string;
  logoutToLoginBtn: string;

  // Topup Approval Workflow
  topupPendingTitle: string;
  topupPendingSubPrefix: string;
  topupPendingSubSuffix: string;
  topupPendingRefLabel: string;
  topupRecentTitle: string;
  topupStatusPending: string;
  topupStatusApproved: string;
  topupStatusRejected: string;
  ownerTabTopups: string;
  ownerTopupsEmpty: string;
  ownerTopupApproveBtn: string;
  ownerTopupRejectBtn: string;
  ownerManualCoinTitle: string;
  ownerManualCoinAmountPh: string;
  ownerManualCoinAddBtn: string;
  ownerManualCoinSubBtn: string;

  // Login Background & Bot Guide & Backup
  ownerSettingsLoginBgTitle: string;
  ownerSettingsLoginBgUpload: string;
  ownerSettingsBotGuideTitle: string;
  ownerSettingsBotStep1: string;
  ownerSettingsBotStep2: string;
  ownerSettingsBotStep3: string;
  ownerSettingsCopyUrl: string;
  ownerSettingsDbTitle: string;
  ownerSettingsExportBtn: string;
  ownerSettingsImportBtn: string;
  ownerSettingsDbImported: string;
  ownerSettingsDbInvalid: string;
}

const MY: Translations = {
  navStore: 'စတိုး',
  navOrders: 'အော်ဒါ',
  navProfile: 'ကိုယ်ပိုင်',

  topupAria: 'Coin ထပ်ဖြည့်မည်',
  ownerAria: 'ပိုင်ရှင် ထိန်းချုပ်ခွင့်',
  ownerShort: 'ပိုင်ရှင်',
  langToggleLabel: 'EN',

  heroBadge: 'KPay & Wave Pay ဖြင့် Coin ဝယ်ယူ၍ ချက်ချင်းဝယ်ပါ',
  heroTitleStart: 'Telegram Premium, Stars နှင့် TON ကို',
  heroTitleAccent: 'Coin ဖြင့် ဝယ်ယူပါ',
  heroGreeting: 'မင်္ဂလာပါ',
  heroBalancePrefix: 'လက်ကျန်',
  heroBalanceSuffix: 'ရှိပါသည်။',
  heroCta: 'KPay / Wave ဖြင့် Coin ထပ်ဖြည့်မည်',

  searchPlaceholder: 'ပစ္စည်းများ ရှာဖွေရန်...',
  emptySearchTitle: 'ရှာမတွေ့ပါ။',
  emptySearchSub: 'အခြားအမျိုးအစားသို့ ပြောင်းလဲကြည့်ရှုပါ။',
  buyNow: 'ဝယ်မည်',
  coinsLabel: 'Coins',

  ordersTitle: 'သင့်ရဲ့ အော်ဒါမှတ်တမ်းများ',
  ordersAccountPrefix: 'အကောင့်:',
  ordersAccountSuffix: 'ဖြင့် ဝယ်ယူခဲ့သော အော်ဒါများ',
  ordersEmpty: 'ယခု အကောင့်ဖြင့် ဝယ်ယူထားသော အော်ဒါ မရှိသေးပါ။',
  ordersDeliverTo: 'ပို့ဆောင်မည့်နေရာ:',
  statusCompleted: 'ပြီးမြောက်သည်',
  statusPending: 'စစ်ဆေးဆဲ',
  statusCancelled: 'ပယ်ဖျက်ပြီး',

  editBtn: 'ပြင်မည်',
  coinBalanceLabel: 'လက်ကျန် Coin ပမာဏ',
  topupShortBtn: '+ ဖြည့်မည်',
  phoneLabel: 'ဖုန်းနံပါတ်',
  accountStatusLabel: 'အကောင့်အခြေအနေ',
  accountVerified: 'အတည်ပြုပြီး',
  supportLabel: 'အကူအညီနှင့် ထောက်ပံ့မှု',
  languageLabel: 'ဘာသာစကား (Language)',

  editModalTitle: 'ကိုယ်ပိုင်အချက်အလက် ပြင်ဆင်ရန်',
  editModalSub: 'Telegram ပရိုဖိုင်ပုံ အလိုအလျောက် ချိတ်ဆက်ထားသည်',
  fullNameLabel: 'နာမည်အပြည့်အစုံ',
  usernameLabel: 'Telegram Username',
  cancelBtn: 'မလုပ်တော့ပါ',
  saveBtn: 'သိမ်းမည်',
  closeAria: 'ပိတ်ရန်',

  pinTitle: 'ပိုင်ရှင် အတည်ပြုခြင်း',
  pinSub: 'စတိုးကို စီမံရန် PIN နံပါတ် ထည့်ပါ',
  pinPlaceholder: 'PIN နံပါတ်ထည့်ပါ',
  pinError: 'PIN မှားယွင်းနေပါသည်။ ပြန်လည်ကြိုးစားပါ။',
  confirmBtn: 'အတည်ပြုမည်',

  checkoutTitle: 'Coin ဖြင့် ငွေပေးချေရန်',
  checkoutBackAria: 'နောက်သို့',
  checkoutBalancePrefix: 'လက်ကျန်:',
  checkoutTargetLabel: 'Telegram အကောင့် (သို့မဟုတ် ဖုန်းနံပါတ်)',
  checkoutTargetHintPrefix: 'သင့် Telegram အကောင့် (',
  checkoutTargetHintSuffix: ') သို့ တိုက်ရိုက်ရောက်ရှိမည်။',
  checkoutInsufficientPrefix: 'သင့်လက်ကျန် Coin မလုံလောက်ပါ။ (လက်ကျန်:',
  checkoutBuyBtnPrefix: 'Coin (',
  checkoutBuyBtnSuffix: ') ဖြင့် ချက်ချင်းဝယ်မည်',
  checkoutNote: 'ဝယ်ယူပြီးသည်နှင့် သင့်အကောင့်မှ Coin အလိုအလျောက် နှုတ်ယူသွားမည်ဖြစ်ပါသည်။',
  checkoutSuccessTitle: 'အော်ဒါ အောင်မြင်ပါပြီ!',
  checkoutSuccessSubPrefix: 'သင့်ရဲ့ အော်ဒါနံပါတ်',
  checkoutSuccessSubSuffix: 'ကို လက်ခံရရှိပါပြီ။ ၁ မိနစ်မှ ၃ မိနစ်အတွင်း ပို့ဆောင်ပေးပါမည်။',
  checkoutProductLabel: 'ပစ္စည်းအမည်',
  checkoutRecipientLabel: 'လက်ခံမည့်သူ',
  checkoutAmountLabel: 'ကျသင့်ငွေ',
  backToStoreBtn: 'စတိုးသို့ ပြန်ရန်',

  topupTitle: 'KPay & Wave ဖြင့် Coin ဝယ်မည်',
  topupSelectPkg: 'ဝယ်ယူမည့် Coin ပမာဏ ရွေးပါ',
  topupCurrency: 'ကျပ်',
  topupSelectMethod: 'ငွေလွှဲမည့် အကောင့် ရွေးပါ',
  topupTransferTo: 'ငွေလွှဲရမည့် အကောင့်',
  topupCopyBtn: 'ကူးရန်',
  topupCopiedBtn: 'ကူးပြီး',
  topupRefLabel: 'ငွေလွှဲပြီး Transaction ID (သို့) Slip နံပါတ်နောက်ဆုံး ၆ လုံး',
  topupRefPlaceholder: 'ဥပမာ။ 849201',
  topupSubmitPrefix: 'ငွေလွှဲပြီးကြောင်း အတည်ပြုမည် (',
  topupSubmitMid: ' Coins ရယူမည်',
  topupSubmitSuffix: ')',
  topupSuccessTitle: 'ငွေလွှဲ အတည်ပြုချက် ပေးပို့ပြီးပါပြီ!',
  topupSuccessSubPrefix: 'ပိုင်ရှင်မှ ငွေလွှဲလက်ခံမှုကို စစ်ဆေးအတည်ပြုပြီးသည်နှင့် သင့်အကောင့်ထဲသို့',
  topupSuccessSubSuffix: 'ကို အလိုအလျောက် ထည့်သွင်းပေးပြီး ဖြစ်ပါသည်။',

  ownerDashTitle: 'ပိုင်ရှင် ထိန်းချုပ်ခွင့် အကန့် (Owner Dashboard)',
  ownerDashSub: 'စတိုးအမည်၊ လိုဂို၊ Stats Bar၊ Wallpaper နှင့် ပစ္စည်းများ စီမံရန်',
  ownerLogoutBtn: 'ပိုင်ရှင်မုဒ် ပိတ်မည်',
  ownerTabOrders: 'အော်ဒါများ',
  ownerTabProducts: 'ပစ္စည်းစာရင်း',
  ownerTabAdd: 'ပစ္စည်းအသစ်',
  ownerTabSettings: 'ဆက်တင် & စတိုးအမည်',
  ownerOrdersEmpty: 'အော်ဒါများ မရှိသေးပါ။',
  ownerBuyerLabel: 'ဝယ်သူ:',
  ownerRecipientLabel: 'လက်ခံမည့်သူ:',
  ownerApproveBtn: 'အတည်ပြုမည်',
  ownerMarkPendingBtn: 'စစ်ဆေးဆဲ',
  ownerAddNameLabel: 'ပစ္စည်းအမည်',
  ownerAddNamePh: 'ဥပမာ။ Telegram Premium (6 လ)',
  ownerAddPriceLabel: 'ဈေးနှုန်း (USD $)',
  ownerAddCategoryLabel: 'အမျိုးအစား',
  ownerAddBadgeLabel: 'တံဆိပ် (Optional)',
  ownerAddBadgePh: 'ဥပမာ။ Hot / VIP',
  ownerAddSubLabel: 'ခေါင်းစဉ်ငယ် (Subtitle)',
  ownerAddSubPh: 'Official Gift Link',
  ownerAddDescLabel: 'အသေးစိတ် ဖော်ပြချက်',
  ownerAddDescPh: 'ပစ္စည်းဆိုင်ရာ အချက်အလက်များရေးရန်...',
  ownerAddSubmitBtn: 'စတိုးတွင် ထည့်သွင်းမည်',
  ownerAddSuccess: 'ပစ္စည်းအသစ်ကို စတိုးတွင် အောင်မြင်စွာ တင်ပြီးပါပြီ!',
  ownerSettingsShopName: 'စတိုးအမည် (Shop Name)',
  ownerSettingsLogo: 'စတိုးလိုဂို Emoji (Logo Emoji)',
  ownerSettingsSupport: 'အကူအညီ Telegram Channel (သို့) Group လင့်ခ်',
  ownerSettingsLanguage: 'ဘာသာစကား (မြန်မာ / English)',
  ownerSettingsWallpaper: 'App Wallpaper စိတ်ကြိုက်ပြင်ရန်',
  ownerSettingsRemoveImg: 'ပုံဖယ်ရှားမည်',
  ownerSettingsUploadImg: 'ဖုန်းထဲမှ Wallpaper ဓာတ်ပုံ ရွေးတင်မည်',
  ownerSettingsImgUrlPh: 'သို့မဟုတ် Wallpaper Image URL ထည့်ပါ (https://...)',
  ownerSettingsStatsTitle: 'အပေါ် Stats Bar ခေါင်းစဉ်များ ပြင်/ထည့်ရန်',
  ownerSettingsStatsAdd: '+ ခေါင်းစဉ်အသစ် ထည့်မည်',
  ownerSettingsStatsPhMy: 'မြန်မာခေါင်းစဉ်',
  ownerSettingsStatsPhEn: 'English Title',
  ownerSettingsStatsPhVal: 'တန်ဖိုး (Auto ဆို ချန်ထားပါ)',
  ownerSettingsStatsReset: 'မူလအတိုင်း',
  ownerSettingsCatsTitle: 'စတိုး Category Bar ခေါင်းစဉ်များ ပြင်/ထည့်ရန်',
  ownerSettingsCatsAdd: '+ Category အသစ် ထည့်မည်',
  ownerSettingsCatsPhMy: 'မြန်မာအမည်',
  ownerSettingsCatsPhEn: 'English Name',
  ownerSettingsPaymentsTitle: 'ငွေလက်ခံ Payment အကောင့်များ (ပြင် / ထည့် / ဖျက်ရန်)',
  ownerSettingsPaymentsAdd: '+ Payment အကောင့် ထည့်မည်',
  ownerSettingsPaymentsProviderPh: 'Payment အမည် (ဥပမာ KBZ Pay)',
  ownerSettingsPaymentsNumberPh: 'ဖုန်းနံပါတ် / အကောင့်နံပါတ်',
  ownerSettingsPaymentsHolderPh: 'အကောင့်ပိုင်ရှင် အမည်',
  ownerSettingsSaveBtn: 'စတိုး ဆက်တင်များကို သိမ်းဆည်းမည်',
  ownerSettingsSavedMsg: 'စတိုး ဆက်တင်များကို အောင်မြင်စွာ သိမ်းဆည်းပြီးပါပြီ!',
  ownerSettingsTunerBtn: 'Liquid Glass ချိန်ညှိခွက် ဖွင့်ရန်',

  loginLoadingLabel: 'စတိုးစနစ် ချိတ်ဆက်နေပါသည်...',
  loginReadyLabel: 'အဆင်သင့်ဖြစ်ပါပြီ! ဝင်ရောက်နိုင်ပါသည်',
  loginSubtitle: 'Telegram Premium, Stars & TON ကို Coin ဖြင့် လျင်မြန်စွာ ဝယ်ယူရန်',
  loginNamePh: 'သင့်နာမည်ထည့်ပါ',
  loginUsernamePh: 'Telegram username',
  loginEnterBtn: 'စတိုးထဲသို့ ဝင်ရောက်မည်',
  loginWaitBtn: 'ခေတ္တစောင့်ပါ...',
  loginTgRequiredTitle: 'Telegram အကောင့်ဖြင့်သာ ဝင်ရောက်နိုင်ပါသည်',
  loginTgRequiredSub: 'အကောင့်အတု မပြသဘဲ သင့် Telegram အကောင့်အစစ်ဖြင့်သာ ဝင်ခွင့်ပေးထားပါသည်။ Telegram Bot ထဲမှ Mini App ကို ပြန်ဖွင့်ပေးပါ။',
  loginTgOpenBtn: 'Telegram Bot တွင် ဖွင့်မည်',
  loginTgVerifiedBadge: 'Telegram အကောင့် အတည်ပြုပြီး',
  logoutToLoginLabel: 'Login စာမျက်နှာသို့ ပြန်သွားရန်',
  logoutToLoginBtn: 'ထွက်မည်',

  topupPendingTitle: 'Coin တောင်းဆိုမှု ပေးပို့ပြီးပါပြီ!',
  topupPendingSubPrefix: 'ပိုင်ရှင်မှ ငွေလွှဲ Slip စစ်ဆေးအတည်ပြုပြီးသည်နှင့် သင့်အကောင့်ထဲသို့',
  topupPendingSubSuffix: 'ထည့်ပေးပါမည်။ (ယခုလက်ကျန် မတက်သေးပါ)',
  topupPendingRefLabel: 'တောင်းဆိုမှုနံပါတ်:',
  topupRecentTitle: 'မကြာသေးမီက Coin တောင်းဆိုမှုများ',
  topupStatusPending: 'စစ်ဆေးဆဲ',
  topupStatusApproved: 'အတည်ပြုပြီး',
  topupStatusRejected: 'ငြင်းပယ်ပြီး',
  ownerTabTopups: 'Coin အတည်ပြု',
  ownerTopupsEmpty: 'Coin ထည့်ရန် တောင်းဆိုမှု မရှိသေးပါ။',
  ownerTopupApproveBtn: 'အတည်ပြု (+Coins)',
  ownerTopupRejectBtn: 'ငြင်းပယ်မည်',
  ownerManualCoinTitle: 'User အကောင့်သို့ Coin ကိုယ်တိုင် ထည့်/နှုတ်ရန်',
  ownerManualCoinAmountPh: 'Coin ပမာဏ (ဥပမာ 100)',
  ownerManualCoinAddBtn: '+ ပေါင်းမည်',
  ownerManualCoinSubBtn: '- နှုတ်မည်',

  ownerSettingsLoginBgTitle: 'Login စာမျက်နှာ နောက်ခံပုံ စိတ်ကြိုက်ပြင်ရန်',
  ownerSettingsLoginBgUpload: 'ဖုန်းထဲမှ Login ပုံ ရွေးတင်မည်',
  ownerSettingsBotGuideTitle: 'Telegram Bot ချိတ်ဆက်နည်း (@BotFather)',
  ownerSettingsBotStep1: 'Telegram တွင် @BotFather ကိုရှာ၍ /newbot ဖြင့် Bot အသစ်ဖန်တီးပါ။',
  ownerSettingsBotStep2: '/setmenubutton သို့မဟုတ် /newapp ကိုရိုက်ပြီး သင့် Bot ကို ရွေးပါ။',
  ownerSettingsBotStep3: 'အောက်ပါ Mini App URL ကို ကူးယူ၍ @BotFather ထံ ပို့ပေးပါ။',
  ownerSettingsCopyUrl: 'URL ကူးမည်',
  ownerSettingsDbTitle: 'ဒေတာဘေ့စ် အရန်သိမ်းစနစ် (Local Backup)',
  ownerSettingsExportBtn: 'Backup JSON ဒေါင်းလုဒ်ဆွဲမည်',
  ownerSettingsImportBtn: 'Backup JSON ပြန်တင်မည်',
  ownerSettingsDbImported: 'Backup ဒေတာများကို အောင်မြင်စွာ ပြန်တင်ပြီးပါပြီ!',
  ownerSettingsDbInvalid: 'Backup JSON ဖိုင် မှားယွင်းနေပါသည်။',
};

const EN: Translations = {
  navStore: 'Store',
  navOrders: 'Orders',
  navProfile: 'Profile',

  topupAria: 'Top up Coins',
  ownerAria: 'Owner Dashboard',
  ownerShort: 'Owner',
  langToggleLabel: 'MY',

  heroBadge: 'Instant checkout · KPay & Wave Coins',
  heroTitleStart: 'Get Telegram Premium, Stars & TON',
  heroTitleAccent: 'with Coins',
  heroGreeting: 'Welcome',
  heroBalancePrefix: 'You have',
  heroBalanceSuffix: 'available.',
  heroCta: 'Top up Coins with KPay / Wave',

  searchPlaceholder: 'Search products...',
  emptySearchTitle: 'No products found.',
  emptySearchSub: 'Try switching to another category.',
  buyNow: 'Buy',
  coinsLabel: 'Coins',

  ordersTitle: 'Your Order History',
  ordersAccountPrefix: 'Orders placed with',
  ordersAccountSuffix: '',
  ordersEmpty: 'No orders placed on this account yet.',
  ordersDeliverTo: 'Deliver to:',
  statusCompleted: 'Completed',
  statusPending: 'Pending',
  statusCancelled: 'Cancelled',

  editBtn: 'Edit',
  coinBalanceLabel: 'Coin Balance',
  topupShortBtn: '+ Top up',
  phoneLabel: 'Phone Number',
  accountStatusLabel: 'Account Status',
  accountVerified: 'Verified',
  supportLabel: 'Help & Support',
  languageLabel: 'Language (ဘာသာစကား)',

  editModalTitle: 'Edit Profile',
  editModalSub: 'Telegram profile photo is linked automatically',
  fullNameLabel: 'Full Name',
  usernameLabel: 'Telegram Username',
  cancelBtn: 'Cancel',
  saveBtn: 'Save',
  closeAria: 'Close',

  pinTitle: 'Owner Verification',
  pinSub: 'Enter PIN to manage the store',
  pinPlaceholder: 'Enter PIN',
  pinError: 'Incorrect PIN. Please try again.',
  confirmBtn: 'Verify',

  checkoutTitle: 'Pay with Coins',
  checkoutBackAria: 'Back',
  checkoutBalancePrefix: 'Balance:',
  checkoutTargetLabel: 'Telegram Account (or Phone Number)',
  checkoutTargetHintPrefix: 'Delivered directly to your Telegram account (',
  checkoutTargetHintSuffix: ').',
  checkoutInsufficientPrefix: 'Insufficient Coin balance. (Balance:',
  checkoutBuyBtnPrefix: 'Buy now with ',
  checkoutBuyBtnSuffix: ' Coins',
  checkoutNote: 'Coins are deducted automatically once your order is confirmed.',
  checkoutSuccessTitle: 'Order Confirmed!',
  checkoutSuccessSubPrefix: 'Your order',
  checkoutSuccessSubSuffix: 'has been received and will be delivered within 1–3 minutes.',
  checkoutProductLabel: 'Product',
  checkoutRecipientLabel: 'Recipient',
  checkoutAmountLabel: 'Total',
  backToStoreBtn: 'Back to Store',

  topupTitle: 'Top up Coins via KPay & Wave',
  topupSelectPkg: 'Choose a Coin package',
  topupCurrency: 'MMK',
  topupSelectMethod: 'Choose payment method',
  topupTransferTo: 'Transfer account',
  topupCopyBtn: 'Copy',
  topupCopiedBtn: 'Copied',
  topupRefLabel: 'Transaction ID (or last 6 digits of slip)',
  topupRefPlaceholder: 'e.g. 849201',
  topupSubmitPrefix: 'Confirm Transfer (+',
  topupSubmitMid: ' Coins',
  topupSubmitSuffix: ')',
  topupSuccessTitle: 'Transfer Submitted!',
  topupSuccessSubPrefix: 'Once verified by the owner,',
  topupSuccessSubSuffix: 'will be credited to your account automatically.',

  ownerDashTitle: 'Owner Dashboard',
  ownerDashSub: 'Manage shop name, logo, stats bar, wallpaper & products',
  ownerLogoutBtn: 'Exit Owner Mode',
  ownerTabOrders: 'Orders',
  ownerTabProducts: 'Products',
  ownerTabAdd: 'Add Product',
  ownerTabSettings: 'Settings & Shop',
  ownerOrdersEmpty: 'No orders yet.',
  ownerBuyerLabel: 'Buyer:',
  ownerRecipientLabel: 'Recipient:',
  ownerApproveBtn: 'Approve',
  ownerMarkPendingBtn: 'Mark Pending',
  ownerAddNameLabel: 'Product Name',
  ownerAddNamePh: 'e.g. Telegram Premium (6 Months)',
  ownerAddPriceLabel: 'Price (USD $)',
  ownerAddCategoryLabel: 'Category',
  ownerAddBadgeLabel: 'Badge (Optional)',
  ownerAddBadgePh: 'e.g. Hot / VIP',
  ownerAddSubLabel: 'Subtitle',
  ownerAddSubPh: 'Official Gift Link',
  ownerAddDescLabel: 'Description',
  ownerAddDescPh: 'Write product details...',
  ownerAddSubmitBtn: 'Add to Store',
  ownerAddSuccess: 'New product added to the store!',
  ownerSettingsShopName: 'Shop Name',
  ownerSettingsLogo: 'Logo Emoji',
  ownerSettingsSupport: 'Support Telegram Channel or Group Link',
  ownerSettingsLanguage: 'Language (မြန်မာ / English)',
  ownerSettingsWallpaper: 'Customize App Wallpaper',
  ownerSettingsRemoveImg: 'Remove image',
  ownerSettingsUploadImg: 'Upload wallpaper photo from device',
  ownerSettingsImgUrlPh: 'Or paste Wallpaper Image URL (https://...)',
  ownerSettingsStatsTitle: 'Top Stats Bar Headings (Edit & Add)',
  ownerSettingsStatsAdd: '+ Add Stat Item',
  ownerSettingsStatsPhMy: 'Burmese title',
  ownerSettingsStatsPhEn: 'English title',
  ownerSettingsStatsPhVal: 'Value (leave blank for Auto)',
  ownerSettingsStatsReset: 'Reset',
  ownerSettingsCatsTitle: 'Store Category Bar Headings (Edit & Add)',
  ownerSettingsCatsAdd: '+ Add Category',
  ownerSettingsCatsPhMy: 'Burmese label',
  ownerSettingsCatsPhEn: 'English label',
  ownerSettingsPaymentsTitle: 'Payment Accounts (Edit / Add / Delete)',
  ownerSettingsPaymentsAdd: '+ Add Payment Account',
  ownerSettingsPaymentsProviderPh: 'Provider (e.g. KBZ Pay)',
  ownerSettingsPaymentsNumberPh: 'Phone / Account Number',
  ownerSettingsPaymentsHolderPh: 'Account Holder Name',
  ownerSettingsSaveBtn: 'Save Store Settings',
  ownerSettingsSavedMsg: 'Store settings saved successfully!',
  ownerSettingsTunerBtn: 'Open Liquid Glass Tuner',

  loginLoadingLabel: 'Connecting to store...',
  loginReadyLabel: 'Ready! You can enter the store now',
  loginSubtitle: 'Buy Telegram Premium, Stars & TON quickly with Coins',
  loginNamePh: 'Your display name',
  loginUsernamePh: 'Telegram username',
  loginEnterBtn: 'Enter Store',
  loginWaitBtn: 'Please wait...',
  loginTgRequiredTitle: 'Telegram Account Required',
  loginTgRequiredSub: 'No demo account is shown here. Please open this Mini App directly inside your Telegram Bot to sign in with your real Telegram account.',
  loginTgOpenBtn: 'Open in Telegram',
  loginTgVerifiedBadge: 'Telegram Account Verified',
  logoutToLoginLabel: 'Return to Login Page',
  logoutToLoginBtn: 'Log out',

  topupPendingTitle: 'Top-up Request Submitted!',
  topupPendingSubPrefix: 'Once the owner verifies your transfer slip,',
  topupPendingSubSuffix: 'will be credited to your account (not added yet).',
  topupPendingRefLabel: 'Request ID:',
  topupRecentTitle: 'Recent Top-up Requests',
  topupStatusPending: 'Pending',
  topupStatusApproved: 'Approved',
  topupStatusRejected: 'Rejected',
  ownerTabTopups: 'Coin Approvals',
  ownerTopupsEmpty: 'No Coin top-up requests yet.',
  ownerTopupApproveBtn: 'Approve (+Coins)',
  ownerTopupRejectBtn: 'Reject',
  ownerManualCoinTitle: 'Manually Add / Deduct User Coins',
  ownerManualCoinAmountPh: 'Coin amount (e.g. 100)',
  ownerManualCoinAddBtn: '+ Add',
  ownerManualCoinSubBtn: '- Deduct',

  ownerSettingsLoginBgTitle: 'Customize Login Page Background',
  ownerSettingsLoginBgUpload: 'Upload Login photo from device',
  ownerSettingsBotGuideTitle: 'How to Connect Telegram Bot (@BotFather)',
  ownerSettingsBotStep1: 'Open @BotFather on Telegram and run /newbot to create your bot.',
  ownerSettingsBotStep2: 'Run /setmenubutton or /newapp and select your bot.',
  ownerSettingsBotStep3: 'Copy the Mini App URL below and send it to @BotFather.',
  ownerSettingsCopyUrl: 'Copy URL',
  ownerSettingsDbTitle: 'Database System (IndexedDB + Local Backup)',
  ownerSettingsExportBtn: 'Export Backup JSON',
  ownerSettingsImportBtn: 'Import Backup JSON',
  ownerSettingsDbImported: 'Backup data imported successfully!',
  ownerSettingsDbInvalid: 'Invalid backup JSON file.',
};

export function getTranslations(lang?: AppLanguage): Translations {
  return lang === 'en' ? EN : MY;
}
