/* Kiber Security — Vector'ning gologramma yordamchisi.
 * Ekranda gologramma oynasi: savolni yozish yoki aytish mumkin, AI javob beradi va ovoz bilan o'qib beradi.
 * Oynani sudrab ko'chirish va burchagidan tortib kattalashtirish/kichraytirish mumkin (joyi eslab qolinadi).
 * Kerak: assets/js/api.js (VX), backend: kiber, kiber.tts
 */
(function () {
  'use strict';
  if (window.KiberSec || !window.VX || !VX.token()) return;
  var IMG = 'assets/img/kiber/kiber.webp', HEAD = 'assets/img/kiber/happy.webp', K = 'vx_kiber';
  var CSS = '' +
    '.kb-fab{position:fixed;right:18px;bottom:var(--kb-b,18px);z-index:9998;width:64px;height:64px;border-radius:50%;border:0;padding:0;cursor:pointer;background:radial-gradient(circle at 50% 35%,#163a7a,#061431);box-shadow:0 0 0 2px rgba(92,225,255,.6),0 0 24px rgba(92,225,255,.55),0 10px 24px rgba(0,0,0,.35);overflow:hidden;animation:kbPulse 2.6s ease-in-out infinite}' +
    '.kb-fab img{width:100%;height:100%;object-fit:cover;object-position:50% 8%;transform:scale(1.25) translateY(10%)}' +
    '.kb-fab:hover{transform:translateY(-2px)}' +
    '@keyframes kbPulse{0%,100%{box-shadow:0 0 0 2px rgba(92,225,255,.6),0 0 18px rgba(92,225,255,.45),0 10px 24px rgba(0,0,0,.35)}50%{box-shadow:0 0 0 3px rgba(92,225,255,.9),0 0 34px rgba(92,225,255,.75),0 10px 24px rgba(0,0,0,.35)}}' +
    '.kb{position:fixed;z-index:9999;display:flex;flex-direction:column;color:#DDF8FF;font-family:Inter,system-ui,sans-serif;border-radius:22px;background:linear-gradient(180deg,rgba(6,22,52,.82),rgba(3,12,30,.9));-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);border:1px solid rgba(92,225,255,.45);box-shadow:0 0 30px rgba(92,225,255,.35),inset 0 0 40px rgba(92,225,255,.08);overflow:hidden;min-width:260px;min-height:380px;touch-action:none}' +
    '.kb[hidden]{display:none}' +
    '.kb::before{content:"";position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(180deg,rgba(92,225,255,.06) 0 1px,transparent 1px 4px);animation:kbScan 6s linear infinite;z-index:3}' +
    '@keyframes kbScan{to{background-position:0 120px}}' +
    '.kb-h{display:flex;align-items:center;gap:8px;padding:10px 12px;cursor:grab;user-select:none;border-bottom:1px solid rgba(92,225,255,.2);position:relative;z-index:4}' +
    '.kb-h:active{cursor:grabbing}' +
    '.kb-h b{flex:1;font-size:14px;letter-spacing:.06em;text-transform:uppercase;text-shadow:0 0 8px rgba(92,225,255,.8)}' +
    '.kb-h i{width:8px;height:8px;border-radius:50%;background:#3CFFB0;box-shadow:0 0 8px #3CFFB0}' +
    '.kb-h button{width:30px;height:30px;border-radius:9px;border:0;background:rgba(92,225,255,.12);color:#DDF8FF;cursor:pointer;display:grid;place-items:center;font-size:15px}' +
    '.kb-h button:hover{background:rgba(92,225,255,.25)}' +
    '.kb-stage{position:relative;flex:1;min-height:120px;display:flex;align-items:flex-end;justify-content:center;overflow:hidden}' +
    '.kb-stage::after{content:"";position:absolute;bottom:6px;left:50%;width:62%;height:26px;transform:translateX(-50%);border-radius:50%;background:radial-gradient(ellipse,rgba(92,225,255,.75),rgba(92,225,255,.15) 60%,transparent 70%);filter:blur(1px)}' +
    '.kb-beam{position:absolute;bottom:14px;left:50%;width:70%;height:92%;transform:translateX(-50%);background:linear-gradient(0deg,rgba(92,225,255,.22),transparent);clip-path:polygon(30% 100%,70% 100%,100% 0,0 0);opacity:.55;animation:kbBeam 3s ease-in-out infinite}' +
    '@keyframes kbBeam{50%{opacity:.3}}' +
    '.kb-me{position:relative;z-index:2;height:94%;max-height:100%;width:auto;margin-bottom:14px;filter:drop-shadow(0 0 10px rgba(92,225,255,.75)) saturate(1.05);opacity:.93;animation:kbFloat 3.2s ease-in-out infinite,kbFlick 7s steps(1) infinite;transform-origin:50% 100%}' +
    '@keyframes kbFloat{50%{transform:translateY(-6px)}}' +
    '@keyframes kbFlick{0%,96%,100%{opacity:.93}97%{opacity:.6}98%{opacity:.95}99%{opacity:.7}}' +
    '.kb.e-happy .kb-me{animation:kbJump .6s ease 2,kbFlick 7s steps(1) infinite}' +
    '@keyframes kbJump{40%{transform:translateY(-16px) scale(1.02)}}' +
    '.kb.e-wave .kb-me{animation:kbWave .5s ease-in-out 4,kbFlick 7s steps(1) infinite}' +
    '@keyframes kbWave{25%{transform:rotate(-4deg)}75%{transform:rotate(4deg)}}' +
    '.kb.e-think .kb-me{animation:kbThink 1.6s ease-in-out infinite;filter:drop-shadow(0 0 14px rgba(150,120,255,.8))}' +
    '@keyframes kbThink{50%{transform:rotate(-3deg) translateY(-3px)}}' +
    '.kb.e-alert .kb-me{animation:kbShake .35s ease 3;filter:drop-shadow(0 0 14px rgba(255,80,90,.9))}' +
    '.kb.e-alert{border-color:rgba(255,90,100,.7);box-shadow:0 0 30px rgba(255,80,90,.4)}' +
    '@keyframes kbShake{25%{transform:translateX(-5px)}75%{transform:translateX(5px)}}' +
    '.kb.e-sad .kb-me{filter:drop-shadow(0 0 8px rgba(92,225,255,.5)) saturate(.6) brightness(.85);transform:translateY(4px) rotate(2deg)}' +
    '.kb.talk .kb-me{animation:kbTalk .32s ease-in-out infinite,kbFlick 7s steps(1) infinite}' +
    '@keyframes kbTalk{50%{transform:scale(1.025,0.985)}}' +
    '.kb-dots{position:absolute;top:10px;right:16%;z-index:3;display:none;gap:4px}.kb.e-think .kb-dots{display:flex}' +
    '.kb-dots i{width:8px;height:8px;border-radius:50%;background:#B9A8FF;animation:kbDot 1s infinite}.kb-dots i:nth-child(2){animation-delay:.15s}.kb-dots i:nth-child(3){animation-delay:.3s}' +
    '@keyframes kbDot{50%{transform:translateY(-6px);opacity:.4}}' +
    '.kb-say{position:relative;z-index:4;margin:0 12px;max-height:38%;overflow:auto;padding:10px 12px;border-radius:14px;background:rgba(92,225,255,.1);border:1px solid rgba(92,225,255,.3);font-size:14px;line-height:1.45;white-space:pre-wrap}' +
    '.kb-say small{display:block;color:#8FD8EE;font-size:11px;margin-bottom:2px}' +
    '.kb-in{position:relative;z-index:4;display:flex;gap:6px;padding:10px 12px 12px}' +
    '.kb-in input{flex:1;min-width:0;height:40px;border-radius:20px;border:1px solid rgba(92,225,255,.4);background:rgba(2,10,26,.6);color:#fff;padding:0 14px;font:400 14px Inter,sans-serif}' +
    '.kb-in input::placeholder{color:#7FB4C6}.kb-in input:focus{outline:none;border-color:#5CE1FF}' +
    '.kb-in button{width:40px;height:40px;flex:none;border-radius:50%;border:0;cursor:pointer;background:#1E63F0;color:#fff;font-size:17px;display:grid;place-items:center}' +
    '.kb-in .mic{background:rgba(92,225,255,.18)}.kb-in .mic.on{background:#E5484D;animation:kbPulse 1s infinite}' +
    '.kb-rs{position:absolute;right:0;bottom:0;width:22px;height:22px;cursor:nwse-resize;z-index:5;background:linear-gradient(135deg,transparent 50%,rgba(92,225,255,.6) 50% 58%,transparent 58% 70%,rgba(92,225,255,.6) 70% 78%,transparent 78%)}' +
    '@media (prefers-reduced-motion:reduce){.kb-me,.kb::before,.kb-fab,.kb-beam{animation:none!important}}';

  var st = { x: null, y: null, w: 320, h: 500, open: false, mute: false };
  try { Object.assign(st, JSON.parse(localStorage.getItem(K) || '{}')); } catch (_) {}
  function keep() { try { localStorage.setItem(K, JSON.stringify(st)); } catch (_) {} }
  function name() { try { return (JSON.parse(localStorage.getItem('vx_me') || '{}').name || '').split(' ')[0]; } catch (_) { return ''; } }
  function el(h) { var d = document.createElement('div'); d.innerHTML = h; return d.firstChild; }

  var s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s);
  var fab = el('<button class="kb-fab" type="button" aria-label="Kiber Security yordamchisi"><img src="' + HEAD + '" alt=""></button>');
  var box = el('<section class="kb" role="dialog" aria-label="Kiber Security" hidden>' +
    '<div class="kb-h"><i></i><b>Kiber Security</b><button type="button" data-mute aria-label="Ovoz">🔊</button><button type="button" data-x aria-label="Yopish">✕</button></div>' +
    '<div class="kb-stage"><div class="kb-beam"></div><div class="kb-dots"><i></i><i></i><i></i></div><img class="kb-me" src="' + IMG + '" alt="Kiber Security"></div>' +
    '<div class="kb-say" aria-live="polite"></div>' +
    '<form class="kb-in"><input name="q" maxlength="600" autocomplete="off" placeholder="Savolingizni yozing..." aria-label="Savol"><button type="button" class="mic" aria-label="Ovoz bilan so\'rash" hidden>🎤</button><button type="submit" aria-label="Yuborish">➤</button></form>' +
    '<div class="kb-rs" aria-hidden="true"></div></section>');
  document.body.appendChild(fab); document.body.appendChild(box);
  var say = box.querySelector('.kb-say'), f = box.querySelector('form'), inp = f.q, mic = box.querySelector('.mic'), muteB = box.querySelector('[data-mute]');
  var hist = [], audio = null, emoT = 0;

  function place() {
    var vw = innerWidth, vh = innerHeight;
    st.w = Math.max(260, Math.min(st.w, vw - 16, 640)); st.h = Math.max(380, Math.min(st.h, vh - 16, 920));
    if (st.x === null || st.y === null) { st.x = vw - st.w - 18; st.y = vh - st.h - 96; }
    st.x = Math.max(8, Math.min(st.x, vw - st.w - 8)); st.y = Math.max(8, Math.min(st.y, vh - st.h - 8));
    box.style.cssText = 'left:' + st.x + 'px;top:' + st.y + 'px;width:' + st.w + 'px;height:' + st.h + 'px';
  }
  function emo(e) {
    clearTimeout(emoT);
    box.className = 'kb' + (e ? ' e-' + e : '') + (box.classList.contains('talk') ? ' talk' : '');
    if (e && e !== 'think') emoT = setTimeout(function () { box.classList.remove('e-' + e); }, e === 'alert' || e === 'sad' ? 4500 : 2600);
  }
  function show(text, who) { say.innerHTML = (who ? '<small>' + VX.esc(who) + '</small>' : '') + VX.esc(text); say.scrollTop = 0; }
  function paintMute() { muteB.textContent = st.mute ? '🔇' : '🔊'; muteB.setAttribute('aria-pressed', st.mute); }

  // --- ovoz: Gemini TTS (PCM) → WAV ---
  function wav(b64, mime) {
    var rate = Number((/rate=(\d+)/.exec(mime || '') || [])[1]) || 24000, bin = atob(b64), n = bin.length, buf = new ArrayBuffer(44 + n), v = new DataView(buf);
    function w(o, t) { for (var i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); }
    w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n, true);
    for (var i = 0; i < n; i++) v.setUint8(44 + i, bin.charCodeAt(i));
    return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
  }
  function stopVoice() { if (audio) { audio.pause(); URL.revokeObjectURL(audio.src); audio = null; } box.classList.remove('talk'); }
  function speak(text) {
    stopVoice(); if (st.mute || !text) return;
    VX.call('kiber.tts', { text: text }).then(function (r) {
      if (!r.audio || st.mute || box.hidden) return;
      audio = new Audio(wav(r.audio, r.mime));
      audio.onplay = function () { box.classList.add('talk'); };
      audio.onended = audio.onpause = function () { box.classList.remove('talk'); };
      audio.play().catch(function () {});
    }).catch(function () {});
  }

  function ask(q) {
    q = String(q || '').trim(); if (!q) return;
    inp.value = ''; stopVoice(); show(q, 'Siz'); emo('think');
    VX.call('kiber', { text: q, history: hist }).then(function (r) {
      hist.push({ from: 'me', text: q }, { from: 'kb', text: r.text }); hist = hist.slice(-8);
      emo(r.emotion); show(r.text, 'Kiber Security'); speak(r.text);
    }).catch(function (e) { emo('sad'); show(e.message || "Xatolik. Qayta urinib ko'ring.", 'Kiber Security'); });
  }

  function open(auto) {
    st.open = true; keep(); box.hidden = false; fab.hidden = true; place();
    if (!say.textContent) { var hi = 'Salom' + (name() ? ', ' + name() : '') + "! Men Kiber Security — Vector'ning qo'riqchisiman. Sayt, kurslar yoki xavfsizlik haqida so'rang!"; show(hi, 'Kiber Security'); emo('wave'); if (auto !== true) speak(hi); }
    setTimeout(function () { inp.focus(); }, 50);
  }
  function close() { st.open = false; keep(); stopVoice(); box.hidden = true; fab.hidden = false; }
  fab.onclick = function () { open(); };
  box.querySelector('[data-x]').onclick = close;
  muteB.onclick = function () { st.mute = !st.mute; keep(); paintMute(); if (st.mute) stopVoice(); };
  f.onsubmit = function (e) { e.preventDefault(); ask(inp.value); };

  // --- ovozli so'rov (brauzer qo'llasa) ---
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SR) {
    mic.hidden = false;
    var rec = null;
    mic.onclick = function () {
      if (rec) { rec.stop(); return; }
      stopVoice(); rec = new SR(); rec.lang = 'uz-UZ'; rec.interimResults = true; rec.maxAlternatives = 1;
      mic.classList.add('on'); emo('think'); show('Eshityapman…', 'Kiber Security');
      rec.onresult = function (e) { var t = ''; for (var i = 0; i < e.results.length; i++) t += e.results[i][0].transcript; inp.value = t; if (e.results[e.results.length - 1].isFinal) { rec.stop(); ask(t); } };
      rec.onerror = function () { show("Ovozni eshitmadim. Mikrofonga ruxsat bering yoki yozib so'rang.", 'Kiber Security'); emo('sad'); };
      rec.onend = function () { mic.classList.remove('on'); rec = null; if (box.classList.contains('e-think') && !inp.value) emo(''); };
      try { rec.start(); } catch (_) { mic.classList.remove('on'); rec = null; }
    };
  }

  // --- sudrash va o'lchamni o'zgartirish ---
  function drag(handle, fn) {
    handle.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button')) return;
      e.preventDefault(); var sx = e.clientX, sy = e.clientY, o = { x: st.x, y: st.y, w: st.w, h: st.h };
      handle.setPointerCapture(e.pointerId);
      function mv(ev) { fn(o, ev.clientX - sx, ev.clientY - sy); place(); }
      function up() { handle.removeEventListener('pointermove', mv); handle.removeEventListener('pointerup', up); handle.removeEventListener('pointercancel', up); keep(); }
      handle.addEventListener('pointermove', mv); handle.addEventListener('pointerup', up); handle.addEventListener('pointercancel', up);
    });
  }
  drag(box.querySelector('.kb-h'), function (o, dx, dy) { st.x = o.x + dx; st.y = o.y + dy; });
  drag(box.querySelector('.kb-stage'), function (o, dx, dy) { st.x = o.x + dx; st.y = o.y + dy; });
  drag(box.querySelector('.kb-rs'), function (o, dx, dy) { st.w = o.w + dx; st.h = o.h + dy; });
  addEventListener('resize', function () { if (!box.hidden) place(); });

  paintMute();
  if (st.open) open(true);
  window.KiberSec = { open: open, close: close, ask: ask };
})();
