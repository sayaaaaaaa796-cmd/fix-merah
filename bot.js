// =====================================================================
// === BOT FIX MERAH WHATSAPP - FULL WITH REFERRAL & COLOR ============
// =====================================================================

const { Telegraf, Markup } = require('telegraf');
const { message } = require('telegraf/filters');
const fs = require('fs').promises;
const path = require('path');
const nodemailer = require('nodemailer');
const phonenumber = require('google-libphonenumber').PhoneNumberUtil.getInstance();
const phoneUtil = phonenumber;
const PNF = require('google-libphonenumber').PhoneNumberFormat;
const crypto = require('crypto');
const dotenv = require('dotenv');
const QRCode = require('qrcode');

dotenv.config();

// =====================================================================
// === LOGGING =========================================================
// =====================================================================

const logger = {
    info: (...args) => console.log(`[INFO] ${new Date().toISOString()} -`, ...args),
    error: (...args) => console.error(`[ERROR] ${new Date().toISOString()} -`, ...args),
    warn: (...args) => console.warn(`[WARN] ${new Date().toISOString()} -`, ...args),
    debug: (...args) => console.debug(`[DEBUG] ${new Date().toISOString()} -`, ...args)
};

// =====================================================================
// === ENVIRONMENT VARIABLES ===========================================
// =====================================================================

const TELEGRAM_TOKEN = process.env.TELEGRAM_TOKEN;
const OWNER_ID = parseInt(process.env.OWNER_ID || '0');
let DEPOSIT_GROUP_ID = process.env.DEPOSIT_GROUP_ID ? parseInt(process.env.DEPOSIT_GROUP_ID) : null;
let SUCCESS_GROUP_ID = process.env.SUCCESS_GROUP_ID ? parseInt(process.env.SUCCESS_GROUP_ID) : null;
const REQUIRED_CHANNELS = process.env.REQUIRED_CHANNELS ? process.env.REQUIRED_CHANNELS.split(',').map(id => parseInt(id.trim())).filter(id => !isNaN(id)) : [];

const VERIFIED_TOKEN_HASH = TELEGRAM_TOKEN ? hashString(TELEGRAM_TOKEN) : 0;
let botUsername = '';

// =====================================================================
// === KONFIGURASI =====================================================
// =====================================================================

// QRIS DANA
const MY_QRIS_DATA = `00020101021126570011ID.DANA.WWW011893600915396914780202099691478020303UMI51440014ID.CO.QRIS.WWW0215ID10254236027920303UMI5204737253033605802ID5904Toko6012Kab. Pacitan6105635736304`;

// Email templates
const EMAIL_BODY = `Helo pihak WhatsApp, perkenalkan nama saya (${nama lengkap}) saya ingin mengajukan banding tentang mendaftar nomor telefon, saat registrasi muncul teks (login tidak tersedia) mohon untuk memperbaiki masalah tersebut, nomor saya {nomor_telpon_lengkap}`;
const namaLengkap = getRandomName();
const EMAIL_SUBJECTS = [
    "Question about WhatsApp for Android",
    "Request for WhatsApp Account Assistance",
    "Help Needed with WhatsApp Registration",
    "WhatsApp Account Issue Report",
    "Support Request - WhatsApp Registration",
    "Regarding My WhatsApp Account",
    "WhatsApp Login Problem Report",
    "Assistance Needed for WhatsApp Access"
];

const TARGET_EMAILS = [
    "android@support.whatsapp.com",
    "support@support.whatsapp.com"
];

const DEPOSIT_CONFIG = {
    minAmount: 1000,
    maxAmount: 10000000,
    expiryTime: 900000 // 15 menit
};

const PREMIUM_PRICE = 10000; // Rp 10.000
const PREMIUM_DURATION = 10; // 10 hari

// =====================================================================
// === KONFIGURASI REFERRAL & BIAYA ====================================
// =====================================================================

const REFERRAL_BONUS_START = 500;      // Bonus untuk pemilik referral
const REFERRAL_BONUS_NEW_USER = 1000;   // Bonus untuk user baru yang start
const BANDING_COST = 1000;              // Biaya 1x banding = 1000 saldo

// =====================================================================
// === KONFIGURASI WALLPAPER ===========================================
// =====================================================================

const DEFAULT_PHOTO_URL = "https://files.catbox.moe/g46vrw.jpg";

const WALLPAPERS = {
    main: "https://files.catbox.moe/g46vrw.jpg",
    welcome: "https://files.catbox.moe/g46vrw.jpg",
    fix_merah: "https://files.catbox.moe/g46vrw.jpg",
    fix_merah_guide: "https://files.catbox.moe/g46vrw.jpg",
    fix_merah_success: "https://files.catbox.moe/g46vrw.jpg",
    fix_merah_error: "https://files.catbox.moe/g46vrw.jpg",
    deposit: "https://files.catbox.moe/g46vrw.jpg",
    deposit_qr: "https://files.catbox.moe/g46vrw.jpg",
    deposit_success: "https://files.catbox.moe/g46vrw.jpg",
    deposit_error: "https://files.catbox.moe/g46vrw.jpg",
    premium: "https://files.catbox.moe/g46vrw.jpg",
    premium_success: "https://files.catbox.moe/g46vrw.jpg",
    owner: "https://files.catbox.moe/g46vrw.jpg",
    stats: "https://files.catbox.moe/g46vrw.jpg",
    email: "https://files.catbox.moe/g46vrw.jpg",
    banding: "https://files.catbox.moe/g46vrw.jpg",
    info: "https://files.catbox.moe/g46vrw.jpg",
    warning: "https://files.catbox.moe/g46vrw.jpg",
    error: "https://files.catbox.moe/g46vrw.jpg",
    success: "https://files.catbox.moe/g46vrw.jpg",
    referral: "https://files.catbox.moe/g46vrw.jpg"
};

// =====================================================================
// === GLOBAL STATE ====================================================
// =====================================================================

let FROM_EMAIL = [];
let APP_PASSWORD = [];
let GROUP_IDS = new Set();
let USER_STATE = {};
let LAST_REPORT_TIME = {};
let LAST_MESSAGE_TIME = {};
let USER_LIMITS = {};
let USER_CREDENTIALS = {};
let LIMITS_MODIFIED = false;
let PREMIUM_USERS = new Set();
let PREMIUM_MODIFIED = false;
let LAST_USED_EMAIL_INDEX = 0;
let INDEX_MODIFIED = false;
let PENDING_DEPOSITS = {};
let DEPOSIT_HISTORY = [];
let BANDING_SUCCESS_HISTORY = [];
let PREMIUM_SUBSCRIPTIONS = {};
let SUBSCRIPTION_MODIFIED = false;

// =====================================================================
// === REFERRAL SYSTEM =================================================
// =====================================================================

let USER_REFERRALS = {};
let REFERRAL_MODIFIED = false;

const STATS = {
    total_appeals: 0,
    successful_appeals: 0,
    failed_appeals: 0
};


// =====================================================================
// === HELPER FUNCTIONS =================================================
// =====================================================================

function hashString(str) {
    return crypto.createHash('sha256').update(str).digest('hex');
}

function generateMessageId() {
    const domains = ['gmail.com', 'googlemail.com', 'outlook.com', 'yahoo.com', 'hotmail.com'];
    return `<${crypto.randomBytes(16).toString('hex')}@${domains[Math.floor(Math.random() * domains.length)]}>`;
}

function getRandomUserAgent() {
    const agents = [
        `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${Math.floor(Math.random() * 30 + 100)}.0.0.0 Safari/537.36`,
        `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_${Math.floor(Math.random() * 5 + 12)}_${Math.floor(Math.random() * 10)}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${Math.floor(Math.random() * 30 + 100)}.0.0.0 Safari/537.36`,
        `Mozilla/5.0 (iPhone; CPU iPhone OS ${Math.floor(Math.random() * 5 + 13)}_${Math.floor(Math.random() * 10)} like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/${Math.floor(Math.random() * 5 + 13)}.0 Mobile/15E148 Safari/604.1`,
        `Mozilla/5.0 (Linux; Android ${Math.floor(Math.random() * 5 + 10)}; SM-G${Math.floor(Math.random() * 100 + 900)}F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${Math.floor(Math.random() * 30 + 90)}.0.0.0 Mobile Safari/537.36`
    ];
    return agents[Math.floor(Math.random() * agents.length)];
}

function getRandomMailer() {
    const mailers = [
        `Microsoft Outlook ${Math.floor(Math.random() * 10 + 15)}.0`,
        `Apple Mail (${Math.floor(Math.random() * 10 + 12)}.${Math.floor(Math.random() * 10)})`,
        `Mozilla Thunderbird ${Math.floor(Math.random() * 30 + 90)}.0`,
        `Gmail Android ${Math.floor(Math.random() * 10 + 12)}.${Math.floor(Math.random() * 10)}`
    ];
    return mailers[Math.floor(Math.random() * mailers.length)];
}

function getRandomPriority() {
    return ['1', '3', 'normal', 'high', 'low'][Math.floor(Math.random() * 5)];
}

function getRandomOriginatingIP() {
    return `${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}`;
}

function getRandomGreeting() {
    const greetings = [
        "Halo Tim WhatsApp Support,", "Kepada Yth. Tim WhatsApp,",
        "Selamat pagi/siang/malam Tim WhatsApp,", "Dengan hormat Tim WhatsApp,",
        "Yth. Tim Support WhatsApp,", "Kepada Tim WhatsApp yang terhormat,"
    ];
    return greetings[Math.floor(Math.random() * greetings.length)];
}

function getRandomClosing() {
    const closings = [
        "Terima kasih atas perhatiannya.", "Mohon bantuannya segera.",
        "Saya tunggu kabar baiknya.", "Terima kasih sebelumnya.",
        "Demikian yang dapat saya sampaikan.", "Atas perhatiannya, saya ucapkan terima kasih."
    ];
    return closings[Math.floor(Math.random() * closings.length)];
}

function getRandomName() {
    const firstNames = ['Ahmad', 'Budi', 'Citra', 'Dewi', 'Eko', 'Fitri', 'Gunawan', 'Hendra', 'Ika', 'Joko'];
    const lastNames = ['Pratama', 'Saputra', 'Wijaya', 'Santoso', 'Hidayat', 'Lestari', 'Putra', 'Sari'];
    return `${firstNames[Math.floor(Math.random() * firstNames.length)]} ${lastNames[Math.floor(Math.random() * lastNames.length)]}`;
}

function getRandomSubject() {
    return EMAIL_SUBJECTS[Math.floor(Math.random() * EMAIL_SUBJECTS.length)];
}

function getRandomTargetEmail() {
    return TARGET_EMAILS[Math.floor(Math.random() * TARGET_EMAILS.length)];
}

function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function generateUniqueId(prefix) {
    return `${prefix}${Date.now()}${String(Math.random()).substring(2, 6)}`;
}

function sensorPhoneNumber(phoneNumber) {
    if (!phoneNumber) return '***';
    
    const digits = phoneNumber.replace(/\D/g, '');
    if (digits.length <= 3) return phoneNumber;
    
    const lastThree = digits.slice(-3);
    let result = '';
    
    // Cek apakah ada kode negara (dimulai dengan +)
    if (phoneNumber.startsWith('+')) {
        // Ambil kode negara (1-3 digit pertama)
        const countryCode = digits.match(/^\d{1,3}/)?.[0] || '';
        result = '+' + countryCode + ' ';
    }
    
    // Tambahkan sensor dan 3 digit terakhir
    result += '*** ' + lastThree;
    
    return result;
}

// =====================================================================
// === FORMAT CHATBUBBLE DENGAN WARNA MERAH ============================
// =====================================================================

function formatChatBubble(text, title = '📝 INFO', type = 'info') {
    const maxWidth = 44;
    const lines = [];
    const words = text.split(' ');
    let currentLine = '';
    
    for (const word of words) {
        if ((currentLine + ' ' + word).length <= maxWidth) {
            currentLine += (currentLine ? ' ' : '') + word;
        } else {
            if (currentLine) lines.push(currentLine);
            currentLine = word;
        }
    }
    if (currentLine) lines.push(currentLine);
    
    const colors = {
        info: { border: '🔵', title: 'ℹ️ INFO' },
        success: { border: '🟢', title: '✅ SUKSES' },
        error: { border: '🔴', title: '❌ ERROR' },
        warning: { border: '🟡', title: '⚠️ PERINGATAN' },
        deposit: { border: '🟣', title: '💰 DEPOSIT' },
        verified: { border: '🟢', title: '🎉 VERIFIED' },
        owner: { border: '🔴', title: '⚙️ OWNER' },
        guide: { border: '📘', title: '📖 PANDUAN' },
        banding: { border: '📨', title: '📨 BANDING' },
        email: { border: '📧', title: '📧 EMAIL' },
        premium: { border: '⭐', title: '👑 PREMIUM' },
        stats: { border: '📊', title: '📊 STATISTIK' },
        welcome: { border: '🎉', title: '🎉 WELCOME' },
        referral: { border: '🌟', title: '🌟 REFERRAL' },
        merah: { border: '🔴', title: '🔴 FIX MERAH' }
    };
    
    const color = colors[type] || colors.info;
    const emoji = color.border;
    const titleText = color.title;
    
    const border = '═'.repeat(maxWidth);
    
    let bubble = `<pre>`;
    bubble += `┌${border}┐\n`;
    bubble += `│ ${emoji} ${titleText.padEnd(maxWidth - 4)} │\n`;
    bubble += `├${border}┤\n`;
    
    for (const line of lines) {
        let coloredLine = line
            .replace(/\*\*(.*?)\*\*/g, '<b>$1</b>')
            .replace(/`(.*?)`/g, '<code>$1</code>');
        
        const plainText = coloredLine.replace(/<[^>]*>/g, '');
        const padding = maxWidth - plainText.length;
        const paddedLine = coloredLine + ' '.repeat(Math.max(0, padding));
        
        bubble += `│ ${paddedLine} │\n`;
    }
    
    bubble += `└${border}┘</pre>`;
    return bubble;
}

// =====================================================================
// === KEYBOARD FUNCTIONS ==============================================
// =====================================================================

function createColoredButton(text, callbackData, color = 'primary') {
    const emojis = {
        primary: '🔵',
        success: '🟢',
        danger: '🔴',
        warning: '🟡',
        info: 'ℹ️',
        deposit: '🟣',
        premium: '⭐',
        owner: '⚙️',
        back: '⬅️',
        stats: '📊',
        email: '📧',
        banding: '📨',
        guide: '📖',
        join: '🔵',
        referral: '🌟',
        balance: '💰'
    };
    
    const emoji = emojis[color] || '📌';
    return Markup.button.callback(`${emoji} ${text}`, callbackData);
}

function getMainMenuKeyboard(userId) {
    const isPremium = isUserPremium(userId);
    const referralBalance = getReferralBalance(userId);
    const referralCount = getReferralCount(userId);
    
    let balanceStatus;
    let balanceColor;
    if (userId === OWNER_ID) {
        balanceStatus = "Owner Unlimited";
        balanceColor = 'owner';
    } else if (isPremium) {
        const days = getPremiumRemainingDays(userId);
        balanceStatus = `Premium ${days}h`;
        balanceColor = 'premium';
    } else {
        balanceStatus = `${referralBalance}`;
        balanceColor = referralBalance >= BANDING_COST ? 'success' : 'danger';
    }
    
    const keyboard = [
        [
            createColoredButton('Fix Merah', 'fix_merah_menu_cb', 'danger'),
            createColoredButton('Cara Fix', 'fix_merah_guide_cb', 'primary')
        ],
        [
            createColoredButton(`💰 ${balanceStatus}`, 'balance_info_cb', balanceColor),
            createColoredButton('Deposit', 'deposit_menu_cb', 'deposit')
        ],
        [
            createColoredButton(`🌟 Referral (${referralCount})`, 'referral_menu_cb', 'referral'),
            createColoredButton('Cek ID', `my_id_alert_${userId}`, 'primary')
        ]
    ];
    
    if (userId !== OWNER_ID && REQUIRED_CHANNELS.length > 0) {
        keyboard.push([
            createColoredButton('Join Channel', 'check_membership_cb', 'join')
        ]);
    }
    
    if (userId === OWNER_ID) {
        keyboard.push([
            createColoredButton('Menu Owner', 'owner_menu_cb', 'owner')
        ]);
    }
    
    return Markup.inlineKeyboard(keyboard);
}

function getFixMerahKeyboard() {
    return Markup.inlineKeyboard([
        [
            createColoredButton('Kirim Banding', 'fix_merah_send_cb', 'danger'),
            createColoredButton('Panduan', 'fix_merah_guide_cb', 'primary')
        ],
        [
            createColoredButton('Kembali', 'main_menu_cb', 'back')
        ]
    ]);
}

function getOwnerMenuKeyboard() {
    return Markup.inlineKeyboard([
        [
            createColoredButton('Statistik', 'stats_cb', 'primary'),
            createColoredButton('Kelola Email', 'manage_owner_emails_cb', 'primary')
        ],
        [
            createColoredButton('Add Premium', 'add_premium_start_cb', 'premium'),
            createColoredButton('Del Premium', 'del_premium_start_cb', 'danger')
        ],
        [
            createColoredButton('List Premium', 'list_premium_cb', 'premium'),
            createColoredButton('History Deposit', 'deposit_history_cb', 'deposit')
        ],
        [
            createColoredButton('History Banding', 'banding_history_cb', 'banding'),
            createColoredButton('Kembali', 'main_menu_cb', 'back')
        ]
    ]);
}

function getDepositKeyboard() {
    return Markup.inlineKeyboard([
        [
            createColoredButton('Rp 5.000', 'dep_5000', 'deposit'),
            createColoredButton('Rp 10.000', 'dep_10000', 'deposit')
        ],
        [
            createColoredButton('Rp 20.000', 'dep_20000', 'deposit'),
            createColoredButton('Rp 50.000', 'dep_50000', 'deposit')
        ],
        [
            createColoredButton('Rp 100.000', 'dep_100000', 'deposit'),
            createColoredButton('Custom', 'dep_custom', 'warning')
        ],
        [
            createColoredButton('Premium 10 Hari', 'premium_subscribe_cb', 'premium')
        ],
        [
            createColoredButton('Kembali', 'main_menu_cb', 'back')
        ]
    ]);
}

function getReferralKeyboard() {
    return Markup.inlineKeyboard([
        [
            createColoredButton('Link Referral', 'referral_link_cb', 'referral'),
            createColoredButton('Info Referral', 'referral_info_cb', 'primary')
        ],
        [
            createColoredButton('Kembali', 'main_menu_cb', 'back')
        ]
    ]);
}

// =====================================================================
// === VALIDASI OWNER ID ===============================================
// =====================================================================

function validateOwnerId() {
    if (!OWNER_ID || OWNER_ID === 0) {
        logger.error('❌ Owner ID tidak valid!');
        process.exit(1);
    }
    
    if (OWNER_ID < 100000000 || OWNER_ID > 9999999999) {
        logger.error(`❌ Owner ID tidak valid: ${OWNER_ID}`);
        logger.error('Owner ID harus antara 100000000 - 9999999999');
        process.exit(1);
    }
    
    logger.info(`✅ Owner ID valid: ${OWNER_ID}`);
}

// =====================================================================
// === PREMIUM CHECK FUNCTIONS =========================================
// =====================================================================

function isUserPremium(userId) {
    if (!userId) return false;
    
    if (PREMIUM_USERS.has(userId)) return true;
    
    const subscription = PREMIUM_SUBSCRIPTIONS[userId];
    if (!subscription) return false;
    
    const now = Date.now();
    const expiredAt = subscription.expiredAt;
    
    if (now >= expiredAt) {
        delete PREMIUM_SUBSCRIPTIONS[userId];
        SUBSCRIPTION_MODIFIED = true;
        return false;
    }
    
    return true;
}

function getPremiumRemainingDays(userId) {
    if (!userId) return 0;
    
    const subscription = PREMIUM_SUBSCRIPTIONS[userId];
    if (!subscription) return 0;
    
    const now = Date.now();
    const expiredAt = subscription.expiredAt;
    
    if (now >= expiredAt) {
        delete PREMIUM_SUBSCRIPTIONS[userId];
        SUBSCRIPTION_MODIFIED = true;
        return 0;
    }
    
    const remainingMs = expiredAt - now;
    const remainingDays = Math.ceil(remainingMs / (1000 * 60 * 60 * 24));
    return remainingDays;
}

function getPremiumStatus(userId) {
    if (!userId) return '❌ Tidak premium';
    if (isUserPremium(userId)) {
        const days = getPremiumRemainingDays(userId);
        return `✅ Premium (${days} hari tersisa)`;
    }
    return '❌ Tidak premium';
}

// =====================================================================
// === REFERRAL FUNCTIONS ==============================================
// =====================================================================

function getReferralBalance(userId) {
    if (!USER_REFERRALS[userId]) {
        USER_REFERRALS[userId] = {
            referredBy: null,
            referrers: [],
            referralBalance: 0,
            totalEarned: 0,
            usedForBanding: 0
        };
        REFERRAL_MODIFIED = true;
    }
    return USER_REFERRALS[userId].referralBalance || 0;
}

function getTotalReferralEarned(userId) {
    if (!USER_REFERRALS[userId]) return 0;
    return USER_REFERRALS[userId].totalEarned || 0;
}

function getReferralCount(userId) {
    if (!USER_REFERRALS[userId]) return 0;
    return USER_REFERRALS[userId].referrers?.length || 0;
}

function getReferralUsedForBanding(userId) {
    if (!USER_REFERRALS[userId]) return 0;
    return USER_REFERRALS[userId].usedForBanding || 0;
}

function addReferralBalance(userId, amount, reason = '') {
    if (!USER_REFERRALS[userId]) {
        USER_REFERRALS[userId] = {
            referredBy: null,
            referrers: [],
            referralBalance: 0,
            totalEarned: 0,
            usedForBanding: 0
        };
    }
    
    USER_REFERRALS[userId].referralBalance += amount;
    USER_REFERRALS[userId].totalEarned += amount;
    REFERRAL_MODIFIED = true;
    
    logger.info(`💰 Added ${amount} referral balance for user ${userId} (${reason})`);
    return USER_REFERRALS[userId].referralBalance;
}

function useReferralForBanding(userId, amount = BANDING_COST) {
    if (!USER_REFERRALS[userId]) {
        return false;
    }
    
    if (USER_REFERRALS[userId].referralBalance < amount) {
        return false;
    }
    
    USER_REFERRALS[userId].referralBalance -= amount;
    USER_REFERRALS[userId].usedForBanding += amount;
    REFERRAL_MODIFIED = true;
    return true;
}

function addReferrer(userId, referrerId) {
    if (!USER_REFERRALS[userId]) {
        USER_REFERRALS[userId] = {
            referredBy: null,
            referrers: [],
            referralBalance: 0,
            totalEarned: 0,
            usedForBanding: 0
        };
    }
    
    if (USER_REFERRALS[userId].referredBy) {
        return false;
    }
    
    USER_REFERRALS[userId].referredBy = referrerId;
    
    if (!USER_REFERRALS[referrerId]) {
        USER_REFERRALS[referrerId] = {
            referredBy: null,
            referrers: [],
            referralBalance: 0,
            totalEarned: 0,
            usedForBanding: 0
        };
    }
    
    if (!USER_REFERRALS[referrerId].referrers.includes(userId)) {
        USER_REFERRALS[referrerId].referrers.push(userId);
    }
    
    addReferralBalance(referrerId, REFERRAL_BONUS_START, `Referral bonus: user ${userId} started with your link`);
    addReferralBalance(userId, REFERRAL_BONUS_NEW_USER, `Welcome bonus from referral`);
    
    REFERRAL_MODIFIED = true;
    return true;
}

function formatReferralInfo(userId) {
    const balance = getReferralBalance(userId);
    const totalEarned = getTotalReferralEarned(userId);
    const used = getReferralUsedForBanding(userId);
    const count = getReferralCount(userId);
    const referredBy = USER_REFERRALS[userId]?.referredBy || null;
    
    let lines = [
        '🌟 REFERRAL SYSTEM',
        '',
        `💰 Saldo: ${balance}`,
        `📊 Total Earned: ${totalEarned}`,
        `📉 Digunakan Banding: ${used} kali`,
        `👥 Total Referral: ${count} orang`,
        `💳 Biaya Banding: ${BANDING_COST} per banding`,
        '',
        '📌 Cara Dapat Saldo:',
        '• Setiap user pakai link referral Anda = +500 saldo',
        '• User baru dapat +1000 saldo gratis',
        '• Deposit via QRIS untuk tambah saldo',
        '',
        `🔗 Link Referral: https://t.me/${botUsername}?start=ref_${userId}`
    ];
    
    if (referredBy) {
        lines.push(`👤 Diajak oleh: ${referredBy}`);
    }
    
    return formatChatBubble(lines.join('\n'), '🌟 REFERRAL', 'referral');
}

function formatReferralLink(userId) {
    const link = `https://t.me/${botUsername}?start=ref_${userId}`;
    return formatChatBubble(
        `🔗 LINK REFERRAL ANDA\n\n` +
        `Bagikan link ini ke teman-teman Anda:\n\n` +
        `<code>${link}</code>\n\n` +
        `📌 Keuntungan:\n` +
        `• Setiap teman start pakai link = +500 saldo untuk Anda\n` +
        `• Teman dapat +1000 saldo gratis\n` +
        `• Saldo bisa digunakan untuk FIX MERAH`,
        '🔗 LINK REFERRAL',
        'referral'
    );
}

// =====================================================================
// === WALLPAPER FUNCTIONS =============================================
// =====================================================================

function getWallpaper(type = 'main') {
    return WALLPAPERS[type] || WALLPAPERS.main;
}

async function sendOrEditWithWallpaper(ctx, chatId, messageId, text, replyMarkup, wallpaperType = 'main') {
    const wallpaperUrl = getWallpaper(wallpaperType);
    
    try {
        if (messageId) {
            try {
                await ctx.telegram.getMessages(chatId, [messageId]);
            } catch (error) {
                logger.warn(`⚠️ Pesan ${messageId} tidak ditemukan, kirim baru`);
                messageId = null;
            }
        }
        
        if (messageId) {
            const media = {
                type: 'photo',
                media: wallpaperUrl,
                caption: text,
                parse_mode: 'HTML'
            };
            
            await ctx.telegram.editMessageMedia(chatId, messageId, null, media, {
                reply_markup: replyMarkup?.reply_markup
            });
            return;
        }
        
        const sentMessage = await ctx.replyWithPhoto(
            wallpaperUrl,
            {
                caption: text,
                reply_markup: replyMarkup?.reply_markup,
                parse_mode: 'HTML'
            }
        );
        
        return sentMessage;
        
    } catch (error) {
        logger.error(`Error sendOrEditWithWallpaper: ${error.message}`);
        
        try {
            if (messageId) {
                await ctx.telegram.editMessageText(chatId, messageId, null, text, {
                    reply_markup: replyMarkup?.reply_markup,
                    parse_mode: 'HTML'
                });
            } else {
                await ctx.reply(text, {
                    reply_markup: replyMarkup?.reply_markup,
                    parse_mode: 'HTML'
                });
            }
        } catch (e) {
            logger.error(`Fallback error: ${e.message}`);
            try {
                await ctx.reply(text, { parse_mode: 'HTML' });
            } catch (finalError) {
                logger.error(`Final error: ${finalError.message}`);
            }
        }
    }
}

async function editWithWallpaper(ctx, chatId, messageId, text, replyMarkup, wallpaperType = 'main') {
    if (!messageId) {
        await sendOrEditWithWallpaper(ctx, chatId, null, text, replyMarkup, wallpaperType);
        return;
    }
    
    const wallpaperUrl = getWallpaper(wallpaperType);
    
    try {
        try {
            await ctx.telegram.getMessages(chatId, [messageId]);
        } catch (error) {
            logger.warn(`⚠️ Pesan ${messageId} tidak ditemukan, kirim baru`);
            await sendOrEditWithWallpaper(ctx, chatId, null, text, replyMarkup, wallpaperType);
            return;
        }
        
        const media = {
            type: 'photo',
            media: wallpaperUrl,
            caption: text,
            parse_mode: 'HTML'
        };
        
        await ctx.telegram.editMessageMedia(chatId, messageId, null, media, {
            reply_markup: replyMarkup?.reply_markup
        });
        
    } catch (error) {
        if (error.message.includes('Message is not modified')) {
            return;
        }
        
        if (error.message.includes('message to edit not found')) {
            await sendOrEditWithWallpaper(ctx, chatId, null, text, replyMarkup, wallpaperType);
            return;
        }
        
        try {
            await ctx.telegram.editMessageText(chatId, messageId, null, text, {
                reply_markup: replyMarkup?.reply_markup,
                parse_mode: 'HTML'
            });
        } catch (e) {
            logger.error(`Edit fallback error: ${e.message}`);
            await sendOrEditWithWallpaper(ctx, chatId, null, text, replyMarkup, wallpaperType);
        }
    }
}

// =====================================================================
// === CEK KEANGGOTAAN GROUP/CHANNEL ===================================
// =====================================================================

async function checkUserMembership(userId) {
    if (!REQUIRED_CHANNELS || REQUIRED_CHANNELS.length === 0) {
        return { joined: true, missing: [] };
    }
    
    const missing = [];
    
    for (const channelId of REQUIRED_CHANNELS) {
        try {
            const member = await global.botInstance.telegram.getChatMember(channelId, userId);
            const status = member.status;
            const joinedStatuses = ['member', 'administrator', 'creator'];
            
            if (!joinedStatuses.includes(status)) {
                missing.push(channelId);
            }
        } catch (error) {
            logger.warn(`⚠️ Gagal cek keanggotaan channel ${channelId}: ${error.message}`);
            missing.push(channelId);
        }
    }
    
    return {
        joined: missing.length === 0,
        missing: missing
    };
}

async function formatRequiredChannelsMessage(missingChannels) {
    const lines = [
        '🔒 WAJIB JOIN GROUP/CHANNEL',
        '',
        '⚠️ Anda harus join semua channel/group berikut',
        'sebelum bisa menggunakan bot:',
        ''
    ];
    
    for (const channelId of missingChannels) {
        let link = '';
        try {
            const chat = await global.botInstance.telegram.getChat(channelId);
            const username = chat.username;
            const title = chat.title || 'Channel';
            
            if (username) {
                link = `https://t.me/${username}`;
            } else {
                try {
                    const inviteLink = await global.botInstance.telegram.createChatInviteLink(channelId, {
                        member_limit: 1,
                        expire_date: Math.floor(Date.now() / 1000) + 3600
                    });
                    link = inviteLink.invite_link;
                } catch (e) {
                    link = `https://t.me/joinchat/unknown`;
                }
            }
            
            lines.push(`📌 ${title}`);
            if (link) {
                lines.push(`   🔗 <a href="${link}">Klik untuk join</a>`);
            }
            lines.push('');
        } catch (error) {
            lines.push(`📌 Channel ID: <code>${channelId}</code>`);
            lines.push('');
        }
    }
    
    lines.push('💡 Setelah join semua channel,');
    lines.push('   ketik /start atau klik menu kembali.');
    
    return formatChatBubble(lines.join('\n'), '🔒 WAJIB JOIN', 'warning');
}

async function handleCheckMembership(ctx) {
    const userId = ctx.from.id;
    const chatId = ctx.chat.id;
    const messageId = ctx.callbackQuery?.message?.message_id;
    
    try {
        await ctx.answerCbQuery('🔄 Mengecek keanggotaan...');
    } catch (e) {}
    
    const { joined, missing } = await checkUserMembership(userId);
    
    if (joined) {
        const text = formatChatBubble(
            '✅ Anda sudah join semua channel/group!\n\nSilakan gunakan bot kembali.',
            '✅ AKTIF',
            'success'
        );
        
        const keyboard = getMainMenuKeyboard(userId);
        await sendOrEditWithWallpaper(ctx, chatId, messageId, text, keyboard, 'success');
    } else {
        const text = await formatRequiredChannelsMessage(missing);
        const keyboard = Markup.inlineKeyboard([
            [createColoredButton('Cek Lagi', 'check_membership_cb', 'info')],
            [createColoredButton('Buka Channel', 'open_channels_cb', 'join')]
        ]);
        
        await sendOrEditWithWallpaper(ctx, chatId, messageId, text, keyboard, 'warning');
    }
}

async function handleOpenChannels(ctx) {
    const userId = ctx.from.id;
    const chatId = ctx.chat.id;
    const messageId = ctx.callbackQuery?.message?.message_id;
    
    try {
        await ctx.answerCbQuery('📱 Membuka link channel...');
    } catch (e) {}
    
    const buttons = [];
    
    for (const channelId of REQUIRED_CHANNELS) {
        try {
            const chat = await global.botInstance.telegram.getChat(channelId);
            const username = chat.username;
            const title = chat.title || 'Channel';
            
            if (username) {
                buttons.push([
                    Markup.button.url(`🔵 ${title}`, `https://t.me/${username}`)
                ]);
            } else {
                try {
                    const inviteLink = await global.botInstance.telegram.createChatInviteLink(channelId, {
                        member_limit: 1,
                        expire_date: Math.floor(Date.now() / 1000) + 3600
                    });
                    buttons.push([
                        Markup.button.url(`🔵 ${title}`, inviteLink)
                    ]);
                } catch (e) {
                    buttons.push([
                        Markup.button.callback(`🔵 ${title} (ID: ${channelId})`, 'no_action')
                    ]);
                }
            }
        } catch (error) {
            buttons.push([
                Markup.button.callback(`🔵 Channel ${channelId}`, 'no_action')
            ]);
        }
    }
    
    buttons.push([
        createColoredButton('Cek Lagi', 'check_membership_cb', 'primary')
    ]);
    buttons.push([
        createColoredButton('Kembali', 'main_menu_cb', 'back')
    ]);
    
    const text = formatChatBubble(
        '📱 KLIK LINK DI BAWAH UNTUK JOIN\n\nJoin semua channel/group di bawah ini agar bisa menggunakan bot.',
        '📱 JOIN CHANNEL',
        'info'
    );
    
    const keyboard = Markup.inlineKeyboard(buttons);
    await sendOrEditWithWallpaper(ctx, chatId, messageId, text, keyboard, 'info');
}

// =====================================================================
// === DEPOSIT UTILITY FUNCTIONS =======================================
// =====================================================================

function generateUniqueCode() {
    const usedCodes = new Set();
    const now = Date.now() / 1000;
    
    for (const id in PENDING_DEPOSITS) {
        const deposit = PENDING_DEPOSITS[id];
        if (deposit.status === 'pending' && (now - deposit.created_at) < 86400) {
            usedCodes.add(deposit.unique_code);
        }
    }
    
    let attempts = 0;
    while (attempts < 1000) {
        const code = String(Math.floor(Math.random() * 999) + 1).padStart(3, '0');
        if (!usedCodes.has(code)) {
            return code;
        }
        attempts++;
    }
    return String(Date.now() % 999 + 1).padStart(3, '0');
}

function calculateTotalAmount(baseAmount, uniqueCode) {
    return baseAmount + parseInt(uniqueCode);
}

function generateDynamicQRIS(totalAmount) {
    try {
        const baseData = MY_QRIS_DATA.slice(0, -4);
        const strNominal = String(totalAmount);
        const lenNominal = String(strNominal.length).padStart(2, '0');
        return `${baseData}54${lenNominal}${strNominal}5802ID`;
    } catch (error) {
        logger.error('QRIS generation failed:', error);
        return MY_QRIS_DATA;
    }
}

async function createQRImage(qrData) {
    try {
        const qrCode = await QRCode.toBuffer(qrData, {
            errorCorrectionLevel: 'L',
            width: 400,
            margin: 4
        });
        return qrCode;
    } catch (error) {
        logger.error('QR Code generation failed:', error);
        throw error;
    }
}

// =====================================================================
// === CREATE WHATSAPP REPORT ==========================================
// =====================================================================

function createWhatsAppReport(phoneNumberObj, formattedNumber) {
    const now = new Date();
    const isoTime = now.toISOString().replace('Z', '+0700');
    
    const models = ["M2006C3LG", "M2010J19SG", "M2101K7BG", "M2103K19G", "M2104K10AG"];
    const devices = ["dandelion", "lime", "rosemary", "citrus", "lisa"];
    const products = ["dandelion_id", "lime_in", "rosemary_global", "citrus_global", "lisa_global"];
    const boards = ["dandelion", "lime", "rosemary", "citrus", "lisa"];
    const versions = ["2.25.26.74", "2.25.25.12", "2.25.24.08", "2.25.23.45", "2.25.22.67"];
    const osVersions = ["11", "12", "13", "14"];
    const carriers = ["XL", "Telkomsel", "Indosat", "Smartfren", "Three"];
    const networks = ["L.T.E.", "5.G.", "4.G.", "H.S.P.A."];
    const phoneTypes = ["G.S.M.", "C.D.M.A.", "L.T.E."];
    const architectures = ["armv8l", "armv7a", "arm64-v8a", "armeabi-v7a"];
    const mccMncs = ["510-11", "510-10", "510-08", "510-01", "510-03"];
    const manufacturers = ["Xiaomi", "Xiaomi", "Xiaomi", "Samsung", "Oppo"];
    const permissions = [
        "android.permission.BLUETOOTH_CONNECT, android.permission.POST_NOTIFICATIONS, android.permission.CAMERA, android.permission.RECORD_AUDIO",
        "android.permission.CAMERA, android.permission.RECORD_AUDIO, android.permission.READ_CONTACTS, android.permission.WRITE_CONTACTS",
        "android.permission.POST_NOTIFICATIONS, android.permission.CAMERA, android.permission.RECORD_AUDIO, android.permission.ACCESS_COARSE_LOCATION"
    ];
    const contexts = ["deeplink/support", "settings/help", "contact/support", "account/issue"];
    const builds = [
        `RP1A.200720.011.V12.5.4.0.RCDIDXM:user/release-keys`,
        `RKQ1.211119.001.V13.0.5.0.SKEMIXM:user/release-keys`,
        `SKQ1.211006.001.V13.0.4.0.SJGMIXM:user/release-keys`
    ];
    
    const model = models[Math.floor(Math.random() * models.length)];
    const device = devices[Math.floor(Math.random() * devices.length)];
    const product = products[Math.floor(Math.random() * products.length)];
    const board = boards[Math.floor(Math.random() * boards.length)];
    const version = versions[Math.floor(Math.random() * versions.length)];
    const osVersion = osVersions[Math.floor(Math.random() * osVersions.length)];
    const carrier = carriers[Math.floor(Math.random() * carriers.length)];
    const network = networks[Math.floor(Math.random() * networks.length)];
    const phoneType = phoneTypes[Math.floor(Math.random() * phoneTypes.length)];
    const architecture = architectures[Math.floor(Math.random() * architectures.length)];
    const mccMnc = mccMncs[Math.floor(Math.random() * mccMncs.length)];
    const manufacturer = manufacturers[Math.floor(Math.random() * manufacturers.length)];
    const missingPermissions = permissions[Math.floor(Math.random() * permissions.length)];
    const context = contexts[Math.floor(Math.random() * contexts.length)];
    const build = builds[Math.floor(Math.random() * builds.length)];
    
    const reportData = {
        "App": "com.whatsapp",
        "Architecture": architecture,
        "AutoConf status": Math.random() > 0.3 ? "autoconf_server_enabled" : "autoconf_server_disabled",
        "Board": board,
        "Build": build,
        "CCode": `${phoneNumberObj.getCountryCode()} ${phoneNumberObj.getNationalNumber()}`,
        "CPU ABI": architecture,
        "Carrier": carrier,
        "Description": version,
        "Device": device,
        "Device ID": Math.floor(Math.random() * 999999),
        "Device ISO8601": isoTime,
        "Email OTP status": Math.random() > 0.3 ? "email_otp_not_eligible" : "email_otp_eligible",
        "Embeddings Index": `state: ${['NOT_STARTED', 'STARTED', 'COMPLETED'][Math.floor(Math.random() * 3)]}, progress: ${Math.floor(Math.random() * 100)}, finished: ${['--', 'yes', 'no'][Math.floor(Math.random() * 3)]}`,
        "FAQ Results Read": Math.floor(Math.random() * 20 + 5),
        "FAQ Results Returned": Math.floor(Math.random() * 20 + 5),
        "Is Foldable": Math.random() > 0.9,
        "Is Tablet": Math.random() > 0.9,
        "Kernel": `Unknown release unknown version ${Math.floor(Math.random() * 100 + 1)}`,
        "LC": ["", "id", "en", "ms"][Math.floor(Math.random() * 4)],
        "LG": ["pl", "id", "en", "ms"][Math.floor(Math.random() * 4)],
        "Manufacturer": manufacturer,
        "Missing Permissions": missingPermissions,
        "Model": model,
        "Network Type": network,
        "OS": osVersion,
        "PSI abprops:": `ai_psi_enabled:${Math.random() > 0.5}, semantic_search_enabled:${Math.random() > 0.5}`,
        "Phone Type": phoneType,
        "Product": product,
        "Radio MCC-MNC": mccMnc,
        "SIM MCC-MNC": mccMnc,
        "Target": Math.random() > 0.5 ? "release" : "beta",
        "Version": version,
        "WA old status": ["wa_old_entered", "wa_old_not_entered", "wa_old_skipped"][Math.floor(Math.random() * 3)],
        "Debug info": ["unregistered", "registered", "pending"][Math.floor(Math.random() * 3)],
        "MDEnabled": Math.random() > 0.3,
        "HasMdCompanion": Math.random() > 0.7,
        "Context": context,
        "useragent": `WhatsApp/${version} Android/${osVersion} Device/${model}`,
        "Socket Conn": Math.random() > 0.5 ? "DN" : "UP",
        "Free Space Built-In": `${Math.floor(Math.random() * 2000000000 + 500000000)} (${Math.floor(Math.random() * 2000 + 500)} MB)`,
        "Free Space Removable": `${Math.floor(Math.random() * 2000000000 + 500000000)} (${Math.floor(Math.random() * 2000 + 500)} MB)`,
        "Smb count": String(Math.floor(Math.random() * 10)),
        "Ent count": String(Math.floor(Math.random() * 10)),
        "Connection": network,
        "Diagnostic Codes": `FE-GDE FE-GDC FE-VIDC FE-SMSRTV ${Math.random() > 0.5 ? 'FE-PHONE' : ''}`,
        "Sim": ` ${Math.floor(Math.random() * 6 + 1)}`,
        "L Distance": Math.floor(Math.random() * 20 + 1),
        "Network metered": `449:${Math.random() > 0.3}`,
        "Network restricted": "449:false",
        "Data roaming": Math.random() > 0.5 ? "false" : "true",
        "Tel roaming": Math.random() > 0.5 ? "false" : "true",
        "ABprops hash state": Math.random() > 0.5 ? "unregistered" : "registered",
        "Serverprops hash state": Math.random() > 0.5 ? "unregistered" : "registered",
        "anid": crypto.randomBytes(16).toString('hex'),
        "XPMigrated": Math.random() > 0.5 ? "yes" : "no",
        "Screen reader": Math.random() > 0.9,
        "Fingerprint eligible": Math.random() > 0.7,
        "Last local backup time": Math.random() > 0.5 ? "never" : new Date().toISOString().replace('Z', '+0700'),
        "Google account added": Math.random() > 0.3,
        "Groups media visibility": Math.random() > 0.5 ? "default" : "always",
        "Individual media visibility": Math.random() > 0.5 ? "default" : "always",
        "In scoped mode": Math.random() > 0.3,
        "Has unexpected .nomedia": Math.random() > 0.9,
        "Is Companion": Math.random() > 0.9,
        "Has Wear OS Companion": Math.random() > 0.9,
        "saga_copy": Math.random() > 0.5 ? "true" : "false",
        "pn": formattedNumber.replace(/\D/g, '')
    };
    
    const jsonContent = JSON.stringify(reportData, null, 4);
    return Buffer.from(jsonContent, 'utf8');
}

// =====================================================================
// === CREATE ZIP BUFFER ===============================================
// =====================================================================

async function createZipBuffer(jsonBuffer) {
    const randomJsonName = `logs.json`;
    
    const localFileHeader = Buffer.alloc(30);
    localFileHeader.writeUInt32LE(0x04034b50, 0);
    localFileHeader.writeUInt16LE(0x0014, 4);
    localFileHeader.writeUInt16LE(0x0000, 6);
    localFileHeader.writeUInt16LE(0x0000, 8);
    localFileHeader.writeUInt16LE(0x0000, 10);
    localFileHeader.writeUInt16LE(0x0000, 12);
    localFileHeader.writeUInt32LE(0x00000000, 14);
    localFileHeader.writeUInt32LE(jsonBuffer.length, 18);
    localFileHeader.writeUInt32LE(jsonBuffer.length, 22);
    localFileHeader.writeUInt16LE(randomJsonName.length, 26);
    localFileHeader.writeUInt16LE(0x0000, 28);
    
    const filenameBuffer = Buffer.from(randomJsonName, 'utf8');
    
    const centralDirHeader = Buffer.alloc(46);
    centralDirHeader.writeUInt32LE(0x02014b50, 0);
    centralDirHeader.writeUInt16LE(0x0014, 4);
    centralDirHeader.writeUInt16LE(0x0014, 6);
    centralDirHeader.writeUInt16LE(0x0000, 8);
    centralDirHeader.writeUInt16LE(0x0000, 10);
    centralDirHeader.writeUInt16LE(0x0000, 12);
    centralDirHeader.writeUInt16LE(0x0000, 14);
    centralDirHeader.writeUInt32LE(0x00000000, 16);
    centralDirHeader.writeUInt32LE(jsonBuffer.length, 20);
    centralDirHeader.writeUInt32LE(jsonBuffer.length, 24);
    centralDirHeader.writeUInt16LE(randomJsonName.length, 28);
    centralDirHeader.writeUInt16LE(0x0000, 30);
    centralDirHeader.writeUInt16LE(0x0000, 32);
    centralDirHeader.writeUInt16LE(0x0000, 34);
    centralDirHeader.writeUInt16LE(0x0000, 36);
    centralDirHeader.writeUInt32LE(0x00000000, 38);
    centralDirHeader.writeUInt32LE(0x00000000, 42);
    
    const endOfCentralDir = Buffer.alloc(22);
    endOfCentralDir.writeUInt32LE(0x06054b50, 0);
    endOfCentralDir.writeUInt16LE(0x0000, 4);
    endOfCentralDir.writeUInt16LE(0x0000, 6);
    endOfCentralDir.writeUInt16LE(0x0001, 8);
    endOfCentralDir.writeUInt16LE(0x0001, 10);
    endOfCentralDir.writeUInt32LE(46 + randomJsonName.length, 12);
    endOfCentralDir.writeUInt32LE(30 + randomJsonName.length + jsonBuffer.length, 16);
    endOfCentralDir.writeUInt16LE(0x0000, 20);
    
    const parts = [
        localFileHeader,
        filenameBuffer,
        jsonBuffer,
        centralDirHeader,
        filenameBuffer,
        endOfCentralDir
    ];
    
    return Buffer.concat(parts);
}

// =====================================================================
// === SEND EMAIL ======================================================
// =====================================================================

async function sendAppealEmail(fromEmail, fromPassword, toEmail, subject, bodyHtml, zipBuffer) {
    await delay(Math.random() * 5000 + 3000);
    
    const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: {
            user: fromEmail,
            pass: fromPassword
        },
        pool: true,
        maxConnections: 1,
        rateDelta: 5000
    });
    
    const randomZipName = `laporan_${crypto.randomBytes(8).toString('hex')}.zip`;
    const plainTextBody = bodyHtml.replace(/<br>/g, '\n').replace(/<[^>]*>/g, '');
    
    const headers = {
        'Message-ID': generateMessageId(),
        'Date': new Date().toUTCString(),
        'X-Mailer': getRandomMailer(),
        'X-Priority': getRandomPriority(),
        'X-MSMail-Priority': Math.random() > 0.5 ? 'High' : 'Normal',
        'Importance': Math.random() > 0.5 ? 'high' : 'normal',
        'X-Originating-IP': getRandomOriginatingIP(),
        'X-Client-ID': crypto.randomBytes(8).toString('hex'),
        'User-Agent': getRandomUserAgent()
    };
    
    const mailOptions = {
        from: `"${getRandomName()}" <${fromEmail}>`,
        to: toEmail,
        subject: subject,
        text: plainTextBody,
        html: bodyHtml,
        attachments: [
            {
                filename: randomZipName,
                content: zipBuffer,
                contentType: 'application/zip'
            }
        ],
        headers: headers
    };
    
    try {
        const info = await transporter.sendMail(mailOptions);
        logger.info(`✅ Email terkirim ke: ${toEmail}`);
        return info.messageId;
    } catch (error) {
        logger.error(`❌ Gagal kirim email: ${error.message}`);
        throw error;
    }
}

// =====================================================================
// === GET NEXT EMAIL ==================================================
// =====================================================================

function getNextSequentialCredential() {
    const emailPool = [];
    
    for (let i = 0; i < FROM_EMAIL.length; i++) {
        emailPool.push({ email: FROM_EMAIL[i], password: APP_PASSWORD[i], type: 'owner' });
    }
    
    const userCredsList = Object.values(USER_CREDENTIALS).flat();
    emailPool.push(...userCredsList.map(cred => ({
        email: cred.email,
        password: cred.password,
        type: 'user'
    })));
    
    for (let i = emailPool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [emailPool[i], emailPool[j]] = [emailPool[j], emailPool[i]];
    }
    
    const totalEmails = emailPool.length;
    if (!totalEmails) {
        throw new Error("Tidak ada email bot terdaftar untuk mengirim banding.");
    }
    
    if (LAST_USED_EMAIL_INDEX >= totalEmails) {
        LAST_USED_EMAIL_INDEX = 0;
    }
    
    const selectedCred = emailPool[LAST_USED_EMAIL_INDEX];
    LAST_USED_EMAIL_INDEX = (LAST_USED_EMAIL_INDEX + 1) % totalEmails;
    INDEX_MODIFIED = true;
    
    return selectedCred;
}

// =====================================================================
// === PERSISTENCE FUNCTIONS ===========================================
// =====================================================================

async function loadCredentials() {
    try {
        const data = await fs.readFile('credentials.json', 'utf8');
        const parsed = JSON.parse(data);
        if (parsed.owner_emails && parsed.owner_passwords) {
            FROM_EMAIL = parsed.owner_emails;
            APP_PASSWORD = parsed.owner_passwords;
        }
        USER_CREDENTIALS = parsed.user_credentials || {};
        logger.info('✅ Berhasil memuat kredensial');
    } catch (error) {
        if (error.code !== 'ENOENT') {
            logger.error(`Gagal memuat kredensial: ${error.message}`);
        }
    }
}

async function saveCredentials() {
    const dataToSave = {
        owner_emails: FROM_EMAIL,
        owner_passwords: APP_PASSWORD,
        user_credentials: USER_CREDENTIALS
    };
    try {
        await fs.writeFile('credentials.json', JSON.stringify(dataToSave, null, 4));
    } catch (error) {
        logger.error(`Gagal menyimpan kredensial: ${error.message}`);
    }
}

async function loadSequentialIndex() {
    try {
        const data = await fs.readFile('sequential_index.json', 'utf8');
        const parsed = JSON.parse(data);
        LAST_USED_EMAIL_INDEX = parseInt(parsed.last_index || 0);
        logger.info(`✅ Berhasil memuat indeks sequential: ${LAST_USED_EMAIL_INDEX}`);
    } catch (error) {
        if (error.code !== 'ENOENT') {
            logger.error(`Gagal memuat indeks sequential: ${error.message}`);
        }
        LAST_USED_EMAIL_INDEX = 0;
    }
}

async function saveSequentialIndex() {
    try {
        await fs.writeFile('sequential_index.json', JSON.stringify({ last_index: LAST_USED_EMAIL_INDEX }, null, 4));
    } catch (error) {
        logger.error(`Gagal menyimpan indeks sequential: ${error.message}`);
    }
}

async function loadUserLimits() {
    try {
        const data = await fs.readFile('user_limits.json', 'utf8');
        const parsed = JSON.parse(data);
        USER_LIMITS = parsed;
        logger.info(`✅ Berhasil memuat ${Object.keys(USER_LIMITS).length} data limit pengguna.`);
    } catch (error) {
        if (error.code !== 'ENOENT') {
            logger.error(`Gagal memuat limit pengguna: ${error.message}`);
        }
        USER_LIMITS = {};
    }
    return USER_LIMITS;
}

async function saveUserLimits() {
    try {
        await fs.writeFile('user_limits.json', JSON.stringify(USER_LIMITS, null, 4));
    } catch (error) {
        logger.error(`Gagal menyimpan limit pengguna: ${error.message}`);
    }
}

async function loadPremiumUsers() {
    try {
        const data = await fs.readFile('premium.json', 'utf8');
        const parsed = JSON.parse(data);
        PREMIUM_USERS = new Set(parsed.map(id => parseInt(id)));
        logger.info(`✅ Berhasil memuat ${PREMIUM_USERS.size} ID pengguna premium.`);
    } catch (error) {
        if (error.code !== 'ENOENT') {
            logger.error(`Gagal memuat pengguna premium: ${error.message}`);
        }
        PREMIUM_USERS = new Set();
    }
    return PREMIUM_USERS;
}

async function savePremiumUsers() {
    try {
        await fs.writeFile('premium.json', JSON.stringify([...PREMIUM_USERS]), null, 4);
    } catch (error) {
        logger.error(`Gagal menyimpan pengguna premium: ${error.message}`);
    }
}

async function loadDepositHistory() {
    try {
        const data = await fs.readFile('deposit_history.json', 'utf8');
        DEPOSIT_HISTORY = JSON.parse(data);
        logger.info(`✅ Loaded ${DEPOSIT_HISTORY.length} deposit history`);
    } catch (error) {
        if (error.code !== 'ENOENT') {
            logger.error(`Gagal load deposit history: ${error.message}`);
        }
        DEPOSIT_HISTORY = [];
    }
}

async function saveDepositHistory() {
    try {
        await fs.writeFile('deposit_history.json', JSON.stringify(DEPOSIT_HISTORY, null, 4));
    } catch (error) {
        logger.error(`Gagal save deposit history: ${error.message}`);
    }
}

async function loadBandingHistory() {
    try {
        const data = await fs.readFile('banding_success_history.json', 'utf8');
        BANDING_SUCCESS_HISTORY = JSON.parse(data);
        logger.info(`✅ Loaded ${BANDING_SUCCESS_HISTORY.length} banding history`);
    } catch (error) {
        if (error.code !== 'ENOENT') {
            logger.error(`Gagal load banding history: ${error.message}`);
        }
        BANDING_SUCCESS_HISTORY = [];
    }
}

async function saveBandingHistory() {
    try {
        await fs.writeFile('banding_success_history.json', JSON.stringify(BANDING_SUCCESS_HISTORY, null, 4));
    } catch (error) {
        logger.error(`Gagal save banding history: ${error.message}`);
    }
}

async function loadSubscriptions() {
    try {
        const data = await fs.readFile('subscriptions.json', 'utf8');
        PREMIUM_SUBSCRIPTIONS = JSON.parse(data);
        logger.info(`✅ Berhasil memuat ${Object.keys(PREMIUM_SUBSCRIPTIONS).length} data subscription.`);
    } catch (error) {
        if (error.code !== 'ENOENT') {
            logger.error(`Gagal memuat subscription: ${error.message}`);
        }
        PREMIUM_SUBSCRIPTIONS = {};
    }
    return PREMIUM_SUBSCRIPTIONS;
}

async function saveSubscriptions() {
    try {
        await fs.writeFile('subscriptions.json', JSON.stringify(PREMIUM_SUBSCRIPTIONS, null, 4));
    } catch (error) {
        logger.error(`Gagal menyimpan subscription: ${error.message}`);
    }
}

// =====================================================================
// === REFERRAL PERSISTENCE ============================================
// =====================================================================

async function loadReferrals() {
    try {
        const data = await fs.readFile('referrals.json', 'utf8');
        USER_REFERRALS = JSON.parse(data);
        logger.info(`✅ Berhasil memuat ${Object.keys(USER_REFERRALS).length} data referral.`);
    } catch (error) {
        if (error.code !== 'ENOENT') {
            logger.error(`Gagal memuat referral: ${error.message}`);
        }
        USER_REFERRALS = {};
    }
    return USER_REFERRALS;
}

async function saveReferrals() {
    try {
        await fs.writeFile('referrals.json', JSON.stringify(USER_REFERRALS, null, 4));
    } catch (error) {
        logger.error(`Gagal menyimpan referral: ${error.message}`);
    }
}

// =====================================================================
// === LOAD ALL DATA ===================================================
// =====================================================================

async function loadAllData() {
    await loadCredentials();
    await loadUserLimits();
    await loadPremiumUsers();
    await loadSequentialIndex();
    await loadDepositHistory();
    await loadBandingHistory();
    await loadSubscriptions();
    await loadReferrals();
}

async function saveAllData() {
    await saveCredentials();
    await saveUserLimits();
    await savePremiumUsers();
    await saveSequentialIndex();
    await saveDepositHistory();
    await saveBandingHistory();
    await saveSubscriptions();
    await saveReferrals();
}

// =====================================================================
// === VALIDASI GROUP ==================================================
// =====================================================================

async function validateGroupIds() {
    const groups = [
        { id: DEPOSIT_GROUP_ID, name: 'Deposit Group' },
        { id: SUCCESS_GROUP_ID, name: 'Success Group' }
    ];
    
    for (const group of groups) {
        if (!group.id) {
            logger.warn(`⚠️ ${group.name} tidak dikonfigurasi`);
            continue;
        }
        
        try {
            const chat = await global.botInstance.telegram.getChat(group.id);
            logger.info(`✅ ${group.name} valid: ${chat.title || chat.id}`);
        } catch (error) {
            logger.error(`❌ ${group.name} tidak valid: ${error.message}`);
            
            if (group.name === 'Deposit Group') {
                DEPOSIT_GROUP_ID = null;
                logger.warn('⚠️ Deposit Group dinonaktifkan');
            } else if (group.name === 'Success Group') {
                SUCCESS_GROUP_ID = null;
                logger.warn('⚠️ Success Group dinonaktifkan');
            }
        }
    }
}

async function safeSendToGroup(chatId, text, options = {}) {
    if (!chatId) {
        logger.warn('⚠️ Chat ID tidak tersedia');
        return null;
    }
    
    try {
        const chat = await global.botInstance.telegram.getChat(chatId);
        if (!chat) {
            logger.warn(`⚠️ Chat ${chatId} tidak ditemukan`);
            return null;
        }
        
        return await global.botInstance.telegram.sendMessage(
            chatId,
            text,
            {
                parse_mode: 'HTML',
                ...options
            }
        );
    } catch (error) {
        if (error.message.includes('chat not found')) {
            logger.error(`❌ Chat ${chatId} tidak ditemukan.`);
            
            if (DEPOSIT_GROUP_ID === chatId) {
                DEPOSIT_GROUP_ID = null;
                logger.warn('⚠️ Deposit group dinonaktifkan');
            }
            if (SUCCESS_GROUP_ID === chatId) {
                SUCCESS_GROUP_ID = null;
                logger.warn('⚠️ Success group dinonaktifkan');
            }
        }
        return null;
    }
}

// =====================================================================
// === DEPOSIT FORMAT FUNCTIONS ========================================
// =====================================================================

function formatDepositMenu() {
    const lines = [
        '💰 DEPOSIT LIMIT',
        '',
        '📌 Aturan Deposit:',
        '• Minimal: Rp 1.000',
        '• Kode unik: 1-999 (fee)',
        '• Total bayar = Nominal + Kode Unik',
        '',
        '📝 Contoh:',
        'Nominal: Rp 10.000',
        'Kode unik: 042',
        'Total bayar: Rp 10.042',
        '',
        '⚠️ Minimal Rp 1.000'
    ];
    return formatChatBubble(lines.join('\n'), '💰 DEPOSIT', 'deposit');
}

function formatDepositQR(amount, uniqueCode, totalAmount, transactionId, qrBuffer) {
    const lines = [
        '💳 QRIS PEMBAYARAN',
        '',
        `💰 Nominal: Rp ${amount.toLocaleString()}`,
        `🔑 Kode Unik: ${uniqueCode}`,
        `💵 Total Bayar: Rp ${totalAmount.toLocaleString()}`,
        `🆔 Transaksi: ${transactionId}`,
        '',
        '📱 Scan QRIS di bawah:',
        '',
        '📌 Setelah transfer:',
        'Owner akan verifikasi otomatis',
        '',
        '⏳ Validitas QR: 15 menit'
    ];
    return {
        text: formatChatBubble(lines.join('\n'), '💳 QRIS', 'deposit'),
        qrBuffer: qrBuffer
    };
}

function formatDepositVerified(transactionId, amount, uniqueCode, newBalance) {
    const lines = [
        '✅ DEPOSIT DIVERIFIKASI',
        '',
        `🆔 Transaksi: ${transactionId}`,
        `💰 Nominal: Rp ${amount.toLocaleString()}`,
        `🔑 Kode Unik: ${uniqueCode}`,
        `📊 Saldo Baru: ${newBalance}`,
        '',
        '🎉 Saldo telah otomatis ditambahkan!',
        'Silakan gunakan fitur FIX MERAH.'
    ];
    return formatChatBubble(lines.join('\n'), '✅ VERIFIED', 'verified');
}

function formatDepositRejected(transactionId, amount, uniqueCode) {
    const lines = [
        '❌ DEPOSIT DITOLAK',
        '',
        `🆔 Transaksi: ${transactionId}`,
        `💰 Nominal: Rp ${amount.toLocaleString()}`,
        `🔑 Kode Unik: ${uniqueCode}`,
        '',
        '❌ Deposit ditolak oleh owner.',
        'Silakan hubungi owner untuk info lebih lanjut.'
    ];
    return formatChatBubble(lines.join('\n'), '❌ DITOLAK', 'error');
}

// =====================================================================
// === BANDING FORMAT FUNCTIONS ========================================
// =====================================================================

function formatFixMerahGuide() {
    const guideText = 
        '🚨 CARA FIX MERAH\n\n' +
        '📌 Langkah-langkah:\n' +
        '1. Pastikan nomor terdaftar WhatsApp r\n' +
        '2. ada tombol hubungi bantuan\n'+
        '3. Kirim dengan format +628xxxxxxxxx\n' +
        '4. Tunggu proses 5-15 detik\n' +
        '5. Jangan spam\n' +
        '6. Cek status setelah 1-2 menit\n\n' +
        '⚡ TIPS:\n' +
        '• Gunakan nomor yang benar\n' +
        '• Nomor terdaftar di WhatsApp\n' +
        '• Pastikan koneksi stabil\n' +
        '• Jika gagal, coba ulang nanti\n' +
        '• User baru gratis 1000 saldo\n\n'; +
        
    
    return formatChatBubble(guideText, '📖 PANDUAN FIX MERAH', 'guide');
}

function formatSuccessBanding(sensorNumber, balanceStatus) {
    const variants = [
        `🎉 FIX MERAH BERHASIL\n\n📱 Nomor: ${sensorNumber}\n📨 Status: ✅ Terkirim ke WhatsApp\n📎 Lampiran: 📦 Data Terlampir\n\n${balanceStatus}\n\n💌 TUNGGU 1-2 MENIT\n⚠️ JIKA MASIH MERAH = GANTI NOMOR KIDS`,
        `🎉 BANDING SUKSES!\n\n📱 Target: ${sensorNumber}\n📨 Email: ✅ Berhasil dikirim\n📎 Data: ✅ Terlampir\n\n${balanceStatus}\n\n⏳ Verifikasi 1-2 menit\n❗ Jika masih merah, coba lagi`
    ];
    return formatChatBubble(variants[Math.floor(Math.random() * variants.length)], '✅ SUKSES FIX', 'success');
}

function formatErrorBanding(errorMsg, balanceStatus) {
    const variants = [
        `❌ GAGAL MENGIRIM\n\n${errorMsg}\n\n${balanceStatus}\n\n💡 Coba lagi atau hubungi owner`,
        `⚠️ TERJADI KESALAHAN\n\n${errorMsg}\n\n${balanceStatus}\n\n🔄 Silakan coba lagi nanti`
    ];
    return formatChatBubble(variants[Math.floor(Math.random() * variants.length)], '❌ GAGAL', 'error');
}

// =====================================================================
// === DEPOSIT HANDLERS ================================================
// =====================================================================

async function handleDepositMenu(ctx) {
    const chatId = ctx.chat.id;
    const messageId = ctx.callbackQuery?.message?.message_id;
    
    const text = formatDepositMenu();
    const keyboard = getDepositKeyboard();
    
    try {
        if (ctx.callbackQuery && messageId) {
            await editWithWallpaper(ctx, chatId, messageId, text, keyboard, 'deposit');
        } else {
            await sendOrEditWithWallpaper(ctx, chatId, null, text, keyboard, 'deposit');
        }
    } catch (error) {
        logger.error(`Deposit menu error: ${error.message}`);
        await ctx.reply(text, {
            parse_mode: 'HTML',
            reply_markup: keyboard.reply_markup
        });
    }
}

async function handleDepositCustom(ctx) {
    const chatId = ctx.chat.id;
    try {
        await ctx.answerCbQuery();
    } catch (e) {}
    
    USER_STATE[chatId] = {
        step: 'waiting_deposit_amount',
        timestamp: Date.now() / 1000
    };
    
    const text = formatChatBubble(
        '✏️ Masukkan nominal deposit:\n\n' +
        `📌 Minimal: Rp ${DEPOSIT_CONFIG.minAmount.toLocaleString()}\n` +
        `📌 Maksimal: Rp ${DEPOSIT_CONFIG.maxAmount.toLocaleString()}\n` +
        '📝 Contoh: 15000\n\n' +
        '⬅️ Ketik /cancel untuk batal',
        '✏️ CUSTOM DEPOSIT',
        'warning'
    );
    
    await ctx.telegram.sendMessage(chatId, text, { parse_mode: 'HTML' });
}

async function processDeposit(ctx, baseAmount) {
    const chatId = ctx.chat.id;
    const userId = ctx.from.id;
    
    try {
        const uniqueCode = generateUniqueCode();
        const totalAmount = calculateTotalAmount(baseAmount, uniqueCode);
        const depositId = generateUniqueId('DEP-');
        
        const qrData = generateDynamicQRIS(totalAmount);
        const qrBuffer = await createQRImage(qrData);
        
        PENDING_DEPOSITS[depositId] = {
            user_id: String(userId),
            base_amount: baseAmount,
            unique_code: uniqueCode,
            total_amount: totalAmount,
            deposit_id: depositId,
            status: 'pending',
            created_at: Date.now() / 1000,
            chat_id: chatId,
            user_name: ctx.from.first_name || ctx.from.username || 'User'
        };
        
        const { text, qrBuffer: qrImage } = formatDepositQR(
            baseAmount, uniqueCode, totalAmount, depositId, qrBuffer
        );
        
        await ctx.replyWithPhoto(
            { source: qrImage },
            {
                caption: text,
                parse_mode: 'HTML'
            }
        );
        
        const verifyKeyboard = Markup.inlineKeyboard([
            [
                createColoredButton('Verifikasi', `verify_deposit_${depositId}`, 'success'),
                createColoredButton('Tolak', `reject_deposit_${depositId}`, 'danger')
            ]
        ]);
        
        const ownerMsg = formatChatBubble(
            `📋 DEPOSIT BARU\n\n` +
            `🆔 Deposit ID: ${depositId}\n` +
            `👤 User: ${userId}\n` +
            `👤 Nama: ${ctx.from.first_name || 'Tidak ada'}\n` +
            `💰 Nominal: Rp ${baseAmount.toLocaleString()}\n` +
            `🔑 Kode Unik: ${uniqueCode}\n` +
            `💵 Total Bayar: Rp ${totalAmount.toLocaleString()}\n` +
            `⏳ Status: Menunggu verifikasi...`,
            '💰 DEPOSIT BARU',
            'deposit'
        );
        
        await ctx.telegram.sendMessage(
            OWNER_ID,
            ownerMsg,
            {
                parse_mode: 'HTML',
                reply_markup: verifyKeyboard.reply_markup
            }
        );
        
        USER_STATE[chatId] = {
            step: 'waiting_deposit_verification',
            deposit_id: depositId,
            amount: baseAmount,
            unique_code: uniqueCode,
            total_amount: totalAmount,
            timestamp: Date.now() / 1000
        };
        
        if (DEPOSIT_GROUP_ID) {
            const { text: groupText, reply_markup: groupReply } = formatDepositGroupWithButton(
                userId, baseAmount, uniqueCode, totalAmount, 'pending'
            );
            await safeSendToGroup(
                DEPOSIT_GROUP_ID,
                groupText,
                {
                    parse_mode: 'HTML',
                    reply_markup: groupReply,
                    disable_web_page_preview: true
                }
            );
        }
        
        const waitingMsg = formatChatBubble(
            `✅ DEPOSIT DIBUAT\n\n` +
            `📋 Deposit ID: ${depositId}\n` +
            `💰 Total: Rp ${totalAmount.toLocaleString()}\n` +
            `🔑 Kode Unik: ${uniqueCode}\n\n` +
            `📌 Status: ⏳ Menunggu Verifikasi Owner\n` +
            `⏱️ Proses verifikasi maksimal 15 menit\n\n` +
            `💡 Owner akan memverifikasi deposit Anda.`,
            '⏳ MENUNGGU VERIFIKASI',
            'warning'
        );
        
        await ctx.reply(waitingMsg, { parse_mode: 'HTML' });
        
        setTimeout(async () => {
            if (PENDING_DEPOSITS[depositId]?.status === 'pending') {
                await autoVerifyDeposit(depositId);
            }
        }, DEPOSIT_CONFIG.expiryTime);
        
        return depositId;
        
    } catch (error) {
        logger.error(`❌ Process deposit error: ${error.message}`);
        await ctx.reply(
            formatChatBubble(
                `❌ GAGAL MEMBUAT DEPOSIT\n\n${error.message}`,
                '❌ ERROR',
                'error'
            ),
            { parse_mode: 'HTML' }
        );
        delete USER_STATE[chatId];
        return null;
    }
}

// =====================================================================
// === PREMIUM HANDLERS ================================================
// =====================================================================

async function handlePremiumSubscription(ctx) {
    const chatId = ctx.chat.id;
    const userId = ctx.from.id;
    const messageId = ctx.callbackQuery?.message?.message_id;
    
    if (isUserPremium(userId)) {
        const remaining = getPremiumRemainingDays(userId);
        try {
            await ctx.answerCbQuery({
                text: `Anda sudah premium! Sisa ${remaining} hari.`,
                show_alert: true
            });
        } catch (e) {}
        return;
    }
    
    const text = formatChatBubble(
        `⭐ PREMIUM SUBSCRIPTION\n\n` +
        `💰 Harga: Rp ${PREMIUM_PRICE.toLocaleString()}\n` +
        `📅 Durasi: ${PREMIUM_DURATION} hari\n` +
        `🎯 Limit: UNLIMITED\n\n` +
        `📌 Keuntungan Premium:\n` +
        `• ✅ Unlimited banding\n` +
        `• ✅ Tidak perlu deposit lagi\n` +
        `• ✅ Prioritas tinggi\n` +
        `• ✅ Akses ${PREMIUM_DURATION} hari penuh\n\n` +
        `💳 Bayar Rp ${PREMIUM_PRICE.toLocaleString()}\n` +
        `Klik tombol di bawah untuk membeli:`,
        '⭐ PREMIUM SUBSCRIPTION',
        'premium'
    );
    
    const keyboard = Markup.inlineKeyboard([
        [
            createColoredButton('Beli Premium Rp 10.000', 'buy_premium_cb', 'premium'),
            createColoredButton('Batal', 'deposit_menu_cb', 'back')
        ]
    ]);
    
    if (ctx.callbackQuery) {
        await editWithWallpaper(ctx, chatId, messageId, text, keyboard, 'premium');
    } else {
        await ctx.reply(text, {
            parse_mode: 'HTML',
            reply_markup: keyboard.reply_markup
        });
    }
}

async function processPremiumPurchase(ctx) {
    const chatId = ctx.chat.id;
    const userId = ctx.from.id;
    
    try {
        const uniqueCode = generateUniqueCode();
        const totalAmount = PREMIUM_PRICE + parseInt(uniqueCode);
        const depositId = generateUniqueId('PRM-');
        
        const qrData = generateDynamicQRIS(totalAmount);
        const qrBuffer = await createQRImage(qrData);
        
        PENDING_DEPOSITS[depositId] = {
            user_id: String(userId),
            base_amount: PREMIUM_PRICE,
            unique_code: uniqueCode,
            total_amount: totalAmount,
            deposit_id: depositId,
            status: 'pending',
            created_at: Date.now() / 1000,
            chat_id: chatId,
            user_name: ctx.from.first_name || ctx.from.username || 'User',
            type: 'premium_subscription'
        };
        
        const { text, qrBuffer: qrImage } = formatDepositQR(
            PREMIUM_PRICE, uniqueCode, totalAmount, depositId, qrBuffer
        );
        
        await ctx.replyWithPhoto(
            { source: qrImage },
            {
                caption: text,
                parse_mode: 'HTML'
            }
        );
        
        const verifyKeyboard = Markup.inlineKeyboard([
            [
                createColoredButton('Verifikasi Premium', `verify_premium_${depositId}`, 'success'),
                createColoredButton('Tolak', `reject_deposit_${depositId}`, 'danger')
            ]
        ]);
        
        const ownerMsg = formatChatBubble(
            `⭐ PREMIUM SUBSCRIPTION\n\n` +
            `🆔 Deposit ID: ${depositId}\n` +
            `👤 User: ${userId}\n` +
            `👤 Nama: ${ctx.from.first_name || 'Tidak ada'}\n` +
            `💰 Harga: Rp ${PREMIUM_PRICE.toLocaleString()}\n` +
            `🔑 Kode Unik: ${uniqueCode}\n` +
            `💵 Total Bayar: Rp ${totalAmount.toLocaleString()}\n` +
            `📅 Durasi: ${PREMIUM_DURATION} hari\n` +
            `⏳ Status: Menunggu verifikasi...`,
            '⭐ PREMIUM ORDER',
            'premium'
        );
        
        await ctx.telegram.sendMessage(
            OWNER_ID,
            ownerMsg,
            {
                parse_mode: 'HTML',
                reply_markup: verifyKeyboard.reply_markup
            }
        );
        
        const waitingMsg = formatChatBubble(
            `🎉 ORDER PREMIUM DIBUAT\n\n` +
            `📋 Deposit ID: ${depositId}\n` +
            `💰 Total: Rp ${totalAmount.toLocaleString()}\n` +
            `🔑 Kode Unik: ${uniqueCode}\n` +
            `📅 Durasi: ${PREMIUM_DURATION} hari\n\n` +
            `📌 Status: ⏳ Menunggu Verifikasi Owner\n` +
            `⏱️ Proses verifikasi maksimal 15 menit\n\n` +
            `💡 Owner akan mengaktifkan premium Anda.`,
            '⏳ MENUNGGU VERIFIKASI',
            'warning'
        );
        
        await ctx.reply(waitingMsg, { parse_mode: 'HTML' });
        
        setTimeout(async () => {
            if (PENDING_DEPOSITS[depositId]?.status === 'pending') {
                await autoVerifyDeposit(depositId);
            }
        }, DEPOSIT_CONFIG.expiryTime);
        
    } catch (error) {
        logger.error(`❌ Premium purchase error: ${error.message}`);
        await ctx.reply(
            formatChatBubble(
                `❌ GAGAL MEMBELI PREMIUM\n\n${error.message}`,
                '❌ ERROR',
                'error'
            ),
            { parse_mode: 'HTML' }
        );
    }
}

// =====================================================================
// === AUTO VERIFY DEPOSIT =============================================
// =====================================================================

async function autoVerifyDeposit(depositId) {
    const deposit = PENDING_DEPOSITS[depositId];
    if (!deposit || deposit.status !== 'pending') return;
    
    const userId = parseInt(deposit.user_id);
    const amount = deposit.base_amount;
    const uniqueCode = deposit.unique_code;
    const totalAmount = deposit.total_amount;
    const chatId = deposit.chat_id;
    const isPremiumOrder = deposit.type === 'premium_subscription';
    
    deposit.status = 'verified';
    deposit.verified_at = Date.now() / 1000;
    deposit.verified_by = 'system_auto';
    
    if (isPremiumOrder) {
        const expiredAt = Date.now() + (PREMIUM_DURATION * 24 * 60 * 60 * 1000);
        PREMIUM_SUBSCRIPTIONS[userId] = {
            expiredAt: expiredAt,
            purchasedAt: Date.now(),
            duration: PREMIUM_DURATION,
            price: amount
        };
        SUBSCRIPTION_MODIFIED = true;
        
        if (PREMIUM_USERS.has(userId)) {
            PREMIUM_USERS.delete(userId);
            PREMIUM_MODIFIED = true;
        }
        
        const msg = formatChatBubble(
            `⭐ PREMIUM AKTIF!\n\n` +
            `✅ Premium telah diaktifkan secara otomatis!\n` +
            `📅 Durasi: ${PREMIUM_DURATION} hari\n` +
            `⏳ Berakhir: ${new Date(expiredAt).toLocaleString('id-ID')}\n` +
            `🎉 Selamat menikmati unlimited banding!`,
            '⭐ PREMIUM AKTIF',
            'premium'
        );
        await global.botInstance.telegram.sendMessage(chatId, msg, { parse_mode: 'HTML' });
        
    } else {
        addReferralBalance(userId, amount, `Deposit verified (${amount})`);
        
        const msg = formatDepositVerified(
            depositId, amount, uniqueCode, getReferralBalance(userId)
        );
        await global.botInstance.telegram.sendMessage(chatId, msg, { parse_mode: 'HTML' });
    }
    
    DEPOSIT_HISTORY.push({
        transactionId: depositId,
        userId: userId,
        amount: amount,
        uniqueCode: uniqueCode,
        totalAmount: totalAmount,
        status: 'verified',
        verifiedAt: new Date().toISOString(),
        verifiedBy: 'system_auto',
        type: isPremiumOrder ? 'premium_subscription' : 'deposit'
    });
    
    if (DEPOSIT_GROUP_ID) {
        const { text, reply_markup } = formatDepositGroupWithButton(
            userId, amount, uniqueCode, totalAmount, 'verified'
        );
        await safeSendToGroup(
            DEPOSIT_GROUP_ID,
            text,
            {
                parse_mode: 'HTML',
                reply_markup: reply_markup,
                disable_web_page_preview: true
            }
        );
    }
    
    await global.botInstance.telegram.sendMessage(
        OWNER_ID,
        formatChatBubble(
            `✅ AUTO-VERIFIED\n\n` +
            `🆔 Deposit: ${depositId}\n` +
            `👤 User: ${userId}\n` +
            `💰 Amount: Rp ${amount.toLocaleString()}\n` +
            `🔑 Kode: ${uniqueCode}\n` +
            `💵 Total: Rp ${totalAmount.toLocaleString()}\n` +
            `${isPremiumOrder ? `📅 Premium ${PREMIUM_DURATION} hari` : ''}\n\n` +
            `🤖 Auto-verify setelah 15 menit`,
            isPremiumOrder ? '⭐ PREMIUM AUTO' : '✅ AUTO-VERIFIED',
            isPremiumOrder ? 'premium' : 'success'
        ),
        { parse_mode: 'HTML' }
    );
    
    await saveAllData();
    delete PENDING_DEPOSITS[depositId];
    logger.info(`✅ Auto-verified ${isPremiumOrder ? 'premium' : 'deposit'} ${depositId} for user ${userId}`);
}

// =====================================================================
// === VERIFY DEPOSIT MANUAL ===========================================
// =====================================================================

async function verifyDepositManual(ctx, depositId, isApproved) {
    const userId = ctx.from.id;
    
    if (userId !== OWNER_ID) {
        try {
            await ctx.answerCbQuery('❌ Hanya owner!', { show_alert: true });
        } catch (e) {}
        return;
    }
    
    const deposit = PENDING_DEPOSITS[depositId];
    if (!deposit) {
        try {
            await ctx.answerCbQuery('❌ Deposit tidak ditemukan!', { show_alert: true });
        } catch (e) {}
        return;
    }
    
    if (deposit.status !== 'pending') {
        try {
            await ctx.answerCbQuery(`⚠️ Deposit sudah ${deposit.status}!`, { show_alert: true });
        } catch (e) {}
        return;
    }
    
    const targetUserId = parseInt(deposit.user_id);
    const amount = deposit.base_amount;
    const uniqueCode = deposit.unique_code;
    const totalAmount = deposit.total_amount;
    const chatId = deposit.chat_id;
    const isPremiumOrder = deposit.type === 'premium_subscription';
    
    if (isApproved) {
        deposit.status = 'verified';
        deposit.verified_at = Date.now() / 1000;
        deposit.verified_by = userId;
        
        if (isPremiumOrder) {
            const expiredAt = Date.now() + (PREMIUM_DURATION * 24 * 60 * 60 * 1000);
            PREMIUM_SUBSCRIPTIONS[targetUserId] = {
                expiredAt: expiredAt,
                purchasedAt: Date.now(),
                duration: PREMIUM_DURATION,
                price: amount
            };
            SUBSCRIPTION_MODIFIED = true;
            
            if (PREMIUM_USERS.has(targetUserId)) {
                PREMIUM_USERS.delete(targetUserId);
                PREMIUM_MODIFIED = true;
            }
            
            const msg = formatChatBubble(
                `⭐ PREMIUM AKTIF!\n\n` +
                `✅ Premium telah diaktifkan!\n` +
                `📅 Durasi: ${PREMIUM_DURATION} hari\n` +
                `⏳ Berakhir: ${new Date(expiredAt).toLocaleString('id-ID')}\n` +
                `🎉 Selamat menikmati unlimited banding!`,
                '⭐ PREMIUM AKTIF',
                'premium'
            );
            await ctx.telegram.sendMessage(chatId, msg, { parse_mode: 'HTML' });
            
        } else {
            addReferralBalance(targetUserId, amount, `Deposit verified by owner (${amount})`);
            
            const msg = formatDepositVerified(
                depositId, amount, uniqueCode, getReferralBalance(targetUserId)
            );
            await ctx.telegram.sendMessage(chatId, msg, { parse_mode: 'HTML' });
        }
        
        DEPOSIT_HISTORY.push({
            transactionId: depositId,
            userId: targetUserId,
            amount: amount,
            uniqueCode: uniqueCode,
            totalAmount: totalAmount,
            status: 'verified',
            verifiedAt: new Date().toISOString(),
            verifiedBy: userId,
            type: isPremiumOrder ? 'premium_subscription' : 'deposit'
        });
        
        if (DEPOSIT_GROUP_ID) {
            const { text, reply_markup } = formatDepositGroupWithButton(
                targetUserId, amount, uniqueCode, totalAmount, 'verified'
            );
            await safeSendToGroup(
                DEPOSIT_GROUP_ID,
                text,
                {
                    parse_mode: 'HTML',
                    reply_markup: reply_markup,
                    disable_web_page_preview: true
                }
            );
        }
        
        await ctx.editMessageText(
            formatChatBubble(
                `✅ ${isPremiumOrder ? 'PREMIUM' : 'DEPOSIT'} DIVERIFIKASI\n\n` +
                `🆔 Deposit: ${depositId}\n` +
                `👤 User: ${targetUserId}\n` +
                `💰 Amount: Rp ${amount.toLocaleString()}\n` +
                `🔑 Kode: ${uniqueCode}\n` +
                `💵 Total: Rp ${totalAmount.toLocaleString()}\n` +
                `${isPremiumOrder ? `📅 Durasi: ${PREMIUM_DURATION} hari` : `📊 Saldo Baru: ${getReferralBalance(targetUserId)}`}\n\n` +
                `✅ Diverifikasi oleh owner!`,
                isPremiumOrder ? '⭐ PREMIUM VERIFIED' : '✅ DEPOSIT VERIFIED',
                isPremiumOrder ? 'premium' : 'success'
            ),
            { parse_mode: 'HTML' }
        );
        
        try {
            await ctx.answerCbQuery(isPremiumOrder ? '⭐ Premium aktif!' : '✅ Deposit berhasil!');
        } catch (e) {}
        
    } else {
        deposit.status = 'rejected';
        deposit.rejected_at = Date.now() / 1000;
        deposit.rejected_by = userId;
        
        DEPOSIT_HISTORY.push({
            transactionId: depositId,
            userId: targetUserId,
            amount: amount,
            uniqueCode: uniqueCode,
            totalAmount: totalAmount,
            status: 'rejected',
            rejectedAt: new Date().toISOString(),
            rejectedBy: userId,
            type: isPremiumOrder ? 'premium_subscription' : 'deposit'
        });
        
        const msg = isPremiumOrder 
            ? formatChatBubble(
                `❌ PREMIUM DITOLAK\n\n` +
                `🆔 Deposit: ${depositId}\n` +
                `👤 User: ${targetUserId}\n` +
                `💰 Harga: Rp ${amount.toLocaleString()}\n\n` +
                `❌ Pembelian premium ditolak oleh owner.`,
                '❌ PREMIUM REJECTED',
                'error'
            )
            : formatDepositRejected(depositId, amount, uniqueCode);
        
        await ctx.telegram.sendMessage(chatId, msg, { parse_mode: 'HTML' });
        
        await ctx.editMessageText(
            formatChatBubble(
                `❌ ${isPremiumOrder ? 'PREMIUM' : 'DEPOSIT'} DITOLAK\n\n` +
                `🆔 Deposit: ${depositId}\n` +
                `👤 User: ${targetUserId}\n` +
                `💰 Amount: Rp ${amount.toLocaleString()}\n\n` +
                `❌ Ditolak oleh owner!`,
                '❌ REJECTED',
                'error'
            ),
            { parse_mode: 'HTML' }
        );
        
        try {
            await ctx.answerCbQuery('❌ Deposit ditolak!');
        } catch (e) {}
    }
    
    await saveAllData();
    delete PENDING_DEPOSITS[depositId];
}

// =====================================================================
// === EXECUTE BANDING =================================================
// =====================================================================

async function executeBanding(ctx, phoneNumber) {
    const chatId = ctx.chat.id;
    const userId = ctx.from.id;
    const bandingCost = BANDING_COST;
    
    if (userId !== OWNER_ID) {
        const result = await checkUserMembership(userId);
        if (!result.joined) {
            const warnText = await formatRequiredChannelsMessage(result.missing);
            const keyboard = Markup.inlineKeyboard([
                [createColoredButton('Cek Lagi', 'check_membership_cb', 'info')],
                [createColoredButton('Buka Channel', 'open_channels_cb', 'join')]
            ]);
            
            await sendOrEditWithWallpaper(ctx, chatId, null, warnText, keyboard, 'warning');
            return;
        }
    }
    
    await delay(Math.random() * 3000 + 2000);
    
    const loadingMessage = await ctx.reply(
        formatChatBubble(
            '⏳ Mengirim banding...\n📧 Support\n⏱️ Mohon tunggu 5-15 detik.',
            '⏳ PROSES',
            'warning'
        ),
        { parse_mode: 'HTML' }
    );
    const loadingMessageId = loadingMessage.message_id;
    
    const isPremium = isUserPremium(userId);
    const referralBalance = getReferralBalance(userId);
    
    if (userId !== OWNER_ID && !isPremium) {
        if (referralBalance < bandingCost) {
            delete USER_STATE[chatId];
            try { await ctx.telegram.deleteMessage(chatId, loadingMessageId); } catch (e) {}
            return ctx.reply(
                formatChatBubble(
                    `❌ SALDO TIDAK CUKUP!\n\n` +
                    `💰 Saldo Anda: ${referralBalance}\n` +
                    `💳 Biaya Banding: ${bandingCost}\n` +
                    `📊 Kurang: ${bandingCost - referralBalance}\n\n` +
                    `📌 Cara dapat saldo:\n` +
                    `• Referral (+500 per orang)\n` +
                    `• Deposit via QRIS\n` +
                    `• Premium (unlimited)`,
                    '❌ SALDO KURANG',
                    'error'
                ),
                { parse_mode: 'HTML' }
            );
        }
        
        const lastTime = LAST_REPORT_TIME[chatId] || 0;
        if ((Date.now() / 1000 - lastTime) < 120) {
            delete USER_STATE[chatId];
            try { await ctx.telegram.deleteMessage(chatId, loadingMessageId); } catch (e) {}
            return ctx.reply(
                formatChatBubble(
                    '⚠️ JANGAN CEPET CEPET SAYANG!\nSAKIT TAUUU..',
                    '⚠️ COOLDOWN',
                    'warning'
                ),
                { parse_mode: 'HTML' }
            );
        }
    }
    
    STATS.total_appeals++;
    let selectedFromEmail = '';
    let messageId = '';
    let usedReferral = false;
    
    try {
        const phoneNumberObj = phoneUtil.parse(phoneNumber, 'ID');
        if (!phoneUtil.isValidNumber(phoneNumberObj)) {
            throw new Error('Nomor tidak valid');
        }
        const formattedNumber = phoneUtil.format(phoneNumberObj, PNF.INTERNATIONAL);
        
        await delay(Math.random() * 2000 + 1000);
        
        const jsonBuffer = createWhatsAppReport(phoneNumberObj, formattedNumber);
        const zipBuffer = await createZipBuffer(jsonBuffer);
        
        const selectedCred = getNextSequentialCredential();
        selectedFromEmail = selectedCred.email;
        const selectedPassword = selectedCred.password;
        const selectedToEmail = getRandomTargetEmail();
        const selectedSubject = getRandomSubject();
        
        const greeting = getRandomGreeting();
        const closing = getRandomClosing();
        const emailBodyFinal = EMAIL_BODY.replace(/\{nomor_telpon_lengkap\}/g, formattedNumber);
        let emailBodyHtml = emailBodyFinal.replace(/\n/g, '<br>');
        emailBodyHtml = `${greeting}<br><br>${emailBodyHtml}<br><br>${closing}`;
        
        await delay(Math.random() * 3000 + 3000);
        
        messageId = await sendAppealEmail(
            selectedFromEmail,
            selectedPassword,
            selectedToEmail,
            selectedSubject,
            emailBodyHtml,
            zipBuffer
        );
        
        if (userId !== OWNER_ID && !isPremium) {
            const success = useReferralForBanding(userId, bandingCost);
            if (success) {
                usedReferral = true;
                logger.info(`User ${userId} used ${bandingCost} referral balance for banding`);
            } else {
                throw new Error('Gagal mengurangi saldo referral');
            }
        }
        
        if (userId !== OWNER_ID) {
            LAST_REPORT_TIME[chatId] = Date.now() / 1000;
        }
        
        STATS.successful_appeals++;
        
        try { await ctx.telegram.deleteMessage(chatId, loadingMessageId); } catch (e) {}
        
        const sensorNumber = sensorPhoneNumber(formattedNumber);
        
        let balanceStatus;
        if (userId === OWNER_ID) {
            balanceStatus = '👑 Owner (Unlimited)';
        } else if (isPremium) {
            const days = getPremiumRemainingDays(userId);
            balanceStatus = `⭐ Premium (${days} hari tersisa)`;
        } else {
            const newBalance = getReferralBalance(userId);
            balanceStatus = `💰 Saldo: ${newBalance}`;
        }
        
        const successMsg = formatSuccessBanding(sensorNumber, balanceStatus);
        await ctx.reply(successMsg, { parse_mode: 'HTML' });
        
        if (SUCCESS_GROUP_ID) {
            const { text: groupText, reply_markup: groupReply } = formatBandingSuccessGroup(sensorNumber);
            await safeSendToGroup(
                SUCCESS_GROUP_ID,
                groupText,
                {
                    parse_mode: 'HTML',
                    reply_markup: groupReply,
                    disable_web_page_preview: true
                }
            );
        }
        
        BANDING_SUCCESS_HISTORY.push({
            userId: userId,
            phoneNumber: formattedNumber,
            sensorNumber: sensorNumber,
            fromEmail: selectedFromEmail,
            toEmail: selectedToEmail,
            messageId: messageId,
            timestamp: new Date().toISOString(),
            usedReferral: usedReferral
        });
        await saveBandingHistory();
        
        delete USER_STATE[chatId];
        
    } catch (error) {
        if (userId !== OWNER_ID && !isPremium) {
            if (usedReferral) {
                addReferralBalance(userId, bandingCost, 'Refund failed banding');
            }
        }
        
        STATS.failed_appeals++;
        
        let errorMessage = error.message;
        if (error.message.includes('552-5.7.0') || error.message.includes('blocked')) {
            errorMessage = '❌ Email diblokir Gmail. Coba gunakan email lain atau tunggu beberapa menit.';
        } else if (error.message.includes('Invalid login') || error.message.includes('authentication failed')) {
            errorMessage = '❌ Autentikasi email gagal. Cek App Password.';
        } else if (error.message.includes('Nomor tidak valid')) {
            errorMessage = '❌ Format nomor tidak valid. Gunakan +628xxxx';
        }
        
        try { await ctx.telegram.deleteMessage(chatId, loadingMessageId); } catch (e) {}
        
        let balanceStatus;
        if (userId === OWNER_ID) {
            balanceStatus = '👑 Owner (Unlimited)';
        } else if (isPremium) {
            const days = getPremiumRemainingDays(userId);
            balanceStatus = `⭐ Premium (${days} hari tersisa)`;
        } else {
            const newBalance = getReferralBalance(userId);
            balanceStatus = `💰 Saldo: ${newBalance}`;
        }
        
        await ctx.reply(
            formatErrorBanding(errorMessage, balanceStatus),
            { parse_mode: 'HTML' }
        );
        
        delete USER_STATE[chatId];
    }
}

// =====================================================================
// === EMAIL MANAGEMENT FUNCTIONS ======================================
// =====================================================================

function formatEmailList() {
    let lines = ['📧 DAFTAR EMAIL BOT', ''];
    if (FROM_EMAIL.length === 0) {
        lines.push('Belum ada email terdaftar.');
    } else {
        FROM_EMAIL.forEach((email, i) => {
            lines.push(`${i+1}. ${email}`);
        });
    }
    lines.push('', `📌 Total: ${FROM_EMAIL.length} email`);
    return formatChatBubble(lines.join('\n'), '📧 EMAIL BOT', 'email');
}

function formatPremiumList() {
    const allPremium = new Set();
    
    for (const id of PREMIUM_USERS) {
        allPremium.add(id);
    }
    
    for (const id in PREMIUM_SUBSCRIPTIONS) {
        allPremium.add(parseInt(id));
    }
    
    let premiumList = [...allPremium].sort((a, b) => a - b);
    
    let lines = ['⭐ DAFTAR PREMIUM USER', ''];
    
    if (premiumList.length === 0) {
        lines.push('Belum ada user premium.');
    } else {
        premiumList.forEach((id, i) => {
            const isLegacy = PREMIUM_USERS.has(id);
            const isSubscribed = PREMIUM_SUBSCRIPTIONS[id];
            let status = '';
            
            if (isSubscribed) {
                const days = getPremiumRemainingDays(id);
                status = `⏳ ${days} hari`;
            } else if (isLegacy) {
                status = '♾️ Unlimited';
            }
            
            lines.push(`${i+1}. <code>${id}</code> ${status}`);
        });
        lines.push('', `📌 Total: ${premiumList.length} user premium`);
    }
    
    return formatChatBubble(lines.join('\n'), '⭐ PREMIUM LIST', 'premium');
}

// =====================================================================
// === HISTORY FUNCTIONS ===============================================
// =====================================================================

async function showDepositHistory(ctx) {
    const chatId = ctx.chat.id;
    const messageId = ctx.callbackQuery?.message?.message_id;
    const userId = ctx.from.id;
    
    if (userId !== OWNER_ID) {
        try {
            await ctx.answerCbQuery('❌ Akses ditolak!', { show_alert: true });
        } catch (e) {}
        return;
    }
    
    const recent = DEPOSIT_HISTORY.slice(-10).reverse();
    
    let lines = ['💰 HISTORY DEPOSIT', ''];
    
    if (recent.length === 0) {
        lines.push('Belum ada deposit.');
    } else {
        recent.forEach((item, i) => {
            const status = item.status === 'verified' ? '✅' : '❌';
            const type = item.type === 'premium_subscription' ? '⭐' : '💰';
            lines.push(`${i+1}. ${status} ${type} User: ${item.userId}`);
            lines.push(`   Rp ${item.amount.toLocaleString()} (${item.status})`);
            lines.push(`   🕐 ${new Date(item.verifiedAt || item.rejectedAt).toLocaleString('id-ID')}`);
            lines.push('');
        });
        const totalVerified = DEPOSIT_HISTORY.filter(h => h.status === 'verified').length;
        const totalAmount = DEPOSIT_HISTORY
            .filter(h => h.status === 'verified')
            .reduce((sum, h) => sum + h.amount, 0);
        lines.push(`📌 Total: ${DEPOSIT_HISTORY.length} transaksi`);
        lines.push(`💰 Total Verified: ${totalVerified} (Rp ${totalAmount.toLocaleString()})`);
    }
    
    const text = formatChatBubble(lines.join('\n'), '💰 HISTORY DEPOSIT', 'deposit');
    const keyboard = Markup.inlineKeyboard([
        [createColoredButton('Kembali', 'owner_menu_cb', 'back')]
    ]);
    
    if (ctx.callbackQuery) {
        await editWithWallpaper(ctx, chatId, messageId, text, keyboard, 'deposit');
    } else {
        await ctx.reply(text, { parse_mode: 'HTML' });
    }
}

async function showBandingHistory(ctx) {
    const chatId = ctx.chat.id;
    const messageId = ctx.callbackQuery?.message?.message_id;
    const userId = ctx.from.id;
    
    if (userId !== OWNER_ID) {
        try {
            await ctx.answerCbQuery('❌ Akses ditolak!', { show_alert: true });
        } catch (e) {}
        return;
    }
    
    const recent = BANDING_SUCCESS_HISTORY.slice(-10).reverse();
    
    let lines = ['📨 HISTORY BANDING', ''];
    
    if (recent.length === 0) {
        lines.push('Belum ada banding.');
    } else {
        recent.forEach((item, i) => {
            lines.push(`${i+1}. 📱 ${item.sensorNumber}`);
            lines.push(`   🕐 ${new Date(item.timestamp).toLocaleString('id-ID')}`);
            if (item.usedReferral) {
                lines.push(`   💰 Using referral`);
            }
            lines.push('');
        });
        lines.push(`📌 Total: ${BANDING_SUCCESS_HISTORY.length} banding`);
    }
    
    const text = formatChatBubble(lines.join('\n'), '📨 HISTORY BANDING', 'banding');
    const keyboard = Markup.inlineKeyboard([
        [createColoredButton('Kembali', 'owner_menu_cb', 'back')]
    ]);
    
    if (ctx.callbackQuery) {
        await editWithWallpaper(ctx, chatId, messageId, text, keyboard, 'banding');
    } else {
        await ctx.reply(text, { parse_mode: 'HTML' });
    }
}

// =====================================================================
// === OWNER PREMIUM MANAGEMENT ========================================
// =====================================================================

async function handleAddPremium(ctx) {
    const userId = ctx.from.id;
    
    if (userId !== OWNER_ID) {
        try {
            await ctx.answerCbQuery('❌ Akses Ditolak!', { show_alert: true });
        } catch (e) {}
        return;
    }
    
    try {
        await ctx.answerCbQuery();
    } catch (e) {}
    
    await ctx.telegram.sendMessage(
        ctx.chat.id,
        formatChatBubble(
            '⭐ Tambah Premium User\n\n' +
            'Masukkan ID user yang ingin ditambahkan ke premium.\n' +
            'Format: ID user (contoh: 123456789)\n\n' +
            '💡 Gunakan /id untuk cek ID user.',
            '⭐ ADD PREMIUM',
            'premium'
        ),
        { parse_mode: 'HTML' }
    );
    
    USER_STATE[ctx.chat.id] = { 
        step: 'waiting_add_premium_id',
        timestamp: Date.now() / 1000
    };
}

async function handleDelPremium(ctx) {
    const userId = ctx.from.id;
    
    if (userId !== OWNER_ID) {
        try {
            await ctx.answerCbQuery('❌ Akses Ditolak!', { show_alert: true });
        } catch (e) {}
        return;
    }
    
    try {
        await ctx.answerCbQuery();
    } catch (e) {}
    
    await ctx.telegram.sendMessage(
        ctx.chat.id,
        formatChatBubble(
            '⭐ Hapus Premium User\n\n' +
            'Masukkan ID user yang ingin dihapus dari premium.\n' +
            'Format: ID user (contoh: 123456789)\n\n' +
            '💡 Gunakan /id untuk cek ID user.',
            '⭐ DEL PREMIUM',
            'danger'
        ),
        { parse_mode: 'HTML' }
    );
    
    USER_STATE[ctx.chat.id] = { 
        step: 'waiting_del_premium_id',
        timestamp: Date.now() / 1000
    };
}

async function handleListPremium(ctx) {
    const userId = ctx.from.id;
    
    if (userId !== OWNER_ID) {
        try {
            await ctx.answerCbQuery('❌ Akses Ditolak!', { show_alert: true });
        } catch (e) {}
        return;
    }
    
    try {
        await ctx.answerCbQuery();
    } catch (e) {}
    
    const text = formatPremiumList();
    const keyboard = Markup.inlineKeyboard([
        [createColoredButton('Kembali', 'owner_menu_cb', 'back')]
    ]);
    
    await editWithWallpaper(ctx, ctx.chat.id, ctx.callbackQuery?.message?.message_id, text, keyboard, 'premium');
}

// =====================================================================
// === REFERRAL HANDLERS ===============================================
// =====================================================================

async function handleReferralMenu(ctx) {
    const chatId = ctx.chat.id;
    const messageId = ctx.callbackQuery?.message?.message_id;
    const userId = ctx.from.id;
    
    const text = formatReferralInfo(userId);
    const keyboard = getReferralKeyboard();
    
    try {
        if (ctx.callbackQuery && messageId) {
            await editWithWallpaper(ctx, chatId, messageId, text, keyboard, 'referral');
        } else {
            await sendOrEditWithWallpaper(ctx, chatId, null, text, keyboard, 'referral');
        }
    } catch (error) {
        logger.error(`Referral menu error: ${error.message}`);
        await ctx.reply(text, {
            parse_mode: 'HTML',
            reply_markup: keyboard.reply_markup
        });
    }
}

async function handleReferralLink(ctx) {
    const chatId = ctx.chat.id;
    const messageId = ctx.callbackQuery?.message?.message_id;
    const userId = ctx.from.id;
    
    try {
        await ctx.answerCbQuery();
    } catch (e) {}
    
    const text = formatReferralLink(userId);
    const keyboard = Markup.inlineKeyboard([
        [
            createColoredButton('Info Referral', 'referral_info_cb', 'primary'),
            createColoredButton('Kembali', 'referral_menu_cb', 'back')
        ]
    ]);
    
    await editWithWallpaper(ctx, chatId, messageId, text, keyboard, 'referral');
}

// =====================================================================
// === COMMAND HANDLERS ================================================
// =====================================================================

async function handleGroupIdCommand(ctx) {
    const chatId = ctx.chat.id;
    const chatType = ctx.chat.type;
    
    let message = `📌 ID Chat: ${chatId}\n`;
    message += `📌 Tipe: ${chatType}\n`;
    
    if (chatType === 'group' || chatType === 'supergroup') {
        message += `📌 Nama Grup: ${ctx.chat.title}\n`;
        message += `📌 Username: ${ctx.chat.username || 'Tidak ada'}\n`;
        message += `\n💡 Gunakan ID: ${chatId}`;
    } else {
        message += `\n⚠️ Ini bukan grup, ID untuk user: ${chatId}`;
    }
    
    await ctx.reply(
        formatChatBubble(message, '📌 GROUP ID', 'info'),
        { parse_mode: 'HTML' }
    );
}

async function startCommand(ctx) {
    try {
        const chatId = ctx.chat.id;
        const userId = ctx.from.id;
        const text = ctx.message?.text || '';
        
        // Check for referral code
        const match = text.match(/\/start\s+ref_(\d+)/);
        if (match) {
            const referrerId = parseInt(match[1]);
            
            if (referrerId !== userId) {
                if (!USER_REFERRALS[userId]?.referredBy) {
                    const success = addReferrer(userId, referrerId);
                    if (success) {
                        await ctx.reply(
                            formatChatBubble(
                                `✅ SELAMAT! Anda berhasil direferral oleh user ${referrerId}!\n\n` +
                                `🌟 Anda mendapat +${REFERRAL_BONUS_NEW_USER} saldo gratis!\n` +
                                `💰 Saldo Anda sekarang: ${getReferralBalance(userId)}\n\n` +
                                `📌 Gunakan saldo untuk FIX MERAH!`,
                                '✅ REFERRAL SUKSES',
                                'success'
                            ),
                            { parse_mode: 'HTML' }
                        );
                        
                        try {
                            await ctx.telegram.sendMessage(
                                referrerId,
                                formatChatBubble(
                                    `🎉 SELAMAT! User ${userId} menggunakan link referral Anda!\n\n` +
                                    `💰 Anda mendapat +${REFERRAL_BONUS_START} saldo!\n` +
                                    `📊 Saldo Anda sekarang: ${getReferralBalance(referrerId)}\n\n` +
                                    `🌟 Terus bagikan link referral Anda!`,
                                    '🎉 REFERRAL BARU',
                                    'success'
                                ),
                                { parse_mode: 'HTML' }
                            );
                        } catch (e) {
                            logger.warn(`Gagal notifikasi referrer ${referrerId}: ${e.message}`);
                        }
                    } else {
                        await ctx.reply(
                            formatChatBubble(
                                '❌ GAGAL\n\nAnda sudah memiliki referrer sebelumnya!',
                                '❌ GAGAL',
                                'error'
                            ),
                            { parse_mode: 'HTML' }
                        );
                    }
                } else {
                    await ctx.reply(
                        formatChatBubble(
                            '❌ GAGAL\n\nAnda sudah memiliki referrer!',
                            '❌ GAGAL',
                            'error'
                        ),
                        { parse_mode: 'HTML' }
                    );
                }
            } else {
                await ctx.reply(
                    formatChatBubble(
                        '❌ GAGAL\n\nAnda tidak bisa mereferral diri sendiri!',
                        '❌ GAGAL',
                        'error'
                    ),
                    { parse_mode: 'HTML' }
                );
            }
        }
        
        if (userId !== OWNER_ID && REQUIRED_CHANNELS.length > 0) {
            const { joined, missing } = await checkUserMembership(userId);
            
            if (!joined) {
                const warnText = await formatRequiredChannelsMessage(missing);
                const keyboard = Markup.inlineKeyboard([
                    [createColoredButton('Cek Lagi', 'check_membership_cb', 'info')],
                    [createColoredButton('Buka Channel', 'open_channels_cb', 'join')]
                ]);
                
                await sendOrEditWithWallpaper(ctx, chatId, null, warnText, keyboard, 'warning');
                return;
            }
        }
        
        const matchStart = text.match(/\/start\s+(.+)/);
        if (matchStart && !matchStart[1].startsWith('ref_')) {
            const param = matchStart[1];
            if (param === 'fix_merah') {
                const fixText = formatChatBubble(
                    '🚨 Kirim banding untuk nomor WhatsApp yang error merah.\n\n📱 Masukkan nomor dengan format:\n+628xxxxxxxxx',
                    '🚨 FIX MERAH',
                    'warning'
                );
                await sendOrEditWithWallpaper(ctx, chatId, null, fixText, getFixMerahKeyboard(), 'fix_merah');
                return;
            }
            if (param === 'deposit') {
                await handleDepositMenu(ctx);
                return;
            }
        }
        
        let messageId = null;
        if (ctx.callbackQuery) {
            messageId = ctx.callbackQuery.message.message_id;
            try {
                await ctx.answerCbQuery();
            } catch (e) {}
        } else if (ctx.message) {
            messageId = ctx.message.message_id;
            try {
                await ctx.deleteMessage(messageId);
            } catch (e) {}
        }
        
        delete USER_STATE[chatId];
        
        if (userId !== OWNER_ID && !isUserPremium(userId)) {
            if (!USER_REFERRALS[userId]) {
                USER_REFERRALS[userId] = {
                    referredBy: null,
                    referrers: [],
                    referralBalance: 0,
                    totalEarned: 0,
                    usedForBanding: 0
                };
                REFERRAL_MODIFIED = true;
                
                addReferralBalance(userId, REFERRAL_BONUS_NEW_USER, 'Welcome bonus for new user');
                logger.info(`User baru ${userId} mendapat ${REFERRAL_BONUS_NEW_USER} saldo gratis.`);
            }
            
            if (!USER_LIMITS[userId]) {
                USER_LIMITS[userId] = 0;
                LIMITS_MODIFIED = true;
            }
        }
        
        const welcomeLines = [
            '🤖 SELAMAT DATANG DI BOT FIX MERAH',
            '',
            '📌 Bot ini membantu mengirim BANDING',
            '   untuk nomor WhatsApp yang MERAH.',
            '',
            '✨ FITUR TERSEDIA:',
            '   • 🚨 Fix Merah (Kirim banding)',
            '   • 📖 Panduan penggunaan',
            '   • 💰 Deposit untuk tambah saldo',
            '   • 🌟 Referral (dapat saldo gratis)',
            '   • 📊 Cek saldo & referral',
            '',
            `💳 Biaya banding: ${BANDING_COST} per banding`,
            '',
            '📱 Gunakan menu di bawah untuk mulai.'
        ];
        
        const welcomeText = formatChatBubble(
            welcomeLines.join('\n'),
            '🎉 SELAMAT DATANG',
            'welcome'
        );
        
        const keyboard = getMainMenuKeyboard(userId);
        await sendOrEditWithWallpaper(ctx, chatId, messageId, welcomeText, keyboard, 'welcome');
        
    } catch (error) {
        logger.error(`Start command error: ${error.message}`);
        try {
            const welcomeLines = [
                '🤖 SELAMAT DATANG DI BOT FIX MERAH',
                '',
                '📌 Gunakan menu di bawah untuk mulai.',
                '👤 Owner: @ArdzzOfficial'
            ];
            const welcomeText = formatChatBubble(
                welcomeLines.join('\n'),
                '🎉 SELAMAT DATANG',
                'welcome'
            );
            const keyboard = getMainMenuKeyboard(ctx.from.id);
            await ctx.reply(welcomeText, {
                parse_mode: 'HTML',
                reply_markup: keyboard.reply_markup
            });
        } catch (e) {
            logger.error(`Start fallback error: ${e.message}`);
        }
    }
}

async function statsCommand(ctx) {
    const userId = ctx.from.id;
    
    if (userId !== OWNER_ID) {
        return ctx.reply(
            formatChatBubble(
                '❌ Akses ditolak.\nPerintah ini hanya untuk Owner.',
                '❌ ERROR',
                'error'
            ),
            { parse_mode: 'HTML' }
        );
    }
    
    const totalUsers = Object.keys(USER_LIMITS).length;
    const totalGroups = GROUP_IDS.size;
    const totalEmails = FROM_EMAIL.length + Object.values(USER_CREDENTIALS).reduce((sum, creds) => sum + creds.length, 0);
    const totalBanding = BANDING_SUCCESS_HISTORY.length;
    const totalDeposits = DEPOSIT_HISTORY.filter(h => h.status === 'verified').length;
    const totalDepositAmount = DEPOSIT_HISTORY
        .filter(h => h.status === 'verified')
        .reduce((sum, h) => sum + h.amount, 0);
    const totalPremium = PREMIUM_USERS.size + Object.keys(PREMIUM_SUBSCRIPTIONS).length;
    const totalReferralUsers = Object.keys(USER_REFERRALS).length;
    let totalReferralBalance = 0;
    for (const id in USER_REFERRALS) {
        totalReferralBalance += USER_REFERRALS[id].referralBalance || 0;
    }
    
    const statsText = 
        `📊 STATISTIK BOT\n\n` +
        `👤 Total Pengguna: ${totalUsers}\n` +
        `👑 Total Premium: ${totalPremium}\n` +
        `👥 Total Grup: ${totalGroups}\n` +
        `📧 Total Email Bot: ${totalEmails}\n` +
        `📌 Indeks Email: ${LAST_USED_EMAIL_INDEX}\n\n` +
        `--- STATUS BANDING ---\n` +
        `➡️ Total Banding: ${STATS.total_appeals}\n` +
        `✅ Banding Sukses: ${STATS.successful_appeals}\n` +
        `❌ Banding Gagal: ${STATS.failed_appeals}\n` +
        `📨 History Sukses: ${totalBanding}\n\n` +
        `--- DEPOSIT ---\n` +
        `💰 Total Deposit: ${totalDeposits}\n` +
        `💵 Total Amount: Rp ${totalDepositAmount.toLocaleString()}\n\n` +
        `--- REFERRAL ---\n` +
        `👥 Total User Referral: ${totalReferralUsers}\n` +
        `💰 Total Saldo Referral: ${totalReferralBalance}`;
    
    const text = formatChatBubble(statsText, '📊 STATISTIK', 'stats');
    const keyboard = Markup.inlineKeyboard([
        [createColoredButton('Menu Owner', 'owner_menu_cb', 'back')]
    ]);
    
    const chatId = ctx.chat.id;
    const messageId = ctx.callbackQuery?.message?.message_id;
    
    if (ctx.callbackQuery) {
        await editWithWallpaper(ctx, chatId, messageId, text, keyboard, 'stats');
    } else {
        await sendOrEditWithWallpaper(ctx, chatId, null, text, keyboard, 'stats');
    }
}

async function checkUserIdCommand(ctx) {
    let targetUserId;
    if (ctx.message.reply_to_message) {
        targetUserId = ctx.message.reply_to_message.from.id;
    } else {
        targetUserId = ctx.from.id;
    }
    await ctx.reply(
        formatChatBubble(
            `🆔 ID Anda:\n<code>${targetUserId}</code>`,
            '🆔 USER ID',
            'info'
        ),
        { parse_mode: 'HTML' }
    );
}

// =====================================================================
// === MESSAGE HANDLER =================================================
// =====================================================================

async function handleMessage(ctx) {
    const chatId = ctx.chat.id;
    const userId = ctx.from.id;
    const text = ctx.message.text;
    const state = USER_STATE[chatId];
    
    if (userId !== OWNER_ID && REQUIRED_CHANNELS.length > 0) {
        const { joined } = await checkUserMembership(userId);
        if (!joined) {
            const result = await checkUserMembership(userId);
            const warnText = await formatRequiredChannelsMessage(result.missing);
            const keyboard = Markup.inlineKeyboard([
                [createColoredButton('Cek Lagi', 'check_membership_cb', 'info')],
                [createColoredButton('Buka Channel', 'open_channels_cb', 'join')]
            ]);
            
            await sendOrEditWithWallpaper(ctx, chatId, null, warnText, keyboard, 'warning');
            return;
        }
    }
    
    const currentTime = Date.now() / 1000;
    const lastMsgTime = LAST_MESSAGE_TIME[chatId] || 0;
    
    if (userId !== OWNER_ID && !isUserPremium(userId)) {
        if ((currentTime - lastMsgTime) < 1) {
            LAST_MESSAGE_TIME[chatId] = currentTime;
            return;
        }
    }
    
    LAST_MESSAGE_TIME[chatId] = currentTime;
    
    if (state?.step === 'waiting_add_premium_id' && text) {
        if (userId !== OWNER_ID) {
            delete USER_STATE[chatId];
            return;
        }
        
        const targetId = parseInt(text.trim());
        if (isNaN(targetId)) {
            await ctx.reply(
                formatChatBubble('❌ ID tidak valid! Masukkan angka.', '❌ ERROR', 'error'),
                { parse_mode: 'HTML' }
            );
            return;
        }
        
        PREMIUM_USERS.add(targetId);
        PREMIUM_MODIFIED = true;
        
        if (PREMIUM_SUBSCRIPTIONS[targetId]) {
            delete PREMIUM_SUBSCRIPTIONS[targetId];
            SUBSCRIPTION_MODIFIED = true;
        }
        
        await saveAllData();
        delete USER_STATE[chatId];
        
        await ctx.reply(
            formatChatBubble(
                `✅ Premium user ditambahkan!\n\n` +
                `🆔 User ID: <code>${targetId}</code>\n` +
                `📌 Status: ⭐ Premium (Unlimited)`,
                '⭐ PREMIUM ADDED',
                'premium'
            ),
            { parse_mode: 'HTML' }
        );
        return;
    }
    
    if (state?.step === 'waiting_del_premium_id' && text) {
        if (userId !== OWNER_ID) {
            delete USER_STATE[chatId];
            return;
        }
        
        const targetId = parseInt(text.trim());
        if (isNaN(targetId)) {
            await ctx.reply(
                formatChatBubble('❌ ID tidak valid! Masukkan angka.', '❌ ERROR', 'error'),
                { parse_mode: 'HTML' }
            );
            return;
        }
        
        let removed = false;
        
        if (PREMIUM_USERS.has(targetId)) {
            PREMIUM_USERS.delete(targetId);
            PREMIUM_MODIFIED = true;
            removed = true;
        }
        
        if (PREMIUM_SUBSCRIPTIONS[targetId]) {
            delete PREMIUM_SUBSCRIPTIONS[targetId];
            SUBSCRIPTION_MODIFIED = true;
            removed = true;
        }
        
        await saveAllData();
        delete USER_STATE[chatId];
        
        if (removed) {
            await ctx.reply(
                formatChatBubble(
                    `✅ Premium user dihapus!\n\n` +
                    `🆔 User ID: <code>${targetId}</code>\n` +
                    `📌 Status: ❌ Tidak premium lagi`,
                    '⭐ PREMIUM REMOVED',
                    'warning'
                ),
                { parse_mode: 'HTML' }
            );
        } else {
            await ctx.reply(
                formatChatBubble(
                    `❌ User tidak ditemukan di daftar premium!\n\n` +
                    `🆔 User ID: <code>${targetId}</code>`,
                    '❌ NOT FOUND',
                    'error'
                ),
                { parse_mode: 'HTML' }
            );
        }
        return;
    }
    
    if (state?.step === 'waiting_deposit_amount' && text) {
        if (text.toLowerCase() === '/cancel') {
            delete USER_STATE[chatId];
            await ctx.reply(
                formatChatBubble('❌ Deposit dibatalkan.', '❌ BATAL', 'error'),
                { parse_mode: 'HTML' }
            );
            return;
        }
        
        const amount = parseInt(text.replace(/[^0-9]/g, ''));
        if (isNaN(amount) || amount < DEPOSIT_CONFIG.minAmount) {
            await ctx.reply(
                formatChatBubble(
                    `❌ NOMINAL TIDAK VALID\n\nMinimal deposit Rp ${DEPOSIT_CONFIG.minAmount.toLocaleString()}`,
                    '❌ ERROR',
                    'error'
                ),
                { parse_mode: 'HTML' }
            );
            return;
        }
        
        if (amount > DEPOSIT_CONFIG.maxAmount) {
            await ctx.reply(
                formatChatBubble(
                    `❌ NOMINAL TERLALU BESAR\n\nMaksimal deposit Rp ${DEPOSIT_CONFIG.maxAmount.toLocaleString()}`,
                    '❌ ERROR',
                    'error'
                ),
                { parse_mode: 'HTML' }
            );
            return;
        }
        
        delete USER_STATE[chatId];
        await processDeposit(ctx, amount);
        return;
    }
    
    if (state?.step === 'waiting_for_number_fix_merah' && text) {
        await executeBanding(ctx, text);
        return;
    }
    
    if (text && !text.startsWith('/')) {
        const keyboard = getMainMenuKeyboard(userId);
        await ctx.reply(
            formatChatBubble(
                '📌 Silakan gunakan menu di bawah atau ketik /start.',
                '📌 MENU',
                'info'
            ),
            {
                parse_mode: 'HTML',
                reply_markup: keyboard.reply_markup
            }
        );
    }
}

// =====================================================================
// === CALLBACK QUERY HANDLER ==========================================
// =====================================================================

async function handleCallbackQuery(ctx) {
    const query = ctx.callbackQuery;
    const data = query.data;
    const userId = query.from.id;
    const chatId = query.message.chat.id;
    const messageId = query.message.message_id;
    
    try {
        if (userId !== OWNER_ID && REQUIRED_CHANNELS.length > 0) {
            const { joined } = await checkUserMembership(userId);
            if (!joined) {
                await handleCheckMembership(ctx);
                return;
            }
        }
        
        // === CHECK MEMBERSHIP ===
        if (data === 'check_membership_cb') {
            await handleCheckMembership(ctx);
            return;
        }
        
        if (data === 'open_channels_cb') {
            await handleOpenChannels(ctx);
            return;
        }
        
        // === DEPOSIT VERIFICATION ===
        if (data.startsWith('verify_deposit_')) {
            const depositId = data.replace('verify_deposit_', '');
            if (userId !== OWNER_ID) {
                try {
                    await ctx.answerCbQuery('❌ Hanya owner!', { show_alert: true });
                } catch (e) {}
                return;
            }
            try {
                await ctx.answerCbQuery('✅ Memproses verifikasi...');
            } catch (e) {}
            await verifyDepositManual(ctx, depositId, true);
            return;
        }
        
        if (data.startsWith('reject_deposit_')) {
            const depositId = data.replace('reject_deposit_', '');
            if (userId !== OWNER_ID) {
                try {
                    await ctx.answerCbQuery('❌ Hanya owner!', { show_alert: true });
                } catch (e) {}
                return;
            }
            try {
                await ctx.answerCbQuery('❌ Menolak deposit...');
            } catch (e) {}
            await verifyDepositManual(ctx, depositId, false);
            return;
        }
        
        if (data.startsWith('verify_premium_')) {
            const depositId = data.replace('verify_premium_', '');
            if (userId !== OWNER_ID) {
                try {
                    await ctx.answerCbQuery('❌ Hanya owner!', { show_alert: true });
                } catch (e) {}
                return;
            }
            try {
                await ctx.answerCbQuery('✅ Memproses verifikasi premium...');
            } catch (e) {}
            await verifyDepositManual(ctx, depositId, true);
            return;
        }
        
        // === PREMIUM ===
        if (data === 'premium_subscribe_cb') {
            await handlePremiumSubscription(ctx);
            return;
        }
        
        if (data === 'buy_premium_cb') {
            try {
                await ctx.answerCbQuery('⏳ Memproses pembelian premium...');
            } catch (e) {}
            await processPremiumPurchase(ctx);
            return;
        }
        
        if (data === 'add_premium_start_cb') {
            await handleAddPremium(ctx);
            return;
        }
        
        if (data === 'del_premium_start_cb') {
            await handleDelPremium(ctx);
            return;
        }
        
        if (data === 'list_premium_cb') {
            await handleListPremium(ctx);
            return;
        }
        
        // === REFERRAL ===
        if (data === 'referral_menu_cb') {
            await handleReferralMenu(ctx);
            return;
        }
        
        if (data === 'referral_link_cb') {
            await handleReferralLink(ctx);
            return;
        }
        
        if (data === 'referral_info_cb') {
            try {
                await ctx.answerCbQuery();
            } catch (e) {}
            const text = formatReferralInfo(userId);
            const keyboard = getReferralKeyboard();
            await editWithWallpaper(ctx, chatId, messageId, text, keyboard, 'referral');
            return;
        }
        
        // === BALANCE INFO ===
        if (data === 'balance_info_cb') {
            const isPremium = isUserPremium(userId);
            const balance = getReferralBalance(userId);
            const used = getReferralUsedForBanding(userId);
            const totalEarned = getTotalReferralEarned(userId);
            const count = getReferralCount(userId);
            
            let msg;
            if (userId === OWNER_ID) {
                msg = '👑 Owner - Unlimited';
            } else if (isPremium) {
                const days = getPremiumRemainingDays(userId);
                msg = `⭐ Premium - ${days} hari tersisa\n💰 Saldo: UNLIMITED`;
            } else {
                msg = `💰 SALDO REFERRAL\n\n` +
                      `💵 Saldo: ${balance}\n` +
                      `📊 Total Earned: ${totalEarned}\n` +
                      `📉 Digunakan: ${used} kali\n` +
                      `👥 Referral: ${count} orang\n\n` +
                      `💳 Biaya 1x banding = ${BANDING_COST} saldo\n` +
                      `🌟 Dapatkan referral untuk tambah saldo!`;
            }
            try {
                await ctx.answerCbQuery(msg, { show_alert: true });
            } catch (e) {}
            return;
        }
        
        // === NAVIGATION ===
        if (data === 'main_menu_cb') {
            try {
                await ctx.answerCbQuery();
            } catch (e) {}
            await startCommand(ctx);
            return;
        }
        
        if (data === 'fix_merah_menu_cb') {
            try {
                await ctx.answerCbQuery();
            } catch (e) {}
            delete USER_STATE[chatId];
            const text = formatChatBubble(
                '🚨 FIX MERAH WhatsApp\n\nKirim BANDING untuk nomor yang error merah.\n\n📱 Klik tombol "Kirim Banding" lalu masukkan nomor.',
                '🚨 FIX MERAH',
                'warning'
            );
            await editWithWallpaper(ctx, chatId, messageId, text, getFixMerahKeyboard(), 'fix_merah');
            return;
        }
        
        if (data === 'fix_merah_send_cb') {
            try {
                await ctx.answerCbQuery();
            } catch (e) {}
            const text = formatChatBubble(
                '📱 Masukkan nomor telepon:\nContoh: +62812xxxxxx',
                '📱 MASUKKAN NOMOR',
                'info'
            );
            await ctx.telegram.sendMessage(chatId, text, { parse_mode: 'HTML' });
            USER_STATE[chatId] = { step: 'waiting_for_number_fix_merah', timestamp: Date.now() / 1000 };
            return;
        }
        
        if (data === 'fix_merah_guide_cb') {
            try {
                await ctx.answerCbQuery();
            } catch (e) {}
            const text = formatFixMerahGuide();
            const keyboard = Markup.inlineKeyboard([
                [createColoredButton('Kembali', 'fix_merah_menu_cb', 'back')]
            ]);
            await editWithWallpaper(ctx, chatId, messageId, text, keyboard, 'fix_merah_guide');
            return;
        }
        
        if (data.startsWith('my_id_alert_')) {
            try {
                await ctx.answerCbQuery(`🆔 ID Anda: ${userId}`, { show_alert: true });
            } catch (e) {}
            return;
        }
        
        // === OWNER MENU ===
        if (data === 'owner_menu_cb') {
            if (userId !== OWNER_ID) {
                try {
                    await ctx.answerCbQuery('❌ Akses Ditolak.', { show_alert: true });
                } catch (e) {}
                return;
            }
            try {
                await ctx.answerCbQuery();
            } catch (e) {}
            const text = formatChatBubble(
                '⚙️ Menu Owner\n\nPilih pengaturan yang akan dikelola:',
                '⚙️ MENU OWNER',
                'owner'
            );
            await editWithWallpaper(ctx, chatId, messageId, text, getOwnerMenuKeyboard(), 'owner');
            return;
        }
        
        if (data === 'stats_cb') {
            if (userId !== OWNER_ID) {
                try {
                    await ctx.answerCbQuery('❌ Akses Ditolak.', { show_alert: true });
                } catch (e) {}
                return;
            }
            await statsCommand(ctx);
            return;
        }
        
        if (data === 'deposit_menu_cb') {
            try {
                await ctx.answerCbQuery();
            } catch (e) {}
            await handleDepositMenu(ctx);
            return;
        }
        
        if (data === 'dep_custom') {
            await handleDepositCustom(ctx);
            return;
        }
        
        if (data.startsWith('dep_')) {
            const amount = parseInt(data.split('_')[1]);
            try {
                await ctx.answerCbQuery({
                    text: `⏳ Membuat QRIS untuk Rp ${amount.toLocaleString()}...`,
                    show_alert: false
                });
            } catch (e) {}
            await processDeposit(ctx, amount);
            return;
        }
        
        if (data === 'manage_owner_emails_cb') {
            if (userId !== OWNER_ID) {
                try {
                    await ctx.answerCbQuery('❌ Akses Ditolak.', { show_alert: true });
                } catch (e) {}
                return;
            }
            try {
                await ctx.answerCbQuery();
            } catch (e) {}
            const text = formatEmailList();
            await editWithWallpaper(ctx, chatId, messageId, text, getEmailMenuKeyboard(), 'email');
            return;
        }
        
        if (data === 'deposit_history_cb') {
            if (userId !== OWNER_ID) {
                try {
                    await ctx.answerCbQuery('❌ Akses Ditolak.', { show_alert: true });
                } catch (e) {}
                return;
            }
            try {
                await ctx.answerCbQuery();
            } catch (e) {}
            await showDepositHistory(ctx);
            return;
        }
        
        if (data === 'banding_history_cb') {
            if (userId !== OWNER_ID) {
                try {
                    await ctx.answerCbQuery('❌ Akses Ditolak.', { show_alert: true });
                } catch (e) {}
                return;
            }
            try {
                await ctx.answerCbQuery();
            } catch (e) {}
            await showBandingHistory(ctx);
            return;
        }
        
    } catch (error) {
        logger.error(`Callback error: ${error.message}`);
        try {
            await ctx.answerCbQuery('❌ Terjadi kesalahan, silakan coba lagi.');
        } catch (e) {}
    }
}

// =====================================================================
// === CLEANUP JOB =====================================================
// =====================================================================

async function clearExpiredStates() {
    const currentTime = Date.now() / 1000;
    
    const keysToDelete = Object.keys(USER_STATE).filter(chatId => {
        const state = USER_STATE[chatId];
        return state.timestamp && (currentTime - state.timestamp) > 300;
    });
    
    for (const chatId of keysToDelete) {
        delete USER_STATE[chatId];
    }
    
    const now = Date.now();
    let cleaned = false;
    for (const userId in PREMIUM_SUBSCRIPTIONS) {
        if (now >= PREMIUM_SUBSCRIPTIONS[userId].expiredAt) {
            delete PREMIUM_SUBSCRIPTIONS[userId];
            SUBSCRIPTION_MODIFIED = true;
            cleaned = true;
        }
    }
    
    if (LIMITS_MODIFIED) {
        await saveUserLimits();
        LIMITS_MODIFIED = false;
    }
    
    if (PREMIUM_MODIFIED) {
        await savePremiumUsers();
        PREMIUM_MODIFIED = false;
    }
    
    if (INDEX_MODIFIED) {
        await saveSequentialIndex();
        INDEX_MODIFIED = false;
    }
    
    if (SUBSCRIPTION_MODIFIED) {
        await saveSubscriptions();
        SUBSCRIPTION_MODIFIED = false;
        if (cleaned) {
            logger.info('🧹 Expired subscriptions cleaned');
        }
    }
    
    if (REFERRAL_MODIFIED) {
        await saveReferrals();
        REFERRAL_MODIFIED = false;
    }
}

// =====================================================================
// === GET BOT USERNAME ================================================
// =====================================================================

async function getBotUsername(bot) {
    try {
        const me = await bot.telegram.getMe();
        botUsername = me.username;
        logger.info(`🤖 Bot username: @${botUsername}`);
        return botUsername;
    } catch (error) {
        logger.error(`❌ Gagal ambil username bot: ${error.message}`);
        botUsername = 'botfixmerah';
        return botUsername;
    }
}

// =====================================================================
// === FORMAT GROUP MESSAGES ===========================================
// =====================================================================

function formatGroupMessageWithButton(text, title, type) {
    const bubble = formatChatBubble(text, title, type);
    const username = botUsername || 'botfixmerah';
    
    const keyboard = Markup.inlineKeyboard([
        [
            createColoredButton('Kirim Banding', 'fix_merah_send_cb', 'danger'),
            createColoredButton('Deposit', `https://t.me/${username}?start=deposit`, 'deposit')
        ],
        [
            createColoredButton('Menu Utama', 'main_menu_cb', 'back')
        ]
    ]);
    
    return { text: bubble, reply_markup: keyboard.reply_markup };
}

function formatBandingSuccessGroup(sensorNumber) {
    const text = 
        `📨 BANDING SUKSES\n\n` +
        `📱 Nomor: ${sensorNumber}\n` +
        `📌 Status: ✅ Berhasil dikirim ke WhatsApp\n` +
        `🕐 Waktu: ${new Date().toLocaleString('id-ID')}\n\n` +
        `📎 Lampiran: Data Terlampir\n` +
        `💌 Tunggu 1-2 menit sebelum verifikasi kembali\n` +
        `⚠️ Jika masih merah, email mungkin limit`;
    
    return formatGroupMessageWithButton(text, '✅ SUKSES', 'success');
}

function formatDepositGroupWithButton(userId, amount, uniqueCode, totalAmount, status) {
    const statusText = status === 'verified' ? '✅ Terverifikasi' : '⏳ Menunggu Verifikasi';
    const text = 
        (status === 'verified' ? '✅ DEPOSIT TERVERIFIKASI' : '⏳ DEPOSIT BARU') + '\n\n' +
        `👤 User ID: ${userId}\n` +
        `💰 Nominal: Rp ${amount.toLocaleString()}\n` +
        `🔑 Kode Unik: ${uniqueCode}\n` +
        `💵 Total Bayar: Rp ${totalAmount.toLocaleString()}\n` +
        `📌 Status: ${statusText}\n` +
        `🕐 Waktu: ${new Date().toLocaleString('id-ID')}`;
    
    const title = status === 'verified' ? '✅ DEPOSIT VERIFIED' : '⏳ DEPOSIT PENDING';
    const type = status === 'verified' ? 'verified' : 'warning';
    
    return formatGroupMessageWithButton(text, title, type);
}

// =====================================================================
// === MAIN BOT ========================================================
// =====================================================================

async function runBot() {
    if (!TELEGRAM_TOKEN) {
        logger.error('TELEGRAM_TOKEN tidak ditemukan.');
        return;
    }
    
    if (hashString(TELEGRAM_TOKEN) !== VERIFIED_TOKEN_HASH) {
        logger.error('❌ ERROR: Token tidak valid.');
        return;
    }
    
    validateOwnerId();
    
    await loadAllData();
    
    const bot = new Telegraf(TELEGRAM_TOKEN);
    global.botInstance = bot;
    
    await getBotUsername(bot);
    await validateGroupIds();
    
    bot.start(startCommand);
    bot.command('id', checkUserIdCommand);
    bot.command('groupid', handleGroupIdCommand);
    bot.on(message('text'), handleMessage);
    bot.on('callback_query', handleCallbackQuery);
    
    setInterval(clearExpiredStates, 60000);
    
    process.on('SIGINT', async () => {
        logger.info('🔄 Shutdown...');
        await saveAllData();
        logger.info('✅ Data saved. Goodbye!');
        process.exit(0);
    });
    
    console.log('='.repeat(60));
    console.log('🤖 BOT FIX MERAH WHATSAPP');
    console.log('📌 Owner ID:', OWNER_ID);
    console.log(`📧 Total Email: ${FROM_EMAIL.length}`);
    console.log(`👑 Premium Users: ${PREMIUM_USERS.size + Object.keys(PREMIUM_SUBSCRIPTIONS).length}`);
    console.log(`🔒 Required Channels: ${REQUIRED_CHANNELS.length}`);
    console.log(`📨 Deposit Group: ${DEPOSIT_GROUP_ID || 'Not set'}`);
    console.log(`📨 Success Group: ${SUCCESS_GROUP_ID || 'Not set'}`);
    console.log('🔄 Rotasi email: acak');
    console.log('💰 Deposit: QRIS + Kode Unik');
    console.log(`🌟 Referral: +${REFERRAL_BONUS_START} per user, +${REFERRAL_BONUS_NEW_USER} untuk user baru`);
    console.log(`💳 Biaya Banding: ${BANDING_COST} saldo`);
    console.log('='.repeat(60));
    
    await bot.launch();
}

runBot().catch(error => {
    logger.error(`❌ Fatal error: ${error.message}`);
    process.exit(1);
});