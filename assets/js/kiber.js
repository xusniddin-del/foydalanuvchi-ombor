/* Kiber Security — Vector'ning gologramma yordamchisi (ramkasiz, jonli).
 * Qahramon qismlarga bo'lingan (tana, bosh, dum) va canvas'da jonlantiriladi:
 *  - gapirganda og'zi ovozga mos ochiladi, boshi qimirlaydi; ko'z qisib turadi; dum likillaydi
 *  - kayfiyat: happy, think, alert, sad, wave
 *  - gologramma: ko'k nur, skaner chiziqlari, miltillash, "glitch", proyektor nuri
 * Qahramonni sudrab ko'chirish, ◢ tutqichdan tortib kattalashtirish/kichraytirish mumkin (eslab qolinadi).
 * Kerak: assets/js/api.js (VX), backend: kiber, kiber.tts
 */
(function () {
  'use strict';
  if (window.KiberSec || !window.VX || !VX.token()) return;
  var P = 'assets/img/kiber/', K = 'vx_kiber2';
  // qismlar va nuqtalar (p-*.webp, 283×640)
  var R = { w: 283, h: 640, head: [121.8, 187.4], tail: [219.5, 437.3], eyes: [[93.7, 116.9], [149.8, 108.9]], eyeR: [12, 13.6], mouth: [123.4, 159.4] };
  var CSS = '' +
    '.kb-fab{position:fixed;right:18px;bottom:var(--kb-b,18px);z-index:9998;width:64px;height:64px;border-radius:50%;border:0;padding:0;cursor:pointer;background:radial-gradient(circle at 50% 35%,#163a7a,#061431);box-shadow:0 0 0 2px rgba(92,225,255,.6),0 0 24px rgba(92,225,255,.55);overflow:hidden;animation:kbPulse 2.6s ease-in-out infinite}' +
    '.kb-fab[hidden]{display:none}' +
    '.kb-fab img{width:100%;height:100%;object-fit:cover;object-position:50% 8%;transform:scale(1.25) translateY(10%)}' +
    '@keyframes kbPulse{50%{box-shadow:0 0 0 3px rgba(92,225,255,.9),0 0 36px rgba(92,225,255,.8)}}' +
    '.kb{position:fixed;z-index:9999;width:var(--w);height:var(--h);touch-action:none;user-select:none;-webkit-user-select:none;font-family:Inter,system-ui,sans-serif}' +
    '.kb[hidden]{display:none}' +
    '.kb canvas{position:absolute;left:0;bottom:calc(var(--h)*.04);width:100%;height:94%;cursor:grab;z-index:2;transform-origin:50% 100%}' +
    '.kb canvas:active{cursor:grabbing}' +
    '.kb.show canvas{animation:kbIn .9s cubic-bezier(.2,.9,.3,1.2) both}' +
    '@keyframes kbIn{0%{transform:scaleY(.02) scaleX(1.4);opacity:0;filter:brightness(3)}35%{opacity:1}60%{transform:scaleY(1.06) scaleX(.97)}100%{transform:none;filter:none}}' +
    '.kb.hide canvas{animation:kbOut .35s ease-in both}@keyframes kbOut{to{transform:scaleY(.02) scaleX(1.3);opacity:0;filter:brightness(3)}}' +
    '.kb-base{position:absolute;left:50%;bottom:0;width:86%;height:calc(var(--h)*.075);transform:translateX(-50%);border-radius:50%;z-index:1;' +
      'background:radial-gradient(ellipse at 50% 50%,rgba(170,245,255,.95) 0,rgba(92,225,255,.55) 30%,rgba(30,99,240,.25) 55%,transparent 70%);box-shadow:0 0 40px rgba(92,225,255,.5);animation:kbBase 2.4s ease-in-out infinite}' +
    '.kb-base::after{content:"";position:absolute;inset:22% 18%;border-radius:50%;border:2px solid rgba(200,250,255,.7);animation:kbRing 2.4s linear infinite}' +
    '@keyframes kbBase{50%{opacity:.75}}@keyframes kbRing{from{transform:scale(.6);opacity:1}to{transform:scale(1.25);opacity:0}}' +
    '.kb-beam{position:absolute;left:50%;bottom:calc(var(--h)*.035);width:96%;height:92%;transform:translateX(-50%);z-index:0;pointer-events:none;' +
      'background:linear-gradient(0deg,rgba(92,225,255,.28),rgba(92,225,255,.04) 70%,transparent);clip-path:polygon(38% 100%,62% 100%,100% 0,0 0);animation:kbBeam 3s ease-in-out infinite}' +
    '@keyframes kbBeam{50%{opacity:.55}}' +
    '.kb-say{position:absolute;right:calc(100% - 18px);top:4%;width:min(260px,62vw);max-height:46%;overflow:auto;z-index:3;padding:10px 13px;border-radius:16px 16px 4px 16px;color:#E6FBFF;font-size:14px;line-height:1.45;white-space:pre-wrap;user-select:text;-webkit-user-select:text;' +
      'background:rgba(4,22,52,.8);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);border:1px solid rgba(92,225,255,.55);box-shadow:0 0 20px rgba(92,225,255,.35);transform-origin:100% 100%;animation:kbPop .3s ease both}' +
    '.kb.left .kb-say{right:auto;left:calc(100% - 18px);border-radius:16px 16px 16px 4px;transform-origin:0 100%}' +
    '.kb-say:empty{display:none}.kb-say small{display:block;color:#8FD8EE;font-size:11px;margin-bottom:2px;font-weight:600}' +
    '@keyframes kbPop{from{transform:scale(.7);opacity:0}}' +
    '.kb-in{position:absolute;top:calc(100% + 8px);left:50%;transform:translateX(-50%);width:max(250px,110%);display:flex;gap:6px;z-index:3}' +
    '.kb-in input{flex:1;min-width:0;height:40px;border-radius:20px;border:1px solid rgba(92,225,255,.55);background:rgba(4,18,44,.85);color:#fff;padding:0 14px;font:400 14px Inter,sans-serif;box-shadow:0 0 14px rgba(92,225,255,.3)}' +
    '.kb-in input::placeholder{color:#8DBFD0}.kb-in input:focus{outline:none;border-color:#5CE1FF}' +
    '.kb-in button,.kb-tools button{width:40px;height:40px;flex:none;border-radius:50%;border:1px solid rgba(92,225,255,.5);cursor:pointer;background:rgba(4,18,44,.85);color:#DDF8FF;font-size:16px;display:grid;place-items:center}' +
    '.kb-in [type=submit]{background:#1E63F0;border-color:#1E63F0}.kb-in .mic.on{background:#E5484D;animation:kbPulse 1s infinite}.kb-in [hidden]{display:none}' +
    '.kb-tools{position:absolute;top:0;right:-6px;display:flex;flex-direction:column;gap:6px;z-index:3;opacity:0;transition:opacity .2s}' +
    '.kb.left .kb-tools{right:auto;left:-6px}.kb:hover .kb-tools,.kb:focus-within .kb-tools{opacity:1}' +
    '.kb-tools button{width:30px;height:30px;font-size:13px}' +
    '.kb-rs{position:absolute;right:-4px;bottom:-4px;width:26px;height:26px;z-index:4;cursor:nwse-resize;border-radius:8px;display:grid;place-items:center;color:#5CE1FF;font-size:16px;opacity:0;transition:opacity .2s;text-shadow:0 0 6px #5CE1FF}' +
    '.kb:hover .kb-rs{opacity:1}' +
    '@media (hover:none){.kb-tools,.kb-rs{opacity:1}}' +
    '@media (prefers-reduced-motion:reduce){.kb-fab,.kb-base,.kb-beam,.kb.show canvas{animation:none!important}}';

  var st = { x: null, y: null, h: 360, open: false, mute: false };
  try { Object.assign(st, JSON.parse(localStorage.getItem(K) || '{}')); } catch (_) {}
  function keep() { try { localStorage.setItem(K, JSON.stringify(st)); } catch (_) {} }
  function uname() { try { return (JSON.parse(localStorage.getItem('vx_me') || '{}').name || '').split(' ')[0]; } catch (_) { return ''; } }
  function el(h) { var d = document.createElement('div'); d.innerHTML = h; return d.firstChild; }

  var s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s);
  var fab = el('<button class="kb-fab" type="button" aria-label="Kiber Security yordamchisi"><img src="' + P + 'happy.webp" alt=""></button>');
  var box = el('<section class="kb" role="dialog" aria-label="Kiber Security" hidden>' +
    '<div class="kb-beam"></div><div class="kb-base"></div><canvas aria-label="Kiber Security"></canvas>' +
    '<div class="kb-say" aria-live="polite"></div>' +
    '<div class="kb-tools"><button type="button" data-x aria-label="Yopish">✕</button><button type="button" data-mute aria-label="Ovoz">🔊</button></div>' +
    '<form class="kb-in"><input name="q" maxlength="600" autocomplete="off" placeholder="Kiber Security\'dan so\'rang..." aria-label="Savol"><button type="button" class="mic" aria-label="Ovoz bilan so\'rash" hidden>🎤</button><button type="submit" aria-label="Yuborish">➤</button></form>' +
    '<div class="kb-rs" aria-label="O\'lchamni o\'zgartirish" title="Tortib kattalashtiring">◢</div></section>');
  document.body.appendChild(fab); document.body.appendChild(box);
  var cv = box.querySelector('canvas'), ctx = cv.getContext('2d'), say = box.querySelector('.kb-say'), f = box.querySelector('form'), inp = f.q, mic = box.querySelector('.mic'), muteB = box.querySelector('[data-mute]');

  // ---------- qismlarni yuklash ----------
  var parts = {}, ready = 0;
  ['body', 'head', 'tail'].forEach(function (n) { var i = new Image(); i.onload = function () { ready++; }; i.src = P + 'p-' + n + '.webp'; parts[n] = i; });
  var off = document.createElement('canvas'), oc = off.getContext('2d');

  // ---------- holat ----------
  var A = { emo: 'idle', emoUntil: 0, amp: 0, talkUntil: 0, blink: 0, nextBlink: 0, glitch: 0, raf: 0, t0: performance.now() };
  var audio = null, actx = null, an = null, buf = null;

  function size() {
    var vw = innerWidth, vh = innerHeight;
    st.h = Math.max(220, Math.min(st.h, vh - 120, 760));
    var w = Math.round(st.h * R.w / R.h * 1.18);
    if (st.x === null || st.y === null) { st.x = vw - w - 24; st.y = vh - st.h - 90; }
    var half = Math.max(0, (Math.max(250, w * 1.1) - w) / 2);   // pastdagi yozish joyi ham ekranda qolsin
    st.x = Math.max(8 + half, Math.min(st.x, vw - w - 8 - half)); st.y = Math.max(8, Math.min(st.y, vh - st.h - 60));
    box.style.cssText = 'left:' + st.x + 'px;top:' + st.y + 'px;--w:' + w + 'px;--h:' + st.h + 'px';
    box.classList.toggle('left', st.x < 290);
    var dpr = Math.min(2, window.devicePixelRatio || 1), cw = Math.round(w * dpr), ch = Math.round(st.h * 0.94 * dpr);
    if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; off.width = cw; off.height = ch; }
  }

  function emo(e, ms) { A.emo = e || 'idle'; A.emoUntil = e && e !== 'think' ? performance.now() + (ms || (e === 'alert' || e === 'sad' ? 5000 : 3200)) : 0; }

  // ---------- chizish ----------
  function frame(now) {
    A.raf = requestAnimationFrame(frame);
    if (box.hidden || ready < 3) return;
    var t = (now - A.t0) / 1000, e = A.emo;
    if (A.emoUntil && now > A.emoUntil) { A.emo = 'idle'; e = 'idle'; }
    // ovoz balandligi (og'iz uchun)
    var target = 0;
    if (an && audio && !audio.paused) { an.getByteTimeDomainData(buf); var m = 0; for (var i = 0; i < buf.length; i += 4) m = Math.max(m, Math.abs(buf[i] - 128)); target = Math.min(1, m / 48); }
    else if (now < A.talkUntil) target = 0.35 + 0.45 * Math.abs(Math.sin(t * 13)) * (0.6 + 0.4 * Math.sin(t * 3.1));
    A.amp += (target - A.amp) * 0.35;
    // ko'z qisish
    if (now > A.nextBlink) { A.blink = now; A.nextBlink = now + 2500 + Math.random() * 3500; }
    var bl = Math.max(0, 1 - Math.abs(now - A.blink - 70) / 70); if (e === 'sad') bl = Math.max(bl, .35); if (e === 'think') bl = Math.max(bl, .15);

    var W = cv.width, H = cv.height, k = H / R.h, ox = (W - R.w * k) / 2;
    var bob = Math.sin(t * 2.1) * 4 * k, hop = 0, headA = Math.sin(t * 1.3) * 1.2, tailA = Math.sin(t * 3) * 4, headY = 0;
    if (e === 'happy') { hop = -Math.abs(Math.sin(t * 7)) * 10 * k; tailA = Math.sin(t * 16) * 11; headA = Math.sin(t * 7) * 3; }
    if (e === 'wave') { headA = Math.sin(t * 9) * 6; tailA = Math.sin(t * 18) * 12; hop = -Math.abs(Math.sin(t * 9)) * 5 * k; }
    if (e === 'think') { headA = -5 + Math.sin(t * 1.5) * 1.5; tailA = Math.sin(t * 1.5) * 3; }
    if (e === 'alert') { headA = Math.sin(t * 30) * 1.5; tailA = 6 + Math.sin(t * 24) * 2; bob += Math.sin(t * 40) * 1.5 * k; }
    if (e === 'sad') { headA = 4; headY = 4 * k; tailA = -6; bob *= .3; }
    if (A.amp > .05) headA += Math.sin(t * 11) * 2 * A.amp;

    oc.setTransform(1, 0, 0, 1, 0, 0); oc.clearRect(0, 0, W, H);
    oc.setTransform(k, 0, 0, k, ox, bob + hop);
    // dum
    oc.save(); oc.translate(R.tail[0], R.tail[1]); oc.rotate(tailA * Math.PI / 180); oc.drawImage(parts.tail, -R.tail[0], -R.tail[1]); oc.restore();
    oc.drawImage(parts.body, 0, 0);
    // bosh + yuz harakati
    oc.save(); oc.translate(R.head[0], R.head[1] + headY / k); oc.rotate(headA * Math.PI / 180); oc.translate(-R.head[0], -R.head[1]);
    oc.drawImage(parts.head, 0, 0);
    if (bl > 0) R.eyes.forEach(function (p) {
      var g = oc.createLinearGradient(0, p[1] - R.eyeR[1], 0, p[1] + R.eyeR[1]); g.addColorStop(0, '#c1906a'); g.addColorStop(1, '#eccdb2');
      oc.fillStyle = g; oc.beginPath(); oc.ellipse(p[0], p[1] - R.eyeR[1] * (1 - bl), R.eyeR[0] + 1.5, R.eyeR[1] * bl + 1, 0, 0, Math.PI * 2); oc.fill();
    });
    if (A.amp > .04) {
      var mw = 9 + 3 * A.amp, mh = 1 + 9 * A.amp, mx = R.mouth[0], my = R.mouth[1] + 2;
      oc.fillStyle = '#3a1712'; oc.beginPath(); oc.ellipse(mx, my + mh / 2, mw, mh, 0, 0, Math.PI * 2); oc.fill();
      oc.fillStyle = '#e07a86'; oc.beginPath(); oc.ellipse(mx, my + mh * 1.05, mw * .62, mh * .45, 0, 0, Math.PI * 2); oc.fill();
    }
    oc.restore();
    oc.setTransform(1, 0, 0, 1, 0, 0);
    // gologramma: ko'k nur, skaner chiziqlari
    oc.globalCompositeOperation = 'source-atop';
    var tint = e === 'alert' ? 'rgba(255,70,90,' : 'rgba(70,200,255,';
    oc.fillStyle = tint + '0.30)'; oc.fillRect(0, 0, W, H);
    var gl = oc.createLinearGradient(0, 0, 0, H); gl.addColorStop(0, tint + '0.25)'); gl.addColorStop(.5, 'rgba(255,255,255,0)'); gl.addColorStop(1, tint + '0.35)');
    oc.fillStyle = gl; oc.fillRect(0, 0, W, H);
    var sweep = ((t * .35) % 1.4 - .2) * H; oc.fillStyle = 'rgba(200,250,255,.22)'; oc.fillRect(0, sweep, W, 10 * k);
    oc.globalCompositeOperation = 'destination-out';
    var step = Math.max(3, Math.round(3 * k)), sh = (t * 30) % step;
    oc.fillStyle = 'rgba(0,0,0,.28)'; for (var y = sh; y < H; y += step) oc.fillRect(0, y, W, Math.max(1, step / 3));
    oc.globalCompositeOperation = 'source-over';

    ctx.clearRect(0, 0, W, H);
    var flick = Math.random() < .015 ? .55 : 1;
    ctx.globalAlpha = .9 * flick; ctx.shadowColor = e === 'alert' ? 'rgba(255,80,90,.9)' : 'rgba(92,225,255,.9)'; ctx.shadowBlur = 18 * k;
    ctx.drawImage(off, 0, 0); ctx.shadowBlur = 0;
    // glitch: vaqti-vaqti bilan gorizontal bo'lak siljiydi
    if (now > A.glitch + 2600 + Math.random() * 3000 || e === 'alert' && Math.random() < .08) A.glitch = now;
    if (now - A.glitch < 140) { var gy = Math.random() * H * .9, gh = (6 + Math.random() * 22) * k; ctx.globalAlpha = .9; ctx.drawImage(off, 0, gy, W, gh, (Math.random() - .5) * 18 * k, gy, W, gh); }
    ctx.globalAlpha = 1;
  }

  // ---------- matn va ovoz ----------
  function show(text, who) { say.innerHTML = text ? (who ? '<small>' + VX.esc(who) + '</small>' : '') + VX.esc(text) : ''; say.style.animation = 'none'; void say.offsetWidth; say.style.animation = ''; say.scrollTop = 0; }
  function paintMute() { muteB.textContent = st.mute ? '🔇' : '🔊'; muteB.setAttribute('aria-pressed', st.mute); }
  function wav(b64, mime) {
    var rate = Number((/rate=(\d+)/.exec(mime || '') || [])[1]) || 24000, bin = atob(b64), n = bin.length, ab = new ArrayBuffer(44 + n), v = new DataView(ab);
    function w(o, x) { for (var i = 0; i < x.length; i++) v.setUint8(o + i, x.charCodeAt(i)); }
    w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n, true);
    for (var i = 0; i < n; i++) v.setUint8(44 + i, bin.charCodeAt(i));
    return URL.createObjectURL(new Blob([ab], { type: 'audio/wav' }));
  }
  function stopVoice() { if (audio) { audio.pause(); URL.revokeObjectURL(audio.src); audio = null; } A.talkUntil = 0; }
  function speak(text) {
    stopVoice(); if (!text) return;
    var fake = function () { A.talkUntil = performance.now() + Math.min(9000, 900 + text.length * 55); };
    if (st.mute) { fake(); return; }
    A.talkUntil = performance.now() + 2500;   // ovoz kelguncha ham og'zi qimirlab turadi
    VX.call('kiber.tts', { text: text }).then(function (r) {
      if (!r.audio || st.mute || box.hidden) { fake(); return; }
      audio = new Audio(wav(r.audio, r.mime));
      try {
        actx = actx || new (window.AudioContext || window.webkitAudioContext)();
        var src = actx.createMediaElementSource(audio); an = actx.createAnalyser(); an.fftSize = 512; buf = new Uint8Array(an.fftSize);
        src.connect(an); an.connect(actx.destination); if (actx.state === 'suspended') actx.resume();
      } catch (_) { an = null; }
      audio.onended = function () { A.talkUntil = 0; };
      audio.play().then(function () { A.talkUntil = 0; }).catch(fake);
    }).catch(fake);
  }

  var hist = [];
  function ask(q) {
    q = String(q || '').trim(); if (!q) return;
    inp.value = ''; stopVoice(); show(q, 'Siz'); emo('think');
    VX.call('kiber', { text: q, history: hist }).then(function (r) {
      hist.push({ from: 'me', text: q }, { from: 'kb', text: r.text }); hist = hist.slice(-8);
      emo(r.emotion); show(r.text, 'Kiber Security'); speak(r.text);
    }).catch(function (e) { emo('sad'); show(e.message || "Xatolik. Qayta urinib ko'ring.", 'Kiber Security'); });
  }

  function open(auto) {
    st.open = true; keep(); box.hidden = false; fab.hidden = true; size();
    box.classList.remove('hide'); box.classList.add('show'); setTimeout(function () { box.classList.remove('show'); }, 1000);
    if (!A.raf) A.raf = requestAnimationFrame(frame);
    if (!say.textContent) {
      var hi = 'Salom' + (uname() ? ', ' + uname() : '') + "! Men Kiber Security — Vector'ning qo'riqchisiman. Sayt, kurslar yoki xavfsizlik haqida so'rang!";
      show(hi, 'Kiber Security'); emo('wave', 3500);
      if (auto !== true) speak(hi); else A.talkUntil = performance.now() + 2500;
    }
  }
  function close() {
    st.open = false; keep(); stopVoice(); box.classList.add('hide');
    setTimeout(function () { box.hidden = true; box.classList.remove('hide'); fab.hidden = false; cancelAnimationFrame(A.raf); A.raf = 0; }, 340);
  }
  fab.onclick = function () { open(); };
  box.querySelector('[data-x]').onclick = close;
  muteB.onclick = function () { st.mute = !st.mute; keep(); paintMute(); if (st.mute && audio) { audio.pause(); } };
  f.onsubmit = function (e) { e.preventDefault(); ask(inp.value); };

  // ---------- ovozli so'rov ----------
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SR) {
    mic.hidden = false; var rec = null;
    mic.onclick = function () {
      if (rec) { rec.stop(); return; }
      stopVoice(); rec = new SR(); rec.lang = 'uz-UZ'; rec.interimResults = true;
      mic.classList.add('on'); emo('think'); show('Eshityapman…', 'Kiber Security');
      rec.onresult = function (e) { var x = ''; for (var i = 0; i < e.results.length; i++) x += e.results[i][0].transcript; inp.value = x; if (e.results[e.results.length - 1].isFinal) { rec.stop(); ask(x); } };
      rec.onerror = function () { show("Ovozni eshitmadim. Mikrofonga ruxsat bering yoki yozib so'rang.", 'Kiber Security'); emo('sad'); };
      rec.onend = function () { mic.classList.remove('on'); rec = null; if (A.emo === 'think' && !inp.value) emo(''); };
      try { rec.start(); } catch (_) { mic.classList.remove('on'); rec = null; }
    };
  }

  // ---------- sudrash va o'lcham ----------
  function drag(handle, fn, click) {
    handle.addEventListener('pointerdown', function (e) {
      e.preventDefault(); var sx = e.clientX, sy = e.clientY, o = { x: st.x, y: st.y, h: st.h }, moved = false;
      handle.setPointerCapture(e.pointerId);
      function mv(ev) { var dx = ev.clientX - sx, dy = ev.clientY - sy; if (Math.abs(dx) + Math.abs(dy) > 4) moved = true; fn(o, dx, dy); size(); }
      function up() { handle.removeEventListener('pointermove', mv); handle.removeEventListener('pointerup', up); handle.removeEventListener('pointercancel', up); keep(); if (!moved && click) click(); }
      handle.addEventListener('pointermove', mv); handle.addEventListener('pointerup', up); handle.addEventListener('pointercancel', up);
    });
  }
  drag(cv, function (o, dx, dy) { st.x = o.x + dx; st.y = o.y + dy; }, function () { emo('happy', 1600); inp.focus(); });
  drag(box.querySelector('.kb-rs'), function (o, dx, dy) { st.h = o.h + Math.max(dx, dy) * 1.4; });
  box.addEventListener('wheel', function (e) { if (!e.ctrlKey) return; e.preventDefault(); st.h -= e.deltaY * .5; size(); keep(); }, { passive: false });
  addEventListener('resize', function () { if (!box.hidden) size(); });

  paintMute();
  if (st.open) open(true);
  window.KiberSec = { open: open, close: close, ask: ask, emo: emo };
})();
