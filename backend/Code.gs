/**
 * VECTOR — onlayn ta'lim platformasi backendi (Google Apps Script + Google Sheets).
 *
 * O'rnatish (batafsil README.md da):
 *  1. Google Sheets'da yangi jadval oching → Kengaytmalar → Apps Script.
 *  2. Shu faylni Code.gs ga, appsscript.json ni loyiha sozlamasiga qo'ying.
 *  3. Jadvalni yangilang: tepada "Vector" menyusi chiqadi → "1. Jadvalni tayyorlash".
 *  4. "Vector" → "2. Admin parolini o'rnatish".
 *  5. Joylash (Deploy) → Yangi joylash → Veb-ilova: "Men nomimdan", kirish: "Hamma".
 *     Berilgan /exec manzilini saytdagi assets/js/config.js ga yozing.
 *
 * Xavfsizlik: parollar tuz (salt) bilan SHA-256 orqali saqlanadi, test javoblari va coinlar faqat
 * serverda hisoblanadi, har bir yozish LockService bilan navbatga qo'yiladi (ma'lumot yo'qolmaydi).
 */

// ======================= SOZLAMALAR =======================
var TZ = 'Asia/Tashkent';
var USER_SESSION_DAYS = 30;
var ADMIN_SESSION_HOURS = 12;
var CACHE_SECONDS = 600;           // ommaviy ma'lumotlar (kurslar, tariflar, do'kon) keshda turadigan vaqt
var MAX_PENDING_PAYMENTS = 5;

var SHEETS = {
  Users: ['id', 'phone', 'name', 'avatar', 'birthday', 'region', 'school', 'grade', 'passHash', 'salt', 'coins', 'plan', 'subEnd', 'status', 'createdAt', 'lastLogin', 'theme', 'bdayYear', 'tgId', 'remindAt', 'remindN', 'subRemind', 'refCode', 'refBy', 'refPaid', 'lastSeen', 'noSms'],
  Sessions: ['token', 'userId', 'role', 'expires', 'createdAt', 'lastSeen', 'device', 'os', 'browser', 'ip', 'place'],
  Security: ['id', 'at', 'kind', 'ok', 'userId', 'name', 'phone', 'ip', 'place', 'device', 'os', 'browser', 'ua', 'screen', 'lang', 'tz', 'note', 'geo'],
  SmsDevices: ['id', 'token', 'model', 'sim', 'appVer', 'lastPing', 'status', 'createdAt'],
  SmsQueue: ['id', 'userId', 'phone', 'name', 'kind', 'ref', 'text', 'source', 'status', 'attempts', 'error', 'createdAt', 'pickedAt', 'sentAt', 'deliveredAt', 'updatedAt'],
  Plans: ['id', 'name', 'months', 'price', 'features', 'popular', 'active', 'order', 'oldPrice'],
  Courses: ['id', 'title', 'desc', 'image', 'teacher', 'level', 'order', 'active', 'price', 'certLessons', 'exam', 'examPass', 'aiInfo', 'teacherPhoto'],
  Lessons: ['id', 'courseId', 'order', 'title', 'youtube', 'duration', 'desc', 'quiz', 'active', 'module'],
  Progress: ['key', 'userId', 'lessonId', 'courseId', 'watched', 'best', 'attempts', 'rewarded', 'updatedAt', 'openedAt'],
  Coins: ['id', 'userId', 'amount', 'type', 'reason', 'at', 'by'],
  Products: ['id', 'name', 'desc', 'image', 'price', 'stock', 'active', 'order', 'category'],
  Orders: ['id', 'userId', 'userName', 'phone', 'productId', 'productName', 'qty', 'price', 'status', 'at'],
  Payments: ['id', 'userId', 'userName', 'phone', 'planId', 'planName', 'months', 'amount', 'provider', 'status', 'createdAt', 'paidAt', 'extId', 'extState', 'extCreate', 'extPerform', 'extCancel', 'extReason', 'receipt', 'payUrl', 'promo', 'fullAmount'],
  Settings: ['key', 'value', 'izoh'],
  Applications: ['id', 'userId', 'name', 'phone', 'region', 'school', 'grade', 'telegram', 'why', 'experience', 'photo', 'status', 'at', 'note'],
  Donations: ['id', 'userId', 'name', 'phone', 'amount', 'receipt', 'status', 'at', 'provider', 'extId', 'payUrl', 'note', 'paidAt'],
  Reviews: ['id', 'target', 'userId', 'name', 'avatar', 'stars', 'text', 'status', 'at'],
  Chat: ['id', 'courseId', 'userId', 'userName', 'from', 'text', 'status', 'at'],
  Certs: ['id', 'num', 'userId', 'name', 'courseId', 'courseTitle', 'score', 'total', 'issuedAt', 'status'],
  Ideas: ['id', 'userId', 'name', 'phone', 'to', 'text', 'status', 'reply', 'createdAt', 'doneAt'],
  Promos: ['code', 'kind', 'value', 'maxUses', 'used', 'expires', 'source', 'note', 'status', 'createdAt']
};

var DEFAULT_SETTINGS = [
  ['site_name', 'Vector', 'Sayt nomi'],
  ['hero_title', "Zamonaviy kasblarni biz bilan o'rganing va kelajagingizni bugundan quring!", 'Bosh sahifadagi katta sarlavha'],
  ['hero_text', "Soha mutaxassisidan darslar, amaliy loyihalar va moslashuvchan grafik. Daromadli kasb egasi bo'lish endi yanada oson.", 'Sarlavha ostidagi matn'],
  ['stat_videos', '340', 'Statistika: video kurslar soni'],
  ['stat_schools', '10', 'Statistika: maktablar soni (+ belgisi bilan chiqadi)'],
  ['stat_clients', '870', 'Statistika: mijozlar soni'],
  ['phone', '+998 90 000 00 00', 'Aloqa telefoni'],
  ['telegram', 'vectoradminn', 'Telegram username (@ siz)'],
  ['instagram', 'xusniddintech', 'Instagram username'],
  ['youtube', '', 'YouTube kanal havolasi'],
  ['facebook', '', 'Facebook sahifa havolasi'],
  ['app_store', '', 'App Store havolasi (ilova bo\'lsa)'],
  ['google_play', '', 'Google Play havolasi (ilova bo\'lsa)'],
  ['address', "Marg'ilon shahri", 'Manzil'],
  ['coin_per_correct', '2', "Testdagi har bir to'g'ri javob uchun coin (faqat birinchi urinishda)"],
  ['birthday_coins', '50', "Tug'ilgan kunda avtomatik beriladigan coin (0 = o'chiq)"],
  ['daily_goal', '2', "Kunlik maqsad: kuniga nechta dars yoki test (kabinetda ko'rinadi)"],
  ['site_url', 'https://vectortalim.uz/', 'Sayt manzili (bot xabarlaridagi tugmalar uchun)'],
  ['payment_mode', 'test', "test — to'lovni admin tasdiqlaydi; tezcheck — Click, Payme, Uzum, karta (TezCheck orqali avtomatik); live — Click/Payme to'g'ridan-to'g'ri"],
  ['click_service_id', '', 'Click service_id'],
  ['click_merchant_id', '', 'Click merchant_id'],
  ['payme_merchant_id', '', 'Payme merchant (kassa) ID'],
  ['return_url', '', "To'lovdan keyin qaytiladigan sahifa (masalan https://.../kabinet.html#obuna)"],
  ['card_number', '', "Test rejimida o'quvchi pul o'tkazadigan karta raqami (masalan 5614 6814 0366 6906)"],
  ['card_holder', '', 'Karta egasining ismi (masalan SHAROFIDDINOV XUSNIDDIN)'],
  ['mini_app', '', 'Telegram Mini App havolasi (bo\'lmasa bo\'sh qoldiring)'],
  ['ref_discount', '20', "Do'st taklif kodi bilan birinchi oylik obunaga chegirma (%)"],
  ['ref_coins', '20', "Taklif qilgan do'sti Premium olsa beriladigan coin"],
  ['ref_bonuses', '5:50, 15:100, 30:150, 50:200, 75:300, 100:500', "Qo'shimcha bonuslar: do'stlar soni:coin, vergul bilan"],
  ['team_limit', '10', 'Bitta maktabdan qabul qilinadigan sardorlar soni'],
  ['app_url', '', "Mobil ilova (Play Market) havolasi — bo'lmasa bo'sh"]
];
var PUBLIC_SETTINGS = ['site_name', 'hero_title', 'hero_text', 'stat_videos', 'stat_schools', 'stat_clients', 'phone', 'telegram', 'instagram', 'youtube', 'facebook',
  'app_store', 'google_play', 'address', 'coin_per_correct', 'birthday_coins', 'daily_goal',
  'payment_mode', 'click_service_id', 'click_merchant_id', 'payme_merchant_id', 'return_url', 'card_number', 'card_holder', 'mini_app', 'ref_discount', 'ref_coins', 'ref_bonuses', 'team_limit', 'app_url'];

// ======================= KIRISH NUQTALARI =======================
function doGet() {
  return out({ ok: true, name: 'Vector API', time: new Date().toISOString() });
}

function doPost(e) {
  // Telegram: ContentService javobi 302 (yo'naltirish) bilan qaytadi — Telegram buni xato deb, xabarni qayta-qayta yuboradi
  // va keyingi xabarlar navbatda qolib ketadi (bot sekinlashadi). HtmlService esa to'g'ridan-to'g'ri 200 qaytaradi.
  if (e && e.parameter && e.parameter.tg) { tgWebhook(e); return HtmlService.createHtmlOutput('ok'); }
  var req;
  try { req = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { return out({ ok: false, error: "Noto'g'ri so'rov" }); }
  if (req && !req.action && req.data && req.data.bill_id) return out(tcWebhook(req));
  try {
    var res = route(req || {});
    tgFlush();
    try { ensureWarmup(); } catch (e) {}
    return out(res);
  } catch (err) {
    if (err && err.userMessage) return out({ ok: false, error: err.userMessage, code: err.code || 'error' });
    console.error(err && err.stack || err);
    return out({ ok: false, error: "Serverda xatolik. Birozdan so'ng qayta urinib ko'ring." });
  }
}

function out(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function fail(msg, code) { var e = new Error(msg); e.userMessage = msg; e.code = code; throw e; }

// ======================= MARSHRUTLAR =======================
var PUBLIC = {
  'public': apiPublic,
  'register': apiRegister,
  'reg.start': apiRegStart,
  'reg.status': apiRegStatus,
  'reg.verify': apiRegVerify,
  'pw.reset': apiPwReset,
  'login': apiLogin,
  'logout': apiLogout,
  'admin.login': apiAdminLogin,
  'admin.verify': apiAdminVerify,
  // «Vector SMS» telefon ilovasi
  'smsPair': smsPair,
  'smsPull': smsPull,
  'smsReport': smsReport,
  'smsUnpair': smsUnpairDev,
  'cert.verify': apiCertVerify
};
var USER = {
  'me': apiMe,
  'courses': apiCourses,
  'lesson': apiLesson,
  'watched': apiWatched,
  'quiz': apiQuiz,
  'coins': apiCoinHistory,
  'shop': apiShop,
  'buy': apiBuy,
  'orders': apiMyOrders,
  'plans': apiPlans,
  'pay.create': apiPayCreate,
  'payments': apiMyPayments,
  'profile': apiProfile,
  'password': apiPassword,
  'avatar': apiAvatar,
  'tg.link': apiTgLink,
  'pay.receipt': apiPayReceipt,
  'pay.check': apiPayCheck,
  'leaders': apiLeaders,
  'ref': apiRef,
  'ref.apply': apiRefApply,
  'team': apiTeam,
  'team.apply': apiTeamApply,
  'donate': apiDonate,
  'sessions': apiSessions,
  'session.end': apiSessionEnd,
  'quiz.check': apiQuizCheck,
  'reviews': apiReviews,
  'review.add': apiReviewAdd,
  'idea.send': apiIdeaSend,
  'ideas': apiIdeas,
  'promo.check': apiPromoCheck,
  'chat': apiChat,
  'chat.send': apiChatSend,
  'exam': apiExam,
  'exam.submit': apiExamSubmit,
  'certs': apiCerts,
  'donate.check': apiDonateCheck,
  'kiber': apiKiber,
  'kiber.tts': apiKiberTts
};
var ADMIN = {
  'a.stats': aStats,
  'a.users': aUsers,
  'a.user': aUserUpdate,
  'a.coins': aGiveCoins,
  'a.resetPassword': aResetPassword,
  'a.courses': aCourses,
  'a.course.save': aCourseSave,
  'a.course.delete': aCourseDelete,
  'a.lesson.save': aLessonSave,
  'a.lesson.delete': aLessonDelete,
  'a.products': aProducts,
  'a.product.save': aProductSave,
  'a.product.delete': aProductDelete,
  'a.orders': aOrders,
  'a.order': aOrderStatus,
  'a.payments': aPayments,
  'a.payment': aPaymentAction,
  'a.plans': aPlans,
  'a.plan.save': aPlanSave,
  'a.plan.delete': aPlanDelete,
  'a.settings': aSettings,
  'a.settings.save': aSettingsSave,
  'a.image': aImage,
  'a.coinlog': aCoinLog,
  'a.broadcast': aBroadcast,
  'a.apps': aApps,
  'a.app': aAppStatus,
  'a.donations': aDonations,
  'a.donation': aDonationAction,
  'a.refs': aRefs,
  'a.ideas': aIdeas,
  'a.idea.set': aIdeaSet,
  'a.promos': aPromos,
  'a.promo.save': aPromoSave,
  'a.promo.import': aPromoImport,
  'a.promo.del': aPromoDel,
  'a.sms': aSms,
  'a.sms.code': aSmsCode,
  'a.sms.set': aSmsSet,
  'a.sms.send': aSmsSend,
  'a.sms.campaign': aSmsCampaign,
  'a.sms.cancel': aSmsCancel,
  'a.sms.retry': aSmsRetry,
  'a.sms.unpair': aSmsUnpair,
  'a.security': aSecurity,
  'a.security.link': aSecurityLink,
  'a.security.unlink': aSecurityUnlink,
  'a.security.mode': aSecurityMode,
  'a.sessions': aSessions,
  'a.security.geo': aSecurityGeo,
  'a.session.end': aSessionEnd,
  'a.reviews': aReviews,
  'a.review': aReviewAction,
  'a.chats': aChats,
  'a.chat': aChatThread,
  'a.chat.send': aChatSend,
  'a.ai': aAi,
  'a.ai.set': aAiSet,
  'a.ai.test': aAiTest,
  'a.certs': aCerts,
  'a.cert': aCertAction
};
var WORKER = {
  'pay.get': wPayGet,
  'pay.findExt': wPayFindExt,
  'pay.update': wPayUpdate,
  'pay.paid': wPayPaid,
  'pay.cancel': wPayCancel,
  'pay.list': wPayList
};

function route(req) {
  var a = String(req.action || '');
  if (PUBLIC[a]) return PUBLIC[a](req);
  if (WORKER[a]) {
    var secret = PropertiesService.getScriptProperties().getProperty('WORKER_SECRET');
    if (!secret || !req.secret || !safeEq(String(req.secret), secret)) fail("Ruxsat yo'q", 'forbidden');
    return WORKER[a](req);
  }
  var s = session(req.token);
  if (USER[a]) {
    if (!s || s.role !== 'user') fail('Sessiya tugagan. Qayta kiring.', 'auth');
    var u = findUser(s.userId);
    if (!u) fail('Sessiya tugagan. Qayta kiring.', 'auth');
    if (u.status === 'blocked') fail("Hisobingiz bloklangan. Admin bilan bog'laning.", 'blocked');
    return USER[a](req, u);
  }
  if (ADMIN[a]) {
    if (!s || s.role !== 'admin') fail('Admin sessiyasi tugagan. Qayta kiring.', 'auth');
    return ADMIN[a](req);
  }
  fail("Noma'lum amal: " + a, 'unknown');
}

// ======================= JADVAL YORDAMCHILARI =======================
var MEMO = {};
function ss() { return SpreadsheetApp.getActive(); }

var COLS_OK = {};
function sheet(name) {
  var sh = ss().getSheetByName(name);
  if (!sh && SHEETS[name] && ss().getSheetByName('Users')) {
    // yangi versiyada qo'shilgan varaq (masalan Applications, Donations) bo'lmasa — o'zi yaratiladi
    sh = ss().insertSheet(name);
    var hd = SHEETS[name];
    if (sh.getMaxColumns() < hd.length) sh.insertColumnsAfter(sh.getMaxColumns(), hd.length - sh.getMaxColumns());
    sh.getRange(1, 1, sh.getMaxRows(), hd.length).setNumberFormat('@');
    sh.getRange(1, 1, 1, hd.length).setValues([hd]).setFontWeight('bold').setBackground('#1E63F0').setFontColor('#ffffff');
    sh.setFrozenRows(1);
  }
  if (!sh) fail('Jadval tayyorlanmagan: Vector → "1. Jadvalni tayyorlash" ni bosing.', 'setup');
  // yangi versiyada qo'shilgan ustunlar bo'lsa — o'zi qo'shib qo'yadi (jadvalni qayta tayyorlash shart emas)
  if (!COLS_OK[name] && SHEETS[name]) {
    var head = SHEETS[name], have = sh.getMaxColumns();
    if (have < head.length) {
      sh.insertColumnsAfter(have, head.length - have);
      sh.getRange(1, have + 1, sh.getMaxRows(), head.length - have).setNumberFormat('@');
      sh.getRange(1, have + 1, 1, head.length - have).setValues([head.slice(have)]).setFontWeight('bold').setBackground('#1E63F0').setFontColor('#ffffff');
    }
    COLS_OK[name] = true;
  }
  return sh;
}

/** Varaqdagi barcha yozuvlar (obyekt ko'rinishida, _row — qator raqami). Bitta so'rov davomida eslab qolinadi. */
function rows(name) {
  if (MEMO[name]) return MEMO[name];
  var sh = sheet(name), head = SHEETS[name];
  var last = sh.getLastRow(), list = [];
  if (last >= 2) {
    var vals = sh.getRange(2, 1, last - 1, head.length).getValues();
    for (var i = 0; i < vals.length; i++) {
      var o = { _row: i + 2 };
      for (var j = 0; j < head.length; j++) o[head[j]] = cell(vals[i][j]);
      list.push(o);
    }
  }
  MEMO[name] = list;
  return list;
}

/** Katakdagi qiymat → matn. Kimdir jadvalga qo'lda sana yozsa ham to'g'ri o'qiladi. */
function cell(v) {
  if (v === null || v === undefined) return '';
  if (Object.prototype.toString.call(v) === '[object Date]') {
    if (isNaN(v)) return '';
    // faqat vaqt (masalan dars davomiyligi "18:36"): Sheets uni 1899-12-30 sanali vaqtga aylantiradi — vaqtning o'zini qaytaramiz
    if (v.getFullYear() < 1901) return Utilities.formatDate(v, TZ, 'HH:mm:ss');
    var t = Utilities.formatDate(v, TZ, 'HH:mm:ss');
    return t === '00:00:00' ? Utilities.formatDate(v, TZ, 'yyyy-MM-dd') : v.toISOString();
  }
  return String(v);
}

// Jadvalga yoziladigan matn: "=", "+", "@" yoki "-" (sondan boshqa) bilan boshlansa, oldiga ' qo'yiladi.
// Shunda Google Sheets uni formula deb o'qimaydi (#ERROR! va formula orqali hujumning oldi olinadi).
function txt(v) { v = String(v); return /^[=+@]|^-(?![\d.])/.test(v) ? "'" + v : v; }
function rowValues(name, o) { return SHEETS[name].map(function (h) { var v = o[h]; return v === undefined || v === null ? '' : txt(v); }); }

function insert(name, o) {
  if (name === 'Progress') pmDrop(o);
  var sh = sheet(name);
  sh.appendRow(rowValues(name, o));
  o._row = sh.getLastRow();
  if (MEMO[name]) MEMO[name].push(o);
  return o;
}

function save(name, o) {
  if (name === 'Progress') pmDrop(o);
  sheet(name).getRange(o._row, 1, 1, SHEETS[name].length).setValues([rowValues(name, o)]);
  return o;
}

function removeRow(name, o) {
  if (name === 'Progress') pmDrop(o);
  sheet(name).deleteRow(o._row);
  delete MEMO[name];
}

function byId(name, id) {
  var list = rows(name);
  for (var i = 0; i < list.length; i++) if (list[i].id === String(id)) return list[i];
  return null;
}

function withLock(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) fail("Server band. Bir necha soniyadan so'ng qayta urinib ko'ring.", 'busy');
  try { MEMO = {}; return fn(); } finally { lock.releaseLock(); }
}

function newId(prefix) {
  var c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', s = '';
  var b = Utilities.getUuid().replace(/-/g, '');
  for (var i = 0; i < 8; i++) s += c[parseInt(b.substr(i * 2, 2), 16) % c.length];
  return (prefix || '') + s;
}

function now() { return new Date(); }
function iso(d) { return (d || now()).toISOString(); }
function num(v, d) { var n = Number(v); return isFinite(n) ? n : (d || 0); }
function clip(v, n) { return String(v === undefined || v === null ? '' : v).trim().slice(0, n); }
function safeEq(a, b) { if (a.length !== b.length) return false; var r = 0; for (var i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }

// ======================= KESH =======================
function cacheGet(key) {
  var c = CacheService.getScriptCache(), n = c.get(key + ':n');
  if (!n) return null;
  var parts = [];
  for (var i = 0; i < Number(n); i++) { var p = c.get(key + ':' + i); if (p === null) return null; parts.push(p); }
  try { return JSON.parse(parts.join('')); } catch (e) { return null; }
}
function cachePut(key, obj, seconds) {
  var s = JSON.stringify(obj), c = CacheService.getScriptCache(), size = 90000, n = Math.ceil(s.length / size) || 1, m = {};
  for (var i = 0; i < n; i++) m[key + ':' + i] = s.substr(i * size, size);
  m[key + ':n'] = String(n);
  try { c.putAll(m, seconds || CACHE_SECONDS); } catch (e) { /* kesh to'lsa — shunchaki keshsiz ishlaydi */ }
}
function cacheClear() { CacheService.getScriptCache().removeAll(['pub:n', 'cat:n', 'set:n']); delete MEMO._settings; }

/** Taymer (har 5 daqiqada): keshni issiq ushlaydi — saytga birinchi kirgan odam ham kutib qolmaydi */
function warmup() {
  CacheService.getScriptCache().removeAll(['pub:n', 'cat:n', 'set:n']);
  MEMO = {};
  apiPublic();
  settings();
}
function ensureWarmup() {
  var c = CacheService.getScriptCache();
  if (c.get('warm_ok')) return;
  c.put('warm_ok', '1', 21600);
  var p = PropertiesService.getScriptProperties();
  if (p.getProperty('WARMUP') === '1') return;
  var has = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'warmup'; });
  if (!has) ScriptApp.newTrigger('warmup').timeBased().everyMinutes(5).create();
  p.setProperty('WARMUP', '1');
}

// ======================= SOZLAMALAR =======================
function settings() {
  if (MEMO._settings) return MEMO._settings;
  var o = cacheGet('set');   // tezlik: Settings varag'i har so'rovda o'qilmaydi
  if (!o) {
    o = {};
    DEFAULT_SETTINGS.forEach(function (r) { o[r[0]] = r[1]; });
    rows('Settings').forEach(function (r) { if (r.key) o[r.key] = r.value; });
    cachePut('set', o);
  }
  MEMO._settings = o;
  return o;
}

// ======================= PAROL VA SESSIYA =======================
function hash(pw, salt) {
  var h = salt + '|' + pw;
  for (var i = 0; i < 300; i++) {
    h = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h + salt, Utilities.Charset.UTF_8)
      .map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
  }
  return h;
}

function newToken() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); }

function createSession(userId, role, req) {
  var hours = role === 'admin' ? ADMIN_SESSION_HOURS : USER_SESSION_DAYS * 24;
  var c = req ? secClient(req) : {};
  var s = { token: newToken(), userId: userId, role: role, expires: iso(new Date(Date.now() + hours * 3600e3)), createdAt: iso(), lastSeen: iso(),
    device: c.device || '', os: c.os || '', browser: c.browser || '', ip: c.ip || '', place: c.place || '' };
  withLock(function () {
    // eskirgan sessiyalarni vaqti-vaqti bilan tozalash
    if (Math.random() < 0.05) {
      var list = rows('Sessions'), t = Date.now();
      for (var i = list.length - 1; i >= 0; i--) if (Date.parse(list[i].expires) < t) sheet('Sessions').deleteRow(list[i]._row);
      delete MEMO.Sessions;
    }
    insert('Sessions', s);
  });
  CacheService.getScriptCache().put('S:' + s.token, JSON.stringify(s), 21600);
  return s;
}

function session(token) {
  if (!token || String(token).length < 40) return null;
  token = String(token);
  var c = CacheService.getScriptCache(), raw = c.get('S:' + token), s = null;
  if (raw) s = JSON.parse(raw);
  else {
    var list = rows('Sessions');
    for (var i = 0; i < list.length; i++) if (list[i].token === token) { s = list[i]; break; }
    if (s) c.put('S:' + token, JSON.stringify({ token: s.token, userId: s.userId, role: s.role, expires: s.expires }), 21600);
  }
  if (!s || Date.parse(s.expires) < Date.now()) return null;
  return s;
}

function dropSessions(userId) {
  withLock(function () {
    var list = rows('Sessions'), c = CacheService.getScriptCache();
    for (var i = list.length - 1; i >= 0; i--) if (list[i].userId === userId) { c.remove('S:' + list[i].token); sheet('Sessions').deleteRow(list[i]._row); }
    delete MEMO.Sessions;
  });
}

function limited(key, max, seconds) {
  var c = CacheService.getScriptCache(), n = Number(c.get('L:' + key) || 0) + 1;
  c.put('L:' + key, String(n), seconds);
  return n > max;
}

// ======================= FOYDALANUVCHI =======================
function normPhone(p) { var d = String(p || '').replace(/\D/g, ''); if (d.length === 12 && d.indexOf('998') === 0) d = d.slice(3); return d; }

function findUser(id) { return byId('Users', id); }
function findByPhone(phone) {
  var list = rows('Users');
  for (var i = 0; i < list.length; i++) if (list[i].phone === phone) return list[i];
  return null;
}

function isActive(u) { return u.status !== 'blocked' && u.subEnd && Date.parse(u.subEnd) > Date.now(); }

function publicUser(u) {
  return {
    id: u.id, phone: u.phone, name: u.name, avatar: u.avatar, birthday: u.birthday, region: u.region, school: u.school, grade: u.grade,
    coins: num(u.coins), plan: u.plan, subEnd: u.subEnd, active: isActive(u), status: u.status, createdAt: u.createdAt, theme: u.theme || 'light', tg: !!u.tgId, refBy: !!u.refBy, sms: u.noSms !== '1'
  };
}

function validBirthday(b) {
  if (!b) return '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b)) fail("Tug'ilgan sanani to'g'ri kiriting.");
  var d = new Date(b + 'T00:00:00Z'), y = d.getUTCFullYear();
  if (isNaN(d) || y < 1950 || d > now()) fail("Tug'ilgan sanani to'g'ri kiriting.");
  return b;
}

function apiRegister(req) {
  if (tgToken()) fail("Ro'yxatdan o'tish Telegram bot orqali tasdiqlanadi. Sahifani yangilang.", 'tg');
  var phone = normPhone(req.phone), name = clip(req.name, 80), pw = String(req.password || '');
  if (!/^\d{9}$/.test(phone)) fail("Telefon raqamni to'liq kiriting (9 ta raqam).");
  if (name.length < 3) fail('Ism va familiyani kiriting.');
  if (pw.length < 6) fail("Parol kamida 6 ta belgidan iborat bo'lsin.");
  if (limited('reg:' + phone, 5, 3600)) fail("Juda ko'p urinish. Birozdan so'ng qayta urinib ko'ring.");
  var birthday = validBirthday(clip(req.birthday, 10));
  var u = withLock(function () {
    if (findByPhone(phone)) fail("Bu raqam allaqachon ro'yxatdan o'tgan. Kirish bo'limidan foydalaning.");
    var salt = newToken().slice(0, 16);
    var nu = insert('Users', {
      id: newId('U'), phone: phone, name: name, avatar: '', birthday: birthday, region: clip(req.region, 60), school: clip(req.school, 60),
      grade: clip(req.grade, 20), passHash: hash(pw, salt), salt: salt, coins: '0', plan: '', subEnd: '', status: 'active',
      createdAt: iso(), lastLogin: iso(), theme: 'light', bdayYear: '', refBy: refOwnerId(req.ref, '')
    });
    smsSafe(function () { smsEnqueue(nu, 'welcome', smsText('welcome', nu, { pw: pw }), { ref: 'welcome:' + nu.id }); });
    return nu;
  });
  var s = createSession(u.id, 'user', req);
  secLog('register', true, u, req);
  birthdayCheck(u);
  return { ok: true, token: s.token, user: publicUser(findUserFresh(u.id)) };
}

function findUserFresh(id) { MEMO = {}; return findUser(id); }

function apiLogin(req) {
  var phone = normPhone(req.phone), pw = String(req.password || '');
  if (limited('login:' + phone, 10, 900)) {
    var cL = secLog('limit', false, findByPhone(phone) || { phone: phone }, req, "Bir raqamga 15 daqiqada 10 dan ortiq urinish");
    if (secCount('lim:' + phone, 60) === 1) secAlert("Bitta akkauntga parol tanlab ko'rilmoqda (bloklandi)", findByPhone(phone) || { phone: phone }, cL, '', true);
    fail("Urinishlar ko'p. 15 daqiqadan so'ng qayta urinib ko'ring.");
  }
  var u = findByPhone(phone);
  if (!u || !safeEq(hash(pw, u.salt), u.passHash)) {
    var cF = secLog('login_fail', false, u || { phone: phone }, req, u ? '' : "Bunday raqam ro'yxatda yo'q");
    if (secCount('fail:' + phone, 15) === 5) secAlert("Bir akkauntga 5 marta noto'g'ri parol", u || { phone: phone }, cF, '', true);
    fail("Telefon raqam yoki parol noto'g'ri.");
  }
  if (u.status === 'blocked') {
    var cB = secLog('login_blocked', false, u, req);
    if (secCount('blk:' + u.id, 60) === 1) secAlert('Bloklangan akkaunt kirishga urindi', u, cB);
    fail("Hisobingiz bloklangan. Admin bilan bog'laning.");
  }
  secLog('login', true, u, req);
  withLock(function () { var x = findUser(u.id); x.lastLogin = iso(); save('Users', x); });
  var s = createSession(u.id, 'user', req);
  birthdayCheck(u);
  return { ok: true, token: s.token, user: publicUser(findUserFresh(u.id)) };
}

function apiLogout(req) {
  var s = session(req.token);
  if (s) withLock(function () {
    var list = rows('Sessions');
    for (var i = 0; i < list.length; i++) if (list[i].token === s.token) { sheet('Sessions').deleteRow(list[i]._row); break; }
  });
  if (req.token) CacheService.getScriptCache().remove('S:' + req.token);
  return { ok: true };
}


function apiMe(req, u) {
  if (birthdayCheck(u)) u = findUserFresh(u.id);
  touchSession(req.token);
  // faollik (Avto-SMS «sizni sog'indik» uchun) — kuniga 1 marta yoziladi
  var dToday = Utilities.formatDate(now(), TZ, 'yyyy-MM-dd');
  if (String(u.lastSeen || '').slice(0, 10) !== dToday) smsSafe(function () { withLock(function () { var x = findUser(u.id); x.lastSeen = dToday; save('Users', x); }); });
  // tezkor variant: faqat profil (kabinet uchun yetarli, Progress/Coins/reyting o'qilmaydi)
  if (req.lite) return { ok: true, user: publicUser(u), birthdayToday: !!(u.birthday && u.birthday.slice(5) === Utilities.formatDate(now(), TZ, 'MM-dd')) };
  var prog = rows('Progress').filter(function (p) { return p.userId === u.id; });
  var today = Utilities.formatDate(now(), TZ, 'MM-dd');
  // faollik kunlari (dars ko'rish, test ishlash, coin olish)
  var day = function (s) { var d = new Date(s); return isNaN(d) ? '' : Utilities.formatDate(d, TZ, 'yyyy-MM-dd'); };
  var days = {};
  prog.forEach(function (p) { if (p.updatedAt) days[day(p.updatedAt)] = (days[day(p.updatedAt)] || 0) + 1; });
  rows('Coins').forEach(function (c) { if (c.userId === u.id && c.type === 'quiz') days[day(c.at)] = days[day(c.at)] || 1; });
  var t0 = now(), todayKey = Utilities.formatDate(t0, TZ, 'yyyy-MM-dd');
  var dow = (new Date(todayKey + 'T00:00:00Z').getUTCDay() + 6) % 7; // 0 = dushanba
  var week = [];
  for (var i = 0; i < 7; i++) week.push(!!days[Utilities.formatDate(new Date(t0.getTime() + (i - dow) * 86400000), TZ, 'yyyy-MM-dd')]);
  var streak = 0, k = days[todayKey] ? 0 : 1;
  while (days[Utilities.formatDate(new Date(t0.getTime() - k * 86400000), TZ, 'yyyy-MM-dd')]) { streak++; k++; }
  return {
    ok: true, user: publicUser(u),
    birthdayToday: !!(u.birthday && u.birthday.slice(5) === today),
    stats: {
      watched: prog.filter(function (p) { return p.watched === '1'; }).length,
      quizzes: prog.filter(function (p) { return num(p.attempts) > 0; }).length,
      today: days[todayKey] || 0, goal: num(settings().daily_goal, 2) || 2, week: week, streak: streak
    },
    leaders: leaders(u.id, num(u.coins))
  };
}

/** Liderlar sahifasi: period = 'all' (umumiy coin) yoki 'month' (shu oyda topilgan coin). Eng yaxshi 50 ta + o'quvchining o'rni. */
function apiLeaders(req, u) {
  var month = req.period === 'month', key = 'leadP:' + (month ? Utilities.formatDate(now(), TZ, 'yyyy-MM') : 'all');
  var b = cacheGet(key);
  if (!b) {
    var users = rows('Users').filter(function (x) { return x.status !== 'blocked'; }), score = {};
    if (month) {
      var m0 = Utilities.formatDate(now(), TZ, 'yyyy-MM');
      rows('Coins').forEach(function (c) {
        var a = num(c.amount); if (a <= 0 || c.type === 'refund') return;
        var d = new Date(c.at); if (isNaN(d) || Utilities.formatDate(d, TZ, 'yyyy-MM') !== m0) return;
        score[c.userId] = (score[c.userId] || 0) + a;
      });
    } else users.forEach(function (x) { score[x.id] = num(x.coins); });
    var short = function (n) { var p = String(n || '').trim().split(/\s+/); return p[0] + (p[1] ? ' ' + p[1] : ''); };
    b = users.map(function (x) { return { id: x.id, name: short(x.name), avatar: x.avatar, school: x.school, coins: score[x.id] || 0 }; })
      .sort(function (a, c) { return c.coins - a.coins; }).slice(0, 500);
    cachePut(key, b, 300);
  }
  var idx = -1;
  for (var i = 0; i < b.length; i++) if (b[i].id === u.id) { idx = i; break; }
  var me = findUser(u.id), mine = idx >= 0 ? b[idx].coins : (month ? 0 : num(me.coins));
  var ahead = idx > 0 ? b[idx - 1].coins : (idx < 0 && b.length ? b[b.length - 1].coins : 0);
  return { ok: true, period: month ? 'month' : 'all',
    top: b.slice(0, 50).map(function (x, i) { return { rank: i + 1, name: x.name, avatar: x.avatar, school: x.school, coins: x.coins, me: x.id === u.id }; }),
    me: { rank: idx >= 0 ? idx + 1 : null, coins: mine, gap: idx === 0 ? 0 : Math.max(0, ahead - mine + 1) } };
}

/** Coin bo'yicha reyting: eng yaxshi 5 o'quvchi + o'quvchining o'z o'rni. 5 daqiqa keshda. */
function leaders(myId, myCoins) {
  var b = cacheGet('lead');
  if (!b) {
    var short = function (n) { var p = String(n || '').trim().split(/\s+/); return p[0] + (p[1] ? ' ' + p[1].charAt(0) + '.' : ''); };
    b = rows('Users').filter(function (x) { return x.status !== 'blocked'; })
      .map(function (x) { return { id: x.id, name: short(x.name), avatar: x.avatar, coins: num(x.coins) }; })
      .sort(function (a, c) { return c.coins - a.coins; }).slice(0, 200);
    cachePut('lead', b, 300);
  }
  // o'quvchining o'z coinlari doim yangi bo'lsin
  b = b.map(function (x) { return x.id === myId ? { id: x.id, name: x.name, avatar: x.avatar, coins: myCoins } : x; })
    .sort(function (a, c) { return c.coins - a.coins; });
  var top = b.slice(0, 5).map(function (x, i) { return { rank: i + 1, name: x.name, avatar: x.avatar, coins: x.coins, me: x.id === myId }; });
  var idx = -1;
  for (var i = 0; i < b.length; i++) if (b[i].id === myId) { idx = i; break; }
  return { top: top, myRank: idx >= 0 ? idx + 1 : null };
}

function apiProfile(req, u) {
  return withLock(function () {
    var x = findUser(u.id);
    if (req.name !== undefined) { var n = clip(req.name, 80); if (n.length < 3) fail('Ism kamida 3 harf.'); x.name = n; }
    if (req.birthday !== undefined) {
      var b = validBirthday(clip(req.birthday, 10));
      if (x.birthday && b !== x.birthday && x.bdayYear) fail("Tug'ilgan sanani o'zgartirish uchun admin bilan bog'laning.");
      x.birthday = b;
    }
    ['region', 'school'].forEach(function (k) { if (req[k] !== undefined) x[k] = clip(req[k], 60); });
    if (req.grade !== undefined) x.grade = clip(req.grade, 20);
    if (req.theme !== undefined) x.theme = req.theme === 'dark' ? 'dark' : 'light';
    if (req.sms !== undefined) x.noSms = req.sms ? '' : '1';
    save('Users', x);
    return { ok: true, user: publicUser(x) };
  });
}

function apiPassword(req, u) {
  var oldPw = String(req.old || ''), pw = String(req.password || '');
  if (!safeEq(hash(oldPw, u.salt), u.passHash)) fail("Joriy parol noto'g'ri.");
  if (pw.length < 6) fail("Yangi parol kamida 6 ta belgi bo'lsin.");
  withLock(function () { var x = findUser(u.id); x.salt = newToken().slice(0, 16); x.passHash = hash(pw, x.salt); save('Users', x); });
  dropSessions(u.id);
  var s = createSession(u.id, 'user', req);
  return { ok: true, token: s.token };
}

// ======================= RASMLAR (Google Drive) =======================
function imageFolder() {
  var p = PropertiesService.getScriptProperties(), id = p.getProperty('IMAGE_FOLDER');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  var f = DriveApp.createFolder('Vector — sayt rasmlari');
  p.setProperty('IMAGE_FOLDER', f.getId());
  return f;
}

function saveImage(dataUrl, name) {
  var m = /^data:(image\/(png|jpeg|webp));base64,(.+)$/.exec(String(dataUrl || ''));
  if (!m) fail('Rasm formati: PNG, JPG yoki WEBP.');
  var bytes = Utilities.base64Decode(m[3]);
  if (bytes.length > 1500000) fail('Rasm juda katta (1,5 MB gacha).');
  var file = imageFolder().createFile(Utilities.newBlob(bytes, m[1], name + '.' + (m[2] === 'jpeg' ? 'jpg' : m[2])));
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return 'https://lh3.googleusercontent.com/d/' + file.getId() + '=w1200';   // Google CDN — drive.google.com/thumbnail'dan ancha tez
}

function apiAvatar(req, u) {
  if (limited('avatar:' + u.id, 10, 3600)) fail("Rasmni juda ko'p yangiladingiz. Birozdan so'ng urinib ko'ring.");
  var url = saveImage(req.image, 'avatar-' + u.id);
  return withLock(function () { var x = findUser(u.id); x.avatar = url; save('Users', x); return { ok: true, avatar: url }; });
}

function aImage(req) { return { ok: true, url: saveImage(req.image, 'img-' + newId()) }; }

// ======================= OMMAVIY MA'LUMOT (bosh sahifa) =======================
function catalog() {
  var c = cacheGet('cat');
  if (c) return c;
  var lessons = rows('Lessons').filter(function (l) { return l.active !== '0'; });
  var courses = rows('Courses').filter(function (x) { return x.active !== '0'; })
    .sort(function (a, b) { return num(a.order) - num(b.order); })
    .map(function (x) {
      var ls = lessons.filter(function (l) { return l.courseId === x.id; }).sort(function (a, b) { return num(a.order) - num(b.order); });
      return {
        id: x.id, title: x.title, desc: x.desc, image: x.image, teacher: x.teacher, level: x.level, price: num(x.price),
        teacherPhoto: x.teacherPhoto || '', certLessons: num(x.certLessons), examPass: num(x.examPass) || 70, exam: (function () { try { return JSON.parse(x.exam || '[]'); } catch (e) { return []; } })(), aiInfo: x.aiInfo || '',
        lessons: ls.map(function (l) {
          var q = []; try { q = JSON.parse(l.quiz || '[]'); } catch (e) {}
          return { id: l.id, title: l.title, duration: l.duration, desc: l.desc, youtube: l.youtube, quiz: q, module: l.module || '' };
        })
      };
    });
  c = { courses: courses };
  cachePut('cat', c);
  return c;
}

function plansList() {
  return rows('Plans').filter(function (p) { return p.active !== '0'; }).sort(function (a, b) { return num(a.order) - num(b.order); })
    .map(function (p) { return { id: p.id, name: p.name, months: num(p.months), price: num(p.price), oldPrice: num(p.oldPrice), features: String(p.features || '').split('\n').filter(String), popular: p.popular === '1' }; });
}

function productsList() {
  return rows('Products').filter(function (p) { return p.active !== '0'; }).sort(function (a, b) { return num(a.order) - num(b.order); })
    .map(function (p) { return { id: p.id, name: p.name, desc: p.desc, image: p.image, price: num(p.price), stock: num(p.stock), category: p.category || 'sovga' }; });
}

function apiPublic() {
  var c = cacheGet('pub');
  if (c) return c;
  var st = settings(), pub = {};
  PUBLIC_SETTINGS.forEach(function (k) { pub[k] = st[k]; });
  pub.tg_bot = tgBot();
  pub.tezcheck = tcOn();
  var cat = catalog();
  c = {
    ok: true, settings: pub, plans: plansList(), products: productsList(),
    courses: cat.courses.map(function (x) { return { id: x.id, title: x.title, desc: x.desc, image: x.image, teacher: x.teacher, teacherPhoto: x.teacherPhoto, level: x.level, price: x.price, lessons: x.lessons.length }; }),
    stats: { students: rows('Users').length, courses: cat.courses.length, lessons: cat.courses.reduce(function (n, x) { return n + x.lessons.length; }, 0) }
  };
  cachePut('pub', c);
  return c;
}

// ======================= KURSLAR VA DARSLAR =======================
/** O'quvchining dars natijalari. Tezlik uchun 6 soat keshda (Progress jadvali katta) — yozilganda kesh tozalanadi. */
var PM_F = ['key', 'userId', 'lessonId', 'courseId', 'watched', 'best', 'attempts', 'rewarded', 'updatedAt', 'openedAt'];
function progressMap(userId) {
  var c = CacheService.getScriptCache(), k = 'PM:' + userId, v = !MEMO.Progress && c.get(k);
  if (v) { try { return JSON.parse(v); } catch (e) {} }
  var m = {};
  rows('Progress').forEach(function (p) { if (p.userId === userId) { var o = {}; PM_F.forEach(function (f) { o[f] = p[f]; }); m[p.lessonId] = o; } });
  try { var s = JSON.stringify(m); if (s.length < 90000) c.put(k, s, 21600); } catch (e) {}
  return m;
}
function pmDrop(o) { if (o && o.userId) try { CacheService.getScriptCache().remove('PM:' + o.userId); } catch (e) {} }

function apiCourses(req, u) {
  var active = isActive(u), pm = progressMap(u.id), certs = myCerts(u.id);
  var courses = catalog().courses.map(function (c) {
    var prevDone = true;
    var lessons = c.lessons.map(function (l, i) {
      var p = pm[l.id] || {}, done = p.watched === '1';
      var item = { id: l.id, title: l.title, duration: l.duration, module: l.module, hasQuiz: l.quiz.length > 0, quizSize: l.quiz.length, watched: done, best: num(p.best), attempts: num(p.attempts), locked: !active || !prevDone };
      // har bir darsning o'z YouTube muqovasi — faqat ochiq darslarda (yopiq darsning video manzili oshkor bo'lmasin)
      var yid = !item.locked && youtubeId(l.youtube); if (yid) item.thumb = 'https://i.ytimg.com/vi/' + yid + '/mqdefault.jpg';
      prevDone = done;
      return item;
    });
    var watched = lessons.filter(function (l) { return l.watched; }).length, need = certNeed(c), cert = certs[c.id];
    return { id: c.id, title: c.title, desc: c.desc, image: c.image, teacher: c.teacher, teacherPhoto: c.teacherPhoto, level: c.level, lessons: lessons, watched: watched, percent: lessons.length ? Math.round(watched / lessons.length * 100) : 0,
      cert: { need: need, examSize: c.exam.length, pass: c.examPass, ready: need > 0 && watched >= need, num: cert ? cert.num : '' } };
  });
  return { ok: true, active: active, courses: courses };
}

function findLesson(id) {
  var cs = catalog().courses;
  for (var i = 0; i < cs.length; i++) for (var j = 0; j < cs[i].lessons.length; j++) if (cs[i].lessons[j].id === String(id)) return { course: cs[i], lesson: cs[i].lessons[j], index: j };
  return null;
}

function assertOpen(u, f, pm) {
  if (!f) fail('Dars topilmadi.');
  if (!isActive(u)) fail("Darslarni ko'rish uchun obuna sotib oling.", 'nosub');
  if (f.index > 0) {
    var prev = f.course.lessons[f.index - 1];
    if (!pm[prev.id] || pm[prev.id].watched !== '1') fail('Avval oldingi darsni tugating.', 'locked');
  }
}

function apiLesson(req, u) {
  var f = findLesson(req.id), pm = progressMap(u.id);
  assertOpen(u, f, pm);
  var p = pm[f.lesson.id] || {};
  // dars birinchi ochilgan vaqt — videoni o'tkazib yuborib testga o'tishning oldini olish uchun
  if (!p.openedAt && youtubeId(f.lesson.youtube)) withLock(function () { var x = progressRow(u, f); if (!x.openedAt) { x.openedAt = String(Date.now()); save('Progress', x); } });
  return {
    ok: true, course: { id: f.course.id, title: f.course.title },
    lesson: {
      id: f.lesson.id, title: f.lesson.title, desc: f.lesson.desc, duration: f.lesson.duration, youtube: youtubeId(f.lesson.youtube),
      // to'g'ri javoblar o'quvchiga yuborilmaydi
      quiz: f.lesson.quiz.map(function (q) { return { q: q.q, o: q.o }; }),
      watched: p.watched === '1', best: num(p.best), attempts: num(p.attempts), module: f.lesson.module
    },
    next: f.course.lessons[f.index + 1] ? f.course.lessons[f.index + 1].id : null,
    prev: f.index > 0 ? f.course.lessons[f.index - 1].id : null
  };
}

function youtubeId(v) {
  v = String(v || '').trim();
  var m = /(?:youtu\.be\/|v=|embed\/|shorts\/|live\/)([A-Za-z0-9_-]{11})/.exec(v);
  return m ? m[1] : (/^[A-Za-z0-9_-]{11}$/.test(v) ? v : '');
}

function progressRow(u, f) {
  var key = u.id + '_' + f.lesson.id, list = rows('Progress');
  for (var i = 0; i < list.length; i++) if (list[i].key === key) return list[i];
  return insert('Progress', { key: key, userId: u.id, lessonId: f.lesson.id, courseId: f.course.id, watched: '', best: '0', attempts: '0', rewarded: '0', updatedAt: iso(), openedAt: '' });
}

function apiWatched(req, u) {
  var f = findLesson(req.id);
  assertOpen(u, f, progressMap(u.id));
  return withLock(function () {
    var p = progressRow(u, f);
    // testi bor darsda "tugatildi" — testdan keyin; testsiz darsda — videoni ko'rgach
    if (f.lesson.quiz.length && num(p.attempts) === 0) fail('Darsni tugatish uchun testni ishlang.', 'quiz');
    tooEarly(f, p);
    p.watched = '1'; p.updatedAt = iso(); save('Progress', p);
    return { ok: true };
  });
}

function apiQuiz(req, u) {
  var f = findLesson(req.id);
  assertOpen(u, f, progressMap(u.id));
  var quiz = f.lesson.quiz, answers = Array.isArray(req.answers) ? req.answers : [];
  if (!quiz.length) fail("Bu darsda test yo'q.");
  if (answers.length !== quiz.length) fail('Barcha savollarga javob bering.');
  // savollar birma-bir tekshirilgan bo'lsa — o'sha birinchi javoblar hisobga olinadi (qayta tanlab bo'lmaydi)
  var ck = quizMemo(u, f.lesson.id), cache = CacheService.getScriptCache();
  answers = answers.map(function (a, i) { return ck[i] !== undefined ? ck[i] : a; });
  var correct = 0, result = quiz.map(function (q, i) { var ok = Number(answers[i]) === Number(q.a); if (ok) correct++; return ok; });
  var rate = num(settings().coin_per_correct, 2);
  return withLock(function () {
    var p = progressRow(u, f), first = num(p.attempts) === 0, earned = 0;
    if (first) tooEarly(f, p);
    cache.remove('qa:' + u.id + ':' + f.lesson.id);
    p.attempts = String(num(p.attempts) + 1);
    p.best = String(Math.max(num(p.best), correct));
    p.watched = '1';
    // coin faqat birinchi urinishdagi to'g'ri javoblar uchun
    if (first && correct > 0 && rate > 0) {
      earned = correct * rate;
      p.rewarded = String(correct);
      addCoins(u.id, earned, 'quiz', f.course.title + ' — ' + f.lesson.title + ': ' + correct + '/' + quiz.length, 'tizim');
    }
    p.updatedAt = iso(); save('Progress', p);
    return { ok: true, correct: correct, total: quiz.length, result: result, earned: earned, first: first, coins: num(findUser(u.id).coins) };
  });
}

// ======================= COIN =======================
/** Lock ichida chaqirilishi kerak. */
function addCoins(userId, amount, type, reason, by) {
  var u = findUser(userId);
  if (!u) fail("O'quvchi topilmadi.");
  amount = Math.round(num(amount));
  if (!amount) return u;
  var bal = num(u.coins) + amount;
  if (bal < 0) fail('Coin yetarli emas.', 'coins');
  u.coins = String(bal);
  save('Users', u);
  insert('Coins', { id: newId('C'), userId: userId, amount: String(amount), type: type, reason: clip(reason, 200), at: iso(), by: by || '' });
  return u;
}

function apiCoinHistory(req, u) {
  var list = rows('Coins').filter(function (c) { return c.userId === u.id; }).reverse().slice(0, 200)
    .map(function (c) { return { amount: num(c.amount), type: c.type, reason: c.reason, at: c.at }; });
  return { ok: true, coins: num(findUser(u.id).coins), history: list };
}

/** Tug'ilgan kun coini: har kuni trigger orqali va o'quvchi kirganda tekshiriladi. Yiliga bir marta. */
function birthdayCheck(u) {
  try {
    var amount = num(settings().birthday_coins, 0);
    if (!amount || !u.birthday) return;
    var today = Utilities.formatDate(now(), TZ, 'MM-dd'), year = Utilities.formatDate(now(), TZ, 'yyyy');
    if (u.birthday.slice(5) !== today || u.bdayYear === year) return;
    withLock(function () {
      var x = findUser(u.id);
      if (x.bdayYear === year) return;
      x.bdayYear = year; save('Users', x);
      addCoins(x.id, amount, 'birthday', "Tug'ilgan kuningiz bilan! 🎉", 'tizim');
    });
    tgNotify(findUserFresh(u.id), "🎂 <b>Tug'ilgan kuningiz bilan, " + tgEsc(String(u.name).split(' ')[0]) + "!</b>\n\nVector jamoasi sizni tabriklaydi. Sovg'a sifatida hisobingizga <b>" + amount + " coin</b> qo'shildi 🎁", siteBtn("Do'konni ochish", 'kabinet.html#dokon'));
    return true;
  } catch (e) { console.error(e); }
}

function dailyBirthdays() {
  rows('Users').forEach(function (u) { birthdayCheck(u); });
  try { secCleanup(); } catch (e) { console.error(e); }
  try { dailyReminders(); } catch (e) { console.error(e); }
}

// ======================= DO'KON =======================
function apiShop(req, u) { return { ok: true, coins: num(findUser(u.id).coins), products: productsList() }; }

function apiBuy(req, u) {
  var qty = Math.max(1, Math.min(10, Math.round(num(req.qty, 1))));
  if (limited('buy:' + u.id, 20, 3600)) fail("Juda ko'p buyurtma. Birozdan so'ng urinib ko'ring.");
  return withLock(function () {
    var p = byId('Products', req.id);
    if (!p || p.active === '0') fail('Mahsulot topilmadi.');
    if (num(p.stock) < qty) fail('Afsuski, mahsulot qolmadi.');
    var total = num(p.price) * qty, x = findUser(u.id);
    if (num(x.coins) < total) fail('Coin yetarli emas: ' + total + ' kerak, sizda ' + num(x.coins) + '.', 'coins');
    p.stock = String(num(p.stock) - qty); save('Products', p);
    addCoins(x.id, -total, 'order', p.name + ' × ' + qty, 'tizim');
    var o = insert('Orders', { id: newId('B'), userId: x.id, userName: x.name, phone: x.phone, productId: p.id, productName: p.name, qty: String(qty), price: String(total), status: 'yangi', at: iso() });
    cacheClear();
    return { ok: true, order: { id: o.id, product: p.name, qty: qty, price: total }, coins: num(findUser(x.id).coins) };
  });
}

function apiMyOrders(req, u) {
  return { ok: true, orders: rows('Orders').filter(function (o) { return o.userId === u.id; }).reverse()
    .map(function (o) { return { id: o.id, product: o.productName, qty: num(o.qty), price: num(o.price), status: o.status, at: o.at }; }) };
}

// ======================= OBUNA VA TO'LOV =======================
function payMode(st) { var m = (st || settings()).payment_mode; return m === 'live' || m === 'tezcheck' ? m : 'test'; }
function apiPlans(req, u) { return { ok: true, plans: plansList(), user: publicUser(findUser(u.id)), mode: payMode(), tezcheck: tcOn() }; }

function apiPayCreate(req, u) {
  var st = settings(), mode = payMode(st);
  var provider = mode === 'test' ? 'test' : mode === 'tezcheck' ? (req.provider === 'test' && String(st.card_number || '').replace(/\D/g, '') ? 'test' : 'tezcheck') : (req.provider === 'payme' ? 'payme' : 'click');
  if (provider === 'tezcheck' && !tcOn()) fail("Onlayn to'lov hali ulanmagan. Admin bilan bog'laning.");
  if (mode === 'live' && provider === 'click' && !(st.click_service_id && st.click_merchant_id)) fail("Click hali ulanmagan. Payme'ni tanlang yoki admin bilan bog'laning.");
  if (mode === 'live' && provider === 'payme' && !st.payme_merchant_id) fail("Payme hali ulanmagan. Click'ni tanlang yoki admin bilan bog'laning.");
  var plan = null;
  plansList().forEach(function (p) { if (p.id === String(req.planId)) plan = p; });
  if (!plan) fail('Tarif topilmadi.');
  if (limited('pay:' + u.id, 15, 3600)) fail("Juda ko'p urinish. Birozdan so'ng qayta urinib ko'ring.");
  var res = withLock(function () {
    var mine = rows('Payments').filter(function (p) { return p.userId === u.id && p.status === 'pending'; });
    var x = findUser(u.id);
    // taklif kodi bilan kelgan o'quvchi: birinchi to'lovidagi oylik obunaga chegirma
    var full = plan.price, pr = null;
    if (req.promo) { pr = promoUsable(req.promo, x.id); plan = { id: plan.id, name: plan.name, months: plan.months, price: promoPrice(plan.price, pr) }; }
    var off = num(st.ref_discount, 0);
    if (!pr && x.refBy && off > 0 && plan.months === 1 && !rows('Payments').some(function (q) { return q.userId === x.id && q.status === 'paid'; }))
      plan = { id: plan.id, name: plan.name, months: plan.months, price: Math.round(plan.price * (100 - Math.min(off, 90)) / 100 / 100) * 100 };
    var same = mine.filter(function (q) {
      if (q.planId !== plan.id || q.provider !== provider || num(q.amount) !== plan.price || (q.promo || '') !== (pr ? pr.code : '')) return false;
      // TezCheck cheki 12 soat ichida qayta ishlatiladi (har bosishda yangi chek ochilmasin)
      return provider === 'tezcheck' ? !!q.payUrl && Date.now() - (Date.parse(q.createdAt) || 0) < 12 * 36e5 : !q.extId;
    })[0];
    if (same) return { ok: true, payment: payView(same), mode: mode, url: same.payUrl || '' };
    if (mine.length >= MAX_PENDING_PAYMENTS) fail("Sizda tugallanmagan to'lovlar ko'p. Admin bilan bog'laning.");
    var p = insert('Payments', { id: newId('P'), userId: x.id, userName: x.name, phone: x.phone, planId: plan.id, planName: plan.name, months: String(plan.months),
      amount: String(plan.price), provider: provider, status: 'pending', createdAt: iso(), paidAt: '', extId: '', extState: '', extCreate: '', extPerform: '', extCancel: '', extReason: '', promo: pr ? pr.code : '', fullAmount: pr ? String(full) : '' });
    if (pr && plan.price === 0) { markPaid(p, 'promo'); return { ok: true, payment: payView(p), mode: mode, user: publicUser(findUser(x.id)), free: true }; }   // 100% promokod — to'lovsiz ochiladi
    return { ok: true, payment: payView(p), mode: mode, fresh: provider === 'tezcheck' };
  });
  if (!res.fresh) { delete res.fresh; return res; }
  // TezCheck'da chek ochamiz (Lock'dan tashqarida — tashqi so'rov sekin bo'lishi mumkin)
  var bill;
  try { bill = tcCreateBill(res.payment.id, res.payment.amount, plan, findUser(u.id), st, req.from === 'app' ? 'app.html#obuna/' : 'kabinet.html#premium/'); }
  catch (err) {
    withLock(function () { var q = byId('Payments', res.payment.id); if (q && q.status === 'pending') { q.status = 'cancelled'; q.extReason = clip(err.userMessage || err.message, 300); save('Payments', q); } });
    throw err;
  }
  return withLock(function () {
    var q = byId('Payments', res.payment.id);
    q.extId = bill.id; q.extState = bill.state; q.extCreate = String(Date.now()); q.payUrl = bill.url;
    save('Payments', q);
    return { ok: true, payment: payView(q), mode: mode, url: bill.url };
  });
}

function payView(p) { return { id: p.id, promo: p.promo || '', plan: p.planName, months: num(p.months), amount: num(p.amount), provider: p.provider, status: p.status, createdAt: p.createdAt, paidAt: p.paidAt, receipt: p.receipt ? true : false }; }

/** Test rejimi: o'quvchi kartaga pul o'tkazib, chek rasmini yuklaydi — admin tasdiqlaydi */
function apiPayReceipt(req, u) {
  if (limited('receipt:' + u.id, 10, 3600)) fail("Juda ko'p urinish. Birozdan so'ng qayta urinib ko'ring.");
  var url = saveImage(req.image, 'chek-' + String(req.id).replace(/\W/g, ''));
  return withLock(function () {
    var p = byId('Payments', req.id);
    if (!p || p.userId !== u.id) fail("To'lov topilmadi.");
    if (p.status !== 'pending') fail("Bu to'lov allaqachon ko'rib chiqilgan.");
    p.receipt = url; save('Payments', p);
    return { ok: true, payment: payView(p) };
  });
}

function apiMyPayments(req, u) {
  return { ok: true, payments: rows('Payments').filter(function (p) { return p.userId === u.id; }).reverse().map(payView) };
}

/** To'lovni "to'langan" qilish va obunani uzaytirish. Takror chaqirilsa ham bir marta ishlaydi. Lock ichida. */
function markPaid(p, provider, extId) {
  if (p.status === 'paid') return p;
  if (p.status === 'cancelled') fail("To'lov bekor qilingan.");
  var u = findUser(p.userId);
  if (!u) fail("O'quvchi topilmadi.");
  var base = Math.max(Date.now(), Date.parse(u.subEnd) || 0);
  u.subEnd = iso(new Date(base + num(p.months, 1) * 30 * 864e5));
  u.plan = p.planName;
  save('Users', u);
  p.status = 'paid'; p.paidAt = iso(); p.provider = provider || p.provider;
  if (extId) p.extId = String(extId);
  save('Payments', p);
  if (p.promo) { var pr = promoFind(p.promo); if (pr) { pr.used = String(num(pr.used) + 1); save('Promos', pr); } }
  refReward(u);
  smsSafe(function () { smsEnqueue(u, 'pay', smsText('pay', u, { amount: p.amount, plan: p.planName }), { ref: 'pay:' + p.id }); });
  tgQueue(u, "✅ <b>To'lov qabul qilindi!</b>\n\n" + tgEsc(p.planName) + " obunasi faollashdi. Barcha kurslar " + uzDate(u.subEnd) + " gacha ochiq.", siteBtn("Darslarni boshlash", 'kabinet.html#kurslar'));
  return p;
}

/** To'langan to'lov bekor qilinsa obuna qaytarib olinadi. Lock ichida. */
function revokePaid(p) {
  var u = findUser(p.userId);
  if (u && u.subEnd) {
    var end = (Date.parse(u.subEnd) || 0) - num(p.months, 1) * 30 * 864e5;
    u.subEnd = iso(new Date(Math.max(end, Date.now() - 1000)));
    save('Users', u);
  }
}

// ======================= TEZCHECK (Click, Payme, Uzum, karta) =======================
// Kalitlar Script Properties'da saqlanadi (jadvalda emas): TEZCHECK_KEY = maxfiy API kalit (aps_…), TEZCHECK_DESK = kassa kodi (cdk_…).
// Ulash: Google jadval → Vector → "5. TezCheck to'lovini ulash".
var TC_API = 'https://api.tezcheck.uz/api/merchant/v1';
var TC_DEAD = ['expired', 'revoked', 'exhausted', 'cancelled', 'canceled'];
function tcOn() { var p = PropertiesService.getScriptProperties(); return !!(p.getProperty('TEZCHECK_KEY') && p.getProperty('TEZCHECK_DESK')); }

function tcCall(path, body, idem) {
  var p = PropertiesService.getScriptProperties(), key = p.getProperty('TEZCHECK_KEY'), desk = p.getProperty('TEZCHECK_DESK');
  if (!key || !desk) fail("Onlayn to'lov hali ulanmagan. Admin bilan bog'laning.");
  var headers = { Authorization: 'Bearer ' + key, 'X-Cash-Desk-Code': desk, Accept: 'application/json' };
  if (idem) headers['Idempotency-Key'] = idem;
  var r = UrlFetchApp.fetch(TC_API + path, { method: 'post', contentType: 'application/json', headers: headers, payload: JSON.stringify(body || {}), muteHttpExceptions: true });
  var code = r.getResponseCode(), j = {};
  try { j = JSON.parse(r.getContentText()); } catch (e) {}
  if (code < 200 || code >= 300) {
    var er = j.error || {};
    var e2 = new Error('TezCheck ' + code + ': ' + (er.code || '') + ' ' + (er.message || j.message || ''));
    e2.userMessage = "To'lov tizimi javob bermadi" + (er.code ? ' (' + er.code + ')' : '') + ". Birozdan so'ng qayta urinib ko'ring.";
    e2.tc = j; throw e2;
  }
  return j.data || {};
}

/** TezCheck'da chek ochadi → { id, url, state } */
function tcCreateBill(payId, amount, plan, u, st, back) {
  var site = String(st.site_url || 'https://vectortalim.uz/').replace(/\/*$/, '/');
  var body = { amount_minor: Math.round(num(amount) * 100), title: plan.title || ('Vector — ' + plan.name + ' obuna (' + (num(plan.months) > 1 ? num(plan.months) + ' oy' : '1 oy') + ')'),
    description: (u ? u.name + ' · +998 ' + u.phone : '') + ' · ' + payId, external_reference: payId };
  var d;
  try { d = tcCall('/bills', Object.assign({ return_url: site + (back || 'kabinet.html#premium/') + payId }, body), payId); }
  catch (e) {
    // kassada return_url ruxsat etilmagan bo'lsa — usiz qayta urinamiz
    if (/return|url|allow|domain/i.test(e.message + JSON.stringify(e.tc || {}))) d = tcCall('/bills', body, payId + '-n'); else throw e;
  }
  var b = d.bill || {}, url = d.payment_url || b.payment_url;
  if (!b.id || !url) fail("To'lov havolasini olib bo'lmadi. Birozdan so'ng qayta urinib ko'ring.");
  return { id: String(b.id), url: String(url), state: String(b.state || '') };
}

/** Chekni TezCheck'dan so'rab tekshiradi. To'langan bo'lsa obuna ochiladi (bir marta). → yangilangan to'lov */
function tcVerify(payId) {
  var p = byId('Payments', payId);
  if (!p || p.provider !== 'tezcheck' || p.status !== 'pending' || !p.extId) return p;
  var d = tcCall('/bills/' + encodeURIComponent(p.extId), {});
  var b = d.bill || {}, pm = d.payment || {};
  var paid = d.paid === true || b.paid === true || pm.state === 'succeeded';
  var env = String(d.environment || b.environment || pm.environment || (d.livemode === false || b.livemode === false ? 'test' : 'live'));
  var amountOk = !pm.amount_minor || num(pm.amount_minor) >= num(p.amount) * 100;
  var testOk = env !== 'test' || PropertiesService.getScriptProperties().getProperty('TEZCHECK_TEST') === 'ha';
  return withLock(function () {
    var q = byId('Payments', payId);
    if (!q || q.status !== 'pending') return q;
    q.extState = String(b.state || pm.state || '') + (env === 'test' ? ' (test)' : '');
    if (paid && amountOk && testOk) {
      q.extPerform = String(Date.now());
      if (pm.provider_code) q.extReason = String(pm.provider_code);
      markPaid(q, 'tezcheck', q.extId);
    } else if (paid) {
      q.extReason = !amountOk ? "Summa kam to'langan: " + num(pm.amount_minor) / 100 : "Test to'lovi — obuna ochilmadi (TEZCHECK_TEST=ha bo'lsa ochiladi)";
      save('Payments', q);
    } else if (TC_DEAD.indexOf(String(b.state)) >= 0) {
      q.status = 'cancelled'; q.extCancel = String(Date.now()); q.extReason = 'Chek: ' + b.state;
      save('Payments', q);
    } else save('Payments', q);
    return q;
  });
}

/** O'quvchi to'lov sahifasidan qaytganda: to'lov holatini so'raydi */
function apiPayCheck(req, u) {
  var p = byId('Payments', req.id);
  if (!p || p.userId !== u.id) fail("To'lov topilmadi.");
  if (p.provider === 'tezcheck' && p.status === 'pending' && !limited('pchk:' + u.id, 40, 600)) {
    try { p = tcVerify(p.id) || p; } catch (e) { console.error(e); }
  }
  return { ok: true, payment: payView(p), user: publicUser(findUser(u.id)) };
}

/** TezCheck webhook: xabarga ishonmaymiz — chekni TezCheck'ning o'zidan so'rab tekshiramiz */
function tcWebhook(req) {
  try {
    var bill = String(req.data.bill_id), list = rows('Payments'), hit = false;
    for (var i = 0; i < list.length; i++) if (list[i].extId === bill && list[i].provider === 'tezcheck') { tcVerify(list[i].id); hit = true; break; }
    if (!hit) rows('Donations').forEach(function (d) { if (d.extId === bill && d.provider === 'tezcheck') donVerify(d.id); });
    tgFlush();
  } catch (e) { console.error(e); }
  return { ok: true };
}

/** Taymer (har 10 daqiqada): o'quvchi to'lov sahifasidan qaytmasa ham to'lov hisobga olinadi */
function tcSweep() {
  if (!tcOn()) return;
  var t = Date.now(), n = 0;
  rows('Payments').filter(function (p) { return p.provider === 'tezcheck' && p.status === 'pending' && p.extId; }).forEach(function (p) {
    if (n >= 25) return;
    var age = t - (Date.parse(p.createdAt) || 0);
    if (age > 3 * 864e5) {
      withLock(function () { var q = byId('Payments', p.id); if (q && q.status === 'pending') { q.status = 'cancelled'; q.extReason = "Muddati o'tdi (3 kun)"; save('Payments', q); } });
      return;
    }
    n++;
    try { tcVerify(p.id); } catch (e) { console.error(e); }
  });
  rows('Donations').filter(function (d) { return d.provider === 'tezcheck' && d.status === 'kutilmoqda' && d.extId; }).forEach(function (d) {
    if (n >= 35) return;
    if (t - (Date.parse(d.at) || 0) > 3 * 864e5) { withLock(function () { var q = byId('Donations', d.id); if (q && q.status === 'kutilmoqda') { q.status = 'bekor'; save('Donations', q); } }); return; }
    n++; try { donVerify(d.id); } catch (e) { console.error(e); }
  });
  tgFlush();
}

/** Jadval menyusi: TezCheck kalitlarini kiritish */
function connectTezcheck() {
  var ui = SpreadsheetApp.getUi();
  var k = ui.prompt("TezCheck — 1/2", "TezCheck kabinetidagi maxfiy API kalitni kiriting (aps_ bilan boshlanadi):", ui.ButtonSet.OK_CANCEL);
  if (k.getSelectedButton() !== ui.Button.OK) return;
  var d = ui.prompt("TezCheck — 2/2", "Kassa kodini kiriting (cdk_ bilan boshlanadi):", ui.ButtonSet.OK_CANCEL);
  if (d.getSelectedButton() !== ui.Button.OK) return;
  var res = connectTezcheckValue(k.getResponseText(), d.getResponseText());
  ui.alert(res.ok ? "Tayyor! TezCheck ulandi.\n\nTo'lov rejimi «tezcheck» ga o'tkazildi: o'quvchilar Click, Payme, Uzum yoki karta bilan to'laydi, obuna o'zi ochiladi.\n\nTezCheck kabinetida Webhook URL sifatida Apps Script /exec manzilini yozib qo'ying (ixtiyoriy, lekin tezroq ishlaydi)." : 'Xatolik: ' + res.error);
}

function connectTezcheckValue(key, desk) {
  key = String(key || '').trim(); desk = String(desk || '').trim();
  if (!/^aps_[\w-]{8,}$/.test(key)) return { ok: false, error: "API kalit noto'g'ri ko'rinishda (aps_… bo'lishi kerak)." };
  if (!/^cdk_[\w-]{4,}$/.test(desk)) return { ok: false, error: "Kassa kodi noto'g'ri ko'rinishda (cdk_… bo'lishi kerak)." };
  var p = PropertiesService.getScriptProperties();
  p.setProperty('TEZCHECK_KEY', key); p.setProperty('TEZCHECK_DESK', desk);
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'tcSweep') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('tcSweep').timeBased().everyMinutes(10).create();
  withLock(function () {
    var row = rows('Settings').filter(function (r) { return r.key === 'payment_mode'; })[0];
    if (row) { row.value = 'tezcheck'; save('Settings', row); } else insert('Settings', { key: 'payment_mode', value: 'tezcheck', izoh: DEFAULT_SETTINGS.filter(function (r) { return r[0] === 'payment_mode'; })[0][2] });
  });
  cacheClear();
  return { ok: true };
}

// --- to'lov serveri (Cloudflare Worker) uchun ---
function payFull(p) { var o = {}; SHEETS.Payments.forEach(function (h) { o[h] = p[h]; }); o.amount = num(p.amount); o.months = num(p.months); return o; }
function wPayGet(req) { var p = byId('Payments', req.id); return { ok: true, payment: p ? payFull(p) : null }; }
function wPayFindExt(req) {
  var list = rows('Payments');
  for (var i = 0; i < list.length; i++) if (list[i].extId && list[i].extId === String(req.extId)) return { ok: true, payment: payFull(list[i]) };
  return { ok: true, payment: null };
}
function wPayUpdate(req) {
  return withLock(function () {
    var p = byId('Payments', req.id);
    if (!p) return { ok: true, payment: null };
    var f = req.fields || {};
    ['extId', 'extState', 'extCreate', 'extPerform', 'extCancel', 'extReason', 'provider'].forEach(function (k) { if (f[k] !== undefined) p[k] = String(f[k]); });
    save('Payments', p);
    return { ok: true, payment: payFull(p) };
  });
}
function wPayPaid(req) {
  return withLock(function () {
    var p = byId('Payments', req.id);
    if (!p) return { ok: true, payment: null };
    if (req.fields) Object.keys(req.fields).forEach(function (k) { if (/^ext/.test(k)) p[k] = String(req.fields[k]); });
    markPaid(p, req.provider, req.extId);
    return { ok: true, payment: payFull(p) };
  });
}
function wPayCancel(req) {
  return withLock(function () {
    var p = byId('Payments', req.id);
    if (!p) return { ok: true, payment: null };
    if (p.status === 'paid') revokePaid(p);
    p.status = 'cancelled';
    if (req.fields) Object.keys(req.fields).forEach(function (k) { if (/^ext/.test(k)) p[k] = String(req.fields[k]); });
    save('Payments', p);
    return { ok: true, payment: payFull(p) };
  });
}
function wPayList(req) {
  var from = num(req.from), to = num(req.to);
  return { ok: true, payments: rows('Payments').filter(function (p) { var t = num(p.extCreate); return p.provider === req.provider && t >= from && t <= to; }).map(payFull) };
}

// ======================= ADMIN =======================
function adminUser(u) {
  var o = publicUser(u); o.lastLogin = u.lastLogin; return o;
}

function aStats() {
  var users = rows('Users'), pays = rows('Payments'), t = Date.now();
  var month = Utilities.formatDate(now(), TZ, 'yyyy-MM'), today = Utilities.formatDate(now(), TZ, 'yyyy-MM-dd');
  var paidMonth = pays.filter(function (p) { return p.status === 'paid' && p.paidAt && Utilities.formatDate(new Date(p.paidAt), TZ, 'yyyy-MM') === month; });
  return {
    ok: true,
    users: users.length,
    active: users.filter(function (u) { return u.subEnd && Date.parse(u.subEnd) > t && u.status !== 'blocked'; }).length,
    todayUsers: users.filter(function (u) { return u.createdAt && Utilities.formatDate(new Date(u.createdAt), TZ, 'yyyy-MM-dd') === today; }).length,
    revenueMonth: paidMonth.reduce(function (n, p) { return n + num(p.amount); }, 0),
    paymentsMonth: paidMonth.length,
    pendingPayments: pays.filter(function (p) { return p.status === 'pending'; }).length,
    newOrders: rows('Orders').filter(function (o) { return o.status === 'yangi'; }).length,
    coinsTotal: users.reduce(function (n, u) { return n + num(u.coins); }, 0),
    tgBot: tgBot(), tgUsers: users.filter(function (u) { return !!u.tgId; }).length,
    birthdaysToday: users.filter(function (u) { return u.birthday && u.birthday.slice(5) === today.slice(5); }).map(function (u) { return { id: u.id, name: u.name }; }),
    series: statSeries(users, pays)
  };
}

/** Bosh panel grafiklari: oxirgi 6 oy tushumi, oxirgi 14 kun yangi o'quvchilar, shu oy tariflar bo'yicha sotuv */
function statSeries(users, pays) {
  var fmt = function (d, f) { return Utilities.formatDate(d, TZ, f); };
  var months = [], mi = {}, days = [], di = {}, base = now();
  for (var i = 5; i >= 0; i--) {
    var d = new Date(base.getFullYear(), base.getMonth() - i, 15), k = fmt(d, 'yyyy-MM');
    mi[k] = months.length; months.push({ m: k, revenue: 0, count: 0 });
  }
  for (var j = 13; j >= 0; j--) {
    var k2 = fmt(new Date(base.getTime() - j * 864e5), 'yyyy-MM-dd');
    di[k2] = days.length; days.push({ d: k2, users: 0 });
  }
  var month = fmt(base, 'yyyy-MM'), plans = {};
  pays.forEach(function (p) {
    if (p.status !== 'paid' || !p.paidAt) return;
    var t = new Date(p.paidAt); if (isNaN(t)) return;
    var k = fmt(t, 'yyyy-MM');
    if (k in mi) { months[mi[k]].revenue += num(p.amount); months[mi[k]].count++; }
    if (k === month) { var n = p.planName || '—'; plans[n] = plans[n] || { name: n, revenue: 0, count: 0 }; plans[n].revenue += num(p.amount); plans[n].count++; }
  });
  users.forEach(function (u) {
    if (!u.createdAt) return;
    var t = new Date(u.createdAt); if (isNaN(t)) return;
    var k = fmt(t, 'yyyy-MM-dd');
    if (k in di) days[di[k]].users++;
  });
  return { months: months, days: days, plans: Object.keys(plans).map(function (k) { return plans[k]; }).sort(function (a, b) { return b.revenue - a.revenue; }) };
}

function aUsers(req) {
  var q = String(req.q || '').toLowerCase().trim(), filter = req.filter || 'all', t = Date.now();
  var list = rows('Users').filter(function (u) {
    if (q && (u.name + ' ' + u.phone + ' ' + u.school).toLowerCase().indexOf(q) < 0) return false;
    var act = u.subEnd && Date.parse(u.subEnd) > t;
    if (filter === 'active') return act && u.status !== 'blocked';
    if (filter === 'inactive') return !act && u.status !== 'blocked';
    if (filter === 'blocked') return u.status === 'blocked';
    return true;
  }).reverse();
  var page = Math.max(0, num(req.page)), size = 50;
  return { ok: true, total: list.length, page: page, users: list.slice(page * size, page * size + size).map(adminUser) };
}

function aUserUpdate(req) {
  var r = withLock(function () {
    var u = findUser(req.id);
    if (!u) fail("O'quvchi topilmadi.");
    if (req.status) u.status = req.status === 'blocked' ? 'blocked' : 'active';
    if (req.addDays) {
      var base = Math.max(Date.now(), Date.parse(u.subEnd) || 0);
      u.subEnd = iso(new Date(base + num(req.addDays) * 864e5));
      if (req.plan) u.plan = clip(req.plan, 40);
    }
    if (req.endSub) u.subEnd = iso(new Date(Date.now() - 1000));
    if (req.name) u.name = clip(req.name, 80);
    if (req.birthday !== undefined) u.birthday = validBirthday(clip(req.birthday, 10));
    if (req.noSms !== undefined) u.noSms = req.noSms ? '1' : '';
    save('Users', u);
    return { ok: true, user: adminUser(u), drop: u.status === 'blocked' };
  });
  if (r.drop) dropSessions(req.id);
  return r;
}

function aResetPassword(req) {
  var pw = String(Math.floor(100000 + Math.random() * 900000)) + newId().slice(0, 2).toLowerCase();
  withLock(function () {
    var u = findUser(req.id);
    if (!u) fail("O'quvchi topilmadi.");
    u.salt = newToken().slice(0, 16); u.passHash = hash(pw, u.salt); save('Users', u);
  });
  dropSessions(req.id);
  return { ok: true, password: pw };
}

function aGiveCoins(req) {
  var amount = Math.round(num(req.amount));
  if (!amount || Math.abs(amount) > 1000000) fail("Coin miqdorini to'g'ri kiriting.");
  var reason = clip(req.reason, 200) || (amount > 0 ? 'Admin tomonidan' : 'Admin tomonidan ayirildi');
  var ids = Array.isArray(req.ids) ? req.ids : [req.id];
  return withLock(function () {
    var done = 0;
    ids.slice(0, 500).forEach(function (id) {
      var x = findUser(id); if (!x) return;
      addCoins(id, amount, 'admin', reason, 'admin'); done++;
      if (amount > 0) tgQueue(x, '🎁 Sizga <b>' + amount + ' coin</b> berildi!\n' + tgEsc(reason) + '\n\nBalans: ' + x.coins + ' coin');
    });
    return { ok: true, done: done };
  });
}

function aCoinLog(req) {
  var users = {}; rows('Users').forEach(function (u) { users[u.id] = u.name; });
  return { ok: true, log: rows('Coins').filter(function (c) { return !req.userId || c.userId === req.userId; }).reverse().slice(0, 300)
    .map(function (c) { return { name: users[c.userId] || c.userId, amount: num(c.amount), type: c.type, reason: c.reason, at: c.at, by: c.by }; }) };
}

// --- kurslar ---
function aCourses() {
  var lessons = rows('Lessons');
  return { ok: true, courses: rows('Courses').sort(function (a, b) { return num(a.order) - num(b.order); }).map(function (c) {
    var ex = []; try { ex = JSON.parse(c.exam || '[]'); } catch (e) {}
    return { id: c.id, title: c.title, desc: c.desc, image: c.image, teacher: c.teacher, level: c.level, price: num(c.price), order: num(c.order), active: c.active !== '0',
      certLessons: num(c.certLessons), examPass: num(c.examPass) || 70, exam: ex, aiInfo: c.aiInfo || '', teacherPhoto: c.teacherPhoto || '',
      lessons: lessons.filter(function (l) { return l.courseId === c.id; }).sort(function (a, b) { return num(a.order) - num(b.order); }).map(function (l) {
        var q = []; try { q = JSON.parse(l.quiz || '[]'); } catch (e) {}
        return { id: l.id, title: l.title, youtube: l.youtube, duration: l.duration, desc: l.desc, order: num(l.order), active: l.active !== '0', quiz: q, module: l.module || '' };
      }) };
  }) };
}

function aCourseSave(req) {
  var c = req.course || {};
  if (clip(c.title, 120).length < 2) fail('Kurs nomini kiriting.');
  return withLock(function () {
    var x = c.id ? byId('Courses', c.id) : null;
    var data = { title: clip(c.title, 120), desc: clip(c.desc, 1000), image: clip(c.image, 500), teacher: clip(c.teacher, 80), level: clip(c.level, 40), price: String(Math.max(0, Math.round(num(c.price)))), order: String(num(c.order)), active: c.active === false ? '0' : '1' };
    if (c.teacherPhoto !== undefined) data.teacherPhoto = clip(c.teacherPhoto, 500);
    if (c.certLessons !== undefined) data.certLessons = String(Math.max(0, Math.round(num(c.certLessons))));
    if (c.examPass !== undefined) data.examPass = String(Math.min(100, Math.max(1, Math.round(num(c.examPass) || 70))));
    if (c.aiInfo !== undefined) data.aiInfo = clip(c.aiInfo, 20000);
    if (c.exam !== undefined) {
      var ex = cleanQuiz(c.exam);
      if (ex.length && ex.length < 5) fail("Yakuniy imtihonga kamida 5 ta savol kiriting (tavsiya: 15–30 ta).");
      data.exam = JSON.stringify(ex);
      if (data.exam.length > 45000) fail('Imtihon juda katta.');
    }
    if (x) { Object.keys(data).forEach(function (k) { x[k] = data[k]; }); save('Courses', x); }
    else { data.id = newId('K'); x = insert('Courses', data); }
    cacheClear();
    return { ok: true, id: x.id };
  });
}

function aCourseDelete(req) {
  return withLock(function () {
    var c = byId('Courses', req.id);
    if (!c) fail('Kurs topilmadi.');
    var ls = rows('Lessons').filter(function (l) { return l.courseId === c.id; }).sort(function (a, b) { return b._row - a._row; });
    ls.forEach(function (l) { sheet('Lessons').deleteRow(l._row); });
    removeRow('Courses', c);
    cacheClear();
    return { ok: true };
  });
}

function cleanQuiz(q) {
  if (!Array.isArray(q)) return [];
  return q.slice(0, 30).map(function (x) {
    var o = (Array.isArray(x.o) ? x.o : []).map(function (s) { return clip(s, 200); }).filter(String).slice(0, 6);
    var a = Math.round(num(x.a));
    if (!clip(x.q, 500) || o.length < 2 || a < 0 || a >= o.length) fail("Test savollarini to'liq to'ldiring: savol, kamida 2 javob va to'g'ri javob.");
    return { q: clip(x.q, 500), o: o, a: a };
  });
}

function aLessonSave(req) {
  var l = req.lesson || {};
  if (clip(l.title, 160).length < 2) fail('Dars nomini kiriting.');
  if (!byId('Courses', l.courseId)) fail('Kurs topilmadi.');
  if (l.youtube && !youtubeId(l.youtube)) fail("YouTube havolasi noto'g'ri.");
  var quiz = JSON.stringify(cleanQuiz(l.quiz));
  if (quiz.length > 45000) fail('Test juda katta.');
  return withLock(function () {
    var x = l.id ? byId('Lessons', l.id) : null;
    var dur = clip(l.duration, 20);   // ' bilan — Sheets "12:30" ni vaqtga aylantirmasin
    var data = { courseId: String(l.courseId), title: clip(l.title, 160), youtube: clip(l.youtube, 200), duration: dur && /^[\d:.\s]+$/.test(dur) ? "'" + dur : dur, desc: clip(l.desc, 3000), quiz: quiz, active: l.active === false ? '0' : '1', module: clip(l.module, 80) };
    if (x) { Object.keys(data).forEach(function (k) { x[k] = data[k]; }); if (l.order !== undefined) x.order = String(num(l.order)); save('Lessons', x); }
    else {
      var max = 0; rows('Lessons').forEach(function (r) { if (r.courseId === data.courseId) max = Math.max(max, num(r.order)); });
      data.id = newId('D'); data.order = String(l.order !== undefined && l.order !== '' ? num(l.order) : max + 1); x = insert('Lessons', data);
    }
    cacheClear();
    return { ok: true, id: x.id };
  });
}

function aLessonDelete(req) {
  return withLock(function () { var l = byId('Lessons', req.id); if (!l) fail('Dars topilmadi.'); removeRow('Lessons', l); cacheClear(); return { ok: true }; });
}

// --- do'kon ---
function aProducts() {
  return { ok: true, products: rows('Products').sort(function (a, b) { return num(a.order) - num(b.order); })
    .map(function (p) { return { id: p.id, name: p.name, desc: p.desc, image: p.image, price: num(p.price), stock: num(p.stock), category: p.category || 'sovga', active: p.active !== '0', order: num(p.order) }; }) };
}
function aProductSave(req) {
  var p = req.product || {};
  if (clip(p.name, 120).length < 2) fail('Mahsulot nomini kiriting.');
  if (num(p.price) <= 0) fail("Narxni (coin) kiriting.");
  return withLock(function () {
    var x = p.id ? byId('Products', p.id) : null;
    var data = { name: clip(p.name, 120), desc: clip(p.desc, 500), image: clip(p.image, 500), price: String(Math.round(num(p.price))), stock: String(Math.max(0, Math.round(num(p.stock)))), active: p.active === false ? '0' : '1', order: String(num(p.order)),
      category: ['sovga', 'oshxona', 'markaz'].indexOf(p.category) >= 0 ? p.category : 'sovga' };
    if (x) { Object.keys(data).forEach(function (k) { x[k] = data[k]; }); save('Products', x); }
    else { data.id = newId('M'); x = insert('Products', data); }
    cacheClear();
    return { ok: true, id: x.id };
  });
}
function aProductDelete(req) {
  return withLock(function () { var p = byId('Products', req.id); if (!p) fail('Mahsulot topilmadi.'); removeRow('Products', p); cacheClear(); return { ok: true }; });
}
function aOrders(req) {
  return { ok: true, orders: rows('Orders').filter(function (o) { return !req.status || o.status === req.status; }).reverse().slice(0, 500)
    .map(function (o) { return { id: o.id, name: o.userName, phone: o.phone, product: o.productName, qty: num(o.qty), price: num(o.price), status: o.status, at: o.at }; }) };
}
function aOrderStatus(req) {
  return withLock(function () {
    var o = byId('Orders', req.id);
    if (!o) fail('Buyurtma topilmadi.');
    if (o.status === 'bekor') fail('Buyurtma allaqachon bekor qilingan.');
    if (req.status === 'bekor') {
      addCoins(o.userId, num(o.price), 'refund', 'Buyurtma bekor qilindi: ' + o.productName, 'admin');
      var p = byId('Products', o.productId);
      if (p) { p.stock = String(num(p.stock) + num(o.qty)); save('Products', p); }
      cacheClear();
    }
    o.status = req.status === 'berildi' ? 'berildi' : req.status === 'bekor' ? 'bekor' : 'yangi';
    save('Orders', o);
    var ou = findUser(o.userId);
    if (o.status === 'berildi') tgQueue(ou, "🎉 <b>" + tgEsc(o.productName) + "</b> sovg'angiz topshirildi. Yoqimli foydalaning!");
    if (o.status === 'bekor') tgQueue(ou, "Buyurtma bekor qilindi: " + tgEsc(o.productName) + ". " + o.price + " coin hisobingizga qaytarildi.");
    return { ok: true };
  });
}

// --- to'lovlar ---
function aPayments(req) {
  return { ok: true, payments: rows('Payments').filter(function (p) { return !req.status || p.status === req.status; }).reverse().slice(0, 500)
    .map(function (p) { var v = payView(p); v.name = p.userName; v.phone = p.phone; v.extId = p.extId; v.receipt = /^https:\/\//.test(p.receipt || '') ? p.receipt : ''; return v; }) };
}
function aPaymentAction(req) {
  if (req.op === 'check') {
    var c = byId('Payments', req.id);
    if (!c || c.provider !== 'tezcheck') fail("Bu to'lov TezCheck orqali emas.");
    c = tcVerify(c.id);
    tgFlush();
    return { ok: true, status: c.status, state: c.extState };
  }
  return withLock(function () {
    var p = byId('Payments', req.id);
    if (!p) fail("To'lov topilmadi.");
    if (req.op === 'confirm') markPaid(p, p.provider === 'test' ? 'test' : 'manual');
    else if (req.op === 'cancel') { if (p.status === 'paid') revokePaid(p); p.status = 'cancelled'; save('Payments', p); }
    else if (req.op !== 'check') fail("Noma'lum amal.");
    return { ok: true };
  });
}

// --- tariflar ---
function aPlans() {
  return { ok: true, plans: rows('Plans').sort(function (a, b) { return num(a.order) - num(b.order); })
    .map(function (p) { return { id: p.id, name: p.name, months: num(p.months), price: num(p.price), oldPrice: num(p.oldPrice), features: p.features, popular: p.popular === '1', active: p.active !== '0', order: num(p.order) }; }) };
}
function aPlanSave(req) {
  var p = req.plan || {};
  if (clip(p.name, 60).length < 2) fail('Tarif nomini kiriting.');
  if (num(p.months) < 1 || num(p.price) < 1000) fail("Muddat (oy) va narxni (so'm) to'g'ri kiriting.");
  return withLock(function () {
    var x = p.id ? byId('Plans', p.id) : null;
    var data = { name: clip(p.name, 60), months: String(Math.round(num(p.months))), price: String(Math.round(num(p.price))), features: clip(p.features, 1500), popular: p.popular ? '1' : '', active: p.active === false ? '0' : '1', order: String(num(p.order)), oldPrice: String(Math.max(0, Math.round(num(p.oldPrice)))) };
    if (x) { Object.keys(data).forEach(function (k) { x[k] = data[k]; }); save('Plans', x); }
    else { data.id = newId('T'); x = insert('Plans', data); }
    cacheClear();
    return { ok: true, id: x.id };
  });
}
function aPlanDelete(req) {
  return withLock(function () { var p = byId('Plans', req.id); if (!p) fail('Tarif topilmadi.'); removeRow('Plans', p); cacheClear(); return { ok: true }; });
}

// --- sozlamalar ---
function aSettings() {
  var st = settings();
  return { ok: true, settings: DEFAULT_SETTINGS.map(function (r) { return { key: r[0], value: st[r[0]], note: r[2] }; }),
    worker: !!PropertiesService.getScriptProperties().getProperty('WORKER_SECRET'), tezcheck: tcOn() };
}
function aSettingsSave(req) {
  var allowed = {}; DEFAULT_SETTINGS.forEach(function (r) { allowed[r[0]] = r[2]; });
  return withLock(function () {
    var list = rows('Settings'), vals = req.settings || {};
    Object.keys(vals).forEach(function (k) {
      if (!(k in allowed)) return;
      var v = clip(vals[k], 1000);
      if (k === 'payment_mode' && v !== 'live' && v !== 'tezcheck') v = 'test';
      if (k === 'payment_mode' && v === 'tezcheck' && !tcOn()) fail("Avval TezCheck'ni ulang: Google jadval → Vector → \"5. TezCheck to'lovini ulash\".");
      var row = null;
      for (var i = 0; i < list.length; i++) if (list[i].key === k) row = list[i];
      if (row) { row.value = v; save('Settings', row); } else insert('Settings', { key: k, value: v, izoh: allowed[k] });
    });
    cacheClear();
    return { ok: true };
  });
}

// ======================= JADVAL MENYUSI VA O'RNATISH =======================

// ======================= TELEGRAM BOT =======================
// Ro'yxatdan o'tish (telefonni tasdiqlash), parolni tiklash, bildirishnomalar va yangiliklar.
// Sozlash: Jadvalda Vector → "4. Telegram botni ulash" (BotFather bergan token bilan).
var TG_CODE_SECONDS = 60;
function tgProps() { return PropertiesService.getScriptProperties(); }
function tgToken() { return tgProps().getProperty('TG_TOKEN') || ''; }
function tgBot() { return tgProps().getProperty('TG_BOT') || ''; }
function tgEsc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
var UZ_MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
function uzDate(s) { var d = new Date(s); if (isNaN(d)) return ''; var p = Utilities.formatDate(d, TZ, 'yyyy-MM-dd').split('-'); return Number(p[2]) + '-' + UZ_MONTHS[Number(p[1]) - 1] + ', ' + p[0]; }
function siteBtn(text, path) {
  var base = String(settings().site_url || '').replace(/\/?$/, '/');
  return /^https:\/\//.test(base) ? { inline_keyboard: [[{ text: text, url: base + (path || '') }]] } : null;
}
function code6() { var b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid(), Utilities.Charset.UTF_8); return String(100000 + ((((b[0] & 255) << 16) | ((b[1] & 255) << 8) | (b[2] & 255)) % 900000)); }

function tgApi(method, payload) {
  var t = tgToken(); if (!t) return null;
  try {
    var r = UrlFetchApp.fetch('https://api.telegram.org/bot' + t + '/' + method, { method: 'post', contentType: 'application/json', payload: JSON.stringify(payload || {}), muteHttpExceptions: true });
    return JSON.parse(r.getContentText());
  } catch (e) { console.error('tg ' + method + ': ' + e); return null; }
}
function tgSend(chatId, text, markup) {
  var p = { chat_id: chatId, text: text, parse_mode: 'HTML', disable_web_page_preview: true };
  if (markup) p.reply_markup = markup;
  return tgApi('sendMessage', p);
}
function tgNotify(u, text, markup) { if (u && u.tgId && tgToken()) tgSend(u.tgId, text, markup); }
// Lock ichida yuborilmaydi: navbatga qo'yiladi va javobdan oldin yuboriladi
var TGQ = [];
function tgQueue(u, text, markup) { if (u && u.tgId) TGQ.push([u.tgId, text, markup]); }
function tgFlush() { var q = TGQ; TGQ = []; if (!q.length || !tgToken()) return; q.forEach(function (m) { tgSend(m[0], m[1], m[2]); }); }

var CONTACT_KB = { keyboard: [[{ text: '📱 Telefon raqamni yuborish', request_contact: true }]], resize_keyboard: true, one_time_keyboard: true };
var NO_KB = { remove_keyboard: true };

/** Telegram webhook: https://.../exec?tg=MAXFIY_KALIT */
function tgWebhook(e) {
  var key = tgProps().getProperty('TG_HOOK');
  if (!key || !safeEq(String(e.parameter.tg), key)) return { ok: false };
  var up; try { up = JSON.parse((e.postData && e.postData.contents) || '{}'); } catch (x) { return { ok: true }; }
  // Telegram bir xabarni qayta yuborishi mumkin — bir marta ishlaymiz
  var c = CacheService.getScriptCache();
  if (up.update_id !== undefined) { if (c.get('U:' + up.update_id)) return { ok: true }; c.put('U:' + up.update_id, '1', 21600); }
  try { tgUpdate(up); } catch (err) { console.error(err && err.stack || err); }
  return { ok: true };
}

function tgUpdate(up) {
  var c = CacheService.getScriptCache();
  if (up.callback_query) {
    var q = up.callback_query, chat = q.message && q.message.chat && q.message.chat.id;
    tgApi('answerCallbackQuery', { callback_query_id: q.id });
    if (q.data === 'nc') tgSendRegCode(chat, true);
    return;
  }
  var m = up.message; if (!m || !m.chat || m.chat.type !== 'private') return;
  var chat = m.chat.id, text = String(m.text || '').trim();
  if (m.contact) return tgContact(m);
  if (/^\/start/.test(text)) {
    var arg = text.split(/\s+/)[1] || '';
    if (/^r_[A-Za-z0-9]{10,40}$/.test(arg)) {
      var R = regGet(arg.slice(2));
      if (!R) return tgSend(chat, "Bu havolaning vaqti tugagan. Saytda ro'yxatdan o'tishni qaytadan boshlang.", siteBtn("Ro'yxatdan o'tish", 'kirish.html?mode=register'));
      R.chatId = chat; regPut(arg.slice(2), R);
      c.put('C:' + chat, 'r:' + arg.slice(2), 1200);
      return tgSend(chat, 'Salom, <b>' + tgEsc(R.name) + "</b>! 👋\n\nRo'yxatdan o'tishni yakunlash uchun pastdagi tugma orqali telefon raqamingizni yuboring.", CONTACT_KB);
    }
    if (/^l_[A-Za-z0-9]{10,40}$/.test(arg)) {
      var uid = c.get('LK:' + arg.slice(2)); c.remove('LK:' + arg.slice(2));
      if (!uid) return tgSend(chat, "Havolaning vaqti tugagan. Kabinetdagi «Botni ulash» tugmasini qayta bosing.");
      var nm = withLock(function () { var x = findUser(uid); if (!x) return ''; x.tgId = String(chat); save('Users', x); return x.name; });
      return tgSend(chat, '✅ Bot ulandi, <b>' + tgEsc(nm) + "</b>!\n\nEndi yangiliklar, to'lovlar, sovg'alar va eslatmalar shu yerga keladi.", NO_KB);
    }
    if (/^a_[A-Za-z0-9]{10,40}$/.test(arg)) return tgAdminLink(chat, arg.slice(2));
    if (arg === 'reset') return tgAskReset(chat);
    return tgSend(chat, "Salom! Bu <b>Vector</b> ta'lim platformasining rasmiy boti 🤖\n\nBu yerda:\n• ro'yxatdan o'tish kodini olasiz\n• parolni tiklaysiz — /parol\n• yangiliklar va eslatmalarni olasiz", siteBtn('Saytni ochish', ''));
  }
  if (/^\/(parol|reset)/i.test(text)) return tgAskReset(chat);
  tgSend(chat, "Parolni tiklash uchun /parol ni bosing.\nSaytga o'tish uchun pastdagi tugmadan foydalaning.", siteBtn('Saytni ochish', ''));
}

function tgAskReset(chat) {
  CacheService.getScriptCache().put('C:' + chat, 'p', 600);
  return tgSend(chat, "Parolni tiklash uchun akkauntingizdagi telefon raqamni pastdagi tugma orqali yuboring.", CONTACT_KB);
}

function tgContact(m) {
  var chat = m.chat.id, c = CacheService.getScriptCache();
  if (!m.from || m.contact.user_id !== m.from.id) return tgSend(chat, "Iltimos, <b>o'zingizning</b> raqamingizni pastdagi tugma orqali yuboring.", CONTACT_KB);
  var phone = normPhone(m.contact.phone_number);
  if (!/^\d{9}$/.test(phone)) return tgSend(chat, "Faqat O'zbekiston raqami (+998) qabul qilinadi.", NO_KB);
  var ctx = c.get('C:' + chat) || '';
  if (ctx.indexOf('r:') === 0) {
    var rid = ctx.slice(2), R = regGet(rid);
    if (!R) return tgSend(chat, "Ro'yxatdan o'tish vaqti tugadi. Saytda qaytadan boshlang.", NO_KB);
    if (findByPhone(phone)) {
      c.remove('C:' + chat);
      return tgSend(chat, "Bu raqam allaqachon ro'yxatdan o'tgan. Saytda «Kirish» bo'limidan kiring.\nParolni unutgan bo'lsangiz: /parol", NO_KB);
    }
    R.phone = phone; R.chatId = chat; R.codes = 0; regPut(rid, R);
    tgSend(chat, 'Rahmat! ✅', NO_KB);
    return tgSendRegCode(chat, false);
  }
  if (ctx === 'p') {
    var u = findByPhone(phone);
    if (!u) return tgSend(chat, "Bu raqam bilan akkaunt topilmadi. Saytda ro'yxatdan o'ting.", NO_KB);
    if (limited('pwc:' + phone, 5, 3600)) return tgSend(chat, "Juda ko'p urinish. 1 soatdan so'ng qayta urinib ko'ring.", NO_KB);
    var code = code6();
    c.put('P:' + phone, JSON.stringify({ code: code, exp: Date.now() + TG_CODE_SECONDS * 1000, tries: 0 }), 300);
    c.remove('C:' + chat);
    if (u.tgId !== String(chat)) withLock(function () { var x = findUser(u.id); x.tgId = String(chat); save('Users', x); });
    return tgSend(chat, "🔐 Parolni tiklash kodi: <code>" + code + "</code>\n\nKod <b>1 daqiqa</b> amal qiladi. Uni saytdagi «Parolni tiklash» oynasiga kiriting.\nAgar buni siz so'ramagan bo'lsangiz, e'tibor bermang.", NO_KB);
  }
  tgSend(chat, "Avval saytda ro'yxatdan o'tishni boshlang yoki parolni tiklash uchun /parol ni bosing.", NO_KB);
}

/** Ro'yxatdan o'tish uchun 1 daqiqalik kod */
function tgSendRegCode(chat, again) {
  var ctx = CacheService.getScriptCache().get('C:' + chat) || '';
  if (ctx.indexOf('r:') !== 0) return tgSend(chat, "Ro'yxatdan o'tish vaqti tugadi. Saytda qaytadan boshlang.");
  var rid = ctx.slice(2), R = regGet(rid);
  if (!R || !R.phone) return tgSend(chat, "Avval telefon raqamingizni yuboring.", CONTACT_KB);
  if (num(R.codes) >= 5) return tgSend(chat, "Kod ko'p marta so'raldi. Saytda ro'yxatdan o'tishni qaytadan boshlang.");
  R.code = code6(); R.exp = Date.now() + TG_CODE_SECONDS * 1000; R.codes = num(R.codes) + 1; R.tries = 0; regPut(rid, R);
  return tgSend(chat, (again ? 'Yangi kod' : 'Tasdiqlash kodingiz') + ': <code>' + R.code + "</code>\n\nKod <b>1 daqiqa</b> amal qiladi. Uni saytdagi oynaga kiriting.",
    { inline_keyboard: [[{ text: '🔄 Yangi kod olish', callback_data: 'nc' }]] });
}

// --- vaqtinchalik ro'yxatdan o'tish ma'lumoti (20 daqiqa) ---
function regGet(rid) { var v = CacheService.getScriptCache().get('R:' + rid); return v ? JSON.parse(v) : null; }
function regPut(rid, R) { CacheService.getScriptCache().put('R:' + rid, JSON.stringify(R), 1200); }

function apiRegStart(req) {
  if (!tgToken() || !tgBot()) fail("Telegram bot hali ulanmagan. Admin bilan bog'laning.", 'tg');
  var name = clip(req.name, 80), pw = String(req.password || '');
  if (name.length < 3) fail('Ism va familiyani kiriting.');
  if (pw.length < 6) fail("Parol kamida 6 ta belgidan iborat bo'lsin.");
  if (limited('regstart', 300, 600)) fail("Hozir so'rovlar juda ko'p. Bir daqiqadan so'ng qayta urinib ko'ring.");
  var rid = newToken().slice(0, 24), salt = newToken().slice(0, 16);
  var R0 = { name: name, salt: salt, hash: hash(pw, salt), at: Date.now(), ref: clip(req.ref, 12).toUpperCase() };
  // parol faqat tabrik SMS'i uchun (yoqilgan bo'lsa) 20 daqiqa keshda turadi; SMS ketgach jadvalda ham yashiriladi
  if (smsSafe(function () { return smsCfg().kinds.welcome && !smsCfg().off && !!smsDevice(); })) R0.pw = pw;
  regPut(rid, R0);
  return { ok: true, rid: rid, bot: tgBot(), link: 'https://t.me/' + tgBot() + '?start=r_' + rid };
}

function apiRegStatus(req) {
  var R = regGet(String(req.rid || ''));
  if (!R) return { ok: true, state: 'expired' };
  return { ok: true, state: R.code ? 'code' : R.chatId ? 'bot' : 'wait', phone: R.phone ? '+998 ' + R.phone.slice(0, 2) + ' *** ** ' + R.phone.slice(7) : '' };
}

function apiRegVerify(req) {
  var rid = String(req.rid || ''), code = String(req.code || '').replace(/\D/g, '');
  var R = regGet(rid);
  if (!R) fail("Ro'yxatdan o'tish vaqti tugadi. Qaytadan boshlang.", 'expired');
  if (!R.code) fail("Avval Telegram botga o'ting va telefon raqamingizni yuboring.");
  R.tries = num(R.tries) + 1; regPut(rid, R);
  if (R.tries > 5) fail("Urinishlar ko'p. Botda «Yangi kod olish» tugmasini bosing.");
  if (Date.now() > num(R.exp)) fail("Kodning vaqti tugadi. Botda «Yangi kod olish» tugmasini bosing.");
  if (!safeEq(code, String(R.code))) fail("Kod noto'g'ri. Botdagi 6 xonali kodni kiriting.");
  var u = withLock(function () {
    if (findByPhone(R.phone)) fail("Bu raqam allaqachon ro'yxatdan o'tgan. Kirish bo'limidan foydalaning.");
    var x0 = insert('Users', {
      id: newId('U'), phone: R.phone, name: R.name, avatar: '', birthday: '', region: '', school: '', grade: '', passHash: R.hash, salt: R.salt,
      coins: '0', plan: '', subEnd: '', status: 'active', createdAt: iso(), lastLogin: iso(), theme: 'light', bdayYear: '', tgId: String(R.chatId), remindAt: iso(), remindN: '0', subRemind: '', refBy: refOwnerId(R.ref, '')
    });
    var nu = x0;
    smsSafe(function () { smsEnqueue(nu, 'welcome', smsText('welcome', nu, { pw: R.pw }), { ref: 'welcome:' + nu.id }); });
    return nu;
  });
  CacheService.getScriptCache().remove('R:' + rid);
  var s = createSession(u.id, 'user', req);
  secLog('register', true, u, req, 'Telegram orqali tasdiqlangan');
  tgSend(R.chatId, "🎉 <b>Tabriklaymiz, " + tgEsc(R.name.split(' ')[0]) + "!</b> Siz Vector'da ro'yxatdan o'tdingiz.\n\nKabinetda viloyat, maktab, sinf va tug'ilgan sanangizni kiriting — tug'ilgan kuningizda coin sovg'a qilamiz 🎁\n\nYangiliklar, to'lovlar va parolni tiklash shu botga keladi.", siteBtn('Kabinetni ochish', 'kabinet.html'));
  return { ok: true, token: s.token, user: publicUser(findUserFresh(u.id)) };
}

function apiPwReset(req) {
  var phone = normPhone(req.phone), code = String(req.code || '').replace(/\D/g, ''), pw = String(req.password || '');
  if (!/^\d{9}$/.test(phone)) fail("Telefon raqamni to'liq kiriting.");
  if (pw.length < 6) fail("Parol kamida 6 ta belgidan iborat bo'lsin.");
  var c = CacheService.getScriptCache(), raw = c.get('P:' + phone);
  if (!raw) fail("Kod topilmadi yoki vaqti tugagan. Botda /parol ni bosib yangi kod oling.");
  var P = JSON.parse(raw); P.tries = num(P.tries) + 1; c.put('P:' + phone, JSON.stringify(P), 300);
  if (P.tries > 5) { c.remove('P:' + phone); fail("Urinishlar ko'p. Botda /parol ni bosib yangi kod oling."); }
  if (Date.now() > num(P.exp)) fail("Kodning vaqti tugadi. Botda /parol ni bosib yangi kod oling.");
  if (!safeEq(code, String(P.code))) { secLog('pw_reset_fail', false, findByPhone(phone) || { phone: phone }, req); fail("Kod noto'g'ri."); }
  var u = withLock(function () {
    var x = findByPhone(phone); if (!x) fail("Akkaunt topilmadi.");
    x.salt = newToken().slice(0, 16); x.passHash = hash(pw, x.salt); save('Users', x); return x;
  });
  c.remove('P:' + phone);
  secLog('pw_reset', true, u, req);
  dropSessions(u.id);
  var s = createSession(u.id, 'user', req);
  tgNotify(u, "🔐 Parolingiz yangilandi. Agar buni siz qilmagan bo'lsangiz, darhol admin bilan bog'laning.");
  return { ok: true, token: s.token };
}

function apiTgLink(req, u) {
  if (!tgToken() || !tgBot()) fail("Telegram bot hali ulanmagan.");
  var k = newToken().slice(0, 24);
  CacheService.getScriptCache().put('LK:' + k, u.id, 900);
  return { ok: true, link: 'https://t.me/' + tgBot() + '?start=l_' + k };
}

/** Admin: barcha (yoki tanlangan) o'quvchilarga xabar */
function aBroadcast(req) {
  var text = clip(req.text, 3500);
  if (text.length < 3) fail('Xabar matnini yozing.');
  if (!tgToken()) fail("Telegram bot ulanmagan. Jadvalda Vector → \"4. Telegram botni ulash\" ni bosing.");
  var list = rows('Users').filter(function (u) {
    if (!u.tgId || u.status === 'blocked') return false;
    return req.to === 'active' ? isActive(u) : req.to === 'inactive' ? !isActive(u) : true;
  });
  var seen = {}, chats = [];
  list.forEach(function (u) { if (!seen[u.tgId]) { seen[u.tgId] = 1; chats.push(u.tgId); } });
  var t = tgToken(), sent = 0, failed = 0, body = '📢 <b>Vector</b>\n\n' + tgEsc(text);
  for (var i = 0; i < chats.length; i += 25) {
    var reqs = chats.slice(i, i + 25).map(function (id) {
      return { url: 'https://api.telegram.org/bot' + t + '/sendMessage', method: 'post', contentType: 'application/json', muteHttpExceptions: true,
        payload: JSON.stringify({ chat_id: id, text: body, parse_mode: 'HTML', disable_web_page_preview: true }) };
    });
    UrlFetchApp.fetchAll(reqs).forEach(function (r) { if (r.getResponseCode() === 200) sent++; else failed++; });
    if (i + 25 < chats.length) Utilities.sleep(1100); // Telegram: soniyasiga ~30 ta xabar
  }
  return { ok: true, total: chats.length, sent: sent, failed: failed };
}

/** Har kuni: profilni to'ldirish va obuna tugashi haqida eslatma */
function dailyReminders() {
  if (!tgToken()) return;
  var nowMs = Date.now(), done = [];
  rows('Users').forEach(function (u) {
    if (!u.tgId || u.status === 'blocked') return;
    var missing = !u.region || !u.school || !u.grade || !u.birthday;
    if (missing && num(u.remindN) < 3 && nowMs - (Date.parse(u.remindAt) || 0) > 2 * 864e5) {
      tgSend(u.tgId, "📝 <b>" + tgEsc(String(u.name).split(' ')[0]) + "</b>, profilingizni to'ldiring: viloyat, maktab, sinf va tug'ilgan sana.\n\nTug'ilgan kuningizda <b>" + num(settings().birthday_coins, 0) + " coin</b> sovg'a qilamiz 🎁", siteBtn("Profilni to'ldirish", 'kabinet.html#profil'));
      done.push([u.id, 'remind']);
    }
    var left = (Date.parse(u.subEnd) || 0) - nowMs;
    if (left > 0 && left < 3 * 864e5 && u.subRemind !== u.subEnd) {
      tgSend(u.tgId, "⏳ Obunangiz <b>" + uzDate(u.subEnd) + "</b> kuni tugaydi. Darslar to'xtab qolmasligi uchun uni uzaytiring.", siteBtn('Obunani uzaytirish', 'kabinet.html#obuna'));
      done.push([u.id, 'sub']);
    }
  });
  if (done.length) withLock(function () {
    done.forEach(function (d) {
      var x = findUser(d[0]); if (!x) return;
      if (d[1] === 'remind') { x.remindAt = iso(); x.remindN = String(num(x.remindN) + 1); } else x.subRemind = x.subEnd;
      save('Users', x);
    });
  });
}

/** Jadval menyusi: botni ulash */
function connectTelegram() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('Telegram bot', "@BotFather bergan bot tokenini kiriting (masalan 123456789:AA...):", ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  // Manzilni taxmin qilmaymiz: ScriptApp.getService().getUrl() eski yoki o'chirilgan deploymentni berishi mumkin (Telegram 404 oladi)
  var u2 = ui.prompt('Apps Script manzili', "Saytdagi config.js ga yozilgan veb-ilova manzilini kiriting\n(Deploy → Manage deployments → Web app URL, .../exec bilan tugaydi):", ui.ButtonSet.OK_CANCEL);
  if (u2.getSelectedButton() !== ui.Button.OK) return;
  var url = u2.getResponseText().trim();
  var w = ui.prompt("To'lov serveri (ixtiyoriy)", "Cloudflare Worker manzili bo'lsa kiriting (https://vector-payments....workers.dev).\nBot shu orqali tezroq va ishonchli ishlaydi. Bo'lmasa bo'sh qoldirib OK ni bosing.", ui.ButtonSet.OK_CANCEL);
  if (w.getSelectedButton() !== ui.Button.OK) return;
  var res = connectTelegramValue(r.getResponseText().trim(), url, w.getResponseText().trim());
  ui.alert(res.ok ? "Tayyor! Bot ulandi: @" + res.bot + (res.via === 'worker' ? ' (Worker orqali)' : '') + "\n\nEndi saytda ro'yxatdan o'tish Telegram orqali tasdiqlanadi." : 'Xatolik: ' + res.error);
}

function connectTelegramValue(token, execUrl, workerUrl) {
  if (!/^\d+:[\w-]{30,}$/.test(token)) return { ok: false, error: "Token noto'g'ri ko'rinishda." };
  workerUrl = String(workerUrl || '').trim().replace(/\/+$/, '');
  if (workerUrl && !/^https:\/\/[\w.-]+\.workers\.dev$|^https:\/\/[\w.-]+\.[a-z]{2,}$/.test(workerUrl)) return { ok: false, error: "Worker manzili noto'g'ri. Masalan: https://vector-payments.nom.workers.dev" };
  if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(execUrl)) return { ok: false, error: "Veb-ilova manzili noto'g'ri. Avval Deploy → New deployment qiling." };
  var p = tgProps(), old = p.getProperty('TG_TOKEN');
  p.setProperty('TG_TOKEN', token);
  var me = tgApi('getMe', {});
  if (!me || !me.ok) { if (old) p.setProperty('TG_TOKEN', old); else p.deleteProperty('TG_TOKEN'); return { ok: false, error: 'Token ishlamadi. BotFather bergan tokenni tekshiring.' }; }
  var hook = newToken().slice(0, 32);
  p.setProperty('TG_HOOK', hook);
  p.setProperty('TG_BOT', me.result.username);
  var wh = tgApi('setWebhook', { url: (workerUrl ? workerUrl + '/tg' : execUrl) + '?tg=' + hook, allowed_updates: ['message', 'callback_query'], drop_pending_updates: true });
  if (!wh || !wh.ok) return { ok: false, error: 'Webhook o\'rnatilmadi: ' + (wh && wh.description) };
  tgApi('setMyCommands', { commands: [{ command: 'start', description: 'Boshlash' }, { command: 'parol', description: 'Parolni tiklash' }] });
  cacheClear();
  return { ok: true, bot: me.result.username, via: workerUrl ? 'worker' : 'direct' };
}

// ======================= TAKLIF (PROMOKOD) =======================
function refBonuses() {
  return String(settings().ref_bonuses || '').split(',').map(function (x) { var m = /(\d+)\s*:\s*(\d+)/.exec(x); return m ? { need: num(m[1]), coins: num(m[2]) } : null; })
    .filter(Boolean).sort(function (a, b) { return a.need - b.need; });
}
function refOwnerId(code, selfId) {
  code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length < 4) return '';
  var o = rows('Users').filter(function (x) { return x.refCode === code; })[0];
  return o && o.id !== selfId ? o.id : '';
}
/** O'quvchining shaxsiy kodi (bir marta yaratiladi). Lock ichida. */
function ensureRefCode(u) {
  if (u.refCode) return u.refCode;
  var abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', used = {};
  rows('Users').forEach(function (x) { if (x.refCode) used[x.refCode] = 1; });
  var code = '';
  do { code = ''; for (var i = 0; i < 7; i++) code += abc.charAt(Math.floor(Math.random() * abc.length)); } while (used[code]);
  u.refCode = code; save('Users', u);
  return code;
}
/** Birinchi to'lovda taklif qilgan o'quvchiga coin va bosqich bonuslari. Lock ichida. */
function refReward(u) {
  if (!u.refBy || u.refPaid === '1') return;
  u.refPaid = '1'; save('Users', u);
  var r = findUser(u.refBy); if (!r) return;
  var st = settings(), give = num(st.ref_coins, 0);
  if (give > 0) addCoins(r.id, give, 'ref', u.name.split(' ')[0] + ' Premium oldi', 'system');
  var cnt = rows('Users').filter(function (x) { return x.refBy === r.id && x.refPaid === '1'; }).length, bonus = 0;
  refBonuses().forEach(function (b) { if (b.need === cnt) bonus = b.coins; });
  if (bonus) addCoins(r.id, bonus, 'ref', cnt + " ta do'st uchun bonus", 'system');
  var rr = findUser(r.id);
  tgQueue(rr, "🎉 Do'stingiz <b>" + tgEsc(u.name.split(' ')[0]) + "</b> Premium oldi!" + (give ? "\n\n+" + give + " coin" : '') + (bonus ? "\n🏆 Bonus: +" + bonus + " coin (" + cnt + " ta do'st)" : ''), siteBtn("Do'stlarni taklif qilish", 'kabinet.html#profil/taklif-dost'));
}
function apiRef(req, u) {
  var code = withLock(function () { return ensureRefCode(findUser(u.id)); });
  var me = findUser(u.id), st = settings();
  var friends = rows('Users').filter(function (x) { return x.refBy === u.id; }).reverse();
  var paid = friends.filter(function (x) { return x.refPaid === '1'; }).length;
  var earned = rows('Coins').filter(function (c) { return c.userId === u.id && c.type === 'ref'; }).reduce(function (n, c) { return n + num(c.amount); }, 0);
  return { ok: true, code: code, discount: num(st.ref_discount, 0), perFriend: num(st.ref_coins, 0), earned: earned, paid: paid, refBy: !!me.refBy,
    canApply: !me.refBy && !rows('Payments').some(function (p) { return p.userId === u.id && p.status === 'paid'; }),
    bonuses: refBonuses().map(function (b) { return { need: b.need, coins: b.coins, done: paid >= b.need }; }),
    friends: friends.slice(0, 100).map(function (x) { var p = String(x.name || '').split(/\s+/); return { name: p[0] + (p[1] ? ' ' + p[1].charAt(0) + '.' : ''), avatar: x.avatar, at: x.createdAt, paid: x.refPaid === '1' }; }) };
}
function apiRefApply(req, u) {
  if (limited('refapply:' + u.id, 10, 3600)) fail("Juda ko'p urinish. Birozdan so'ng qayta urinib ko'ring.");
  return withLock(function () {
    var me = findUser(u.id);
    if (me.refBy) fail("Siz allaqachon taklif kodidan foydalangansiz.");
    if (rows('Payments').some(function (p) { return p.userId === me.id && p.status === 'paid'; })) fail("Taklif kodi faqat birinchi obunagacha ishlaydi.");
    var owner = refOwnerId(req.code, me.id);
    if (!owner) fail("Bunday taklif kodi topilmadi.");
    if (findUser(owner).refBy === me.id) fail("Bu kodni ishlatib bo'lmaydi.");
    me.refBy = owner; save('Users', me);
    return { ok: true, discount: num(settings().ref_discount, 0), user: publicUser(me) };
  });
}

// ======================= SARDORLAR (JAMOA) =======================
function schoolKey(s) { return String(s || '').toLowerCase().replace(/[^0-9a-z\u0400-\u04ff]/g, '').replace(/maktab|школа|school/g, ''); }
function apiTeam(req, u) {
  var me = findUser(u.id), lim = num(settings().team_limit, 10);
  var mine = rows('Applications').filter(function (a) { return a.userId === u.id; }).pop();
  var school = String(req.school || (mine && mine.school) || me.school || '');
  var taken = rows('Applications').filter(function (a) { return a.status !== 'rad' && schoolKey(a.school) && schoolKey(a.school) === schoolKey(school); }).length;
  return { ok: true, limit: lim, school: school, free: Math.max(0, lim - taken),
    mine: mine ? { status: mine.status, at: mine.at, school: mine.school, note: mine.note } : null };
}
function apiTeamApply(req, u) {
  if (limited('team:' + u.id, 5, 3600)) fail("Juda ko'p urinish. Birozdan so'ng qayta urinib ko'ring.");
  var d = { name: clip(req.name, 80), phone: normPhone(req.phone), region: clip(req.region, 80), school: clip(req.school, 60), grade: clip(req.grade, 20),
    telegram: clip(req.telegram, 40).replace(/^@?/, '@'), why: clip(req.why, 1500), experience: clip(req.experience, 1500) };
  if (d.name.length < 3) fail('Ism-familiyangizni kiriting.');
  if (!/^\d{9}$/.test(d.phone)) fail("Telefon raqamni to'liq kiriting.");
  if (!d.region || !d.school || !d.grade) fail("Viloyat, maktab va sinfni kiriting.");
  if (d.why.length < 10) fail("Nega sardor bo'lmoqchi ekaningizni yozing.");
  var photo = req.photo ? saveImage(req.photo, 'sardor-' + u.id) : '';
  return withLock(function () {
    var all = rows('Applications');
    if (all.some(function (a) { return a.userId === u.id && a.status !== 'rad'; })) fail("Arizangiz allaqachon yuborilgan. Javobni kuting.");
    var lim = num(settings().team_limit, 10);
    if (all.filter(function (a) { return a.status !== 'rad' && schoolKey(a.school) === schoolKey(d.school); }).length >= lim) fail("Bu maktabdan joylar to'lgan.");
    insert('Applications', { id: newId('A'), userId: u.id, name: d.name, phone: d.phone, region: d.region, school: d.school, grade: d.grade, telegram: d.telegram,
      why: d.why, experience: d.experience, photo: photo, status: 'yangi', at: iso(), note: '' });
    return { ok: true };
  });
}

// ======================= DONAT =======================
function apiDonate(req, u) {
  if (limited('donate:' + u.id, 10, 3600)) fail("Juda ko'p urinish. Birozdan so'ng qayta urinib ko'ring.");
  var amount = Math.round(num(req.amount));
  if (amount < 1000 || amount > 100000000) fail("Miqdorni kiriting (kamida 1 000 so'm).");
  // TezCheck ulangan bo'lsa — onlayn to'lov (Click, Payme, Uzum, karta); aks holda eski usul: chek rasmi
  if (tcOn() && !req.image) {
    var d = withLock(function () {
      var me = findUser(u.id);
      return insert('Donations', { id: newId('DN'), userId: u.id, name: clip(req.name, 80) || me.name, phone: me.phone, amount: String(amount), receipt: '', status: 'kutilmoqda', at: iso(), provider: 'tezcheck', extId: '', payUrl: '', note: clip(req.note, 300), paidAt: '' });
    });
    var st = settings(), bill;
    try { bill = tcCreateBill(d.id, amount, { name: 'Donat', months: 0, title: "Vector — qo'llab-quvvatlash (donat)" }, findUser(u.id), st, (req.from === 'app' ? 'app.html#donat/' : 'kabinet.html#profil/donat/')); }
    catch (err) { withLock(function () { var q = byId('Donations', d.id); if (q) { q.status = 'bekor'; save('Donations', q); } }); throw err; }
    return withLock(function () { var q = byId('Donations', d.id); q.extId = bill.id; q.payUrl = bill.url; save('Donations', q); return { ok: true, id: q.id, url: bill.url }; });
  }
  if (!req.image) fail("To'lov chekining rasmini yuklang.");
  var url = saveImage(req.image, 'donat-' + u.id);
  return withLock(function () {
    var me = findUser(u.id);
    insert('Donations', { id: newId('D'), userId: u.id, name: clip(req.name, 80) || me.name, phone: me.phone, amount: String(amount), receipt: url, status: 'yangi', at: iso(), provider: 'chek', note: clip(req.note, 300) });
    return { ok: true };
  });
}

/** Donat chekini TezCheck'dan tekshiradi; to'langan bo'lsa — tasdiqlanadi (bir marta) */
function donVerify(id) {
  var d = byId('Donations', id);
  if (!d || d.provider !== 'tezcheck' || d.status !== 'kutilmoqda' || !d.extId) return d;
  var r = tcCall('/bills/' + encodeURIComponent(d.extId), {});
  var b = r.bill || {}, pm = r.payment || {};
  var paid = r.paid === true || b.paid === true || pm.state === 'succeeded';
  var env = String(r.environment || b.environment || pm.environment || (r.livemode === false || b.livemode === false ? 'test' : 'live'));
  var testOk = env !== 'test' || PropertiesService.getScriptProperties().getProperty('TEZCHECK_TEST') === 'ha';
  return withLock(function () {
    var q = byId('Donations', id);
    if (!q || q.status !== 'kutilmoqda') return q;
    if (paid && testOk) {
      if (pm.amount_minor) q.amount = String(Math.round(num(pm.amount_minor) / 100));
      q.status = 'tasdiq'; q.paidAt = iso(); save('Donations', q);
      tgQueue(findUser(q.userId), "💙 Rahmat! " + Number(q.amount).toLocaleString('ru-RU') + " so'm qo'llab-quvvatlovingiz qabul qilindi. Bu bizga ko'proq dars tayyorlashga yordam beradi!");
      var chat = adminTg(); if (chat) TGQ.push([chat, "💙 <b>Yangi donat:</b> " + Number(q.amount).toLocaleString('ru-RU') + " so'm\n👤 " + tgEsc(q.name) + (q.note ? "\n💬 " + tgEsc(q.note) : ''), null]);
    } else if (TC_DEAD.indexOf(String(b.state)) >= 0) { q.status = 'bekor'; save('Donations', q); }
    return q;
  });
}
function apiDonateCheck(req, u) {
  var d = byId('Donations', req.id);
  if (!d || d.userId !== u.id) fail('Donat topilmadi.');
  if (d.status === 'kutilmoqda' && !limited('dchk:' + u.id, 40, 600)) { try { d = donVerify(d.id) || d; } catch (e) { console.error(e); } }
  tgFlush();
  return { ok: true, status: d.status, amount: num(d.amount) };
}

// --- admin: arizalar, donatlar, takliflar ---
function aApps(req) {
  return { ok: true, apps: rows('Applications').slice().reverse().filter(function (a) { return !req.status || a.status === req.status; }).slice(0, 500)
    .map(function (a) { return { id: a.id, userId: a.userId, name: a.name, phone: a.phone, region: a.region, school: a.school, grade: a.grade, telegram: a.telegram, why: a.why, experience: a.experience, photo: a.photo, status: a.status, at: a.at, note: a.note }; }) };
}
function aAppStatus(req) {
  if (['qabul', 'rad', 'yangi'].indexOf(req.status) < 0) fail("Noma'lum holat.");
  return withLock(function () {
    var a = byId('Applications', req.id); if (!a) fail('Ariza topilmadi.');
    a.status = req.status; a.note = clip(req.note, 300); save('Applications', a);
    var u = findUser(a.userId);
    if (req.status === 'qabul') tgQueue(u, "🎉 <b>Tabriklaymiz!</b> Siz Vector sardori sifatida qabul qilindingiz. Tez orada siz bilan bog'lanamiz.");
    if (req.status === 'rad') tgQueue(u, "Sardorlik arizangiz bo'yicha javob: hozircha qabul qilinmadi." + (a.note ? "\n\n" + tgEsc(a.note) : ''));
    return { ok: true };
  });
}
function aDonations() {
  var list = rows('Donations').slice().reverse();
  return { ok: true, total: list.filter(function (d) { return d.status === 'tasdiq'; }).reduce(function (n, d) { return n + num(d.amount); }, 0),
    donations: list.slice(0, 500).map(function (d) { return { id: d.id, name: d.name, phone: d.phone, amount: num(d.amount), receipt: d.receipt, status: d.status, at: d.at, provider: d.provider || 'chek', note: d.note || '' }; }) };
}
function aDonationAction(req) {
  if (['tasdiq', 'bekor'].indexOf(req.status) < 0) fail("Noma'lum holat.");
  return withLock(function () {
    var d = byId('Donations', req.id); if (!d) fail('Donat topilmadi.');
    var was = d.status; d.status = req.status; save('Donations', d);
    if (req.status === 'tasdiq' && was !== 'tasdiq') tgQueue(findUser(d.userId), "💙 Rahmat! " + Number(d.amount).toLocaleString('ru-RU') + " so'm qo'llab-quvvatlovingiz qabul qilindi. Bu bizga ko'proq dars tayyorlashga yordam beradi!");
    return { ok: true };
  });
}
function aRefs() {
  var users = rows('Users'), by = {};
  users.forEach(function (u) { if (u.refBy) { var b = by[u.refBy] = by[u.refBy] || { all: 0, paid: 0 }; b.all++; if (u.refPaid === '1') b.paid++; } });
  return { ok: true, top: Object.keys(by).map(function (id) { var u = findUser(id) || {}; return { id: id, name: u.name, phone: u.phone, code: u.refCode, all: by[id].all, paid: by[id].paid }; })
    .sort(function (a, b) { return b.paid - a.paid || b.all - a.all; }).slice(0, 200) };
}

// ======================= TAKLIF VA SHIKOYATLAR =======================
// O'quvchi kimga yozayotganini tanlaydi — admin panelda bo'limlar bo'yicha ajratib ko'rinadi.
var IDEA_TO = { director: 'Direktor (rahbariyat)', dev: 'Dasturchi (texnik muammo)', marketing: 'Marketing (hamkorlik, reklama)' };
function ideaView(i) { return { id: i.id, to: i.to, toLabel: IDEA_TO[i.to] || i.to, text: i.text, status: i.status || 'new', reply: i.reply || '', createdAt: i.createdAt, doneAt: i.doneAt || '' }; }
function apiIdeaSend(req, u) {
  var to = String(req.to || ''), text = clip(req.text, 2000).trim();
  if (!IDEA_TO[to]) fail("Kimga yuborishni tanlang.");
  if (text.length < 5) fail("Taklifingizni yozing.");
  if (limited('idea:' + u.id, 10, 86400)) fail("Bugun juda ko'p xabar yubordingiz. Ertaga davom eting.");
  var i = withLock(function () {
    var me = findUser(u.id);
    return insert('Ideas', { id: newId('I'), userId: me.id, name: me.name, phone: me.phone, to: to, text: text, status: 'new', reply: '', createdAt: iso(), doneAt: '' });
  });
  var chat = adminTg();
  if (chat && tgToken()) try { tgSend(chat, '💡 <b>Yangi taklif → ' + tgEsc(IDEA_TO[to]) + '</b>\n👤 ' + tgEsc(i.name) + ' · +998' + tgEsc(i.phone) + '\n\n' + tgEsc(text), { inline_keyboard: [[{ text: 'Admin panelda ochish', url: siteUrl() + 'admin.html#takliflar' }]] }); } catch (e) { console.error(e); }
  return { ok: true, idea: ideaView(i) };
}
function apiIdeas(req, u) { return { ok: true, items: rows('Ideas').filter(function (i) { return i.userId === u.id; }).reverse().slice(0, 50).map(ideaView) }; }
function aIdeas() {
  var list = rows('Ideas').slice().reverse(), cnt = {};
  Object.keys(IDEA_TO).forEach(function (k) { cnt[k] = { all: 0, new: 0 }; });
  list.forEach(function (i) { var c = cnt[i.to]; if (c) { c.all++; if ((i.status || 'new') === 'new') c.new++; } });
  return { ok: true, to: IDEA_TO, counts: cnt, items: list.slice(0, 500).map(function (i) { var v = ideaView(i); v.name = i.name; v.phone = i.phone; v.userId = i.userId; return v; }) };
}
function aIdeaSet(req) {
  var r = withLock(function () {
    var i = byId('Ideas', req.id); if (!i) fail('Topilmadi.');
    if (req.to && IDEA_TO[req.to]) i.to = req.to;                       // boshqa bo'limga o'tkazish
    if (['new', 'seen', 'done'].indexOf(req.status) >= 0) { i.status = req.status; i.doneAt = req.status === 'done' ? iso() : ''; }
    var fresh = false;
    if (req.reply !== undefined) { var t = clip(req.reply, 1500).trim(); fresh = !!t && t !== i.reply; i.reply = t; if (t) { i.status = 'done'; i.doneAt = iso(); } }
    save('Ideas', i);
    return { i: i, fresh: fresh };
  });
  if (r.fresh) tgQueue(findUser(r.i.userId), '💬 <b>Taklifingizga javob</b>\n\n' + tgEsc(r.i.reply), siteBtn('Ko\'rish', 'kabinet.html#profil/taklif'));
  return { ok: true, idea: ideaView(r.i) };
}
function siteUrl() { var u = String(settings().site_url || 'https://vectortalim.uz/'); return /\/$/.test(u) ? u : u + '/'; }

// ======================= PROMOKODLAR =======================
// Premium to'lovida chegirma. kind: 'percent' (%) yoki 'sum' (so'm). maxUses: 0 — cheksiz. expires: '' — muddatsiz.
// Exceldan yuklanganlar — har biri 1 marta. Bitta o'quvchi bitta kodni faqat 1 marta ishlatadi.
function promoKey(c) { return String(c || '').trim().toUpperCase().replace(/\s+/g, ''); }
/** faqat harf va raqamlar: «@YANGI-YIL-2027» = «yangi yil 2027» = «YANGIYIL2027» */
function promoLoose(c) { return promoKey(c).replace(/[^0-9A-ZА-ЯЁЎҚҒҲ]/g, ''); }
/** Promokod: istalgan belgi (@, -, #, nuqta, emoji...), 2–60 belgi. Bo'sh joylar olib tashlanadi. */
function promoOk(code) { return code.length >= 2 && code.length <= 60 && !/[\u0000-\u001f]/.test(code); }
function promoExact(code) { var k = promoKey(code); return k ? rows('Promos').filter(function (p) { return promoKey(p.code) === k; })[0] || null : null; }
function promoFind(code) {
  var k = promoKey(code); if (!k) return null;
  var list = rows('Promos'), x = list.filter(function (p) { return promoKey(p.code) === k; })[0];
  if (x) return x;
  var l = promoLoose(code); if (l.length < 2) return null;
  var m = list.filter(function (p) { return promoLoose(p.code) === l; });
  return m.length === 1 ? m[0] : null;
}
function promoPrice(price, pr) {
  var v = num(pr.value), p = pr.kind === 'sum' ? price - v : price * (100 - Math.min(100, v)) / 100;
  return Math.max(0, Math.round(p / 100) * 100);
}
function promoLeft(pr) { return num(pr.maxUses) > 0 ? Math.max(0, num(pr.maxUses) - num(pr.used)) : -1; }
/** Kod ishlatsa bo'ladimi — bo'lmasa sababini aytib xato beradi */
function promoUsable(code, userId) {
  var pr = promoFind(code);
  if (!pr || pr.status === 'off') fail("Bunday promokod topilmadi.");
  if (pr.expires && Date.parse(pr.expires) < Date.now()) fail("Promokod muddati tugagan.");
  var pays = rows('Payments'), k = promoKey(pr.code);
  if (pays.some(function (p) { return p.userId === userId && p.status === 'paid' && promoKey(p.promo) === k; })) fail("Siz bu promokoddan allaqachon foydalangansiz.");
  if (num(pr.maxUses) > 0) {
    // boshqalar hozir to'layotgan (2 soat ichida ochilgan) to'lovlar ham joyni band qiladi
    var busy = pays.filter(function (p) { return p.status === 'pending' && p.userId !== userId && promoKey(p.promo) === k && Date.now() - (Date.parse(p.createdAt) || 0) < 2 * 36e5; }).length;
    if (num(pr.used) + busy >= num(pr.maxUses)) fail(num(pr.used) >= num(pr.maxUses) ? "Bu promokod ishlatib bo'lingan." : "Bu promokod hozir band. Birozdan so'ng urinib ko'ring.");
  }
  return pr;
}
function apiPromoCheck(req, u) {
  if (limited('promo:' + u.id, 20, 3600)) fail("Juda ko'p urinish. Birozdan so'ng qayta urinib ko'ring.");
  var pr = promoUsable(req.code, u.id), out = { ok: true, code: pr.code, kind: pr.kind || 'percent', value: num(pr.value), expires: pr.expires || '', prices: {} };
  plansList().forEach(function (p) { out.prices[p.id] = promoPrice(p.price, pr); });
  return out;
}
function promoView(p) {
  return { code: p.code, kind: p.kind || 'percent', value: num(p.value), maxUses: num(p.maxUses), used: num(p.used), left: promoLeft(p), expires: p.expires || '',
    expired: !!p.expires && Date.parse(p.expires) < Date.now(), source: p.source || 'manual', note: p.note || '', status: p.status || 'on', createdAt: p.createdAt };
}
function aPromos() {
  var list = rows('Promos').slice().reverse();
  var st = { all: list.length, active: 0, used: 0, expired: 0 };
  list.forEach(function (p) { var v = promoView(p); if (v.expired) st.expired++; else if (v.left === 0) st.used++; else if (v.status !== 'off') st.active++; });
  return { ok: true, stats: st, items: list.slice(0, 1000).map(promoView), refs: aRefs().top };
}
function promoClean(o, need) {
  var kind = o.kind === 'sum' ? 'sum' : 'percent', value = Math.round(num(o.value));
  if (kind === 'percent' && (value < 1 || value > 100)) fail("Chegirma 1% dan 100% gacha bo'lsin.");
  if (kind === 'sum' && value < 1000) fail("Chegirma summasi kamida 1 000 so'm bo'lsin.");
  var exp = '';
  if (o.expires) { var t = Date.parse(o.expires); if (!t) fail("Muddat noto'g'ri."); if (need && t < Date.now()) fail("Muddat o'tib ketgan sana bo'lmasin."); exp = new Date(t).toISOString(); }
  return { kind: kind, value: String(value), expires: exp };
}
function aPromoSave(req) {
  var code = String(req.code || '').trim().replace(/\s+/g, '');
  if (!promoOk(code)) fail("Promokod 2 dan 60 tagacha belgi bo'lsin.");
  var c = promoClean(req, !req.edit), max = Math.max(0, Math.round(num(req.maxUses)));
  if (!req.unlimited && max < 1) fail("Nechta odam ishlata olishini kiriting.");
  return withLock(function () {
    var old = promoExact(code);
    if (old && !req.edit) fail("Bu promokod allaqachon bor.");
    if (old) {
      old.kind = c.kind; old.value = c.value; old.expires = c.expires; old.maxUses = req.unlimited ? '0' : String(max); old.note = clip(req.note, 200);
      if (req.status === 'on' || req.status === 'off') old.status = req.status;
      save('Promos', old); return { ok: true, promo: promoView(old) };
    }
    return { ok: true, promo: promoView(insert('Promos', { code: code, kind: c.kind, value: c.value, maxUses: req.unlimited ? '0' : String(max), used: '0', expires: c.expires,
      source: 'manual', note: clip(req.note, 200), status: 'on', createdAt: iso() })) };
  });
}
/** Exceldan: [{code, expires?}] — har biri 1 marta ishlatiladi. Bazada bori o'tkaziladi. */
function aPromoImport(req) {
  var list = Array.isArray(req.codes) ? req.codes : [];
  if (!list.length) fail("Faylda promokod topilmadi.");
  if (list.length > 5000) fail("Bir martada ko'pi bilan 5000 ta kod.");
  var c = promoClean(req, true), note = clip(req.note, 200), t = iso();
  return withLock(function () {
    var have = {}; rows('Promos').forEach(function (p) { have[promoKey(p.code)] = 1; });
    var out = [], dup = 0, bad = 0, past = 0;
    list.forEach(function (x) {
      var code = String(x && x.code || '').trim().replace(/\s+/g, ''), k = promoKey(code);
      if (!promoOk(code)) { bad++; return; }
      if (have[k]) { dup++; return; }
      var exp = c.expires;
      if (x.expires) { var e = Date.parse(x.expires); if (e) exp = new Date(e).toISOString(); }
      if (exp && Date.parse(exp) < Date.now()) { past++; return; }
      have[k] = 1;
      out.push(rowValues('Promos', { code: code, kind: c.kind, value: c.value, maxUses: '1', used: '0', expires: exp, source: 'excel', note: note, status: 'on', createdAt: t }));
    });
    if (out.length) { var sh = sheet('Promos'); sh.getRange(sh.getLastRow() + 1, 1, out.length, SHEETS.Promos.length).setValues(out); delete MEMO.Promos; }
    return { ok: true, added: out.length, dup: dup, bad: bad, past: past };
  });
}
function aPromoDel(req) {
  return withLock(function () {
    var codes = [].concat(req.codes || req.code || []), n = 0;
    var list = rows('Promos'), want = {}; codes.forEach(function (c) { want[promoKey(c)] = 1; });
    for (var i = list.length - 1; i >= 0; i--) if (want[promoKey(list[i].code)]) { sheet('Promos').deleteRow(list[i]._row); n++; }
    delete MEMO.Promos;
    return { ok: true, deleted: n };
  });
}

// ======================= AVTO-SMS (o'z SIM kartangizdan) =======================
// Sayt/server → SmsQueue (navbat) → admin telefonidagi «Vector SMS» ilovasi har 30 soniyada navbatni oladi (smsPull)
// → SIM kartadan yuboradi → holatni qaytaradi (smsReport). Ulash: admin panel → Avto-SMS → 6 xonali kod (10 daqiqa).
// Sozlamalar Script Properties'da (SMS_CFG). Bitta faol telefon.
var SMS_KINDS = {
  welcome: "Ro'yxatdan o'tganda tabrik (login va parol bilan)",
  pay: "To'lov qabul qilinganda",
  expire: 'Obuna tugashidan 3 kun oldin va tugagan kuni',
  back: '7 kun darsga kirmagan o\'quvchiga',
  bday: "Tug'ilgan kun tabrigi",
  holiday: 'Bayram tabrigi',
  unpaid: "To'lovni boshlab, yakunlamaganlarga (1 marta)"
};
var SMS_PRI = { manual: 0, welcome: 0, pay: 0, unpaid: 1, expire: 1, back: 2, bday: 2, holiday: 3, campaign: 9 };   // kampaniya — eng oxirida, muhim xabarlarni to'smaydi
var SMS_AUTO = ['expire', 'back', 'bday', 'holiday', 'unpaid'];
// Rasmiy bayramlar (har yili bir xil sana). Hayitlar sanasi har yili o'zgaradi — admin paneldan qo'shiladi.
var SMS_HOLIDAYS = {
  '01-01': ['Yangi yil', "Yangi yilda barcha orzularingiz ushalsin!"],
  '03-08': ['8-mart — Xalqaro xotin-qizlar kuni', "Sizga baxt, sog'lik va quvonch tilaymiz!"],
  '03-21': ["Navro'z bayrami", "Bahor sizga yangi kuch va zafarlar olib kelsin!"],
  '05-09': ['Xotira va qadrlash kuni', "Yurtimizga tinchlik, xonadoningizga fayz tilaymiz."],
  '09-01': ['Mustaqillik kuni', "Ona Vatanimiz bundan-da obod bo'lsin!"],
  '10-01': ("O'qituvchi va murabbiylar kuni|Ustozlaringizga hurmat, sizga yangi bilimlar tilaymiz!").split('|'),
  '12-08': ['Konstitutsiya kuni', "Sizga omad va yangi yutuqlar tilaymiz!"]
};
var SMS_DEF = { agreed: false, off: false, limit: 50, from: '01:00', to: '24:00', gap: 25, hour: 10, tgSkip: false,
  kinds: { welcome: true, pay: true, expire: true, back: true, bday: true, holiday: true, unpaid: true }, holidays: [] };

function smsCfg() {
  if (MEMO._smsCfg) return MEMO._smsCfg;
  var o = {};
  try { o = JSON.parse(PropertiesService.getScriptProperties().getProperty('SMS_CFG') || '{}') || {}; } catch (e) {}
  var hm = function (v, d) { return /^([01]\d|2[0-4]):[0-5]\d$/.test(String(v || '')) ? String(v) : d; };
  var k = {}; Object.keys(SMS_DEF.kinds).forEach(function (x) { k[x] = o.kinds && o.kinds[x] !== undefined ? !!o.kinds[x] : SMS_DEF.kinds[x]; });
  var c = {
    agreed: !!o.agreed, off: !!o.off, tgSkip: !!o.tgSkip, kinds: k,
    limit: Math.min(150, Math.max(10, Math.round(num(o.limit, SMS_DEF.limit)))),
    from: hm(o.from, SMS_DEF.from), to: hm(o.to, SMS_DEF.to),
    gap: Math.min(300, Math.max(5, Math.round(num(o.gap, SMS_DEF.gap)))),
    hour: Math.min(23, Math.max(0, Math.round(num(o.hour, SMS_DEF.hour)))),
    holidays: (Array.isArray(o.holidays) ? o.holidays : []).filter(function (h) { return h && /^\d{4}-\d{2}-\d{2}$/.test(h.d) && h.n; }).slice(0, 30)
  };
  MEMO._smsCfg = c;
  return c;
}
function smsCfgSave(c) { PropertiesService.getScriptProperties().setProperty('SMS_CFG', JSON.stringify(c)); delete MEMO._smsCfg; }

function smsDevice() { return rows('SmsDevices').filter(function (d) { return d.status === 'active'; })[0] || null; }
function smsOnline(d) { return !!d && Date.now() - num(d.lastPing) < 3 * 60000; }
function smsDay(t) { return Utilities.formatDate(t ? new Date(t) : now(), TZ, 'yyyy-MM-dd'); }
function smsToday() { var d = smsDay(); return rows('SmsQueue').filter(function (q) { return q.status !== 'cancelled' && smsDay(num(q.createdAt)) === d; }); }
function smsFirst(name) { var f = String(name || '').trim().split(/\s+/)[0] || ''; return f.charAt(0).toUpperCase() + f.slice(1); }
function smsSite() { return String(settings().site_url || 'https://vectortalim.uz/').replace(/^https?:\/\//, '').replace(/\/*$/, ''); }
/** parolni yashirish (yuborilgandan keyin jadvalda ham, admin ro'yxatida ham) */
function smsMask(text) { return String(text || '').replace(/(Parol: )\S+/, '$1******'); }
function smsDevPub(d) { return d ? { model: d.model, sim: d.sim, appVer: d.appVer, lastPing: num(d.lastPing), online: smsOnline(d), createdAt: num(d.createdAt) } : null; }
function smsPub(q) {
  return { id: q.id, userId: q.userId, name: q.name, phone: q.phone, kind: q.kind, text: smsMask(q.text), source: q.source, status: q.status, error: q.error,
    attempts: num(q.attempts), createdAt: num(q.createdAt), sentAt: num(q.sentAt), deliveredAt: num(q.deliveredAt) };
}

/** Xabar matnlari. Boshida loyiha nomi, oxirida sayt manzili. Lotin harflari (SMS arzonroq — 160 belgi). */
function smsText(kind, u, x) {
  x = x || {};
  var n = smsFirst(u && u.name), site = smsSite(), s;
  if (kind === 'welcome') s = 'Salom, ' + n + "! Vector'da ro'yxatdan o'tganingiz bilan tabriklaymiz!\n\nLogin: +998" + u.phone + (x.pw ? '\nParol: ' + x.pw : '') + '\n\nKirish: ' + site + '/kirish.html';
  else if (kind === 'pay') s = n + ", to'lovingiz qabul qilindi: " + money(x.amount) + ".\n" + x.plan + ' obunasi ' + uzDate(u.subEnd) + " gacha faol. Darslar sizni kutmoqda!\n\n" + site;
  else if (kind === 'expire') s = x.days > 0 ? n + ', Premium obunangiz ' + x.days + ' kundan keyin (' + uzDate(u.subEnd) + ") tugaydi. Darslar to'xtab qolmasligi uchun uzaytiring.\n\n" + site + '/kabinet.html#premium'
    : n + ", Premium obunangiz bugun tugadi. Davom ettirish uchun obunani uzaytiring.\n\n" + site + '/kabinet.html#premium';
  else if (kind === 'back') s = n + ", sizni sog'indik! Bir haftadan beri darslarga kirmadingiz. Bugun 10 daqiqa ajrating — birga davom ettiramiz.\n\n" + site;
  else if (kind === 'bday') s = n + ", tug'ilgan kuningiz muborak! Sizga sog'lik, omad va yangi bilimlar tilaymiz." + (x.coins ? " Sovg'a: " + x.coins + ' coin hisobingizda.' : '') + '\n\n' + site;
  else if (kind === 'holiday') s = n + ', ' + x.name + ' bilan tabriklaymiz! ' + (x.wish || "Sizga sog'lik va omad tilaymiz!") + '\n\n' + site;
  else if (kind === 'unpaid') s = n + ", to'lovingiz yakunlanmadi. " + x.plan + " obunasini 1 daqiqada faollashtirish mumkin: Click, Payme, Uzum yoki karta.\n\n" + site + '/kabinet.html#premium';
  else s = String(x.text || '');
  return 'Vector\n\n' + s;
}
function money(v) { return String(Math.round(num(v))).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + " so'm"; }

/**
 * Navbatga qo'yadi. Lock ichida chaqiring. Avtomatik xabar yuborilmaydigan holatlarda null qaytaradi
 * (telefon ulanmagan, o'chirilgan, o'quvchi SMS'dan voz kechgan, kunlik chegara...). Qo'lda yuborishda — xato beradi.
 */
function smsEnqueue(u, kind, text, o) {
  o = o || {};
  var c = smsCfg(), manual = kind === 'manual';
  var no = function (msg) { if (manual) fail(msg); return null; };
  if (c.off) return no("Avto-SMS o'chirilgan. Avto-SMS → Sozlamalar'dan yoqing.");
  if (!smsDevice()) return no("Avval telefonni ulang: Avto-SMS → Ulash.");
  if (!manual && !c.kinds[kind]) return null;
  if (u) {
    if (u.status === 'blocked' && !manual) return null;
    if (u.noSms === '1' && !manual) return null;
    if (c.tgSkip && u.tgId && SMS_AUTO.indexOf(kind) >= 0) return null;
  }
  var phone = normPhone(o.phone || (u && u.phone));
  if (!/^\d{9}$/.test(phone)) return no("Telefon raqam noto'g'ri (9 ta raqam bo'lsin).");
  var used = smsToday().length;
  if (used >= c.limit && SMS_AUTO.indexOf(kind) >= 0) return null;          // tabrik va eslatmalar — chegaraga qadar
  if (used >= c.limit + 20) return no('Bugungi chegara tugadi (' + c.limit + ' ta). Ertaga davom etadi.');   // muhim xabarlar uchun +20 zaxira
  if (o.ref && rows('SmsQueue').some(function (q) { return q.ref === o.ref && q.status !== 'cancelled'; })) return null;   // bir xil xabar ikki marta ketmasin
  if (u && SMS_AUTO.indexOf(kind) >= 0) {
    var dayAgo = Date.now() - 20 * 36e5;   // bir o'quvchiga kuniga ko'pi bilan 1 ta avtomatik xabar
    if (rows('SmsQueue').some(function (q) { return q.userId === u.id && SMS_AUTO.indexOf(q.kind) >= 0 && q.status !== 'cancelled' && num(q.createdAt) > dayAgo; })) return null;
  }
  return insert('SmsQueue', { id: newId('S'), userId: u ? u.id : '', phone: phone, name: clip(u ? u.name : o.name || '', 80), kind: kind, ref: o.ref || '',
    text: clip(text, 900), source: manual ? 'manual' : 'auto', status: 'queued', attempts: '0', error: '', createdAt: String(Date.now()),
    pickedAt: '', sentAt: '', deliveredAt: '', updatedAt: String(Date.now()) });
}
/** xatolik saytni to'xtatmasin — SMS ikkinchi darajali */
function smsSafe(fn) { try { return fn(); } catch (e) { console.error('SMS', e); return null; } }

/** 10 daqiqada javob kelmagan 'sending' — qaytadan navbatga (3 urinishdan keyin 'failed'). Lock ichida. */
function smsRequeue() {
  // telefon olib, 5 daqiqada «yuborildi» demasa — javob yo'lda yo'qolgan (sekin internet / server band). Qayta navbatga.
  var lim = Date.now() - 5 * 60000;
  rows('SmsQueue').forEach(function (q) {
    if (q.status !== 'sending' || num(q.pickedAt) > lim) return;
    if (num(q.attempts) >= 3) { q.status = 'failed'; q.error = q.error || 'Telefon javob bermadi'; q.text = smsMask(q.text); }
    else q.status = 'queued';
    q.updatedAt = String(Date.now()); save('SmsQueue', q);
  });
}

// --- telefondagi ilova uchun (qurilma tokeni bilan) ---
function smsDevAuth(req) {
  var t = String(req.dt || '');
  var d = t.length >= 32 && rows('SmsDevices').filter(function (x) { return x.token === t; })[0];
  if (!d || d.status !== 'active') fail('DEVICE');
  return d;
}
function smsPair(req) {
  var code = String(req.code || '').replace(/\D/g, '');
  if (limited('smspair', 30, 600)) fail("Urinishlar ko'p. 10 daqiqadan so'ng qayta urinib ko'ring.");
  var cache = CacheService.getScriptCache();
  if (code.length !== 6 || !cache.get('smspair_' + code)) fail("Kod noto'g'ri yoki eskirgan. Admin paneldan yangi kod oling.");
  cache.remove('smspair_' + code);
  var d = withLock(function () {
    rows('SmsDevices').forEach(function (x) { if (x.status === 'active') { x.status = 'off'; save('SmsDevices', x); } });
    return insert('SmsDevices', { id: newId('D'), token: newToken() + newToken(), model: clip(req.model, 60), sim: clip(req.sim, 60), appVer: clip(req.appVer, 20),
      lastPing: String(Date.now()), status: 'active', createdAt: String(Date.now()) });
  });
  var c = smsCfg();
  return { ok: true, dt: d.token, name: 'Vector', shop: "Vector ta'lim", cfg: { from: c.from, to: c.to, gap: c.gap, limit: c.limit } };
}
/** navbatdagi ko'pi bilan 5 ta xabar ('sending' bo'ladi). ping: true — faqat «tirikman». */
function smsPull(req) {
  return withLock(function () {
    var d = smsDevAuth(req), c = smsCfg();
    d.lastPing = String(Date.now());
    if (req.sim) d.sim = clip(req.sim, 60);
    if (req.appVer) d.appVer = clip(req.appVer, 20);
    save('SmsDevices', d);
    var out = { ok: true, cfg: { from: c.from, to: c.to, gap: c.gap, limit: c.limit, off: c.off, biz: true }, items: [] };
    if (c.off || req.ping) return out;
    smsRequeue();
    // bugun telefonga uzatilganlar (yaratilgan kuniga emas, jo'natilgan kuniga qarab — kampaniya bir necha kunga bo'linadi)
    var today = smsDay(), gone = rows('SmsQueue').filter(function (q) { return (q.status === 'sent' || q.status === 'delivered' || q.status === 'sending') && q.pickedAt && smsDay(num(q.pickedAt)) === today; }).length;
    var room = Math.min(5, c.limit + 20 - gone);
    if (room <= 0) { out.limit = true; return out; }
    rows('SmsQueue').filter(function (q) { return q.status === 'queued'; })
      .sort(function (a, b) { return (num(SMS_PRI[a.kind], 2) - num(SMS_PRI[b.kind], 2)) || (num(a.createdAt) - num(b.createdAt)); })
      .slice(0, room).forEach(function (q) {
        q.status = 'sending'; q.pickedAt = String(Date.now()); q.attempts = String(num(q.attempts) + 1); q.updatedAt = String(Date.now());
        save('SmsQueue', q);
        out.items.push({ id: q.id, phone: '998' + q.phone, text: q.text });   // ilova o'zi '+' qo'shadi
      });
    return out;
  });
}
function smsReport(req) {
  var st = String(req.status || '');
  if (['sent', 'delivered', 'failed'].indexOf(st) < 0) fail("Holat noto'g'ri");
  return withLock(function () {
    smsDevAuth(req);
    var q = byId('SmsQueue', String(req.id || ''));
    if (!q) return { ok: true, found: false };
    if (q.status === 'delivered' && st !== 'delivered') return { ok: true };
    if (q.status === 'cancelled') return { ok: true };
    q.status = st; q.updatedAt = String(Date.now());
    if (st === 'sent') { q.sentAt = String(Date.now()); q.error = ''; }
    if (st === 'delivered') { q.deliveredAt = String(Date.now()); if (!q.sentAt) q.sentAt = q.deliveredAt; }
    if (st === 'failed') q.error = clip(req.error, 200) || 'Xato';
    q.text = smsMask(q.text);
    save('SmsQueue', q);
    return { ok: true };
  });
}
function smsUnpairDev(req) {
  try { smsDevAuth(req); } catch (e) { return { ok: true }; }
  return aSmsUnpair();
}

// --- admin panel ---
function aSms() {
  var c = smsCfg(), d = smsDevice(), td = smsToday();
  var cnt = function (f) { return td.filter(function (q) { return f.indexOf(q.status) >= 0; }).length; };
  return { ok: true, cfg: c, kinds: SMS_KINDS, holidaysFixed: Object.keys(SMS_HOLIDAYS).map(function (k) { return { d: k, n: SMS_HOLIDAYS[k][0] }; }),
    device: smsDevPub(d), today: { all: td.length, sent: cnt(['sent', 'delivered']), failed: cnt(['failed']), queued: cnt(['queued', 'sending']), limit: c.limit },
    items: rows('SmsQueue').slice().sort(function (a, b) { return num(b.createdAt) - num(a.createdAt); }).slice(0, 100).map(smsPub) };
}
function aSmsCode() {
  if (!smsCfg().agreed) fail('Avval shartlarga rozilik bering.');
  var cache = CacheService.getScriptCache(), code = '';
  for (var i = 0; i < 5; i++) { code = String(100000 + Math.floor(Math.random() * 900000)); if (!cache.get('smspair_' + code)) break; }
  cache.put('smspair_' + code, '1', 600);
  smsSafe(smsEnsureTrigger);
  return { ok: true, code: code, until: Date.now() + 600000 };
}
function aSmsSet(req) {
  var c = smsCfg(), o = req.cfg || {};
  ['agreed', 'off', 'tgSkip'].forEach(function (k) { if (o[k] !== undefined) c[k] = !!o[k]; });
  ['limit', 'gap', 'hour'].forEach(function (k) { if (o[k] !== undefined) c[k] = num(o[k]); });
  ['from', 'to'].forEach(function (k) { if (o[k] !== undefined) c[k] = String(o[k]); });
  if (o.kinds) Object.keys(SMS_KINDS).forEach(function (k) { if (o.kinds[k] !== undefined) c.kinds[k] = !!o.kinds[k]; });
  if (Array.isArray(o.holidays)) c.holidays = o.holidays.map(function (h) { return { d: clip(h && h.d, 10), n: clip(h && h.n, 60), w: clip(h && h.w, 120) }; });
  smsCfgSave(c);
  return { ok: true, cfg: smsCfg() };
}
function aSmsSend(req) {
  var text = clip(req.text, 900).trim();
  if (text.length < 2) fail("Xabar matnini yozing.");
  return withLock(function () {
    var u = req.userId ? findUser(req.userId) : null;
    if (req.userId && !u) fail("O'quvchi topilmadi.");
    var q = smsEnqueue(u, 'manual', /^vector\b/i.test(text) ? text : 'Vector\n\n' + text, { phone: req.phone, name: req.name });
    return { ok: true, item: smsPub(q) };
  });
}
/** Ommaviy xabar (kampaniya): eski/to'xtab qolgan mijozlarga.
 * audience: 'list' — kiritilgan raqamlar ("901234567 Ism" har qatorda yoki vergul bilan), 'lapsed' — obunasi tugaganlar, 'nopay' — hech to'lamaganlar.
 * Matnda {ism} — ism bilan almashtiriladi. dry: true — faqat hisoblaydi. Navbatga eng past ustuvorlikda tushadi va kunlik chegara bo'yicha bir necha kunda ketadi.
 */
/** SMS uchun oddiy lotinchaga: ö→o', ş→sh, ç→ch, ğ→g', ’ʻ→', emoji olib tashlanadi.
 * Shunda SMS 160 belgigacha 1 ta bo'ladi (aks holda 70 tadan bo'linib, 2–3 baravar qimmat). Kirill harflariga tegmaydi. */
function smsPlain(t) {
  return String(t || '')
    .replace(/[‘’ʻʼ`´]/g, "'").replace(/[«»“”„]/g, '"').replace(/[—–−]/g, '-').replace(/…/g, '...').replace(/ /g, ' ')
    .replace(/Ö/g, "O'").replace(/ö/g, "o'").replace(/Ğ/g, "G'").replace(/ğ/g, "g'")
    .replace(/Ş(?=[a-zö-ÿ])/g, 'Sh').replace(/Ş/g, 'SH').replace(/ş/g, 'sh').replace(/Ç(?=[a-zö-ÿ])/g, 'Ch').replace(/Ç/g, 'CH').replace(/ç/g, 'ch')
    .replace(/\p{Extended_Pictographic}|[️‍⃣]|[\u{1F1E6}-\u{1F1FF}]/gu, '')
    .replace(/[ \t]+$/gm, '').replace(/^[ \t]+/gm, '').replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}
function aSmsCampaign(req) {
  var text = smsPlain(clip(req.text, 900));
  if (text.length < 10) fail("Xabar matnini yozing.");
  var aud = String(req.audience || 'list'), c = smsCfg();
  if (!req.dry && c.off) fail("Avto-SMS o'chirilgan. Avval yoqing.");
  if (!req.dry && !smsDevice()) fail("Avval telefonni ulang: Avto-SMS → Ulash.");
  var users = rows('Users'), byPhone = {}; users.forEach(function (u) { byPhone[normPhone(u.phone)] = u; });
  var now = Date.now(), list = [], bad = 0, dup = 0, skip = 0, seen = {};
  function add(phone, name, u) {
    phone = normPhone(phone);
    if (!/^\d{9}$/.test(phone)) { bad++; return; }
    if (seen[phone]) { dup++; return; }
    seen[phone] = 1; u = u || byPhone[phone];
    if (u && (u.noSms === '1' || u.status === 'blocked')) { skip++; return; }
    if (aud === 'list' && req.skipUsers && u) { skip++; return; }
    list.push({ phone: phone, name: (u && u.name) || clip(name, 80), userId: u ? u.id : '' });
  }
  if (aud === 'list') {
    String(req.phones || '').split(/[\n;,]+/).slice(0, 3000).forEach(function (line) {
      line = line.trim(); if (!line) return;
      var m = /^([+\d\s()-]{9,20})\s*(.*)$/.exec(line);
      if (!m) { bad++; return; }
      add(m[1].replace(/\D/g, ''), m[2].replace(/^[-–—:,\s]+/, ''));
    });
  } else if (aud === 'all' || aud === 'active' || aud === 'lapsed' || aud === 'nopay') {
    users.forEach(function (u) {
      var end = Date.parse(u.subEnd) || 0;
      if (aud === 'all' || (aud === 'active' ? end > now : aud === 'lapsed' ? (end && end < now) : !end)) add(u.phone, u.name, u);
    });
  } else fail("Noma'lum auditoriya.");
  // xabar matni (ism bilan). Aynan shu xabar 7 kun ichida ketgan raqamga qayta yuborilmaydi (ikki marta bosib yuborilsa ham)
  function bodyOf(x) { var b = text.replace(/\{ism\}/gi, smsFirst(x.name)).replace(/,\s*!/, '!').replace(/\s{2,}/g, ' ').trim(); return /^vector\b/i.test(b) ? b : 'Vector\n\n' + b; }
  var recent = {}; rows('SmsQueue').forEach(function (q) { if (q.kind === 'campaign' && q.status !== 'cancelled' && num(q.createdAt) > now - 7 * 864e5) recent[q.phone + '|' + q.text] = 1; });
  list.forEach(function (x) { x.body = bodyOf(x); });
  var before = list.length; list = list.filter(function (x) { return !recent[x.phone + '|' + x.body]; }); var recentN = before - list.length;
  var gsm = !/[^\n\r\x20-\x7E]/.test(text), L = text.length + 12, parts = L <= (gsm ? 160 : 70) ? 1 : Math.ceil(L / (gsm ? 153 : 67));
  var res = { ok: true, total: list.length, bad: bad, dup: dup, skip: skip, recent: recentN, parts: parts, gsm: gsm, days: Math.ceil(list.length / Math.max(1, c.limit)) };
  if (req.dry || !list.length) return res;
  if (list.length > 2000) fail("Bir martada ko'pi bilan 2000 ta raqam.");
  var cid = newId('K');
  withLock(function () {
    var t = String(Date.now()), sh = sheet('SmsQueue'), head = SHEETS.SmsQueue, out = [];
    list.forEach(function (x, i) {
      var o = { id: newId('S') + i, userId: x.userId, phone: x.phone, name: x.name, kind: 'campaign', ref: 'camp:' + cid, text: x.body,
        source: 'campaign', status: 'queued', attempts: '0', error: '', createdAt: t, pickedAt: '', sentAt: '', deliveredAt: '', updatedAt: t };
      out.push(rowValues('SmsQueue', o));
    });
    sh.getRange(sh.getLastRow() + 1, 1, out.length, head.length).setValues(out);   // bitta yozuv — 2000 qator ham tez
    delete MEMO.SmsQueue;
  });
  res.queued = list.length; res.id = cid;
  return res;
}
function aSmsCancel(req) {
  return withLock(function () {
    var q = byId('SmsQueue', req.id);
    if (!q) fail('Topilmadi.');
    if (q.status !== 'queued' && q.status !== 'failed') fail('Bu SMS allaqachon telefonga uzatilgan.');
    q.status = 'cancelled'; q.text = smsMask(q.text); q.updatedAt = String(Date.now()); save('SmsQueue', q);
    return { ok: true };
  });
}
function aSmsRetry(req) {
  return withLock(function () {
    var q = byId('SmsQueue', req.id);
    if (!q || q.status !== 'failed') fail('Faqat xato bo\'lgan SMS qayta yuboriladi.');
    q.status = 'queued'; q.attempts = '0'; q.error = ''; q.updatedAt = String(Date.now()); save('SmsQueue', q);
    return { ok: true };
  });
}
function aSmsUnpair() {
  return withLock(function () {
    rows('SmsDevices').forEach(function (d) { if (d.status === 'active') { d.status = 'off'; save('SmsDevices', d); } });
    rows('SmsQueue').forEach(function (q) { if (q.status === 'queued' || q.status === 'sending') { q.status = 'cancelled'; q.text = smsMask(q.text); q.updatedAt = String(Date.now()); save('SmsQueue', q); } });
    return { ok: true };
  });
}

// --- avtomatik xabarlar: har soatda (smsTick) ---
function smsEnsureTrigger() {
  var has = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'smsTick'; });
  if (!has) ScriptApp.newTrigger('smsTick').timeBased().everyHours(1).create();
}
function smsTick() {
  if (!smsDevice() || smsCfg().off) return;
  withLock(function () {
    smsRequeue();
    // kechagi tabriklar navbatda qolib ketgan bo'lsa — endi kech, bekor qilinadi; parolli xabar 1 kundan ortiq kutmaydi
    var td = smsDay();
    rows('SmsQueue').forEach(function (q) {
      if (q.status !== 'queued') return;
      var old = smsDay(num(q.createdAt)) !== td && (q.kind === 'bday' || q.kind === 'holiday' || q.kind === 'back');
      if (old || (q.kind === 'welcome' && Date.now() - num(q.createdAt) > 864e5)) { q.status = 'cancelled'; q.error = "Vaqti o'tdi"; q.text = smsMask(q.text); q.updatedAt = String(Date.now()); save('SmsQueue', q); }
    });
  });
  smsSafe(smsUnpaid);
  var c = smsCfg(), p = PropertiesService.getScriptProperties();
  if (num(Utilities.formatDate(now(), TZ, 'HH')) < c.hour || p.getProperty('SMS_DAY') === smsDay()) return;
  p.setProperty('SMS_DAY', smsDay());
  smsSafe(smsDaily);
}
/** Kuniga 1 marta (sozlamadagi soatdan keyin): obuna, qaytish, tug'ilgan kun, bayram */
function smsDaily() {
  var c = smsCfg(), t = Date.now(), td = smsDay(), mmdd = td.slice(5), year = td.slice(0, 4);
  var users = rows('Users').filter(function (u) { return u.status !== 'blocked' && /^\d{9}$/.test(String(u.phone)); });
  var hol = SMS_HOLIDAYS[mmdd] ? { name: SMS_HOLIDAYS[mmdd][0], wish: SMS_HOLIDAYS[mmdd][1] } : null;
  c.holidays.forEach(function (h) { if (h.d === td) hol = { name: h.n, wish: h.w }; });
  var bdayCoins = num(settings().birthday_coins, 0);
  // faolroq o'quvchilar birinchi (chegara bo'lsa ular qolib ketmasin)
  users.sort(function (a, b) { return (Date.parse(b.lastSeen || b.lastLogin) || 0) - (Date.parse(a.lastSeen || a.lastLogin) || 0); });
  withLock(function () {
    users.forEach(function (u) {
      var end = Date.parse(u.subEnd) || 0;
      if (end) {
        var days = Math.round((Date.parse(smsDay(end)) - Date.parse(td)) / 864e5);
        if (days === 3 || days === 0) smsEnqueue(u, 'expire', smsText('expire', u, { days: days }), { ref: 'expire:' + smsDay(end) + ':' + days });
      }
      if (u.birthday && u.birthday.slice(5) === mmdd) smsEnqueue(u, 'bday', smsText('bday', u, { coins: bdayCoins }), { ref: 'bday:' + year + ':' + u.id });
      var seen = Date.parse(u.lastSeen || u.lastLogin || u.createdAt) || 0;
      if (seen && t - seen >= 7 * 864e5 && t - (Date.parse(u.createdAt) || 0) >= 7 * 864e5) {
        var recent = rows('SmsQueue').some(function (q) { return q.userId === u.id && q.kind === 'back' && t - num(q.createdAt) < 30 * 864e5; });
        if (!recent) smsEnqueue(u, 'back', smsText('back', u), { ref: 'back:' + td + ':' + u.id });
      }
      if (hol) smsEnqueue(u, 'holiday', smsText('holiday', u, hol), { ref: 'hol:' + td + ':' + u.id });
    });
  });
}
/** To'lovni boshlab (TezCheck), 2 soatdan beri yakunlamaganlar — 1 marta eslatma */
function smsUnpaid() {
  var t = Date.now(), pays = rows('Payments');
  var list = pays.filter(function (p) {
    var age = t - (Date.parse(p.createdAt) || 0);
    return p.status !== 'paid' && p.provider === 'tezcheck' && age > 2 * 36e5 && age < 2 * 864e5;
  });
  if (!list.length) return;
  withLock(function () {
    var done = {};
    list.forEach(function (p) {
      if (done[p.userId]) return;
      var paid = pays.some(function (q) { return q.userId === p.userId && q.status === 'paid' && (Date.parse(q.paidAt) || 0) > (Date.parse(p.createdAt) || 0); });
      var u = findUser(p.userId);
      if (paid || !u || (Date.parse(u.subEnd) || 0) > t + 3 * 864e5) return;
      done[p.userId] = 1;
      smsEnqueue(u, 'unpaid', smsText('unpaid', u, { plan: p.planName }), { ref: 'unpaid:' + p.userId + ':' + smsDay(Date.parse(p.createdAt)) });
    });
  });
}

// ======================= FAOL QURILMALAR (seanslar) =======================
// Har bir kirish — alohida seans. O'quvchi kabinetda o'z qurilmalarini ko'radi va boshqalarini chiqarib yuboradi (Telegramdagi kabi).
// Admin: har bir akkaunt nechta qurilmada ochiqligini ko'radi (akkauntni boshqalarga berish holatlari).
function sid(token) { return hexOf(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'sid|' + token, Utilities.Charset.UTF_8)).slice(0, 20); }
function hexOf(b) { return b.map(function (x) { return ('0' + (x & 255).toString(16)).slice(-2); }).join(''); }
function liveSessions(filter) {
  var t = Date.now();
  return rows('Sessions').filter(function (s) { return (Date.parse(s.expires) || 0) > t && (!filter || filter(s)); });
}
function sessPub(s, cur) {
  return { id: sid(s.token), current: !!cur && cur === s.token, role: s.role, device: s.device || "Noma'lum qurilma", os: s.os, browser: s.browser, ip: s.ip, place: s.place,
    createdAt: s.createdAt, lastSeen: s.lastSeen || s.createdAt };
}
/** faollik vaqti — soatiga 1 marta yoziladi (kabinet ochilganda) */
function touchSession(token) {
  if (!token) return;
  var c = CacheService.getScriptCache(), k = 'TS:' + String(token).slice(0, 24);
  if (c.get(k)) return;
  c.put(k, '1', 3600);
  smsSafe(function () { withLock(function () { var s = rows('Sessions').filter(function (x) { return x.token === token; })[0]; if (s) { s.lastSeen = iso(); save('Sessions', s); } }); });
}
function sortSess(a, b) { return (Date.parse(b.lastSeen || b.createdAt) || 0) - (Date.parse(a.lastSeen || a.createdAt) || 0); }
function apiSessions(req, u) {
  var list = liveSessions(function (s) { return s.userId === u.id && s.role === 'user'; }).sort(sortSess);
  return { ok: true, sessions: list.map(function (s) { return sessPub(s, req.token); }) };
}
function endSessions(pred) {
  return withLock(function () {
    var list = rows('Sessions'), c = CacheService.getScriptCache(), n = 0;
    for (var i = list.length - 1; i >= 0; i--) if (pred(list[i])) { c.remove('S:' + list[i].token); sheet('Sessions').deleteRow(list[i]._row); n++; }
    delete MEMO.Sessions;
    return n;
  });
}
function apiSessionEnd(req, u) {
  var id = String(req.id || ''), others = !!req.others;
  var n = endSessions(function (s) { return s.userId === u.id && s.role === 'user' && s.token !== req.token && (others || sid(s.token) === id); });
  if (!others && !n) fail('Qurilma topilmadi yoki allaqachon chiqarilgan.');
  secLog('session_end', true, u, req, others ? 'Boshqa barcha qurilmalardan chiqarildi (' + n + ' ta)' : 'Bitta qurilma chiqarildi');
  return { ok: true, ended: n };
}
/** admin: akkauntlar bo'yicha faol qurilmalar */
function aSessions(req) {
  var uid = String(req.userId || ''), users = {};
  rows('Users').forEach(function (u) { users[u.id] = u; });
  var list = liveSessions(function (s) { return s.role === 'user' && (!uid || s.userId === uid); });
  var by = {};
  list.forEach(function (s) { (by[s.userId] = by[s.userId] || []).push(s); });
  var out = Object.keys(by).map(function (k) {
    var u = users[k] || {}, ss = by[k].sort(sortSess), ips = {};
    ss.forEach(function (s) { if (s.ip) ips[s.ip] = 1; });
    return { userId: k, name: u.name || '—', phone: u.phone || '', count: ss.length, ips: Object.keys(ips).length, sessions: ss.map(function (s) { return sessPub(s); }) };
  }).sort(function (a, b) { return b.count - a.count; });
  return { ok: true, accounts: out, total: list.length, admins: liveSessions(function (s) { return s.role === 'admin'; }).sort(sortSess).map(function (s) { return sessPub(s, req.token); }) };
}
function aSessionEnd(req) {
  var id = String(req.id || ''), uid = String(req.userId || '');
  var n = endSessions(function (s) { return s.token !== req.token && ((uid && s.userId === uid && s.role === 'user') || (id && sid(s.token) === id)); });
  return { ok: true, ended: n };
}

// ======================= XAVFSIZLIK: kirishlar jurnali va admin Telegram kodi =======================
// Har bir kirish/urinish Security varag'iga yoziladi: vaqt, akkaunt, IP va joy (brauzer xabar qiladi — taxminiy),
// qurilma, tizim, brauzer, ekran, til, vaqt mintaqasi. Shubhali holatlar adminning Telegramiga darhol yuboriladi.
var SEC_KINDS = { login: 'Kirish', login_fail: "Noto'g'ri parol", login_blocked: 'Bloklangan akkaunt kirishga urindi', session_end: 'Qurilmadan chiqarildi', register: "Ro'yxatdan o'tish",
  pw_reset: 'Parol tiklandi', pw_reset_fail: "Parolni tiklash — noto'g'ri kod", admin_login: 'Admin kirdi', admin_fail: "Admin — noto'g'ri parol",
  admin_code_fail: "Admin — noto'g'ri Telegram kodi", admin_code: 'Admin — parol to\'g\'ri, Telegram kodi yuborildi', admin_nogeo: 'Admin — joylashuv berilmadi', limit: "Juda ko'p urinish (bloklandi)" };

/** brauzer yuborgan ma'lumot (req.cl) → tozalangan obyekt */
function secClient(req) {
  var c = (req && req.cl && typeof req.cl === 'object') ? req.cl : {};
  var ua = clip(c.ua, 400), o = { ua: ua, ip: '', place: clip(c.place, 90), screen: clip(c.screen, 20), lang: clip(c.lang, 20), tz: clip(c.tz, 40) };
  var ip = clip(c.ip, 45); if (/^[\d.]{7,15}$|^[0-9a-fA-F:]{3,45}$/.test(ip)) o.ip = ip;
  // aniq joylashuv (faqat admin kirishida so'raladi): kenglik, uzunlik, aniqlik (metr)
  var g = c.geo && typeof c.geo === 'object' ? c.geo : null, la = g && Number(g.lat), lo = g && Number(g.lon), ac = g && Number(g.acc);
  o.geo = g && isFinite(la) && isFinite(lo) && Math.abs(la) <= 90 && Math.abs(lo) <= 180 ? la.toFixed(5) + ',' + lo.toFixed(5) + (isFinite(ac) ? ' ±' + Math.round(ac) + ' m' : '') : '';
  o.device = /iPad|Tablet|SM-T|Tab\b/i.test(ua) ? 'Planshet' : /Mobi|Android|iPhone|iPod/i.test(ua) ? 'Telefon' : ua ? 'Kompyuter' : "Noma'lum";
  var m;
  o.os = (m = ua.match(/Android\s([\d.]+)/)) ? 'Android ' + m[1].split('.')[0]
    : (m = ua.match(/(?:iPhone|iPad|iPod).*?OS\s([\d_]+)/)) ? 'iOS ' + m[1].split('_')[0]
    : /Windows NT 10/.test(ua) ? 'Windows 10/11' : /Windows NT 6\.3/.test(ua) ? 'Windows 8.1' : /Windows NT 6\.2/.test(ua) ? 'Windows 8' : /Windows NT 6\.1/.test(ua) ? 'Windows 7'
    : /Mac OS X/.test(ua) ? 'macOS' : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : ua ? 'Boshqa' : '';
  var model = (m = ua.match(/Android [\d.]+; (?:[a-z]{2}-[a-z]{2}; )?([^;)]+?)(?: Build|\))/i)) ? m[1].trim() : /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : '';
  if (model && !/^(K|wv)$/.test(model)) o.device += ' · ' + clip(model, 40);
  o.browser = (m = ua.match(/(Edg|OPR|YaBrowser|SamsungBrowser|Firefox|Chrome|CriOS|Version)\/([\d]+)/)) ?
    ({ Edg: 'Edge', OPR: 'Opera', YaBrowser: 'Yandex', SamsungBrowser: 'Samsung Internet', CriOS: 'Chrome', Version: /Safari/.test(ua) ? 'Safari' : 'Brauzer' }[m[1]] || m[1]) + ' ' + m[2] : ua ? 'Boshqa' : '';
  if (/Telegram|TelegramBot/i.test(ua) || c.tg) o.browser += ' (Telegram ichida)';
  if (/HeadlessChrome|PhantomJS|python|curl|wget|node-fetch|axios|Postman|bot\b/i.test(ua) || !ua) o.note = 'Avtomatik dastur bo\'lishi mumkin';
  return o;
}

/** jurnalga yozish. u — foydalanuvchi (yoki {name, phone}). Xato bo'lsa ham asosiy ish to'xtamaydi. */
function secLog(kind, ok, u, req, note) {
  try {
    var c = secClient(req);
    insert('Security', { id: newId('X'), at: iso(), kind: kind, ok: ok ? '1' : '0', userId: (u && u.id) || '', name: clip(u && u.name, 80),
      phone: clip((u && u.phone) || normPhone(req && req.phone), 12), ip: c.ip, place: c.place, device: c.device, os: c.os, browser: c.browser,
      ua: c.ua, screen: c.screen, lang: c.lang, tz: c.tz, note: clip([note, c.note].filter(Boolean).join(' · '), 200), geo: c.geo || '' });
    if (secMode() === 'all' && kind !== 'admin_code') secEvent(kind, ok, u, c, [note, c.note].filter(Boolean).join(' · '));
    return c;
  } catch (e) { console.error('secLog', e); return {}; }
}

function adminTg() { return PropertiesService.getScriptProperties().getProperty('ADMIN_TG') || ''; }
/** Telegramga nimalar yuboriladi: all — jurnaldagi har bir hodisa, bad — faqat shubhali holatlar */
function secMode() { return PropertiesService.getScriptProperties().getProperty('SEC_TG') === 'bad' ? 'bad' : 'all'; }
/** jurnaldagi bitta hodisa — qisqa xabar */
function secEvent(kind, ok, u, c, note) {
  var chat = adminTg(); if (!chat || !tgToken()) return;
  var bad = !ok || kind === 'limit';
  var lines = [(bad ? '🔴 ' : '🟢 ') + '<b>' + tgEsc(SEC_KINDS[kind] || kind) + '</b>'];
  if (u && (u.name || u.phone)) lines.push('👤 ' + tgEsc(u.name || '—') + (u.phone ? ' · +998' + tgEsc(u.phone) : ''));
  if (c.device || c.os) lines.push('📱 ' + tgEsc([c.device, c.os, c.browser].filter(Boolean).join(' · ')));
  if (c.ip || c.place) lines.push('🌐 ' + tgEsc([c.ip, c.place].filter(Boolean).join(' · ')));
  if (c.geo) lines.push('📍 <a href="https://maps.google.com/?q=' + c.geo.split(' ')[0] + '">Xaritada ko\'rish</a> (' + tgEsc(c.geo) + ')');
  if (note) lines.push('ℹ️ ' + tgEsc(note));
  lines.push('🕒 ' + Utilities.formatDate(now(), TZ, 'dd.MM.yyyy HH:mm:ss'));
  try { tgApi('sendMessage', { chat_id: chat, text: lines.join('\n'), parse_mode: 'HTML', disable_web_page_preview: true, disable_notification: !bad && kind !== 'admin_login' }); } catch (e) { console.error(e); }
}
/** adminning Telegramiga ogohlantirish (bot ulangan va admin Telegrami bog'langan bo'lsa) */
function secAlert(title, u, c, extra, escalate) {
  var chat = adminTg(); if (!chat || !tgToken()) return;
  if (secMode() === 'all' && !escalate) return;   // hodisaning o'zi allaqachon yuborilgan
  c = c || {};
  var lines = ['🛡 <b>' + tgEsc(title) + '</b>'];
  if (u && (u.name || u.phone)) lines.push('👤 ' + tgEsc(u.name || '—') + (u.phone ? ' · +998' + tgEsc(u.phone) : ''));
  if (c.device || c.os) lines.push('📱 ' + tgEsc([c.device, c.os, c.browser].filter(Boolean).join(' · ')));
  if (c.ip || c.place) lines.push('🌐 ' + tgEsc([c.ip, c.place].filter(Boolean).join(' · ')) + ' <i>(taxminiy)</i>');
  if (c.geo) lines.push('📍 <a href="https://maps.google.com/?q=' + c.geo.split(' ')[0] + '">Xaritada ko\'rish</a> (' + tgEsc(c.geo) + ')');
  if (extra) lines.push(tgEsc(extra));
  lines.push('🕒 ' + Utilities.formatDate(now(), TZ, 'dd.MM.yyyy HH:mm:ss'));
  try { tgSend(chat, lines.join('\n'), { inline_keyboard: [[{ text: '🛡 Jurnalni ochish', url: String(settings().site_url || 'https://vectortalim.uz/').replace(/\/*$/, '/') + 'admin.html#xavfsizlik' }]] }); } catch (e) { console.error(e); }
}

/** N daqiqada nechta muvaffaqiyatsiz urinish bo'lgani (ogohlantirish uchun) */
function secCount(key, minutes) {
  var c = CacheService.getScriptCache(), n = num(c.get('SC:' + key)) + 1;
  c.put('SC:' + key, String(n), minutes * 60);
  return n;
}

// --- admin kirishi: parol + Telegram kodi ---
function apiAdminLogin(req) {
  var p = PropertiesService.getScriptProperties(), h = p.getProperty('ADMIN_HASH'), salt = p.getProperty('ADMIN_SALT');
  if (!h) fail('Admin paroli o\'rnatilmagan. Jadvalda Vector → "2. Admin parolini o\'rnatish" ni bosing.');
  // qurilma bo'yicha cheklov (begona odam urinishlari sizni bloklab qo'ymasligi uchun) + umumiy cheklov
  var dev = clip(req.cl && req.cl.dev, 40) || 'x';
  if (limited('admin:' + dev, 10, 900) || limited('admin', 150, 900)) {
    var c0 = secLog('limit', false, { name: 'Admin' }, req, 'Admin kirish urinishlari juda ko\'p');
    if (secCount('adminlim', 15) === 1) secAlert("Admin paneliga ko'p marta urinish — vaqtincha bloklandi", null, c0, '', true);
    fail("Urinishlar ko'p. 15 daqiqadan so'ng qayta urinib ko'ring.");
  }
  if (geoRequired() && !secClient(req).geo) {
    secLog('admin_nogeo', false, { name: 'Admin' }, req);
    fail("Admin paneliga kirish uchun joylashuvga ruxsat bering (brauzer so'raganda «Ruxsat berish»ni bosing).", 'geo');
  }
  if (!safeEq(hash(String(req.password || ''), salt), h)) {
    var c1 = secLog('admin_fail', false, { name: 'Admin' }, req);
    var n = secCount('adminfail', 30);
    if (n === 1 || n === 3 || n % 10 === 0) secAlert("Admin paroli noto'g'ri kiritildi (" + n + '-marta, 30 daqiqada)', null, c1, "Agar bu siz bo'lmasangiz — parolni almashtiring.", n > 1);
    fail("Parol noto'g'ri.");
  }
  var chat = adminTg();
  if (!chat || !tgToken()) {   // Telegram hali bog'lanmagan — faqat parol
    var c2 = secLog('admin_login', true, { name: 'Admin' }, req, 'Telegram kodi yoqilmagan');
    return { ok: true, token: createSession('admin', 'admin', req).token, no2fa: true };
  }
  var code = String(100000 + Math.floor(Math.random() * 900000)), tid = newToken().slice(0, 32);
  CacheService.getScriptCache().put('A2:' + tid, JSON.stringify({ code: code, tries: 0, exp: Date.now() + 5 * 60000 }), 360);
  var c3 = secLog('admin_code', true, { name: 'Admin' }, req);
  var sent = tgSend(chat, '🔐 <b>Admin paneliga kirish kodi:</b> <code>' + code + '</code>\n\n📱 ' + tgEsc([c3.device, c3.os, c3.browser].filter(Boolean).join(' · ')) +
    (c3.ip ? '\n🌐 ' + tgEsc(c3.ip + (c3.place ? ' · ' + c3.place : '')) : '') +
    (c3.geo ? '\n📍 <a href="https://maps.google.com/?q=' + c3.geo.split(' ')[0] + '">Xaritada ko\'rish</a> (' + tgEsc(c3.geo) + ')' : '') + "\n\nKod 5 daqiqa amal qiladi. <b>Agar siz kirmayotgan bo'lsangiz — kodni hech kimga bermang va admin parolini almashtiring!</b>");
  if (!sent || !sent.ok) fail("Telegram'ga kod yuborib bo'lmadi. Bir daqiqadan so'ng qayta urinib ko'ring.");
  return { ok: true, need2fa: true, tid: tid };
}
function apiAdminVerify(req) {
  var c = CacheService.getScriptCache(), tid = String(req.tid || ''), raw = tid.length === 32 ? c.get('A2:' + tid) : null;
  if (!raw) fail("Kodning vaqti tugadi. Parolni qaytadan kiriting.", 'expired');
  var A = JSON.parse(raw); A.tries = num(A.tries) + 1;
  if (A.tries > 5 || Date.now() > A.exp) { c.remove('A2:' + tid); fail("Urinishlar ko'p yoki vaqt tugadi. Parolni qaytadan kiriting.", 'expired'); }
  c.put('A2:' + tid, JSON.stringify(A), 360);
  if (!safeEq(String(req.code || '').replace(/\D/g, ''), A.code)) {
    var cx = secLog('admin_code_fail', false, { name: 'Admin' }, req);
    if (A.tries === 3) secAlert("Admin Telegram kodi 3 marta noto'g'ri kiritildi", null, cx, "Kimdir parolingizni bilishi mumkin — admin parolini almashtiring!", true);
    fail("Kod noto'g'ri.");
  }
  c.remove('A2:' + tid);
  var cl = secLog('admin_login', true, { name: 'Admin' }, req);
  secAlert('Admin paneliga kirildi', null, cl, "Agar bu siz bo'lmasangiz — darhol admin parolini almashtiring!");
  return { ok: true, token: createSession('admin', 'admin', req).token };
}

// --- admin panel: jurnal va Telegram bog'lash ---
function aSecurity(req) {
  var list = rows('Security'), f = String(req.filter || ''), uid = String(req.userId || '');
  var out = list.filter(function (x) {
    if (uid) return x.userId === uid;
    if (f === 'fail') return x.ok !== '1';
    if (f === 'admin') return /^admin/.test(x.kind);
    return true;
  }).slice(-300).reverse().map(function (x) {
    return { at: x.at, kind: x.kind, label: SEC_KINDS[x.kind] || x.kind, ok: x.ok === '1', userId: x.userId, name: x.name, phone: x.phone, ip: x.ip, place: x.place,
      device: x.device, os: x.os, browser: x.browser, ua: x.ua, screen: x.screen, lang: x.lang, tz: x.tz, note: x.note, geo: x.geo };
  });
  var day = Date.now() - 864e5;
  return { ok: true, items: out, tg: !!adminTg(), bot: tgBot(), mode: secMode(), geo: geoRequired(), today: { fails: list.filter(function (x) { return x.ok !== '1' && Date.parse(x.at) > day; }).length,
    logins: list.filter(function (x) { return x.kind === 'login' && Date.parse(x.at) > day; }).length } };
}
function aSecurityLink() {
  if (!tgToken() || !tgBot()) fail("Avval Telegram botni ulang: jadvalda Vector → 4. Telegram botni ulash.");
  var k = newToken().slice(0, 24);
  CacheService.getScriptCache().put('AL:' + k, '1', 600);
  return { ok: true, link: 'https://t.me/' + tgBot() + '?start=a_' + k };
}
function geoRequired() { return PropertiesService.getScriptProperties().getProperty('ADMIN_GEO') !== '0'; }
function aSecurityGeo(req) { PropertiesService.getScriptProperties().setProperty('ADMIN_GEO', req.on ? '1' : '0'); return { ok: true, geo: geoRequired() }; }
function aSecurityMode(req) { PropertiesService.getScriptProperties().setProperty('SEC_TG', req.mode === 'bad' ? 'bad' : 'all'); return { ok: true, mode: secMode() }; }
function aSecurityUnlink() { PropertiesService.getScriptProperties().deleteProperty('ADMIN_TG'); return { ok: true }; }
/** botda /start a_<kalit> — adminning Telegrami bog'lanadi */
function tgAdminLink(chat, key) {
  var c = CacheService.getScriptCache();
  if (!c.get('AL:' + key)) return tgSend(chat, "Havolaning vaqti tugagan. Admin panel → Xavfsizlik → «Telegramni bog'lash» ni qayta bosing.");
  c.remove('AL:' + key);
  PropertiesService.getScriptProperties().setProperty('ADMIN_TG', String(chat));
  return tgSend(chat, "✅ <b>Admin Telegrami bog'landi.</b>\n\nEndi admin paneliga kirishda parol bilan birga shu yerga keladigan kod ham so'raladi. Shubhali urinishlar haqida ham shu yerga xabar beraman 🛡");
}
/** Jadval menyusi: Telegram kodini o'chirish (Telegramga kira olmay qolsangiz) */
function disableAdmin2fa() {
  PropertiesService.getScriptProperties().deleteProperty('ADMIN_TG');
  PropertiesService.getScriptProperties().setProperty('ADMIN_GEO', '0');
  SpreadsheetApp.getUi().alert("Admin Telegram kodi va majburiy joylashuv o'chirildi. Endi faqat parol bilan kirasiz. Admin panel → Xavfsizlik bo'limidan qayta yoqing.");
}
/** 90 kundan eski yozuvlarni tozalash (kunlik trigger ichida) */
function secCleanup() {
  var list = rows('Security'), lim = Date.now() - 90 * 864e5, old = 0;
  for (var i = 0; i < list.length; i++) { if ((Date.parse(list[i].at) || 0) < lim) old++; else break; }
  if (old > 0) { sheet('Security').deleteRows(2, old); delete MEMO.Security; }
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Vector')
    .addItem('1. Jadvalni tayyorlash', 'setup')
    .addItem("2. Admin parolini o'rnatish", 'setAdminPassword')
    .addItem("Admin Telegram kodi va joylashuvni o'chirish (favqulodda)", 'disableAdmin2fa')
    .addItem("3. To'lov serveri kalitini yaratish", 'makeWorkerSecret')
    .addItem('4. Telegram botni ulash', 'connectTelegram')
    .addItem("5. TezCheck to'lovini ulash", 'connectTezcheck')
    .addItem('6. AI yordamchini ulash (chat)', 'connectAi')
    .addSeparator()
    .addItem('Keshni tozalash', 'cacheClear')
    .addToUi();
}

function setup() {
  var book = ss();
  Object.keys(SHEETS).forEach(function (name) {
    var sh = book.getSheetByName(name) || book.insertSheet(name), head = SHEETS[name];
    var cols = Math.max(sh.getMaxColumns(), head.length);
    if (sh.getMaxColumns() < head.length) sh.insertColumnsAfter(sh.getMaxColumns(), head.length - sh.getMaxColumns());
    sh.getRange(1, 1, sh.getMaxRows(), cols).setNumberFormat('@'); // hammasi matn: telefon va sanalar o'zgarib ketmasin
    sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold').setBackground('#1E63F0').setFontColor('#ffffff');
    sh.setFrozenRows(1);
  });
  var first = book.getSheetByName('Sheet1') || book.getSheetByName('Лист1') || book.getSheetByName('Varaq1');
  if (first && book.getSheets().length > 1 && first.getLastRow() === 0) book.deleteSheet(first);
  MEMO = {};
  if (!rows('Settings').length) DEFAULT_SETTINGS.forEach(function (r) { insert('Settings', { key: r[0], value: r[1], izoh: r[2] }); });
  if (!rows('Plans').length) seedPlans();
  if (!rows('Courses').length) seedCourses();
  if (!rows('Products').length) seedProducts();
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'dailyBirthdays') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('dailyBirthdays').timeBased().everyDays(1).atHour(7).inTimezone(TZ).create();
  imageFolder();
  cacheClear();
  try { SpreadsheetApp.getUi().alert("Tayyor! Endi Vector → \"2. Admin parolini o'rnatish\" ni bosing, so'ng saytni Veb-ilova sifatida joylang (README'ga qarang)."); } catch (e) {}
}

// ---- boshlang'ich ma'lumotlar (vectortalim saytidagi bilan bir xil) ----
function seedPlans() {
  var F = ["Juda oddiy - har oyda qayta to'lov", "Vector ni sinab ko'rish uchun qulay", "Barcha yo'nalish bo'yicha videodarslar.", 'Kurs yakunida sertifikat.',
    "Shaxsiy mentor ko'magi.", "Vector loyihasiga qo'shilish imkoniyati", 'Ish topishda nazariy yordam'];
  // [nomi, oylik narx, yillik narx, yillik eski narx, afzalliklar soni, ommabop]
  [['START', 69000, 708000, 828000, 4, false], ['PRO', 89000, 948000, 1068000, 6, true], ['VIP', 110000, 1188000, 1320000, 7, false]].forEach(function (p, i) {
    var f = F.slice(0, p[4]).join('\n');
    insert('Plans', { id: newId('T'), name: p[0], months: '1', price: String(p[1]), features: f, popular: p[5] ? '1' : '', active: '1', order: String(i + 1), oldPrice: '' });
    insert('Plans', { id: newId('T'), name: p[0], months: '12', price: String(p[2]), features: f.replace("Juda oddiy - har oyda qayta to'lov", "Bir marta to'lov — butun yil"), popular: p[5] ? '1' : '', active: '1', order: String(i + 11), oldPrice: String(p[3]) });
  });
}

function seedCourses() {
  var q = function (a, b) { return JSON.stringify([
    { q: a, o: ['Ha', "Yo'q", 'Bilmayman'], a: 0 },
    { q: b, o: ['Klaviatura', 'Monitor', 'Sichqoncha'], a: 1 }]); };
  [['Kompyuter savodxonligi', "Kompyuter bilan ishlash, fayllar, Word va Excel asoslari.", 350000],
   ['AI kontent', "Sun'iy intellekt yordamida matn, rasm va video kontent yaratish.", 450000],
   ['Grafik dizayn', 'Canva va Photoshop yordamida post, banner va logotip yaratish.', 450000],
   ['No Coding', 'Kod yozmasdan sayt, bot va ilovalar yaratish.', 400000],
   ['Scratch', "O'yinlar va animatsiyalar orqali dasturlash mantiqini o'rganish.", 350000],
   ['UI/UX dizayn', 'Figma yordamida ilova va sayt interfeyslarini loyihalash.', 400000],
   ['Kiber xavfsizlik', "Raqamli dunyoda xavfsiz bo'lish: tarmoq xavfsizligi va zararli dasturlarni aniqlash.", 600000]]
    .forEach(function (c, i) {
      var k = insert('Courses', { id: newId('K'), title: c[0], desc: c[1], image: 'assets/img/courses/kurs-' + (i + 1) + '.png', teacher: 'Xusniddin Sharofiddinov', level: '', order: String(i + 1), active: '1', price: String(c[2]) });
      for (var n = 1; n <= 3; n++) insert('Lessons', { id: newId('D'), courseId: k.id, order: String(n), title: n + '-dars', youtube: '', duration: '10:00',
        desc: "Dars tavsifi. Admin paneldan YouTube havolasini va testni qo'shing.", quiz: q('Bu ' + n + '-dars?', "Ma'lumotni qaysi qurilmada ko'ramiz?"), active: '1' });
    });
}

function seedProducts() {
  [["Vector to'plami", "Futbolka, kepka, termos, sumka va stikerlar", 3000, 20], ['Kepka', 'Vector logosi tushirilgan kepka', 2000, 20],
   ['Termos', 'Vector logosi tushirilgan termos', 2000, 20], ['Simsiz sichqoncha', 'Bluetooth, RGB yoritgichli sichqoncha', 3500, 20],
   ['Mexanik klaviatura', 'RGB yoritgichli ixcham klaviatura', 6000, 15], ['Planshet', "Klaviatura va sichqoncha bilan to'plam", 25000, 5],
   ['Redmi A5 smartfon', "Kundalik o'qish uchun smartfon", 30000, 5], ['Noutbuk', "O'qish va dasturlash uchun noutbuk", 80000, 3],
   ['Soatli karnay', 'Raqamli soatli Bluetooth karnay', 5000, 15], ['Smart soat', 'Faollik va bildirishnomalar uchun', 9000, 10],
   ['Simsiz quloqchin', 'Zaryadlovchi qutili TWS quloqchin', 7000, 15], ['Telefon tagligi', "Stol uchun yig'iladigan taglik", 1500, 20],
   ['Quloqchin', 'Boshga kiyiladigan simsiz quloqchin', 8000, 10], ['Telegram Premium', 'Telegram Premium obunasi', 4000, 20],
   ['Claude AI Pro', 'Claude AI Pro obunasi', 12000, 10], ['IELTS vaucheri', 'IELTS imtihoni uchun 30% chegirma', 15000, 10],
   ['Milliy sertifikat', 'Milliy sertifikat xarajatlari qoplanadi', 20000, 10], ['Stol', "Uyda o'qish uchun ish stoli", 18000, 5],
   ['Stul', 'Qulay ofis stuli', 12000, 5], ['Velosiped', "Tog' velosipedi", 60000, 3]]
    .forEach(function (g, i) {
      insert('Products', { id: newId('M'), name: g[0], desc: g[1], image: 'assets/img/gifts/g' + ('0' + (i + 1)).slice(-2) + '.png', price: String(g[2]), stock: String(g[3]), active: '1', order: String(i + 1), category: 'sovga' });
    });
}

function setAdminPassword() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('Admin paroli', 'Yangi admin parolini kiriting (kamida 8 belgi):', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var pw = r.getResponseText();
  if (pw.length < 8) { ui.alert("Parol kamida 8 belgi bo'lsin."); return; }
  setAdminPasswordValue(pw);
  ui.alert("Admin paroli o'rnatildi. Saytdagi admin.html sahifasidan shu parol bilan kirasiz.");
}

function setAdminPasswordValue(pw) {
  var salt = newToken().slice(0, 16), p = PropertiesService.getScriptProperties();
  p.setProperty('ADMIN_SALT', salt);
  p.setProperty('ADMIN_HASH', hash(pw, salt));
  // eski admin sessiyalarini bekor qilish
  withLock(function () {
    var list = rows('Sessions'), c = CacheService.getScriptCache();
    for (var i = list.length - 1; i >= 0; i--) if (list[i].role === 'admin') { c.remove('S:' + list[i].token); sheet('Sessions').deleteRow(list[i]._row); }
  });
}

function makeWorkerSecret() {
  var s = newToken();
  PropertiesService.getScriptProperties().setProperty('WORKER_SECRET', s);
  SpreadsheetApp.getUi().alert("To'lov serveri kaliti (Cloudflare Worker'dagi GAS_SECRET ga qo'ying):\n\n" + s + "\n\nUni hech kimga bermang.");
}


// ======================= VIDEO: O'TKAZIB YUBORISHGA QARSHI =======================
/** "10:25", "1:02:03", "12 daqiqa", "12" → soniya (aniqlab bo'lmasa 0) */
function durSecs(d) {
  d = String(d || '').trim();
  if (/^\d{4}-\d\d-\d\dT/.test(d)) return 0;                       // sana bo'lib qolgan qiymat — ishonchsiz, tekshirmaymiz
  var s = 0;
  if (/^\d+(:\d{1,2}){1,2}$/.test(d)) {
    var p = d.split(':').map(Number);
    // "18:36:00" — Sheets "18:36" (daqiqa:soniya) ni soat:daqiqa deb saqlagan; soniya 0 bo'lsa daqiqa:soniya deb olamiz
    if (p.length === 3 && p[2] === 0) p = [p[0], p[1]];
    s = p.reduce(function (a, x) { return a * 60 + x; }, 0);
  } else { var m = /(\d+)/.exec(d); s = m ? Number(m[1]) * 60 : 0; }
  return s > 3600 ? 0 : s;                                            // darslar ko'pi bilan ~50 daqiqa: 1 soatdan uzuni — xato qiymat, tekshirmaymiz
}
/** Dars ochilganidan beri video davomiyligining kamida 60% vaqti o'tmagan bo'lsa — testga/tugatishga ruxsat yo'q */
function tooEarly(f, p) {
  var secs = durSecs(f.lesson.duration), opened = num(p.openedAt);
  if (!youtubeId(f.lesson.youtube) || secs < 60 || !opened || p.watched === '1') return;
  var left = Math.ceil((opened + secs * 600 - Date.now()) / 60000);
  if (left > 0) fail("Avval videoni oxirigacha ko'ring" + (left > 1 ? ' (yana taxminan ' + left + ' daqiqa)' : '') + '.', 'early');
}
function quizMemo(u, lessonId) { try { return JSON.parse(CacheService.getScriptCache().get('qa:' + u.id + ':' + lessonId) || '{}'); } catch (e) { return {}; } }
/** Testdagi bitta savolni tekshirish. Birinchi javob eslab qolinadi — qayta tanlab "to'g'ri"sini topib bo'lmaydi. */
function apiQuizCheck(req, u) {
  var f = findLesson(req.id), pm = progressMap(u.id);
  assertOpen(u, f, pm);
  var i = Math.round(num(req.i)), q = f.lesson.quiz[i];
  if (!q) fail('Savol topilmadi.');
  if (!(pm[f.lesson.id] && pm[f.lesson.id].watched === '1') && num((pm[f.lesson.id] || {}).attempts) === 0) tooEarly(f, pm[f.lesson.id] || {});
  var memo = quizMemo(u, f.lesson.id), a = memo[i] !== undefined ? memo[i] : Math.round(num(req.a));
  if (memo[i] === undefined) { memo[i] = a; CacheService.getScriptCache().put('qa:' + u.id + ':' + f.lesson.id, JSON.stringify(memo), 6 * 3600); }
  return { ok: true, correct: Number(a) === Number(q.a), answer: Number(q.a), chosen: a };
}

// ======================= IZOHLAR (SHARHLAR) =======================
/** target: "course:<id>" yoki "product:<id>" */
function reviewTarget(t) {
  var m = /^(course|product):([\w-]{1,40})$/.exec(String(t || ''));
  if (!m) fail("Noto'g'ri manzil.");
  var ok = m[1] === 'course' ? catalog().courses.some(function (c) { return c.id === m[2]; }) : rows('Products').some(function (p) { return p.id === m[2] && p.active !== '0'; });
  if (!ok) fail(m[1] === 'course' ? 'Kurs topilmadi.' : 'Mahsulot topilmadi.');
  return m[0];
}
function reviewView(r) { return { id: r.id, name: r.name, avatar: r.avatar, stars: num(r.stars), text: r.text, at: r.at }; }
function apiReviews(req, u) {
  var t = reviewTarget(req.target);
  var list = rows('Reviews').filter(function (r) { return r.target === t && r.status !== 'hidden'; }).reverse();
  var sum = list.reduce(function (n, r) { return n + num(r.stars); }, 0), mine = null;
  list.forEach(function (r) { if (r.userId === u.id) mine = reviewView(r); });
  return { ok: true, avg: list.length ? Math.round(sum / list.length * 10) / 10 : 0, count: list.length, mine: mine, reviews: list.slice(0, 100).map(reviewView) };
}
function apiReviewAdd(req, u) {
  var t = reviewTarget(req.target), stars = Math.round(num(req.stars)), text = clip(req.text, 600);
  if (stars < 1 || stars > 5) fail("Yulduzcha bilan baholang (1 dan 5 gacha).");
  if (limited('review:' + u.id, 20, 3600)) fail("Juda ko'p urinish. Birozdan so'ng qayta urinib ko'ring.");
  if (/^course:/.test(t) && !isActive(findUser(u.id))) fail("Kursga sharh qoldirish uchun Premium obuna kerak.", 'nosub');
  var res = withLock(function () {
    var me = findUser(u.id), old = rows('Reviews').filter(function (r) { return r.target === t && r.userId === u.id; })[0];
    if (old) { old.stars = String(stars); old.text = text; old.at = iso(); old.name = me.name; old.avatar = me.avatar || ''; save('Reviews', old); return { r: old, fresh: false }; }
    return { r: insert('Reviews', { id: newId('R'), target: t, userId: u.id, name: me.name, avatar: me.avatar || '', stars: String(stars), text: text, status: 'ok', at: iso() }), fresh: true };
  });
  var chat = adminTg();
  if (chat && tgToken() && res.fresh) try { tgSend(chat, '⭐ <b>Yangi sharh</b> (' + stars + '/5)\n👤 ' + tgEsc(res.r.name) + '\n📌 ' + tgEsc(targetTitle(t)) + (text ? '\n💬 ' + tgEsc(text) : '')); } catch (e) { console.error(e); }
  return { ok: true, review: reviewView(res.r) };
}
function targetTitle(t) {
  var m = String(t).split(':'), x = null;
  if (m[0] === 'course') catalog().courses.forEach(function (c) { if (c.id === m[1]) x = 'Kurs: ' + c.title; });
  else rows('Products').forEach(function (p) { if (p.id === m[1]) x = 'Mahsulot: ' + p.name; });
  return x || t;
}
function aReviews() {
  return { ok: true, reviews: rows('Reviews').slice().reverse().slice(0, 1000).map(function (r) { var v = reviewView(r); v.status = r.status; v.target = r.target; v.where = targetTitle(r.target); return v; }) };
}
function aReviewAction(req) {
  return withLock(function () {
    var r = byId('Reviews', req.id); if (!r) fail('Sharh topilmadi.');
    if (req.status === 'delete') removeRow('Reviews', r);
    else { if (['ok', 'hidden'].indexOf(req.status) < 0) fail("Noma'lum holat."); r.status = req.status; save('Reviews', r); }
    return { ok: true };
  });
}

// ======================= KURS CHATI (ustoz + AI yordamchi) =======================
// AI kaliti Script Properties'da: AI_KEY (Anthropic API), ixtiyoriy AI_MODEL. Ulash: jadval → Vector → "6. AI yordamchini ulash".
var AI_ESC = '[ADMIN]';
function chatView(m) { return { id: m.id, from: m.from, text: m.text, at: m.at }; }
function chatCourse(id) { var c = null; catalog().courses.forEach(function (x) { if (x.id === String(id)) c = x; }); if (!c) fail('Kurs topilmadi.'); return c; }
function apiChat(req, u) {
  var c = chatCourse(req.courseId);
  var list = rows('Chat').filter(function (m) { return m.courseId === c.id && m.userId === u.id; });
  return { ok: true, ai: aiOn(), messages: list.slice(-200).map(chatView) };
}
function apiChatSend(req, u) {
  var c = chatCourse(req.courseId), text = clip(req.text, 1500);
  if (text.length < 1) fail('Xabar yozing.');
  if (!isActive(findUser(u.id))) fail("Ustoz bilan chat Premium obunada ochiq.", 'nosub');
  if (limited('chat:' + u.id, 40, 3600)) fail("Juda ko'p xabar. Birozdan so'ng yozing.");
  var me = findUser(u.id);
  var msg = withLock(function () { return insert('Chat', { id: newId('M'), courseId: c.id, userId: u.id, userName: me.name, from: 'user', text: text, status: 'new', at: iso() }); });
  var out = [chatView(msg)], reply = null;
  if (aiOn()) { try { reply = aiAnswer(c, u, text); } catch (e) { console.error(e); } }
  withLock(function () {
    var m = byId('Chat', msg.id);
    if (reply && reply !== AI_ESC) { m.status = 'ai'; save('Chat', m); out.push(chatView(insert('Chat', { id: newId('M'), courseId: c.id, userId: u.id, userName: me.name, from: 'ai', text: clip(reply, 3000), status: '', at: iso() }))); }
    else if (reply === AI_ESC) { m.status = 'esc'; save('Chat', m); out.push(chatView(insert('Chat', { id: newId('M'), courseId: c.id, userId: u.id, userName: me.name, from: 'ai', text: "Bu savolni ustozga yubordim. Tez orada javob beradi 🙂", status: '', at: iso() }))); }
  });
  if (!reply || reply === AI_ESC) {
    var chat = adminTg();
    if (chat && tgToken()) try { tgSend(chat, (reply === AI_ESC ? '❓ <b>AI javob bera olmadi — ustoz kerak</b>' : '💬 <b>Kurs chatida yangi savol</b>') + '\n📚 ' + tgEsc(c.title) + '\n👤 ' + tgEsc(me.name) + '\n\n' + tgEsc(text), { inline_keyboard: [[{ text: '💬 Javob berish', url: String(settings().site_url || 'https://vectortalim.uz/').replace(/\/*$/, '/') + 'admin.html#chat' }]] }); } catch (e) { console.error(e); }
  }
  return { ok: true, messages: out };
}
function aiOn() { return !!PropertiesService.getScriptProperties().getProperty('AI_KEY'); }
/** Kalitga qarab provayder: sk-ant-… — Anthropic (Claude), AQ.… / AIza… — Google Gemini */
var GEMINI_FALLBACK = ['gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-2.5-flash', 'gemini-2.5-flash-lite'];
function aiProvider(k) { return /^sk-ant-/.test(String(k || '')) ? 'anthropic' : 'gemini'; }
function aiModel() {
  var p = PropertiesService.getScriptProperties(), m = p.getProperty('AI_MODEL');
  return m || (aiProvider(p.getProperty('AI_KEY')) === 'anthropic' ? 'claude-haiku-5-5' : 'gemini-flash-latest');
}
/** Bitta so'rov: sys — ko'rsatma, msgs — [{role:'user'|'assistant', content}] → { text } yoki { error } */
function aiCall(sys, msgs) {
  var key = PropertiesService.getScriptProperties().getProperty('AI_KEY'), model = aiModel(), r;
  if (aiProvider(key) === 'anthropic') {
    r = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', { method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' }, payload: JSON.stringify({ model: model, max_tokens: 700, system: sys, messages: msgs }) });
    if (r.getResponseCode() !== 200) return { error: 'AI ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 300) };
    var j = JSON.parse(r.getContentText());
    return { text: (j.content || []).filter(function (b) { return b.type === 'text'; }).map(function (b) { return b.text; }).join('').trim() };
  }
  var payload = JSON.stringify({ systemInstruction: { parts: [{ text: sys }] }, contents: msgs.map(function (m) { return { role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }; }),
    generationConfig: { maxOutputTokens: 700, temperature: 0.4 } });
  // model band bo'lsa (503/429/500) — boshqa modellar bilan qayta urinamiz
  var list = [model].concat(GEMINI_FALLBACK.filter(function (m) { return m !== model; })), last = '', busy = false;
  for (var i = 0; i < list.length; i++) {
    r = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(list[i]) + ':generateContent', { method: 'post', contentType: 'application/json', muteHttpExceptions: true, headers: { 'x-goog-api-key': key }, payload: payload });
    var code = r.getResponseCode();
    if (code === 200) {
      var g = JSON.parse(r.getContentText()), c = (g.candidates || [])[0] || {};
      return { text: ((c.content || {}).parts || []).map(function (p) { return p.text || ''; }).join('').trim(), model: list[i] };
    }
    last = 'Gemini ' + code + ': ' + r.getContentText().slice(0, 300);
    if (code === 503 || code === 429 || code === 500 || code === 404) { busy = busy || code !== 404; continue; }
    return { error: last };
  }
  return { error: last, busy: busy };
}
/** Kurs bilimlari asosida javob. Ishonchi komil bo'lmasa — AI_ESC qaytaradi (savol adminga ketadi). Xatoda — null. */
function aiAnswer(c, u, text) {
  var know = ['KURS: ' + c.title, c.desc ? 'TAVSIF: ' + c.desc : '', c.aiInfo ? "QO'SHIMCHA BILIM (ustoz yozgan):\n" + c.aiInfo : '',
    'DARSLAR:\n' + c.lessons.map(function (l, i) { return (i + 1) + '. ' + l.title + (l.module ? ' [' + l.module + ']' : '') + (l.desc ? ' — ' + l.desc : ''); }).join('\n')].filter(String).join('\n\n').slice(0, 60000);
  var hist = u ? rows('Chat').filter(function (m) { return m.courseId === c.id && m.userId === u.id; }).slice(-9, -1) : [];
  var msgs = [];
  hist.forEach(function (m) { var role = m.from === 'user' ? 'user' : 'assistant'; if (msgs.length && msgs[msgs.length - 1].role === role) msgs[msgs.length - 1].content += '\n' + m.text; else msgs.push({ role: role, content: m.text }); });
  while (msgs.length && msgs[0].role !== 'user') msgs.shift();
  if (msgs.length && msgs[msgs.length - 1].role === 'user') msgs.pop();
  msgs.push({ role: 'user', content: text });
  var sys = "Sen Vector onlayn ta'lim platformasining o'quv yordamchisisan. O'quvchilar asosan 12–16 yoshli bolalar. " +
    "Faqat quyidagi kurs bo'yicha savollarga o'zbek tilida (o'quvchi rus tilida yozsa — rus tilida), qisqa, sodda va mehribon javob ber. " +
    "Javobni o'zing yechib bermasdan, tushuntirib yo'l ko'rsat. Kursga aloqasi bo'lmagan, shaxsiy, to'lov/obuna, texnik nosozlik yoki ishonching komil bo'lmagan savol bo'lsa, " +
    "faqat " + AI_ESC + " deb yoz — savol ustozga yuboriladi.\n\n" + know;
  var r = aiCall(sys, msgs);
  if (r.error) { console.error(r.error); return null; }
  if (!r.text || r.text.indexOf(AI_ESC) >= 0) return AI_ESC;
  return r.text;
}
function aChats() {
  var th = {}, cs = {};
  catalog().courses.forEach(function (c) { cs[c.id] = c.title; });
  rows('Chat').forEach(function (m) {
    var k = m.userId + '|' + m.courseId, t = th[k] = th[k] || { userId: m.userId, courseId: m.courseId, course: cs[m.courseId] || '—', name: m.userName, unread: 0, esc: false, last: '', lastFrom: '', at: '' };
    if (m.from === 'user' && (m.status === 'new' || m.status === 'esc')) { t.unread++; if (m.status === 'esc') t.esc = true; }
    t.last = m.text; t.lastFrom = m.from; t.at = m.at;
  });
  var list = Object.keys(th).map(function (k) { return th[k]; }).sort(function (a, b) { return (b.unread ? 1 : 0) - (a.unread ? 1 : 0) || String(b.at).localeCompare(String(a.at)); });
  return { ok: true, ai: aiOn(), threads: list.slice(0, 300) };
}
function aChatThread(req) {
  var list = rows('Chat').filter(function (m) { return m.userId === req.userId && m.courseId === req.courseId; });
  withLock(function () { list.forEach(function (m) { if (m.from === 'user' && (m.status === 'new' || m.status === 'esc')) { var x = byId('Chat', m.id); x.status = 'read'; save('Chat', x); } }); });
  var u = findUser(req.userId);
  return { ok: true, user: u ? { id: u.id, name: u.name, phone: u.phone } : null, messages: list.slice(-300).map(chatView) };
}
function aChatSend(req) {
  var text = clip(req.text, 3000);
  if (!text) fail('Xabar yozing.');
  var u = findUser(req.userId); if (!u) fail("O'quvchi topilmadi.");
  var c = chatCourse(req.courseId);
  var m = withLock(function () { return insert('Chat', { id: newId('M'), courseId: c.id, userId: u.id, userName: u.name, from: 'admin', text: text, status: '', at: iso() }); });
  tgNotify(u, '💬 <b>Ustozdan javob</b> (' + tgEsc(c.title) + ')\n\n' + tgEsc(text), siteBtn('Chatni ochish', 'kabinet.html#kurs/' + c.id));
  return { ok: true, message: chatView(m) };
}
function aAi() { var k = PropertiesService.getScriptProperties().getProperty('AI_KEY'); return { ok: true, on: !!k, provider: k ? (aiProvider(k) === 'anthropic' ? 'Claude' : 'Gemini') : '', model: k ? aiModel() : '' }; }
function aAiSet(req) {
  var p = PropertiesService.getScriptProperties();
  if (req.off) { p.deleteProperty('AI_KEY'); p.deleteProperty('AI_MODEL'); return { ok: true, on: false }; }
  var k = String(req.key || '').replace(/\s+/g, '');
  if (!/^sk-ant-[\w-]{20,}$/.test(k) && !/^(AQ\.|AIza)[\w.-]{20,}$/.test(k)) fail("Kalit noto'g'ri ko'rinishda. Gemini kaliti AQ. yoki AIza bilan, Claude kaliti sk-ant- bilan boshlanadi.");
  var old = p.getProperty('AI_KEY'), oldM = p.getProperty('AI_MODEL');
  p.setProperty('AI_KEY', k);
  if (req.model) p.setProperty('AI_MODEL', clip(req.model, 60)); else p.deleteProperty('AI_MODEL');
  // kalit ishlashini darhol sinab ko'ramiz
  var t = aiCall("Qisqa javob ber.", [{ role: 'user', content: "Salom! Bitta so'z bilan javob ber: ishlayapsanmi?" }]);
  // 503/429 — kalit to'g'ri, faqat Google serverlari band: kalitni saqlaymiz
  if (t.error && t.busy) return { ok: true, on: true, provider: 'Gemini', model: aiModel(), reply: "(kalit to'g'ri, lekin Google modellari hozir band — birozdan so'ng o'zi ishlaydi)" };
  if (t.error) {
    if (old) p.setProperty('AI_KEY', old); else p.deleteProperty('AI_KEY');
    if (oldM) p.setProperty('AI_MODEL', oldM); else p.deleteProperty('AI_MODEL');
    fail('Kalit ishlamadi — ' + clip(t.error, 220));
  }
  return { ok: true, on: true, provider: aiProvider(k) === 'anthropic' ? 'Claude' : 'Gemini', model: aiModel(), reply: clip(t.text, 200) };
}
/** Admin: AI ga sinov savoli (kurs bilimlari bilan) */
function aAiTest(req) {
  if (!aiOn()) fail('AI yordamchi ulanmagan.');
  var c = chatCourse(req.courseId || (catalog().courses[0] || {}).id), q = clip(req.text, 500) || "Bu kursda nimalarni o'rganaman?";
  var a = aiAnswer(c, null, q);
  return { ok: true, course: c.title, question: q, answer: a === null ? "Xato: AI javob bermadi (kalit yoki limitni tekshiring)." : a === AI_ESC ? "AI bu savolni ustozga yuboradi (javobini bilmaydi)." : a };
}
/** Jadval menyusi: AI kalitini kiritish */
function connectAi() {
  var ui = SpreadsheetApp.getUi();
  var k = ui.prompt('AI yordamchi', "Gemini (AQ./AIza…) yoki Claude (sk-ant-…) API kalitini kiriting. O'chirish uchun bo'sh qoldiring:", ui.ButtonSet.OK_CANCEL);
  if (k.getSelectedButton() !== ui.Button.OK) return;
  var v = k.getResponseText().trim(), p = PropertiesService.getScriptProperties();
  if (!v) { p.deleteProperty('AI_KEY'); ui.alert("AI yordamchi o'chirildi. Savollar faqat adminga keladi."); return; }
  try { var r = aAiSet({ key: v }); ui.alert('Tayyor! AI yordamchi ulandi (' + r.provider + ', ' + r.model + ').'); } catch (e) { ui.alert(e.userMessage || e.message); }
}

// ======================= SERTIFIKATLAR VA YAKUNIY IMTIHON =======================
/** Sertifikat uchun nechta darsni tugatish kerak (0 yoki darslar sonidan ko'p bo'lsa — hammasi) */
function certNeed(c) { var n = c.lessons.length, k = num(c.certLessons); return k > 0 && k < n ? k : n; }
function myCerts(userId) { var m = {}; rows('Certs').forEach(function (x) { if (x.userId === userId && x.status !== 'revoked') m[x.courseId] = x; }); return m; }
function certView(x) { return { id: x.id, num: x.num, name: x.name, courseId: x.courseId, course: x.courseTitle, score: num(x.score), total: num(x.total), issuedAt: x.issuedAt, status: x.status || 'ok' }; }
function examGate(u, c) {
  if (!isActive(findUser(u.id))) fail("Imtihon uchun Premium obuna kerak.", 'nosub');
  var pm = progressMap(u.id), done = c.lessons.filter(function (l) { return pm[l.id] && pm[l.id].watched === '1'; }).length, need = certNeed(c);
  if (!need || done < need) fail("Yakuniy imtihon uchun avval " + need + " ta darsni tugating (hozir: " + done + ").", 'locked');
}
function apiExam(req, u) {
  var c = chatCourse(req.courseId);
  examGate(u, c);
  var have = myCerts(u.id)[c.id];
  return { ok: true, course: { id: c.id, title: c.title }, pass: c.examPass, cert: have ? certView(have) : null, questions: c.exam.map(function (q) { return { q: q.q, o: q.o }; }) };
}
function apiExamSubmit(req, u) {
  var c = chatCourse(req.courseId);
  examGate(u, c);
  if (limited('exam:' + u.id, 30, 3600)) fail("Juda ko'p urinish. Birozdan so'ng qayta urinib ko'ring.");
  var ans = Array.isArray(req.answers) ? req.answers : [];
  if (ans.length !== c.exam.length) fail('Barcha savollarga javob bering.');
  var correct = 0; c.exam.forEach(function (q, i) { if (Number(ans[i]) === Number(q.a)) correct++; });
  var total = c.exam.length, pct = total ? Math.round(correct / total * 100) : 100, passed = pct >= c.examPass;
  var res = withLock(function () {
    var me = findUser(u.id), have = myCerts(u.id)[c.id];
    if (!passed) return { cert: have || null, fresh: false };
    if (have) { if (correct > num(have.score)) { have.score = String(correct); have.total = String(total); save('Certs', have); } return { cert: have, fresh: false }; }
    var max = 100000; rows('Certs').forEach(function (x) { max = Math.max(max, num(x.num)); });
    return { cert: insert('Certs', { id: newId('S'), num: String(max + 1), userId: me.id, name: me.name, courseId: c.id, courseTitle: c.title, score: String(correct), total: String(total), issuedAt: iso(), status: 'ok' }), fresh: true };
  });
  if (res.fresh) {
    tgNotify(findUser(u.id), '🎓 <b>Tabriklaymiz!</b> «' + tgEsc(c.title) + '» kursini tugatdingiz va sertifikat oldingiz.\nSertifikat raqami: <b>' + res.cert.num + '</b>', siteBtn('Sertifikatni yuklab olish', 'kabinet.html#profil/sertifikat'));
    var chat = adminTg(); if (chat && tgToken()) try { tgSend(chat, '🎓 <b>Yangi sertifikat</b> №' + res.cert.num + '\n👤 ' + tgEsc(res.cert.name) + '\n📚 ' + tgEsc(c.title) + '\n✅ ' + correct + '/' + total); } catch (e) { console.error(e); }
  }
  return { ok: true, correct: correct, total: total, percent: pct, pass: c.examPass, passed: passed, cert: res.cert ? certView(res.cert) : null, fresh: res.fresh };
}
function apiCerts(req, u) { return { ok: true, certs: rows('Certs').filter(function (x) { return x.userId === u.id && x.status !== 'revoked'; }).reverse().map(certView) }; }
/** Ommaviy: sertifikat haqiqiyligini tekshirish (telefon va shaxsiy ma'lumotlar ko'rsatilmaydi) */
function apiCertVerify(req) {
  var id = String(req.id || '').replace(/\D/g, '').slice(0, 10);
  if (!id) fail('Sertifikat raqamini kiriting.');
  if (limited('cv:' + (req.cl && req.cl.ip || 'x'), 300, 600)) fail("Juda ko'p urinish. Birozdan so'ng qayta urinib ko'ring.");
  var x = rows('Certs').filter(function (c) { return c.num === id; })[0];
  if (!x) return { ok: true, found: false };
  return { ok: true, found: true, cert: { num: x.num, name: x.name, course: x.courseTitle, issuedAt: x.issuedAt, percent: num(x.total) ? Math.round(num(x.score) / num(x.total) * 100) : 100, valid: x.status !== 'revoked' } };
}
function aCerts() { return { ok: true, certs: rows('Certs').slice().reverse().slice(0, 2000).map(certView) }; }
function aCertAction(req) {
  if (['ok', 'revoked'].indexOf(req.status) < 0) fail("Noma'lum holat.");
  return withLock(function () { var x = byId('Certs', req.id); if (!x) fail('Sertifikat topilmadi.'); x.status = req.status; save('Certs', x); return { ok: true }; });
}


// ======================= KIBER SECURITY — gologramma yordamchi =======================
var KIBER_EMO = ['happy', 'think', 'alert', 'sad', 'wave'];
function kiberKnow() {
  var st = settings(), cat = catalog();
  return [
    "SAYT: Vector onlayn ta'lim platformasi (" + String(st.site_url || 'https://vectortalim.uz/') + "). 12–16 yoshli o'quvchilar uchun IT kurslari.",
    'KURSLAR: ' + cat.courses.map(function (c) { return c.title + ' (' + c.lessons.length + ' dars, ustoz: ' + (c.teacher || 'Xusniddin Sharofiddinov') + ')'; }).join('; '),
    'TARIFLAR: ' + plansList().map(function (p) { return p.name + ' — ' + p.months + ' oy, ' + p.price + " so'm"; }).join('; '),
    "IMKONIYATLAR: video darslar va testlar; to'g'ri javob uchun coin (" + (st.coin_per_correct || 2) + " coin); coinlarga do'kondan sovg'a olish; liderlar reytingi; har kursda ustoz/AI bilan chat; " +
      "kursni tugatib yakuniy imtihondan o'tganlarga ID va QR kodli sertifikat; sertifikatni tekshirish: vectortalim.uz/tekshirish; profil → Qurilmalar bo'limida akkaunt qaysi qurilmalarda ochiqligini ko'rish va chiqarib yuborish; Premium obuna onlayn to'lanadi.",
    'ALOQA: telefon ' + (st.phone || '') + ', Telegram @' + String(st.telegram || 'vectoradminn').replace(/^@/, '')
  ].join('\n');
}
function apiKiber(req, u) {
  var text = clip(req.text, 600);
  if (!text) fail('Savol yozing.');
  if (limited('kiber:' + u.id, 40, 3600)) return { ok: true, text: "Bugun juda ko'p savol berdingiz 🙂 Birozdan so'ng yana gaplashamiz!", emotion: 'happy' };
  if (!aiOn()) return { ok: true, text: "Salom! Men Kiber Security — Vector'ning qo'riqchisiman. Hozircha AI yoqilmagan, savolingizni ustozga Telegram orqali yozing: @" + String(settings().telegram || 'vectoradminn').replace(/^@/, ''), emotion: 'happy' };
  var me = findUser(u.id), hist = Array.isArray(req.history) ? req.history.slice(-6) : [], msgs = [];
  hist.forEach(function (h) { var role = h && h.from === 'me' ? 'user' : 'assistant', t = clip(h && h.text, 600); if (!t) return; if (msgs.length && msgs[msgs.length - 1].role === role) msgs[msgs.length - 1].content += '\n' + t; else msgs.push({ role: role, content: t }); });
  while (msgs.length && msgs[0].role !== 'user') msgs.shift();
  if (msgs.length && msgs[msgs.length - 1].role === 'user') msgs.pop();
  msgs.push({ role: 'user', content: text });
  var sys = "Sen — Kiber Security, Vector platformasining kuchukcha-qo'riqchisi (Cyber Police formasida). Saytdagi barcha ma'lumotlarni va o'quvchilarni kiberxavfsizlik tahdidlaridan qo'riqlaysan. " +
    "Gaplashayotgan o'quvchi: " + String(me.name || '').split(' ')[0] + ". O'quvchilar 12–16 yoshli bolalar. Javobing OVOZ bilan o'qiladi: 1–3 qisqa gap, sodda, mehribon, o'zbek tilida (rus tilida yozsa — rus tilida). Emoji, markdown va ro'yxat ishlatma. " +
    "Sayt, kurslar, coin, sertifikat va kiberxavfsizlik (parol, fishing, shaxsiy ma'lumot) haqida yordam ber. Hech qachon parol, SMS kod yoki karta ma'lumotini so'rama; kimdir so'rasa — aldov ekanini ayt. Bilmagan narsangni o'ylab topma, @" + String(settings().telegram || 'vectoradminn').replace(/^@/, '') + " ga yozishni maslahat ber. " +
    "Javob oxirida kayfiyatingni qavsda bitta so'z bilan yoz: [happy], [think], [alert] (xavf haqida gapirsang), [sad] yoki [wave] (salomlashsang).\n\n" + kiberKnow();
  var r = aiCall(sys, msgs);
  if (r.error) return { ok: true, text: r.busy ? "Serverlarim hozir band ekan, birozdan so'ng qayta so'rang 🙂" : "Kechirasiz, hozir javob bera olmadim. Birozdan so'ng urinib ko'ring.", emotion: 'sad' };
  var m = /\[(\w+)\]\s*$/.exec(r.text || ''), emo = m && KIBER_EMO.indexOf(m[1]) >= 0 ? m[1] : 'happy';
  return { ok: true, text: clip(String(r.text || '').replace(/\s*\[\w+\]\s*$/, '').replace(/[*_#`]/g, ''), 1200) || '…', emotion: emo };
}
/** Matnni ovozga aylantiradi (Gemini TTS, Nevra'dagi kabi) → { audio: base64 PCM, mime } */
var KIBER_TTS = [['gemini-3.8-flash-tts', 'new'], ['gemini-3.8-flash-tts', 'old'], ['gemini-3.1-flash-tts-preview', 'new'], ['gemini-3.1-flash-tts-preview', 'old'], ['gemini-2.5-flash-preview-tts', 'old']];
function apiKiberTts(req, u) {
  var text = clip(req.text, 700);
  if (!text) fail("Matn yo'q.");
  var key = PropertiesService.getScriptProperties().getProperty('AI_KEY');
  if (!key || aiProvider(key) !== 'gemini') return { ok: true, audio: '' };
  if (limited('ktts:' + u.id, 40, 3600)) return { ok: true, audio: '' };
  var props = PropertiesService.getScriptProperties(), known = props.getProperty('KIBER_TTS_OK'), list = KIBER_TTS.slice(), voice = 'Puck', bad = {};
  if (known) list.sort(function (a, b) { return (b.join('|') === known) - (a.join('|') === known); });
  for (var i = 0; i < list.length; i++) {
    var a = list[i]; if (bad[a[0]]) continue;
    var body = a[1] === 'new'
      ? { contents: [{ role: 'user', parts: [{ text: text, speech_metadata: { style: "quvnoq, mehribon, bolalarga tushunarli" } }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { voice: voice } } } }
      : { contents: [{ parts: [{ text: 'Say cheerfully and kindly: ' + text }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } } };
    var r = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + a[0] + ':generateContent', { method: 'post', contentType: 'application/json', muteHttpExceptions: true, headers: { 'x-goog-api-key': key }, payload: JSON.stringify(body) });
    var code = r.getResponseCode();
    if (code === 200) {
      var parts = ((((JSON.parse(r.getContentText()).candidates || [])[0] || {}).content || {}).parts) || [];
      for (var p = 0; p < parts.length; p++) { var inl = parts[p].inlineData || parts[p].inline_data; if (inl && inl.data) { props.setProperty('KIBER_TTS_OK', a.join('|')); return { ok: true, audio: inl.data, mime: inl.mimeType || inl.mime_type || 'audio/L16;rate=24000' }; } }
    }
    if (code === 429 || code === 503 || code === 404) bad[a[0]] = true;
  }
  return { ok: true, audio: '' };
}
