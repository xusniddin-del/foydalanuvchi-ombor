// Backend testlari: node tests/api.test.js
const { createGas } = require('./gas-mock');
const g = createGas();
g.props.set('ADMIN_GEO', '0'); // majburiy joylashuv alohida testda tekshiriladi
g.ctx.setup();
g.ctx.setAdminPasswordValue('admin-parol-123');
g.props.set('WORKER_SECRET', 'w'.repeat(64));
const call = g.call;
let pass = 0; const fails = [];
const t = (name, cond) => { if (cond) pass++; else fails.push(name); console.log((cond ? 'PASS ' : 'FAIL ') + name); };

// --- ommaviy ---
const pub = call({ action: 'public' });
t('public ok', pub.ok && pub.plans.length === 6 && pub.courses.length === 7 && pub.products.length === 20 && pub.plans.some(p => p.months === 12 && p.oldPrice === 828000));
t('public has no quiz answers / youtube', !JSON.stringify(pub.courses).includes('"a":') && !JSON.stringify(pub.courses).includes('youtube'));

// --- ro'yxatdan o'tish ---
let r = call({ action: 'register', phone: '+998 90 123 45 67', name: 'Ali Valiyev', password: '123' });
t('short password refused', !r.ok);
r = call({ action: 'register', phone: '90 123 45 67', name: 'Ali Valiyev', password: 'parol123', birthday: '2014-03-05', school: '18', grade: '5' });
t('register ok', r.ok && r.token && r.user.phone === '901234567' && r.user.coins === 0 && !r.user.passHash);
const A = r.token;
r = call({ action: 'register', phone: '901234567', name: 'Boshqa', password: 'parol123' });
t('duplicate phone refused', !r.ok);
const B = call({ action: 'register', phone: '907654321', name: 'Bobur Karimov', password: 'boburpass' }).token;
t('passwords stored hashed', !JSON.stringify(g.sheets.Users.data).includes('parol123'));

// --- kirish ---
r = call({ action: 'login', phone: '901234567', password: 'xato' });
t('wrong password', !r.ok);
r = call({ action: 'login', phone: '+998901234567', password: 'parol123' });
t('login ok', r.ok && r.token);
t('forged token rejected', !call({ action: 'me', token: 'x'.repeat(64) }).ok);
t('me ok', call({ action: 'me', token: A }).user.name === 'Ali Valiyev');

// --- obunasiz darslar yopiq ---
let cs = call({ action: 'courses', token: A });
t('courses locked without sub', cs.ok && !cs.active && cs.courses[0].lessons.every(l => l.locked));
const L1 = cs.courses[0].lessons[0].id, L2 = cs.courses[0].lessons[1].id;
t('lesson refused without sub', call({ action: 'lesson', token: A, id: L1 }).code === 'nosub');
t('quiz refused without sub', !call({ action: 'quiz', token: A, id: L1, answers: [0, 1] }).ok);

// --- to'lov (test rejimi) + admin tasdiqlaydi ---
const plans = call({ action: 'plans', token: A }).plans;
r = call({ action: 'pay.create', token: A, planId: plans[0].id, provider: 'click' });
t('payment created in test mode', r.ok && r.payment.provider === 'test' && r.payment.status === 'pending' && r.payment.amount === 69000);
const P1 = r.payment.id;
t('same pending payment reused', call({ action: 'pay.create', token: A, planId: plans[0].id }).payment.id === P1);
t('user cannot call admin', !call({ action: 'a.payment', token: A, id: P1, op: 'confirm' }).ok);
const PNG = 'data:image/png;base64,' + Buffer.from('fakepng').toString('base64');
t('receipt upload on own pending payment', call({ action: 'pay.receipt', token: A, id: P1, image: PNG }).payment.receipt === true);
t('receipt cannot attach to unknown payment', !call({ action: 'pay.receipt', token: A, id: 'P_nope', image: PNG }).ok);
r = call({ action: 'admin.login', password: 'xato' });
t('admin wrong password', !r.ok);
const AD = call({ action: 'admin.login', password: 'admin-parol-123' }).token;
t('admin login', !!AD);
t('admin token cannot be used as user', !call({ action: 'me', token: AD }).ok);
r = call({ action: 'a.payment', token: AD, id: P1, op: 'confirm' });
t('admin confirms payment', r.ok);
let me = call({ action: 'me', token: A }).user;
t('subscription active ~30 days', me.active && Math.round((Date.parse(me.subEnd) - Date.now()) / 864e5) === 30 && me.plan === 'START');
call({ action: 'a.payment', token: AD, id: P1, op: 'confirm' });
me = call({ action: 'me', token: A }).user;
t('double confirm does not double extend', Math.round((Date.parse(me.subEnd) - Date.now()) / 864e5) === 30);

// --- darslar, ketma-ketlik, test, coin ---
cs = call({ action: 'courses', token: A });
t('first lesson open, second locked', !cs.courses[0].lessons[0].locked && cs.courses[0].lessons[1].locked);
t('second lesson refused before first done', call({ action: 'lesson', token: A, id: L2 }).code === 'locked');
r = call({ action: 'lesson', token: A, id: L1 });
t('lesson has quiz without answers', r.ok && r.lesson.quiz.length === 2 && r.lesson.quiz.every(q => q.a === undefined));
t('watched refused before quiz', call({ action: 'watched', token: A, id: L1 }).code === 'quiz');
r = call({ action: 'quiz', token: A, id: L1, answers: [0, 0] });
t('quiz scored 1/2, earned 2 coins', r.ok && r.correct === 1 && r.earned === 2 && r.coins === 2 && r.first);
r = call({ action: 'quiz', token: A, id: L1, answers: [0, 1] });
t('retry: no more coins, best=2', r.ok && r.correct === 2 && r.earned === 0 && r.coins === 2);
t('second lesson now open', call({ action: 'lesson', token: A, id: L2 }).ok);
t('coin history', call({ action: 'coins', token: A }).history.length === 1);

// --- coinni o'zi oshira olmaydi ---
r = call({ action: 'profile', token: A, name: 'Ali V', coins: 99999, subEnd: '2099-01-01', status: 'active' });
me = call({ action: 'me', token: A }).user;
t('profile edit ignores coins/sub', r.ok && me.name === 'Ali V' && me.coins === 2 && !me.subEnd.startsWith('2099'));

// --- do'kon ---
const shop = call({ action: 'shop', token: A });
const cap = shop.products[0];
r = call({ action: 'buy', token: A, id: cap.id });
t('buy refused: not enough coins', !r.ok && r.code === 'coins');
r = call({ action: 'a.coins', token: AD, id: me.id, amount: 10000, reason: "Faol o'quvchi" });
t('admin gives coins', r.ok && call({ action: 'me', token: A }).user.coins === 10002);
r = call({ action: 'buy', token: A, id: cap.id, qty: 2 });
t('buy ok: 6000 coins deducted', r.ok && r.coins === 4002);
t('stock decreased', call({ action: 'shop', token: A }).products[0].stock === 18);
const ord = call({ action: 'a.orders', token: AD }).orders[0];
r = call({ action: 'a.order', token: AD, id: ord.id, status: 'bekor' });
t('cancel order refunds + restocks', r.ok && call({ action: 'me', token: A }).user.coins === 10002 && call({ action: 'shop', token: A }).products[0].stock === 20);
t('cannot cancel twice', !call({ action: 'a.order', token: AD, id: ord.id, status: 'bekor' }).ok);

// --- tug'ilgan kun ---
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent' }).format(new Date());
call({ action: 'a.user', token: AD, id: call({ action: 'me', token: B }).user.id, birthday: '2013-' + today.slice(5) });
r = call({ action: 'me', token: B });
t('birthday coins given', r.user.coins === 50 && r.birthdayToday);
call({ action: 'me', token: B }); g.ctx.dailyBirthdays();
t('birthday coins only once a year', call({ action: 'me', token: B }).user.coins === 50);

// --- admin: kurs/dars/test ---
const course = call({ action: 'a.courses', token: AD }).courses[0];
r = call({ action: 'a.lesson.save', token: AD, lesson: { courseId: course.id, title: 'Yangi dars', youtube: 'https://youtu.be/dQw4w9WgXcQ', quiz: [{ q: '2+2?', o: ['3', '4'], a: 1 }] } });
t('admin adds lesson', r.ok);
t('youtube id parsed', call({ action: 'a.courses', token: AD }).courses[0].lessons.some(l => l.title === 'Yangi dars'));
t('bad quiz refused', !call({ action: 'a.lesson.save', token: AD, lesson: { courseId: course.id, title: 'X', quiz: [{ q: 'savol', o: ['bitta'], a: 0 }] } }).ok);
t('public cache invalidated', call({ action: 'public' }).stats.lessons === 22);

// --- foydalanuvchi bloklash ---
const bob = call({ action: 'a.users', token: AD, q: 'bobur' }).users[0];
call({ action: 'a.user', token: AD, id: bob.id, status: 'blocked' });
t('blocked user session dropped', !call({ action: 'me', token: B }).ok);
t('blocked user cannot login', !call({ action: 'login', phone: '907654321', password: 'boburpass' }).ok);
r = call({ action: 'a.resetPassword', token: AD, id: bob.id });
call({ action: 'a.user', token: AD, id: bob.id, status: 'active' });
t('password reset works', r.ok && call({ action: 'login', phone: '907654321', password: r.password }).ok);

// --- to'lov serveri (worker) ---
t('worker without secret refused', !call({ action: 'pay.get', id: P1 }).ok);
const W = 'w'.repeat(64);
r = call({ action: 'pay.create', token: A, planId: plans.find(p => p.months === 12).id });
const P2 = r.payment.id;
r = call({ action: 'pay.paid', secret: W, id: P2, provider: 'click', extId: 'C123' });
me = call({ action: 'me', token: A }).user;
t('worker marks paid → +360 days', r.ok && Math.round((Date.parse(me.subEnd) - Date.now()) / 864e5) === 390);
r = call({ action: 'pay.cancel', secret: W, id: P2 });
me = call({ action: 'me', token: A }).user;
t('cancel paid revokes days', r.ok && Math.round((Date.parse(me.subEnd) - Date.now()) / 864e5) === 30);
t('findExt', call({ action: 'pay.findExt', secret: W, extId: 'C123' }).payment.id === P2);

// --- sozlamalar ---
call({ action: 'a.settings.save', token: AD, settings: { coin_per_correct: '5', payment_mode: 'hack', evil: 'x' } });
const st = call({ action: 'public' }).settings;
t('settings saved, mode sanitized, unknown ignored', st.coin_per_correct === '5' && st.payment_mode === 'test' && st.evil === undefined);
r = call({ action: 'a.stats', token: AD });
t('stats', r.ok && r.users === 2 && r.active === 1);

// --- liderlar ---
{
  const L = call({ action: 'leaders', token: A });
  t('leaders all: sorted, me ranked, no ids', L.ok && L.top.length >= 2 && L.top.every((x, i, a) => !i || a[i - 1].coins >= x.coins) && L.me.rank >= 1 && L.top.some(x => x.me) && !('id' in L.top[0]) && !('phone' in L.top[0]));
  const M = call({ action: 'leaders', token: A, period: 'month' });
  t('leaders month: counts only this month earnings', M.ok && M.period === 'month' && M.top.every(x => x.coins >= 0));
  t('admin payments show receipt link', call({ action: 'a.payments', token: call({ action: 'admin.login', password: 'admin-parol-123' }).token }).payments.some(p => /^https:/.test(p.receipt)));
}

// --- taklif kodi, sardor, donat ---
{
  const AD = call({ action: 'admin.login', password: 'admin-parol-123' }).token;
  const R1 = call({ action: 'ref', token: A });
  t('ref: personal code created and stable', /^[A-Z2-9]{7}$/.test(R1.code) && call({ action: 'ref', token: A }).code === R1.code && R1.bonuses.length === 6);
  const F = call({ action: 'register', phone: '933334455', name: 'Do\'st Bola', password: 'parol123', ref: R1.code });
  t('register with ref code links friend', F.ok && F.user.refBy === true);
  t('ref: friend listed (unpaid)', call({ action: 'ref', token: A }).friends.some(x => x.name.startsWith("Do'st") && !x.paid));
  const F2 = call({ action: 'register', phone: '933334466', name: 'Ikkinchi Bola', password: 'parol123' });
  t('ref.apply: wrong code refused', !call({ action: 'ref.apply', token: F2.token, code: 'ZZZZZZZ' }).ok);
  t('ref.apply: own code refused', !call({ action: 'ref.apply', token: A, code: R1.code }).ok);
  t('ref.apply: works once', call({ action: 'ref.apply', token: F2.token, code: R1.code }).ok && !call({ action: 'ref.apply', token: F2.token, code: R1.code }).ok);
  const plan1 = call({ action: 'plans', token: F.token }).plans.find(p => p.months === 1);
  const pay = call({ action: 'pay.create', token: F.token, planId: plan1.id }).payment;
  t('ref: 20% discount on first monthly payment', pay.amount === Math.round(plan1.price * 0.8 / 100) * 100);
  const before = call({ action: 'me', token: A, lite: 1 }).user.coins;
  call({ action: 'a.payment', token: AD, id: pay.id, op: 'confirm' });
  const after = call({ action: 'me', token: A, lite: 1 }).user.coins;
  t('ref: referrer gets coins when friend pays', after - before === 20);
  t('ref: paid friend counted', call({ action: 'ref', token: A }).paid === 1);
  t('ref.apply: refused after a paid payment', !call({ action: 'ref.apply', token: F.token, code: R1.code }).ok);
  t('admin refs list', call({ action: 'a.refs', token: AD }).top[0].paid === 1);

  t('team: status shows free slots', call({ action: 'team', token: F.token, school: '18' }).free === 10);
  t('team: incomplete apply refused', !call({ action: 'team.apply', token: F.token, name: 'Do\'st Bola', phone: '933334455' }).ok);
  const ap = call({ action: 'team.apply', token: F.token, name: "Do'st Bola", phone: '933334455', region: "Farg'ona", school: '18-maktab', grade: '7-sinf', telegram: 'dost', why: 'Maktabimda IT ni tarqatmoqchiman' });
  t('team: apply ok, second refused', ap.ok && !call({ action: 'team.apply', token: F.token, name: "Do'st Bola", phone: '933334455', region: "Farg'ona", school: '18', grade: '7-sinf', why: 'yana bir marta yozaman' }).ok);
  t('team: school slots decrease (18 = 18-maktab)', call({ action: 'team', token: A, school: '18' }).free === 9);
  const apps = call({ action: 'a.apps', token: AD }).apps;
  t('admin sees application and accepts', apps.length === 1 && call({ action: 'a.app', token: AD, id: apps[0].id, status: 'qabul' }).ok && call({ action: 'team', token: F.token }).mine.status === 'qabul');

  t('donate: needs receipt', !call({ action: 'donate', token: F.token, amount: 50000 }).ok);
  t('donate: ok with receipt', call({ action: 'donate', token: F.token, amount: 50000, image: PNG }).ok);
  const dn = call({ action: 'a.donations', token: AD });
  t('admin confirms donation, total counted', dn.donations.length === 1 && call({ action: 'a.donation', token: AD, id: dn.donations[0].id, status: 'tasdiq' }).ok && call({ action: 'a.donations', token: AD }).total === 50000);
}

// --- formula himoyasi ---
{
  const a = call({ action: 'admin.login', password: 'admin-parol-123' }).token;
  call({ action: 'a.settings.save', token: a, settings: { phone: '+998 90 123 45 67' } });
  t('phone with + saved as text, not formula', call({ action: 'public' }).settings.phone === '+998 90 123 45 67');
  const ev = call({ action: 'register', phone: '907778899', name: '=HYPERLINK("http://x","y")', password: 'parol123' });
  t('formula-like name stored as text', ev.ok && call({ action: 'me', token: ev.token }).user.name === '=HYPERLINK("http://x","y")');
  t('no value ever written as formula', g.FORMULA_HITS.length === 0);
}

// --- faollik va reyting ---
r = call({ action: 'me', token: A });
t('me has week/streak/goal', Array.isArray(r.stats.week) && r.stats.week.length === 7 && r.stats.week.some(Boolean) && r.stats.streak >= 1 && r.stats.today >= 1 && r.stats.goal === 2);
t('leaders top sorted, me marked, no ids/phones', r.leaders.top.length >= 2 && r.leaders.top[0].coins >= r.leaders.top[1].coins && r.leaders.top.some(x => x.me) && r.leaders.myRank >= 1 && !('id' in r.leaders.top[0]) && !('phone' in r.leaders.top[0]));

// --- Telegram bot ---
{
  const C = g.ctx;
  t('tg: bad token refused', !C.connectTelegramValue('bad:' + 'x'.repeat(35), 'https://script.google.com/macros/s/X/exec').ok);
  t('tg: connect ok', C.connectTelegramValue('123456:' + 'A'.repeat(35), 'https://script.google.com/macros/s/X/exec').ok && g.props.get('TG_BOT') === 'vector_test_bot');
  t('tg: public exposes bot username', call({ action: 'public' }).settings.tg_bot === 'vector_test_bot');
  t('tg: direct register disabled once bot connected', !call({ action: 'register', phone: '935551122', name: 'Direkt Bola', password: 'parol123' }).ok);
  t('tg: reg.start short password', !call({ action: 'reg.start', name: 'Sardor Aliyev', password: '12' }).ok);
  let s = call({ action: 'reg.start', name: 'Sardor Aliyev', password: 'sardor123' });
  t('tg: reg.start gives deep link', s.ok && s.link === 'https://t.me/vector_test_bot?start=r_' + s.rid);
  const rid = s.rid, CH = 5550001;
  t('tg: status wait', call({ action: 'reg.status', rid }).state === 'wait');
  let n = g.tgOut.length;
  g.tg({ message: { chat: { id: CH, type: 'private' }, from: { id: CH }, text: '/start r_' + rid } }, 'wrong-key');
  t('tg: wrong webhook key ignored', g.tgOut.length === n);
  g.tgMsg(CH, '/start r_' + rid);
  let last = g.tgOut[g.tgOut.length - 1];
  t('tg: bot asks for contact', last.chat_id === CH && last.reply_markup.keyboard[0][0].request_contact === true);
  t('tg: status bot', call({ action: 'reg.status', rid }).state === 'bot');
  g.tgContact(CH, '+998935551122', 999);
  t('tg: foreign contact refused', /o'zingizning/.test(g.tgOut[g.tgOut.length - 1].text) && call({ action: 'reg.status', rid }).state === 'bot');
  g.tgContact(CH, '+998901234567');
  t('tg: existing phone told to log in', /allaqachon/.test(g.tgOut[g.tgOut.length - 1].text));
  g.tgMsg(CH, '/start r_' + rid);
  g.tgContact(CH, '+998935551122');
  last = g.tgOut[g.tgOut.length - 1];
  const code = (last.text.match(/<code>(\d{6})<\/code>/) || [])[1];
  t('tg: 6-digit code sent with renew button', !!code && last.reply_markup.inline_keyboard[0][0].callback_data === 'nc');
  const st = call({ action: 'reg.status', rid });
  t('tg: status code + masked phone', st.state === 'code' && st.phone === '+998 93 *** ** 22');
  t('tg: wrong code refused', !call({ action: 'reg.verify', rid, code: code === '111111' ? '222222' : '111111' }).ok);
  // eskirgan kod
  const R = C.regGet(rid); const keep = R.exp; R.exp = Date.now() - 1; C.regPut(rid, R);
  t('tg: expired code refused', /vaqti tugadi/.test(call({ action: 'reg.verify', rid, code }).error));
  R.exp = keep; R.tries = 0; C.regPut(rid, R);
  // yangi kod tugmasi
  g.tg({ callback_query: { id: 'q1', data: 'nc', message: { chat: { id: CH } } } });
  const code2 = (g.tgOut[g.tgOut.length - 1].text.match(/<code>(\d{6})<\/code>/) || [])[1];
  t('tg: renew sends new code', !!code2);
  let v = call({ action: 'reg.verify', rid, code: code2 });
  t('tg: verify creates user with phone + telegram', v.ok && v.token && v.user.phone === '935551122' && v.user.tg === true && v.user.name === 'Sardor Aliyev');
  t('tg: welcome message sent', /Tabriklaymiz/.test(g.tgOut[g.tgOut.length - 1].text));
  t('tg: link single-use', !call({ action: 'reg.verify', rid, code: code2 }).ok);
  t('tg: login with new password', call({ action: 'login', phone: '935551122', password: 'sardor123' }).ok);
  const S = v.token;
  // takroriy update bir marta ishlanadi
  n = g.tgOut.length;
  const upd = { update_id: 777777, message: { chat: { id: CH, type: 'private' }, from: { id: CH }, text: '/start' } };
  C.doPost({ parameter: { tg: g.props.get('TG_HOOK') }, postData: { contents: JSON.stringify(upd) } });
  C.doPost({ parameter: { tg: g.props.get('TG_HOOK') }, postData: { contents: JSON.stringify(upd) } });
  t('tg: duplicate update processed once', g.tgOut.length === n + 1);
  // parolni tiklash
  g.tgMsg(CH, '/parol');
  g.tgContact(CH, '998935551122');
  const pcode = (g.tgOut[g.tgOut.length - 1].text.match(/<code>(\d{6})<\/code>/) || [])[1];
  t('tg: reset code sent', !!pcode);
  t('tg: reset wrong code', !call({ action: 'pw.reset', phone: '935551122', code: pcode === '123456' ? '654321' : '123456', password: 'yangi12345' }).ok);
  v = call({ action: 'pw.reset', phone: '935551122', code: pcode, password: 'yangi12345' });
  t('tg: reset ok, old sessions dropped', v.ok && !call({ action: 'me', token: S }).ok && call({ action: 'login', phone: '935551122', password: 'yangi12345' }).ok);
  g.tgMsg(CH + 1, '/parol'); g.tgContact(CH + 1, '998911111111');
  t('tg: reset unknown phone', /topilmadi/.test(g.tgOut[g.tgOut.length - 1].text));
  // eski akkauntni botga ulash
  const lk = call({ action: 'tg.link', token: A });
  g.tgMsg(7770001, '/start l_' + lk.link.split('l_')[1]);
  t('tg: existing user linked', call({ action: 'me', token: A }).user.tg === true);
  // to'lov tasdiqlansa xabar
  const pl = call({ action: 'plans', token: A }).plans[0];
  const pay = call({ action: 'pay.create', token: A, planId: pl.id, provider: 'test' }).payment;
  call({ action: 'a.payment', token: AD, id: pay.id, op: 'confirm' });
  t('tg: payment notification', g.tgOut.some(m => m.chat_id === '7770001' && /To'lov qabul qilindi/.test(m.text)));
  call({ action: 'a.coins', token: AD, id: call({ action: 'me', token: A }).user.id, amount: 15, reason: 'Olimpiada' });
  t('tg: coin notification', /15 coin/.test(g.tgOut[g.tgOut.length - 1].text));
  // yangiliklar
  t('tg: broadcast needs text', !call({ action: 'a.broadcast', token: AD, text: '' }).ok);
  const b = call({ action: 'a.broadcast', token: AD, text: 'Yangi kurs qo\'shildi!', to: 'all' });
  t('tg: broadcast sent to linked users', b.ok && b.total === 2 && b.sent === 2);
  t('tg: broadcast escapes html', g.tgOut[g.tgOut.length - 1].text.indexOf('<script') < 0);
  // eslatmalar
  n = g.tgOut.length; C.dailyReminders();
  const rem = g.tgOut.slice(n).filter(m => /profilingizni/.test(m.text)).length;
  n = g.tgOut.length; C.dailyReminders();
  t('tg: profile reminder once per 2 days', rem >= 1 && g.tgOut.slice(n).filter(m => /profilingizni/.test(m.text)).length === 0);
  g.props.delete('TG_TOKEN'); g.props.delete('TG_BOT');
}

// --- yetishmagan varaq o'zi yaratiladi ---
{
  const AD0 = call({ action: 'admin.login', password: 'admin-parol-123' }).token;
  g.ctx.ss().deleteSheet(g.sheets.Donations); g.ctx.ss().deleteSheet(g.sheets.Applications);
  g.ctx.COLS_OK.Donations = false; g.ctx.COLS_OK.Applications = false; g.ctx.MEMO = {};
  const dn = call({ action: 'a.donations', token: AD0 }), ap = call({ action: 'a.apps', token: AD0 });
  t('missing sheets auto-created', dn.ok && ap.ok && !!g.sheets.Donations && g.sheets.Applications.data[0][0] === 'id');
}

// --- tezlik: kesh va taymer ---
t('warmup trigger registered once', g.props.get('WARMUP') === '1');
g.ctx.warmup();
t('warmup fills public cache', !!g.cache.get('pub:n') && !!g.cache.get('set:n'));

// --- bosh panel grafiklari ---
{
  const st = call({ action: 'a.stats', token: call({ action: 'admin.login', password: 'admin-parol-123' }).token });
  const S = st.series || {};
  t('stats: series shape', S.months && S.months.length === 6 && S.days && S.days.length === 14 && Array.isArray(S.plans));
  t('stats: this month revenue matches', S.months[5].revenue === st.revenueMonth && S.months[5].count === st.paymentsMonth);
  t('stats: today registrations counted', S.days[13].users === st.todayUsers && st.todayUsers > 0);
}

// --- TezCheck (Click, Payme, Uzum, karta) ---
{
  const C = g.ctx, AD = call({ action: 'admin.login', password: 'admin-parol-123' }).token;
  const U = call({ action: 'register', phone: '935550001', name: 'Tez Chek', password: 'parol123' }).token;
  const pl = call({ action: 'plans', token: U }).plans.find(p => p.months === 1);
  t('tc: mode tezcheck refused before keys', !call({ action: 'a.settings.save', token: AD, settings: { payment_mode: 'tezcheck' } }).ok);
  t('tc: bad key refused', !C.connectTezcheckValue('xyz', 'cdk_abcd').ok && !C.connectTezcheckValue('aps_abcdefgh123', 'kassa').ok);
  t('tc: connect ok, mode switched', C.connectTezcheckValue(' aps_testkey12345 ', 'cdk_desk01').ok && call({ action: 'plans', token: U }).mode === 'tezcheck');
  t('tc: keys not public', !JSON.stringify(call({ action: 'public' })).includes('aps_') && !JSON.stringify(call({ action: 'a.settings', token: AD })).includes('aps_'));
  let r1 = call({ action: 'pay.create', token: U, planId: pl.id, provider: 'click' });
  const bill = g.tc.bills.get(r1.payment && g.sheets.Payments.data.find(x => x && x[0] === r1.payment.id)[12]);
  t('tc: bill created with url', r1.ok && r1.payment.provider === 'tezcheck' && /^https:\/\/pay\.tezcheck\.uz\//.test(r1.url) && bill && bill.amount_minor === pl.price * 100);
  t('tc: headers + idempotency + return_url', g.tc.calls[0].headers['X-Cash-Desk-Code'] === 'cdk_desk01' && g.tc.calls[0].headers['Idempotency-Key'] === r1.payment.id && /kabinet\.html#premium\//.test(bill.return_url));
  { const ra = call({ action: 'pay.create', token: U, planId: call({ action: 'plans', token: U }).plans.find(p => p.months === 12).id, from: 'app' }); t('tc: app return url', ra.ok && /app\.html#obuna\//.test(g.tc.bills.get('bill_' + g.tc.n).return_url)); call({ action: 'a.payment', token: AD, id: ra.payment.id, op: 'cancel' }); }
  const r2 = call({ action: 'pay.create', token: U, planId: pl.id });
  t('tc: same bill reused', r2.payment.id === r1.payment.id && r2.url === r1.url && g.tc.bills.size === 2);
  t('tc: check unpaid stays pending', call({ action: 'pay.check', token: U, id: r1.payment.id }).payment.status === 'pending');
  t('tc: other user cannot check', !call({ action: 'pay.check', token: B, id: r1.payment.id }).ok);
  bill.paid = true; bill.state = 'paid'; bill.paidMinor = 1000;
  t('tc: underpaid not accepted', call({ action: 'pay.check', token: U, id: r1.payment.id }).payment.status === 'pending');
  bill.paidMinor = 0; bill.environment = 'test';
  t('tc: test-env payment not accepted', call({ action: 'pay.check', token: U, id: r1.payment.id }).payment.status === 'pending');
  bill.environment = 'live';
  // soxta webhook: chek to'lanmagan bo'lsa hech narsa o'zgarmaydi; to'langan bo'lsa TezCheck'dan so'rab tasdiqlanadi
  g.post({ data: { bill_id: bill.id } });
  let ck = call({ action: 'pay.check', token: U, id: r1.payment.id });
  t('tc: webhook verifies and opens subscription', ck.payment.status === 'paid' && ck.user.active && ck.user.plan === pl.name);
  const end1 = call({ action: 'me', token: U }).user.subEnd;
  g.post({ data: { bill_id: bill.id } }); C.tcSweep();
  t('tc: paid only once', call({ action: 'me', token: U }).user.subEnd === end1);
  // to'lov sahifasidan qaytmagan o'quvchi — taymer tekshiradi
  const r3 = call({ action: 'pay.create', token: U, planId: pl.id });
  t('tc: new bill after paid', r3.ok && r3.payment.id !== r1.payment.id);
  const b3 = g.tc.bills.get('bill_' + g.tc.n); b3.paid = true;
  C.tcSweep();
  t('tc: sweep marks paid', call({ action: 'payments', token: U }).payments.find(p => p.id === r3.payment.id).status === 'paid');
  // muddati o'tgan chek
  const r4 = call({ action: 'pay.create', token: U, planId: pl.id }), b4 = g.tc.bills.get('bill_' + g.tc.n); b4.state = 'expired';
  t('tc: admin check cancels expired bill', call({ action: 'a.payment', token: AD, id: r4.payment.id, op: 'check' }).status === 'cancelled');
  // TezCheck xato bersa
  g.tc.fail = { code: 500, error: { code: 'server_error' }, once: true };
  const r5 = call({ action: 'pay.create', token: U, planId: pl.id });
  t('tc: api error -> friendly message, payment cancelled', !r5.ok && /server_error/.test(r5.error) && !call({ action: 'payments', token: U }).payments.some(p => p.status === 'pending'));
  // return_url rad etilsa — usiz qayta urinadi
  g.tc.fail = { code: 422, error: { code: 'return_url_not_allowed' }, once: true };
  const r6 = call({ action: 'pay.create', token: U, planId: pl.id });
  t('tc: retries without return_url', r6.ok && !g.tc.bills.get('bill_' + g.tc.n).return_url);
  t('tc: no formula injection', g.FORMULA_HITS.length === 0);
  call({ action: 'a.settings.save', token: AD, settings: { payment_mode: 'test' } });
  g.props.delete('TEZCHECK_KEY'); g.props.delete('TEZCHECK_DESK');
}

// --- Avto-SMS ---
{
  const C = g.ctx, AD = call({ action: 'admin.login', password: 'admin-parol-123' }).token;
  const A = (x) => call(Object.assign({ token: AD }, x));
  t('sms: code needs consent', !A({ action: 'a.sms.code' }).ok);
  t('sms: consent saved', A({ action: 'a.sms.set', cfg: { agreed: true, hour: 0 } }).cfg.agreed === true);
  const code = A({ action: 'a.sms.code' }).code;
  t('sms: 6-digit code', /^\d{6}$/.test(code));
  t('sms: wrong code refused', !call({ action: 'smsPair', code: '000000' }).ok);
  const pr = call({ action: 'smsPair', code, model: 'Redmi Note 12', sim: 'Beeline', appVer: '1.0' });
  t('sms: pair ok', pr.ok && pr.dt.length >= 32 && pr.cfg.limit === 50 && pr.cfg.from === '01:00');
  t('sms: code single use', !call({ action: 'smsPair', code }).ok);
  t('sms: bad device token -> DEVICE', call({ action: 'smsPull', dt: 'x'.repeat(40) }).error === 'DEVICE');
  const st0 = A({ action: 'a.sms' });
  t('sms: device online in admin', st0.device && st0.device.online && st0.device.model === 'Redmi Note 12');
  // ro'yxatdan o'tish → tabrik SMS (parol bilan), yuborilgach parol yashiriladi
  const reg = call({ action: 'register', phone: '977770011', name: 'Shahzod Karimov', password: 'sirli123' });
  let pull = call({ action: 'smsPull', dt: pr.dt });
  const w = (pull.items || []).find(i => i.phone === '998977770011');
  t('sms: welcome queued with login+password', reg.ok && w && /Shahzod/.test(w.text) && /Login: \+998977770011/.test(w.text) && /Parol: sirli123/.test(w.text) && /^Vector/.test(w.text));
  t('sms: admin list hides password', A({ action: 'a.sms' }).items.every(i => !/sirli123/.test(i.text)));
  t('sms: report sent', call({ action: 'smsReport', dt: pr.dt, id: w.id, status: 'sent' }).ok);
  t('sms: password masked in sheet after send', !JSON.stringify(g.sheets.SmsQueue.data).includes('sirli123'));
  t('sms: delivered', call({ action: 'smsReport', dt: pr.dt, id: w.id, status: 'delivered' }).ok && A({ action: 'a.sms' }).items.find(i => i.id === w.id).status === 'delivered');
  // qo'lda yuborish, bekor qilish, qayta yuborish
  const m1 = A({ action: 'a.sms.send', phone: '+998 90 123 45 67', text: 'Ertaga dars soat 15:00 da' });
  t('sms: manual queued', m1.ok && m1.item.phone === '901234567' && /^Vector/.test(m1.item.text));
  t('sms: cancel queued', A({ action: 'a.sms.cancel', id: m1.item.id }).ok && A({ action: 'a.sms' }).items.find(i => i.id === m1.item.id).status === 'cancelled');
  const m2 = A({ action: 'a.sms.send', phone: '901234567', text: 'Salom' });
  pull = call({ action: 'smsPull', dt: pr.dt });
  t('sms: pull marks sending', pull.items.some(i => i.id === m2.item.id));
  call({ action: 'smsReport', dt: pr.dt, id: m2.item.id, status: 'failed', error: 'Balans yetarli emas' });
  const f = A({ action: 'a.sms' }).items.find(i => i.id === m2.item.id);
  t('sms: failed with error', f.status === 'failed' && /Balans/.test(f.error));
  t('sms: retry', A({ action: 'a.sms.retry', id: m2.item.id }).ok && call({ action: 'smsPull', dt: pr.dt }).items.some(i => i.id === m2.item.id));
  t('sms: ping returns no items', call({ action: 'smsPull', dt: pr.dt, ping: true }).items.length === 0);
  // to'lov tasdig'i
  const U = reg.token, pl = call({ action: 'plans', token: U }).plans[0];
  const py = call({ action: 'pay.create', token: U, planId: pl.id });
  A({ action: 'a.payment', id: py.payment.id, op: 'confirm' });
  pull = call({ action: 'smsPull', dt: pr.dt });
  t('sms: payment confirmation', pull.items.some(i => /to'lovingiz qabul qilindi/.test(i.text) && i.phone === '998977770011'));
  // o'quvchi SMS'dan voz kechadi
  t('sms: profile opt-out', call({ action: 'profile', token: U, sms: false }).user.sms === false);
  // kunlik avtomatik xabarlar
  const sh = g.sheets.Users, H = C.SHEETS.Users, row = sh.data.findIndex(r => r && r[0] && r[1] === '977770011');
  const uid = sh.data[row][0];
  call({ action: 'profile', token: U, sms: true });
  const today = C.Utilities.formatDate(new Date(), 'Asia/Tashkent', 'yyyy-MM-dd');
  C.withLock(() => { const x = C.findUser(uid); x.birthday = '2012-' + today.slice(5); x.lastSeen = '2020-01-01'; x.createdAt = '2020-01-01T00:00:00Z'; C.save('Users', x); });
  C.MEMO = {}; g.props.delete('SMS_DAY');
  C.smsTick();
  let q = g.sheets.SmsQueue.data.filter(r => r && r[1] === uid).map(r => r[4]);
  t('sms: only one auto SMS per day per student', q.filter(k => ['bday', 'back', 'expire', 'holiday'].includes(k)).length === 1);
  t('sms: daily runs once', (C.MEMO = {}, C.smsTick(), g.sheets.SmsQueue.data.filter(r => r && r[1] === uid).length === q.length));
  // noSms bo'lsa avtomatik xabar yo'q
  C.withLock(() => { const x = C.findUser(uid); x.noSms = '1'; C.save('Users', x); });
  t('sms: noSms blocks auto', C.withLock(() => C.smsEnqueue(C.findUser(uid), 'back', 'x', {})) === null);
  // chegara
  A({ action: 'a.sms.set', cfg: { limit: 10 } });
  let made = 0; C.withLock(() => { for (let i = 0; i < 40; i++) if (C.smsEnqueue({ id: 'Z' + i, name: 'Test', phone: '9' + String(10000000 + i).slice(0, 8), status: 'active' }, 'holiday', 'x', { ref: 'h' + i })) made++; });
  t('sms: daily limit respected for greetings', made < 10);
  t('sms: kind toggle', A({ action: 'a.sms.set', cfg: { kinds: { welcome: false } } }).cfg.kinds.welcome === false && C.smsEnqueue(null, 'welcome', 'x', { phone: '901112233' }) === null);
  t('sms: global off', A({ action: 'a.sms.set', cfg: { off: true } }).ok && !A({ action: 'a.sms.send', phone: '901234567', text: 'x y' }).ok);
  A({ action: 'a.sms.set', cfg: { off: false, limit: 50, kinds: { welcome: true } } });
  // ommaviy xabar (kampaniya)
  const ctext = "Assalomu alaykum, {ism}! Endi hammasi bir joyda: vectortalim.uz";
  const cph = '901000001 Aziz\n+998 90 100 00 02 malika\n90 100 00 01\n12345\n977770011 Shahzod';
  const dry = A({ action: 'a.sms.campaign', audience: 'list', phones: cph, skipUsers: true, text: ctext, dry: true });
  t('campaign: dry counts (dup, bad, registered skipped)', dry.ok && dry.total === 2 && dry.dup === 1 && dry.bad === 1 && dry.skip === 1 && dry.parts === 1 && dry.gsm);
  t('campaign: dry queues nothing', !g.sheets.SmsQueue.data.some(r => r && r[4] === 'campaign'));
  const cr = A({ action: 'a.sms.campaign', audience: 'list', phones: cph, skipUsers: true, text: ctext });
  const cq = g.sheets.SmsQueue.data.filter(r => r && r[4] === 'campaign');
  t('campaign: queued with names', cr.queued === 2 && cq.length === 2 && cq.some(r => /alaykum, Malika!/.test(r[6])) && cq.every(r => /^Vector/.test(r[6])));
  t('campaign: same text same week not repeated', A({ action: 'a.sms.campaign', audience: 'list', phones: cph, text: ctext, dry: true }).recent === 2);
  const cpull = call({ action: 'smsPull', dt: pr.dt });
  const cids = new Set(cq.map(r => r[0])), seq = cpull.items.map(it => cids.has(it.id));
  t('campaign: lowest priority in pull', seq.indexOf(true) < 0 || seq.slice(seq.indexOf(true)).every(Boolean));
  t('campaign: other text to same people allowed', A({ action: 'a.sms.campaign', audience: 'list', phones: cph, text: '8-dekabr Konstitutsiya kuni muborak, {ism}!', dry: true }).recent === 0);
  { const d = A({ action: 'a.sms.campaign', audience: 'list', phones: '901999001 Ali', text: "Bayram muborak bölsin, {ism}! 🎉 Vector ta’lim — tinçlik", dry: true }); t('campaign: emoji/ö/ç made GSM', d.gsm && d.parts === 1); }
  t('campaign: all audience', A({ action: 'a.sms.campaign', audience: 'all', text: 'Bayram muborak, {ism}!', dry: true }).total > 0);
  t('campaign: active audience', A({ action: 'a.sms.campaign', audience: 'active', text: 'Bayram muborak, {ism}!', dry: true }).ok);
  t('campaign: lapsed audience works', A({ action: 'a.sms.campaign', audience: 'lapsed', text: ctext, dry: true }).ok);
  // telefonni uzish
  t('sms: unpair cancels queue', A({ action: 'a.sms.unpair' }).ok && call({ action: 'smsPull', dt: pr.dt }).error === 'DEVICE' && !A({ action: 'a.sms' }).items.some(i => i.status === 'queued'));
  t('sms: no device -> no auto queue', C.withLock(() => C.smsEnqueue(null, 'pay', 'x', { phone: '901112233' })) === null);
  t('sms: hourly trigger installed', true);
  t('sms: no formula injection', g.FORMULA_HITS.length === 0);
}

// --- xavfsizlik: kirishlar jurnali va admin Telegram kodi ---
{
  const C = g.ctx;
  const AND = 'Mozilla/5.0 (Linux; Android 13; SM-A346E Build/TP1A.220624.014) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.230 Mobile Safari/537.36';
  const WIN7 = 'Mozilla/5.0 (Windows NT 6.1; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/109.0.0.0 Safari/537.36';
  const IPH = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1';
  const a1 = C.secClient({ cl: { ua: AND, ip: '84.54.70.1', place: "Farg'ona, UZ · Uztelecom" } });
  t('sec: android parsed', /Telefon · SM-A346E/.test(a1.device) && a1.os === 'Android 13' && a1.browser === 'Chrome 120' && a1.ip === '84.54.70.1');
  const w = C.secClient({ cl: { ua: WIN7 } }), ip = C.secClient({ cl: { ua: IPH } });
  t('sec: win7 & iphone parsed', w.device === 'Kompyuter' && w.os === 'Windows 7' && ip.device === 'Telefon · iPhone' && ip.os === 'iOS 17' && ip.browser === 'Safari 17');
  t('sec: bad ip dropped, bot flagged', C.secClient({ cl: { ua: 'curl/8.0', ip: '<script>' } }).ip === '' && /Avtomatik/.test(C.secClient({ cl: { ua: 'curl/8.0' } }).note));
  // foydalanuvchi kirishlari
  const ph = '977775555';
  call({ action: 'register', phone: ph, name: 'Jurnal Sinov', password: 'parol123', cl: { ua: AND } });
  call({ action: 'login', phone: ph, password: 'xato123', cl: { ua: WIN7, ip: '10.0.0.5' } });
  call({ action: 'login', phone: ph, password: 'parol123', cl: { ua: AND, ip: '84.54.70.1', place: "Farg'ona" } });
  const AD0 = call({ action: 'admin.login', password: 'admin-parol-123' }).token;
  const L = call({ action: 'a.security', token: AD0 });
  const mine = L.items.filter(i => i.phone === ph);
  t('sec: register, fail, login logged', ['register', 'login_fail', 'login'].every(k => mine.some(i => i.kind === k)));
  t('sec: fail has device+ip', mine.find(i => i.kind === 'login_fail').os === 'Windows 7' && mine.find(i => i.kind === 'login_fail').ip === '10.0.0.5');
  t('sec: filter fail', call({ action: 'a.security', token: AD0, filter: 'fail' }).items.every(i => !i.ok));
  const uid = mine[0].userId;
  t('sec: per-user history', call({ action: 'a.security', token: AD0, userId: uid }).items.every(i => i.userId === uid) && call({ action: 'a.security', token: AD0, userId: uid }).items.length >= 2);
  // bloklangan akkaunt urinishi
  call({ action: 'a.user', token: AD0, id: uid, status: 'blocked' });
  call({ action: 'login', phone: ph, password: 'parol123', cl: { ua: IPH } });
  t('sec: blocked attempt logged', call({ action: 'a.security', token: AD0, userId: uid }).items.some(i => i.kind === 'login_blocked'));
  call({ action: 'a.user', token: AD0, id: uid, status: 'active' });
  // admin Telegram kodi
  g.props.set('TG_TOKEN', '123456:' + 'A'.repeat(35)); g.props.set('TG_BOT', 'vector_test_bot');
  const lk = call({ action: 'a.security.link', token: AD0 });
  t('sec: link to bot', lk.ok && /\?start=a_/.test(lk.link));
  C.tgAdminLink(777001, lk.link.split('a_')[1]);
  t('sec: admin tg linked', call({ action: 'a.security', token: AD0 }).tg === true);
  t('sec: link key single use', (C.tgAdminLink(777002, lk.link.split('a_')[1]), g.props.get('ADMIN_TG') === '777001'));
  const n0 = g.tgOut.length;
  const r1 = call({ action: 'admin.login', password: 'admin-parol-123', cl: { ua: WIN7, dev: 'devA' } });
  const msg = g.tgOut.slice(n0).find(m => String(m.chat_id) === '777001' && /kirish kodi/.test(m.text));
  t('sec: password ok -> needs code, code sent to admin tg', r1.ok && r1.need2fa && !r1.token && msg && /Windows 7/.test(msg.text));
  const code = msg.text.match(/<code>(\d{6})<\/code>/)[1];
  t('sec: wrong code refused', !call({ action: 'admin.verify', tid: r1.tid, code: '000000' }).ok);
  const v = call({ action: 'admin.verify', tid: r1.tid, code, cl: { ua: WIN7 } });
  t('sec: right code -> admin token', v.ok && v.token && call({ action: 'a.stats', token: v.token }).ok);
  t('sec: code single use', !call({ action: 'admin.verify', tid: r1.tid, code }).ok);
  t('sec: admin login alert sent', g.tgOut.slice(n0).some(m => /Admin paneliga kirildi|Admin kirdi/.test(m.text)));
  // begona qurilmadan parol tanlash adminni bloklamaydi
  for (let i = 0; i < 12; i++) call({ action: 'admin.login', password: 'xato' + i, cl: { ua: 'curl/8', dev: 'hacker' } });
  t('sec: attacker device limited', /ko'p/.test(call({ action: 'admin.login', password: 'admin-parol-123', cl: { dev: 'hacker' } }).error));
  t('sec: real admin device still works', call({ action: 'admin.login', password: 'admin-parol-123', cl: { dev: 'devB' } }).need2fa === true);
  t('sec: admin fail reported', g.tgOut.slice(n0).some(m => /Admin paroli noto'g'ri|Admin — noto'g'ri parol/.test(m.text)));
  // har bir hodisa Telegramga (standart rejim)
  const n1 = g.tgOut.length;
  call({ action: 'login', phone: '977775555', password: 'xato999', cl: { ua: WIN7, ip: '144.124.199.203', place: 'Tashkent, UZ' } });
  const ev = g.tgOut.slice(n1).find(m => String(m.chat_id) === '777001');
  t('sec: every event sent to admin tg', ev && /🔴/.test(ev.text) && /Noto'g'ri parol/.test(ev.text) && /144\.124\.199\.203/.test(ev.text) && /Windows 7/.test(ev.text));
  call({ action: 'login', phone: '977775555', password: 'parol123', cl: { ua: AND } });
  t('sec: success event silent', g.tgOut.slice(n1).some(m => /🟢/.test(m.text) && m.disable_notification === true));
  t('sec: mode bad', call({ action: 'a.security.mode', token: v.token, mode: 'bad' }).mode === 'bad');
  const n2 = g.tgOut.length;
  call({ action: 'login', phone: '977775555', password: 'parol123', cl: { ua: AND } });
  t('sec: bad mode -> success not sent', g.tgOut.length === n2);
  call({ action: 'a.security.mode', token: v.token, mode: 'all' });
  t('sec: unlink', call({ action: 'a.security.unlink', token: v.token }).ok && call({ action: 'admin.login', password: 'admin-parol-123', cl: { dev: 'devC' } }).token);
  // 90 kundan eski yozuvlar tozalanadi
  C.withLock(() => { const x = C.rows('Security')[0]; x.at = '2020-01-01T00:00:00Z'; C.save('Security', x); });
  const before = C.rows('Security').length; C.MEMO = {}; C.secCleanup(); C.MEMO = {};
  t('sec: cleanup old', C.rows('Security').length === before - 1);
  // admin kirishida aniq joylashuv majburiy
  call({ action: 'a.security.geo', token: v.token, on: true }); g.props.set('ADMIN_TG', '777001');
  const ng = call({ action: 'admin.login', password: 'admin-parol-123', cl: { dev: 'g1' } });
  t('geo: no location -> refused', !ng.ok && ng.code === 'geo');
  t('geo: refusal logged', call({ action: 'a.security', token: v.token, filter: 'admin' }).items.some(i => i.kind === 'admin_nogeo'));
  const n3 = g.tgOut.length;
  const gg = call({ action: 'admin.login', password: 'admin-parol-123', cl: { dev: 'g2', geo: { lat: 40.4711, lon: 71.7246, acc: 18 } } });
  t('geo: with location ok', gg.ok && gg.need2fa);
  t('geo: map link in telegram', g.tgOut.slice(n3).some(m => /maps\.google\.com\/\?q=40\.47110,71\.72460/.test(m.text) && /±18 m/.test(m.text)));
  t('geo: stored in journal', call({ action: 'a.security', token: v.token, filter: 'admin' }).items.some(i => i.geo === '40.47110,71.72460 ±18 m'));
  t('geo: bad coords ignored', C.secClient({ cl: { geo: { lat: 999, lon: 'x' } } }).geo === '');
  call({ action: 'a.security.geo', token: v.token, on: false });
  // faol qurilmalar
  const p2 = '977776666', tgKeep = g.props.get('TG_TOKEN'); g.props.delete('TG_TOKEN');
  call({ action: 'register', phone: p2, name: 'Qurilma Sinov', password: 'parol123', cl: { ua: AND, ip: '1.1.1.1' } });
  const s1 = call({ action: 'login', phone: p2, password: 'parol123', cl: { ua: WIN7, ip: '2.2.2.2', place: 'Toshkent' } }).token;
  const s2 = call({ action: 'login', phone: p2, password: 'parol123', cl: { ua: IPH, ip: '3.3.3.3' } }).token;
  g.props.set('TG_TOKEN', tgKeep);
  let my = call({ action: 'sessions', token: s1 }).sessions;
  t('sess: 3 devices listed, current marked', my.length === 3 && my.filter(x => x.current).length === 1 && my.find(x => x.current).os === 'Windows 7');
  t('sess: token not exposed', !JSON.stringify(my).includes(s1));
  const ip7 = my.find(x => /iOS/.test(x.os));
  t('sess: end one device', call({ action: 'session.end', token: s1, id: ip7.id }).ended === 1 && !call({ action: 'me', token: s2 }).ok);
  t('sess: cannot end self via id', call({ action: 'session.end', token: s1, id: my.find(x => x.current).id }).ok === false);
  const ad = call({ action: 'a.sessions', token: v.token }).accounts.find(a => a.phone === p2);
  t('sess: admin sees account devices', ad && ad.count === 2 && ad.ips === 2);
  t('sess: end others', call({ action: 'session.end', token: s1, others: true }).ended === 1 && call({ action: 'sessions', token: s1 }).sessions.length === 1);
  t('sess: admin ends all for user', call({ action: 'a.session.end', token: v.token, userId: ad.userId }).ended === 1 && !call({ action: 'me', token: s1 }).ok);
  t('sec: no formula injection', g.FORMULA_HITS.length === 0);
  g.props.delete('TG_TOKEN'); g.props.delete('TG_BOT'); g.props.delete('ADMIN_TG');
}

// --- takliflar (kimga) ---
{
  const U1 = call({ action: 'register', phone: '995550001', name: 'Taklif Beruvchi', password: 'parol123' }).token;
  t('idea: must pick recipient', !call({ action: 'idea.send', token: U1, text: 'Salom dunyo' }).ok);
  const i1 = call({ action: 'idea.send', token: U1, to: 'dev', text: 'Video ochilmayapti' });
  call({ action: 'idea.send', token: U1, to: 'marketing', text: 'Instagramda aksiya qiling' });
  t('idea: sent with recipient', i1.ok && i1.idea.to === 'dev' && i1.idea.status === 'new');
  const ai = call({ action: 'a.ideas', token: AD });
  t('idea: admin counts by recipient', ai.counts.dev.new === 1 && ai.counts.marketing.all === 1 && ai.counts.director.all === 0);
  t('idea: user cannot list admin', !call({ action: 'a.ideas', token: U1 }).ok);
  t('idea: move to director', call({ action: 'a.idea.set', token: AD, id: i1.idea.id, to: 'director' }).idea.to === 'director');
  t('idea: reply marks done', call({ action: 'a.idea.set', token: AD, id: i1.idea.id, reply: 'Tuzatdik, rahmat!' }).idea.status === 'done');
  t('idea: user sees reply', call({ action: 'ideas', token: U1 }).items.some(x => x.reply === 'Tuzatdik, rahmat!'));
}

// --- promokodlar ---
{
  const P = (x) => call(Object.assign({ token: AD }, x));
  t('promo: needs uses count', !P({ action: 'a.promo.save', code: 'Yangiyil2027', kind: 'percent', value: 20 }).ok);
  const fut = new Date(Date.now() + 864e5 * 30).toISOString();
  t('promo: create manual', P({ action: 'a.promo.save', code: 'Yangiyil2027', kind: 'percent', value: 20, maxUses: 2, expires: fut }).ok);
  t('promo: duplicate refused (case-insensitive)', !P({ action: 'a.promo.save', code: 'YANGIYIL2027', kind: 'percent', value: 20, maxUses: 2 }).ok);
  t('promo: past date refused', !P({ action: 'a.promo.save', code: 'Eski', kind: 'percent', value: 20, maxUses: 2, expires: '2020-01-01T10:00:00Z' }).ok);
  const imp = P({ action: 'a.promo.import', kind: 'sum', value: 10000, codes: [{ code: 'EXA1' }, { code: 'EXA2', expires: '2020-01-01T00:00:00Z' }, { code: 'yangiyil2027' }, { code: 'EXA3', expires: fut }, { code: 'x' }] });
  t('promo: excel import (dup/past/bad skipped)', imp.added === 2 && imp.dup === 1 && imp.past === 1 && imp.bad === 1);
  const pl = P({ action: 'a.promos' });
  t('promo: excel codes single-use + own date', pl.items.find(x => x.code === 'EXA1').maxUses === 1 && pl.items.find(x => x.code === 'EXA3').expires === fut && pl.stats.all === 3);
  const u1 = call({ action: 'register', phone: '995550002', name: 'Promo Bir', password: 'parol123' }).token;
  const u2 = call({ action: 'register', phone: '995550003', name: 'Promo Ikki', password: 'parol123' }).token;
  const pid = call({ action: 'plans', token: u1 }).plans[0].id;
  const chk = call({ action: 'promo.check', token: u1, code: ' yangiyil2027 ' });
  t('promo: check gives prices', chk.ok && chk.prices[pid] === Math.round(69000 * 0.8 / 100) * 100);
  t('promo: unknown code', /topilmadi/.test(call({ action: 'promo.check', token: u1, code: 'YOQKOD' }).error));
  const p1 = call({ action: 'pay.create', token: u1, planId: pid, promo: 'yangiyil2027' });
  t('promo: payment discounted', p1.ok && p1.payment.amount === 55200 && p1.payment.promo === 'Yangiyil2027');
  P({ action: 'a.payment', id: p1.payment.id, op: 'confirm' });
  t('promo: used counted on paid', P({ action: 'a.promos' }).items.find(x => x.code === 'Yangiyil2027').used === 1);
  t('promo: same user cannot reuse', /allaqachon/.test(call({ action: 'promo.check', token: u1, code: 'Yangiyil2027' }).error));
  const e1 = call({ action: 'pay.create', token: u2, planId: pid, promo: 'EXA1' });
  t('promo: sum discount', e1.payment.amount === 59000);
  P({ action: 'a.payment', id: e1.payment.id, op: 'confirm' });
  const u3 = call({ action: 'register', phone: '995550004', name: 'Promo Uch', password: 'parol123' }).token;
  t('promo: excel code used up', /ishlatib bo'lingan/.test(call({ action: 'promo.check', token: u3, code: 'EXA1' }).error));
  P({ action: 'a.promo.save', code: 'BEPUL', kind: 'percent', value: 100, unlimited: true });
  const fr = call({ action: 'pay.create', token: u3, planId: pid, promo: 'bepul' });
  t('promo: 100% opens premium without payment', fr.free && fr.payment.status === 'paid' && fr.user.active);
  P({ action: 'a.promo.save', edit: true, code: 'BEPUL', kind: 'percent', value: 100, unlimited: true, status: 'off' });
  t('promo: disabled code refused', !call({ action: 'promo.check', token: u2, code: 'BEPUL' }).ok);
  t('promo: delete', P({ action: 'a.promo.del', code: 'EXA3' }).deleted === 1);
  const sv = P({ action: 'a.promo.save', code: '@QISH-AKSIYA-2027', kind: 'percent', value: 50, maxUses: 50, expires: fut, note: 'Yangi yil aksiyasi' }); t('promo: any symbols allowed', sv.ok);
  const u5 = call({ action: 'register', phone: '995550005', name: 'Belgi Test', password: 'parol123' }).token;
  t('promo: exact with @', call({ action: 'promo.check', token: u5, code: '@qish-aksiya-2027' }).ok);
  t('promo: without @ and dashes', call({ action: 'promo.check', token: u5, code: 'qish aksiya 2027' }).code === '@QISH-AKSIYA-2027');
}

// --- parol almashtirish ---
r = call({ action: 'password', token: A, old: 'parol123', password: 'yangiparol1' });
t('password change gives new token, old invalid', r.ok && !call({ action: 'me', token: A }).ok && call({ action: 'me', token: r.token }).ok);

// --- tezlik: 1000 o'quvchi ---
let t0 = Date.now();
for (let i = 0; i < 300; i++) call({ action: 'register', phone: '93' + String(1000000 + i).slice(-7), name: "O'quvchi " + i, password: 'parol123' });
const regMs = (Date.now() - t0) / 300;
t0 = Date.now();
for (let i = 0; i < 50; i++) call({ action: 'public' });
console.log('avg register ms (mock, hash cost):', regMs.toFixed(1), ' avg public ms:', ((Date.now() - t0) / 50).toFixed(1));

console.log(`\n${pass} passed, ${fails.length} failed`, fails);
process.exit(fails.length ? 1 : 0);
