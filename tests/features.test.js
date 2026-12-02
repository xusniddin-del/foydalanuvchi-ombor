// Yangi bo'limlar testi: izohlar, chat, o'tkazib yuborishga qarshi, imtihon va sertifikat, TezCheck donat
// node tests/features.test.js
const { createGas } = require('./gas-mock');
const g = createGas();
g.props.set('ADMIN_GEO', '0');
g.ctx.setup();
g.ctx.setAdminPasswordValue('admin-parol-123');
const call = g.call;
let pass = 0; const fails = [];
const t = (name, cond) => { if (cond) pass++; else fails.push(name); console.log((cond ? 'PASS ' : 'FAIL ') + name); };

const AD = call({ action: 'admin.login', password: 'admin-parol-123' }).token;
const A = call({ action: 'register', phone: '901112233', name: 'Ali Valiyev', password: 'parol123' }).token;
const B = call({ action: 'register', phone: '907778899', name: 'Bobur', password: 'parol123' }).token;
const uid = tok => call({ action: 'me', token: tok }).user.id;
call({ action: 'a.user', token: AD, id: uid(A), addDays: 30 });

// --- admin: kursga modul, sertifikat va imtihon ---
const course = call({ action: 'a.courses', token: AD }).courses[0];
const L = course.lessons;
let r = call({ action: 'a.lesson.save', token: AD, lesson: Object.assign({}, L[0], { courseId: course.id, module: "1.1-bo'lim", youtube: 'https://youtu.be/dQw4w9WgXcQ', duration: '10:00', quiz: [{ q: '2+2?', o: ['3', '4'], a: 1 }, { q: '3+3?', o: ['6', '7'], a: 0 }] }) });
t('lesson saved with module', r.ok && call({ action: 'a.courses', token: AD }).courses[0].lessons[0].module === "1.1-bo'lim");
const exam = Array.from({ length: 6 }, (_, i) => ({ q: 'Savol ' + i, o: ['A', 'B', 'C'], a: i % 3 }));
t('exam needs >= 5 questions', !call({ action: 'a.course.save', token: AD, course: Object.assign({}, course, { exam: exam.slice(0, 3) }) }).ok);
r = call({ action: 'a.course.save', token: AD, course: Object.assign({}, course, { exam, certLessons: 1, examPass: 70, aiInfo: 'Kompyuter qismlari: monitor, klaviatura' }) });
t('course saved with exam + cert settings', r.ok);
let cs = call({ action: 'courses', token: A }), co = cs.courses[0];
t('courses: module + cert info, no answers leaked', co.lessons[0].module === "1.1-bo'lim" && co.cert.need === 1 && co.cert.examSize === 6 && !co.cert.ready && !JSON.stringify(cs).includes('"a":'));

t('lesson covers: open lesson has its own YouTube thumbnail, locked ones do not', co.lessons[0].thumb === 'https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg' && co.lessons.slice(1).every(l => l.locked && !l.thumb));

// --- davomiylik: Sheets "18:36" ni vaqtga aylantirgan holatlar ---
const D = g.ctx.durSecs;
t('duration parsing', D('12:30') === 750 && D('50:00') === 3000 && D('1:02:03') === 0 && D('18:36:00') === 1116 && D('12 daqiqa') === 720 && D('1899-12-30T13:18:36.000Z') === 0 && D('1836') === 0 && D('') === 0);
t('time-only sheet cell read as time, not 1899 date', g.ctx.cell(new Date(1899, 11, 30, 18, 36, 0)) === '18:36:00');

r = call({ action: 'a.lesson.save', token: AD, lesson: Object.assign({}, L[1], { courseId: course.id, youtube: 'https://youtu.be/abcdefghijk', duration: '' }) });
t('empty duration filled from the video on save (18:36)', r.ok && call({ action: 'a.courses', token: AD }).courses[0].lessons[1].duration === '18:36');

// --- o'tkazib yuborishga qarshi ---
const lid = co.lessons[0].id;
r = call({ action: 'lesson', token: A, id: lid });
t('lesson open records openedAt', r.ok && g.ctx.rows('Progress').some(p => p.lessonId === lid && p.openedAt));
r = call({ action: 'quiz.check', token: A, id: lid, i: 0, a: 1 });
t('quiz.check blocked right after opening (video not watched)', !r.ok && r.code === 'early');
t('quiz submit blocked too', call({ action: 'quiz', token: A, id: lid, answers: [1, 0] }).code === 'early');
g.ctx.rows('Progress').forEach(p => { if (p.lessonId === lid) { p.openedAt = String(Date.now() - 7 * 60000); g.ctx.save('Progress', p); } });
r = call({ action: 'quiz.check', token: A, id: lid, i: 0, a: 0 });
t('quiz.check after watching: wrong answer reported', r.ok && r.correct === false && r.answer === 1);
r = call({ action: 'quiz.check', token: A, id: lid, i: 0, a: 1 });
t('quiz.check: first answer is locked (no retry trick)', r.ok && r.correct === false && r.chosen === 0);
r = call({ action: 'quiz', token: A, id: lid, answers: [1, 0] });
t('quiz submit uses the locked first answers', r.ok && r.correct === 1 && r.earned === 2);

// --- izohlar ---
r = call({ action: 'review.add', token: A, target: 'course:' + course.id, stars: 4, text: 'Online ekan' });
t('course review added', r.ok);
t('course review needs subscription', call({ action: 'review.add', token: B, target: 'course:' + course.id, stars: 5 }).code === 'nosub');
t('bad stars refused', !call({ action: 'review.add', token: A, target: 'course:' + course.id, stars: 9 }).ok);
t('unknown target refused', !call({ action: 'review.add', token: A, target: 'course:nope', stars: 5 }).ok);
const prod = call({ action: 'shop', token: B }).products[0];
call({ action: 'review.add', token: B, target: 'product:' + prod.id, stars: 5, text: 'Zo\'r' });
call({ action: 'review.add', token: A, target: 'product:' + prod.id, stars: 3 });
r = call({ action: 'reviews', token: B, target: 'product:' + prod.id });
t('product reviews: avg 4.0, count 2, mine', r.avg === 4 && r.count === 2 && r.mine && r.mine.stars === 5);
call({ action: 'review.add', token: B, target: 'product:' + prod.id, stars: 1, text: 'edit' });
t('second review from same user edits, not duplicates', call({ action: 'reviews', token: B, target: 'product:' + prod.id }).count === 2);
const rid = call({ action: 'a.reviews', token: AD }).reviews.find(x => x.text === 'edit').id;
call({ action: 'a.review', token: AD, id: rid, status: 'hidden' });
t('admin hides review', call({ action: 'reviews', token: A, target: 'product:' + prod.id }).count === 1);

// --- chat ---
t('chat needs subscription', call({ action: 'chat.send', token: B, courseId: course.id, text: 'salom' }).code === 'nosub');
r = call({ action: 'chat.send', token: A, courseId: course.id, text: 'Monitor nima?' });
t('chat message saved (AI off → goes to admin)', r.ok && r.messages.length === 1);
let th = call({ action: 'a.chats', token: AD });
t('admin sees thread with unread', th.threads.length === 1 && th.threads[0].unread === 1 && !th.ai);
r = call({ action: 'a.chat', token: AD, userId: uid(A), courseId: course.id });
t('admin opens thread → read', r.messages.length === 1 && call({ action: 'a.chats', token: AD }).threads[0].unread === 0);
call({ action: 'a.chat.send', token: AD, userId: uid(A), courseId: course.id, text: 'Monitor — tasvir chiqaradigan qurilma' });
r = call({ action: 'chat', token: A, courseId: course.id });
t('student sees teacher reply', r.messages.length === 2 && r.messages[1].from === 'admin');
call({ action: 'a.course.save', token: AD, course: Object.assign({}, call({ action: 'a.courses', token: AD }).courses[0], { teacherPhoto: 'https://example.com/ustoz.jpg', exam: undefined }) });
t('teacher photo saved and public', call({ action: 'public' }).courses[0].teacherPhoto === 'https://example.com/ustoz.jpg' && call({ action: 'courses', token: A }).courses[0].teacherPhoto === 'https://example.com/ustoz.jpg');
t('student cannot read other course chat of others', call({ action: 'chat', token: B, courseId: course.id }).messages.length === 0);
t('AI key format validated', !call({ action: 'a.ai.set', token: AD, key: 'xato' }).ok);
r = call({ action: 'a.ai.set', token: AD, key: 'AQ.Ab8bad' + 'x'.repeat(30) });
t('non-working Gemini key refused and not saved', !r.ok && /ishlamadi/.test(r.error || r.message || JSON.stringify(r)) && !call({ action: 'a.ai', token: AD }).on);
r = call({ action: 'a.ai.set', token: AD, key: 'AQ.Ab8good' + 'x'.repeat(30) });
t('Gemini AQ. key connects', r.ok && r.provider === 'Gemini' && call({ action: 'a.ai', token: AD }).model === 'gemini-flash-latest');
r = call({ action: 'chat.send', token: A, courseId: course.id, text: 'Monitor nima uchun kerak?' });
t('AI answers in chat', r.ok && r.messages.length === 2 && r.messages[1].from === 'ai' && /Monitor/.test(r.messages[1].text));
r = call({ action: 'chat.send', token: A, courseId: course.id, text: 'obuna pulini qaytarasizmi?' });
t('AI escalates unknown question to admin', r.messages[1].from === 'ai' && /ustozga/.test(r.messages[1].text) && call({ action: 'a.chats', token: AD }).threads[0].esc);
t('admin AI test', /Monitor/.test(call({ action: 'a.ai.test', token: AD }).answer));
r = call({ action: 'a.ai.set', token: AD, key: 'AQ.Ab8busy' + 'x'.repeat(30) });
t('Gemini 503 (busy) still saves key', r.ok && call({ action: 'a.ai', token: AD }).on);
call({ action: 'a.ai.set', token: AD, key: 'AQ.Ab8goodlite' + 'x'.repeat(30) });
t('busy model → falls back to another model', /Monitor/.test(call({ action: 'a.ai.test', token: AD }).answer));
t('Claude key also supported', call({ action: 'a.ai.set', token: AD, key: 'sk-ant-good' + 'x'.repeat(30) }).provider === 'Claude');
r = call({ action: 'kiber', token: A, text: 'Parolimni kimga aytsam bo\'ladi?' });
t('kiber answers with emotion tag stripped', r.ok && r.emotion === 'alert' && /Parolingizni/.test(r.text) && !/\[/.test(r.text));
call({ action: 'a.ai.set', token: AD, key: 'AQ.Ab8good' + 'x'.repeat(30) });
r = call({ action: 'kiber.tts', token: A, text: 'Salom!' });
t('kiber voice (Gemini TTS) returns audio', r.ok && r.audio && /rate=24000/.test(r.mime));
call({ action: 'a.ai.set', token: AD, off: true });
t('kiber without AI gives friendly fallback', /Kiber Security/.test(call({ action: 'kiber', token: A, text: 'salom' }).text));

// --- imtihon va sertifikat ---
t('exam locked for unsubscribed', call({ action: 'exam', token: B, courseId: course.id }).code === 'nosub');
cs = call({ action: 'courses', token: A }); co = cs.courses[0];
t('cert ready after 1 lesson (certLessons=1)', co.cert.ready && co.watched === 1);
r = call({ action: 'exam', token: A, courseId: course.id });
t('exam questions without answers', r.ok && r.questions.length === 6 && !JSON.stringify(r).includes('"a":'));
r = call({ action: 'exam.submit', token: A, courseId: course.id, answers: [0, 0, 0, 0, 0, 0] });
t('exam failed (2/6) → no cert', r.ok && !r.passed && r.correct === 2 && !r.cert);
r = call({ action: 'exam.submit', token: A, courseId: course.id, answers: exam.map(q => q.a) });
t('exam passed → cert 100001', r.ok && r.passed && r.fresh && r.cert.num === '100001');
r = call({ action: 'exam.submit', token: A, courseId: course.id, answers: exam.map(q => q.a) });
t('passing again does not issue second cert', r.ok && !r.fresh && call({ action: 'certs', token: A }).certs.length === 1);
t('courses shows cert number', call({ action: 'courses', token: A }).courses[0].cert.num === '100001');
r = call({ action: 'cert.verify', id: '100001' });
t('public verify: valid, no phone', r.found && r.cert.valid && r.cert.name === 'Ali Valiyev' && r.cert.percent === 100 && !JSON.stringify(r).includes('901112233'));
t('public verify: unknown id', call({ action: 'cert.verify', id: '999999' }).found === false);
const cid = call({ action: 'a.certs', token: AD }).certs[0].id;
call({ action: 'a.cert', token: AD, id: cid, status: 'revoked' });
t('revoked cert shows invalid', call({ action: 'cert.verify', id: '100001' }).cert.valid === false && call({ action: 'certs', token: A }).certs.length === 0);

// --- TezCheck donat ---
r = call({ action: 'donate', token: B, amount: 50000 });
t('donate without TezCheck needs receipt', !r.ok);
g.ctx.connectTezcheckValue('aps_testkey12345', 'cdk_desk01');
t('public shows tezcheck flag', call({ action: 'public' }).settings.tezcheck === true);
r = call({ action: 'donate', token: B, amount: 50000, note: 'Rahmat!' });
t('donate creates TezCheck bill', r.ok && /^https?:/.test(r.url) && r.id);
const did = r.id;
t('donate pending before payment', call({ action: 'donate.check', token: B, id: did }).status === 'kutilmoqda');
const bill = g.tc.bills.get('bill_' + g.tc.n); bill.paid = true; bill.state = 'paid';
r = call({ action: 'donate.check', token: B, id: did });
t('donate confirmed after payment', r.status === 'tasdiq' && r.amount === 50000);
t('other user cannot check donation', !call({ action: 'donate.check', token: A, id: did }).ok);
const dl = call({ action: 'a.donations', token: AD });
t('admin sees TezCheck donation in total', dl.total === 50000 && dl.donations[0].provider === 'tezcheck' && dl.donations[0].note === 'Rahmat!');

console.log(`\n${pass} passed, ${fails.length} failed`, fails);
process.exit(fails.length ? 1 : 0);
