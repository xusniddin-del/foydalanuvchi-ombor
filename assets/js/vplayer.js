/* Vector video pleyeri — YouTube videoni saytning o'z qobig'ida ko'rsatadi.
 *  - YouTube tugmalari (kanal nomi, «YouTube'da ko'rish», havola nusxalash) ko'rinmaydi va bosilmaydi
 *  - o'z boshqaruvi: ijro/pauza, vaqt chizig'i, ovoz, to'liq ekran (tezlashtirish yo'q)
 *  - hali ko'rilmagan joyga oldinga o'tkazib bo'lmaydi: faqat ko'rilgan qismgacha (o.key bo'yicha eslab qolinadi; o.free — erkin)
 *  - ekran bo'ylab o'quvchining ismi va telefoni sekin aylanib yuradi (videoga xalaqit bermaydi)
 * Foydalanish: VPlayer.mount(el, youtubeId, { name, phone, title, key, free, onEnd })
 */
(function () {
  'use strict';
  var CSS = '' +
    '.vp{position:relative;width:100%;aspect-ratio:16/9;background:#000;overflow:hidden;border-radius:inherit;display:flex;align-items:center;justify-content:center;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;outline:0;font-family:inherit}' +
    '.vp-st{position:relative;width:100%;aspect-ratio:16/9;max-height:100%;overflow:hidden}' +
    '.vp.full,.vp:fullscreen{border-radius:0;aspect-ratio:auto;width:100%;height:100%}' +
    '.vp.full{position:fixed;inset:0;z-index:2147483000;width:100vw;height:100vh;height:100dvh}' +
    '.vp.full .vp-st,.vp:fullscreen .vp-st{width:min(100%,calc(100vh*16/9));width:min(100%,calc(100dvh*16/9))}' +
    /* iframe 30% yuqori va pastga cho'zilgan: YouTube yozuvlari ko'rinadigan maydondan tashqarida qoladi, video esa butunligicha */
    '.vp-fr{position:absolute;inset:0;overflow:hidden;pointer-events:none}' +
    '.vp-fr iframe,.vp-fr>div{position:absolute;left:0;top:-30%;width:100%;height:160%;border:0}' +
    '.vp [hidden]{display:none!important}' +
    '.vp-sh{position:absolute;inset:0;z-index:2;cursor:pointer}' +
    '.vp-wm{position:absolute;z-index:3;left:10%;top:12%;pointer-events:none;white-space:nowrap;font-size:clamp(11px,1.7vw,15px);font-weight:600;line-height:1.35;color:rgba(255,255,255,.2);text-shadow:0 0 2px rgba(0,0,0,.25);transition:left 7s linear,top 7s linear;text-align:center;letter-spacing:.02em}' +
    '.vp-ov{position:absolute;inset:0;z-index:4;display:grid;place-items:center;border:0;padding:0;margin:0;cursor:pointer;color:#fff;background:#0b1430}' +
    '.vp-ov img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}' +
    '.vp-ov.ps{background:rgba(8,14,34,.55);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}' +
    '.vp-ov.en{background:rgba(8,14,34,.92)}' +
    '.vp-big{position:relative;width:68px;height:68px;border-radius:50%;background:#1E63F0;display:grid;place-items:center;box-shadow:0 8px 30px rgba(30,99,240,.55);transition:transform .15s}' +
    '.vp-ov:hover .vp-big{transform:scale(1.07)}' +
    '.vp-big svg{width:30px;height:30px;margin-left:4px;fill:#fff}' +
    '.vp-ov.en .vp-big svg{margin:0}' +
    '.vp-ov small{position:absolute;bottom:18%;left:0;right:0;text-align:center;font-weight:600;font-size:14px;text-shadow:0 1px 4px rgba(0,0,0,.5)}' +
    '.vp-ld{position:absolute;inset:0;z-index:3;display:none;place-items:center;pointer-events:none}' +
    '.vp.wait .vp-ld{display:grid}' +
    '.vp-ld i{width:42px;height:42px;border-radius:50%;border:3px solid rgba(255,255,255,.25);border-top-color:#fff;animation:vpS .8s linear infinite}' +
    '@keyframes vpS{to{transform:rotate(360deg)}}' +
    '.vp-bar{position:absolute;left:0;right:0;bottom:0;z-index:5;display:flex;align-items:center;gap:6px;padding:22px 10px 8px;background:linear-gradient(transparent,rgba(0,0,0,.7));color:#fff;transition:opacity .25s}' +
    '.vp.idle .vp-bar{opacity:0;pointer-events:none}.vp.idle{cursor:none}' +
    '.vp-bar button{flex:none;width:36px;height:36px;border:0;border-radius:10px;background:transparent;color:#fff;display:grid;place-items:center;cursor:pointer;padding:0;font:700 13px/1 inherit}' +
    '.vp-bar button:hover{background:rgba(255,255,255,.15)}' +
    '.vp-bar svg{width:22px;height:22px;fill:#fff}' +
    '.vp-t{flex:none;font-size:12px;font-variant-numeric:tabular-nums;opacity:.9;min-width:78px;text-align:center}' +
    '.vp-rg{flex:1;min-width:40px;height:20px;-webkit-appearance:none;appearance:none;background:transparent;cursor:pointer;margin:0}' +
    '.vp-rg::-webkit-slider-runnable-track{height:4px;border-radius:4px;background:linear-gradient(90deg,#1E63F0 var(--p,0%),rgba(255,255,255,.55) var(--p,0%),rgba(255,255,255,.55) var(--m,0%),rgba(255,255,255,.2) var(--m,0%))}' +
    '.vp-rg::-moz-range-track{height:4px;border-radius:4px;background:linear-gradient(90deg,#1E63F0 var(--p,0%),rgba(255,255,255,.55) var(--p,0%),rgba(255,255,255,.55) var(--m,0%),rgba(255,255,255,.2) var(--m,0%))}' +
    '.vp-rg::-webkit-slider-thumb{-webkit-appearance:none;width:14px;height:14px;border-radius:50%;background:#fff;margin-top:-5px;border:0}' +
    '.vp-rg::-moz-range-thumb{width:14px;height:14px;border-radius:50%;background:#fff;border:0}' +
    '.vp-vol{display:flex;align-items:center;flex:none}' +
    '.vp-vr{width:0;opacity:0;transition:width .2s,opacity .2s;-webkit-appearance:none;appearance:none;height:20px;background:transparent;cursor:pointer;margin:0}' +
    '.vp-vol:hover .vp-vr,.vp-vol:focus-within .vp-vr{width:84px;opacity:1;margin:0 6px 0 2px}' +
    '.vp-vr::-webkit-slider-runnable-track{height:4px;border-radius:4px;background:linear-gradient(90deg,#fff var(--v,100%),rgba(255,255,255,.3) var(--v,100%))}' +
    '.vp-vr::-moz-range-track{height:4px;border-radius:4px;background:linear-gradient(90deg,#fff var(--v,100%),rgba(255,255,255,.3) var(--v,100%))}' +
    '.vp-vr::-webkit-slider-thumb{-webkit-appearance:none;width:12px;height:12px;border-radius:50%;background:#fff;margin-top:-4px;border:0}' +
    '.vp-vr::-moz-range-thumb{width:12px;height:12px;border-radius:50%;background:#fff;border:0}' +
    '@media (hover:none){.vp-vr{width:70px;opacity:1;margin:0 4px}}' +
    '.vp-sk{position:absolute;top:50%;z-index:4;transform:translateY(-50%);padding:10px 16px;border-radius:30px;background:rgba(0,0,0,.5);color:#fff;font-weight:700;font-size:14px;pointer-events:none;opacity:0;transition:opacity .2s}' +
    '.vp-sk.on{opacity:1}' +
    '@media (max-width:520px){.vp-bar{gap:2px;padding:18px 4px 4px}.vp-bar button{width:32px;height:32px}.vp-t{min-width:0;font-size:11px}.vp-big{width:56px;height:56px}}';

  var I = {
    play: '<svg viewBox="0 0 24 24"><path d="M8 5.1v13.8c0 .8.9 1.3 1.6.8l10.4-6.9c.6-.4.6-1.2 0-1.6L9.6 4.3C8.9 3.8 8 4.3 8 5.1z"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><path d="M7 4h3.5v16H7zM13.5 4H17v16h-3.5z"/></svg>',
    vol: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9H4zm12.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z"/></svg>',
    low: '<svg viewBox="0 0 24 24"><path d="M5 9v6h4l5 4V5L9 9H5zm11.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4z"/></svg>',
    mute: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9H4zm16.6 3 2.1-2.1-1.4-1.4-2.1 2.1-2.1-2.1-1.4 1.4 2.1 2.1-2.1 2.1 1.4 1.4 2.1-2.1 2.1 2.1 1.4-1.4z"/></svg>',
    fs: '<svg viewBox="0 0 24 24"><path d="M4 4h6v2H6v4H4zm10 0h6v6h-2V6h-4zM4 14h2v4h4v2H4zm14 4v-4h2v6h-6v-2z"/></svg>',
    fsx: '<svg viewBox="0 0 24 24"><path d="M8 4h2v6H4V8h4zm6 0h2v4h4v2h-6zM4 14h6v6H8v-4H4zm10 0h6v2h-4v4h-2z"/></svg>',
    again: '<svg viewBox="0 0 24 24"><path d="M12 5V1L7 6l5 5V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8z"/></svg>'
  };

  function css() {
    if (document.getElementById('vp-css')) return;
    var s = document.createElement('style'); s.id = 'vp-css'; s.textContent = CSS; document.head.appendChild(s);
  }
  var apiP = null;
  function api() {
    if (window.YT && YT.Player) return Promise.resolve();
    if (apiP) return apiP;
    apiP = new Promise(function (ok, no) {
      var prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = function () { if (prev) try { prev(); } catch (_) {} ok(); };
      var s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.async = true;
      s.onerror = function () { apiP = null; no(new Error('YouTube yuklanmadi')); };
      document.head.appendChild(s);
    });
    return apiP;
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function phoneFmt(p) {
    var d = String(p || '').replace(/\D/g, '');
    if (d.length === 9) d = '998' + d;
    if (d.length === 12 && d.indexOf('998') === 0) return '+998 ' + d.substr(3, 2) + ' ' + d.substr(5, 3) + ' ' + d.substr(8, 2) + ' ' + d.substr(10, 2);
    return p ? String(p) : '';
  }
  function tm(s) { s = Math.max(0, Math.floor(s || 0)); var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (x < 10 ? '0' : '') + x; }

  function mount(host, id, o) {
    o = o || {}; css();
    if (host._vp) host._vp.destroy();
    var who = [o.name, phoneFmt(o.phone)].filter(Boolean).map(esc).join('<br>');
    host.innerHTML = '<div class="vp keep" tabindex="0" aria-label="' + esc(o.title || 'Video dars') + '"><div class="vp-st">' +
      '<div class="vp-fr"><div></div></div><div class="vp-sh"></div><div class="vp-ld"><i></i></div>' +
      (who ? '<div class="vp-wm">' + who + '</div>' : '') +
      '<div class="vp-sk"></div>' +
      '<button type="button" class="vp-ov st" aria-label="Videoni boshlash"><img alt="" src="https://i.ytimg.com/vi/' + encodeURIComponent(id) + '/maxresdefault.jpg"><span class="vp-big">' + I.play + '</span></button>' +
      '<div class="vp-bar" hidden><button type="button" class="vp-pp" aria-label="Ijro/pauza">' + I.play + '</button>' +
      '<span class="vp-t">0:00 / 0:00</span><input class="vp-rg" type="range" min="0" max="1000" value="0" step="1" aria-label="Vaqt">' +
      '<span class="vp-vol"><button type="button" class="vp-mu" aria-label="Ovozni o\'chirish">' + I.vol + '</button><input class="vp-vr" type="range" min="0" max="100" step="5" aria-label="Ovoz balandligi"></span>' +
      '<button type="button" class="vp-fs" aria-label="To\'liq ekran">' + I.fs + '</button></div></div></div>';
    var root = host.firstChild, q = function (s) { return root.querySelector(s); };
    var sh = q('.vp-sh'), bar = q('.vp-bar'), pp = q('.vp-pp'), rg = q('.vp-rg'), tt = q('.vp-t'), mu = q('.vp-mu'), vr = q('.vp-vr'), fsb = q('.vp-fs'), wm = q('.vp-wm'), sk = q('.vp-sk');
    var ov = q('.vp-ov'), img = ov.querySelector('img');
    img.onerror = function () { img.onerror = null; img.src = 'https://i.ytimg.com/vi/' + encodeURIComponent(id) + '/hqdefault.jpg'; };
    var P = null, ready = false, dead = false, timers = [], idleT = 0, drag = false, free = !!o.free, MK = 'vp_max_' + (o.key || id), maxT = 0;
    try { maxT = Number(localStorage.getItem(MK)) || 0; } catch (_) {}
    function keepMax(t) { if (t > maxT) { maxT = t; try { localStorage.setItem(MK, String(Math.floor(maxT))); } catch (_) {} } }
    function allowed(t) { return free ? t : Math.min(t, maxT + 1); }

    function every(fn, ms) { var t = setInterval(fn, ms); timers.push(t); return t; }
    function overlay(kind) {
      if (!kind) { ov.hidden = true; return; }
      ov.hidden = false; ov.className = 'vp-ov ' + kind;
      ov.innerHTML = kind === 'en' ? '<span class="vp-big">' + I.again + '</span><small>Qayta ko\'rish</small>' : '<span class="vp-big">' + I.play + '</span>';
    }
    function state() { return P && P.getPlayerState ? P.getPlayerState() : -1; }
    function playing() { return state() === 1; }
    function play() { if (!P) return start(); if (state() === 0) P.seekTo(0, true); P.playVideo(); }
    function toggle() { if (!P) return start(); playing() ? P.pauseVideo() : play(); }
    function seek(d) {
      if (!ready) return; var want = Math.max(0, Math.min(P.getDuration() - 0.5, P.getCurrentTime() + d)), t = allowed(want); P.seekTo(t, true);
      sk.textContent = want > t + 0.5 ? "Oldinga o'tkazib bo'lmaydi" : (d > 0 ? '+' : '−') + Math.abs(d) + ' s'; sk.style.left = d > 0 ? '' : '8%'; sk.style.right = d > 0 ? '8%' : '';
      sk.classList.add('on'); clearTimeout(sk._t); sk._t = setTimeout(function () { sk.classList.remove('on'); }, 600);
    }
    function wake() { root.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(function () { if (playing() && !drag) root.classList.add('idle'); }, 2600); }

    // suv belgisi: har 7 soniyada ekranning boshqa joyiga sekin suzib o'tadi
    function drift() { if (!wm) return; wm.style.left = (4 + Math.random() * 70) + '%'; wm.style.top = (6 + Math.random() * 72) + '%'; }
    // kimdir suv belgisini o'chirib yoki yashirib qo'ysa — qaytariladi va video to'xtaydi
    var guard = wm && window.MutationObserver ? new MutationObserver(function () {
      var bad = !wm.isConnected || wm.style.display === 'none' || wm.style.visibility === 'hidden' || (wm.style.opacity !== '' && +wm.style.opacity < 0.05) || wm.innerHTML.indexOf('<br>') < 0 && who.indexOf('<br>') >= 0;
      if (!bad) return;
      guard.disconnect();
      wm.removeAttribute('style'); wm.innerHTML = who; if (!wm.isConnected) q('.vp-st').appendChild(wm);
      if (P && P.pauseVideo) P.pauseVideo();
      watch();
    }) : null;
    function watch() { if (guard) { guard.observe(root, { childList: true, subtree: true }); guard.observe(wm, { attributes: true, childList: true, characterData: true, subtree: true }); } }

    function start() {
      if (P || dead) return;
      root.classList.add('wait'); overlay(null);
      api().then(function () {
        if (dead) return;
        P = new YT.Player(q('.vp-fr>div'), {
          host: 'https://www.youtube-nocookie.com', videoId: id,
          playerVars: { autoplay: 1, controls: 0, disablekb: 1, fs: 0, rel: 0, modestbranding: 1, playsinline: 1, iv_load_policy: 3, cc_load_policy: 0, showinfo: 0, origin: location.origin },
          events: {
            onReady: function () {
              ready = true; bar.hidden = false; P.setVolume(vol); if (!vol) P.mute(); else P.unMute(); paintVol(); P.playVideo();
              // iPhone ba'zan avtomatik boshlashga ruxsat bermaydi — unda bir marta video ustiga bosish kifoya
              setTimeout(function () { if (!dead && state() !== 1 && state() !== 3) { root.classList.remove('wait'); overlay('ps'); } }, 2500);
            },
            onStateChange: function (e) {
              var s = e.data;
              root.classList.toggle('wait', s === 3 || s === -1);
              pp.innerHTML = s === 1 ? I.pause : I.play;
              if (s === 1) { overlay(null); wake(); }
              else if (s === 2) { overlay('ps'); root.classList.remove('idle'); }
              else if (s === 0) { keepMax(P.getDuration() || maxT); free = true; overlay('en'); root.classList.remove('idle'); if (o.onEnd) try { o.onEnd(); } catch (_) {} }
            }
          }
        });
      }).catch(function () { root.classList.remove('wait'); overlay('st'); ov.insertAdjacentHTML('beforeend', '<small>Internetni tekshirib, qayta bosing</small>'); });
    }

    function tick() {
      if (!ready || drag) return;
      var d = P.getDuration() || 0, c = P.getCurrentTime() || 0;
      // boshqa yo'l bilan oldinga sakratilgan bo'lsa — ko'rilgan joyga qaytariladi; aks holda ko'rilgan chegara surilib boradi
      if (!free && c > maxT + 3) { P.seekTo(maxT, true); c = maxT; }
      else if (playing()) keepMax(c);
      if (P.getPlaybackRate && P.getPlaybackRate() !== 1) P.setPlaybackRate(1);
      rg.value = d ? Math.round(c / d * 1000) : 0; rg.style.setProperty('--p', (rg.value / 10) + '%');
      rg.style.setProperty('--m', (free ? 100 : d ? Math.min(100, maxT / d * 100) : 0) + '%');
      tt.textContent = tm(c) + ' / ' + tm(d);
    }
    rg.addEventListener('input', function () {
      drag = true; rg.style.setProperty('--p', (rg.value / 10) + '%');
      if (ready) tt.textContent = tm(rg.value / 1000 * P.getDuration()) + ' / ' + tm(P.getDuration());
    });
    rg.addEventListener('change', function () {
      drag = false; if (!ready) return;
      var want = rg.value / 1000 * P.getDuration(), t = allowed(want); P.seekTo(t, true);
      if (want > t + 1) { sk.textContent = "Oldinga o'tkazib bo'lmaydi — darsni oxirigacha ko'ring"; sk.style.left = '50%'; sk.style.right = ''; sk.style.transform = 'translate(-50%,-50%)'; sk.classList.add('on'); clearTimeout(sk._t); sk._t = setTimeout(function () { sk.classList.remove('on'); sk.style.transform = ''; }, 1600); }
      wake();
    });

    // bir bosish — ijro/pauza, ikki marta bosish (chap/o'ng yarmi) — 10 soniya orqaga/oldinga
    var clickT = 0;
    sh.addEventListener('click', function (e) {
      if (clickT) {
        clearTimeout(clickT); clickT = 0;
        var r = sh.getBoundingClientRect(), x = e.clientX - r.left;
        if (x < r.width * 0.4) seek(-10); else if (x > r.width * 0.6) seek(10); else toggleFs();
        return;
      }
      clickT = setTimeout(function () { clickT = 0; toggle(); }, 230);
    });
    ov.addEventListener('click', function () { play(); });
    pp.addEventListener('click', toggle);
    // ovoz: tugma — o'chirish/yoqish, surgich — balandlik (eslab qolinadi)
    var VK = 'vp_vol', vol = 100; try { var sv = localStorage.getItem(VK); if (sv !== null) vol = Math.max(0, Math.min(100, Number(sv))); } catch (_) {}
    function paintVol() { var m = !vol || (ready && P.isMuted()); mu.innerHTML = m ? I.mute : vol < 50 ? I.low : I.vol; vr.value = m ? 0 : vol; vr.style.setProperty('--v', (m ? 0 : vol) + '%'); }
    function setVol(v, show) {
      vol = Math.max(0, Math.min(100, Math.round(v))); try { localStorage.setItem(VK, String(vol)); } catch (_) {}
      if (ready) { P.setVolume(vol); vol ? P.unMute() : P.mute(); }
      paintVol();
      if (show) { sk.textContent = '🔊 ' + vol + '%'; sk.style.left = '50%'; sk.style.right = ''; sk.style.transform = 'translate(-50%,-50%)'; sk.classList.add('on'); clearTimeout(sk._t); sk._t = setTimeout(function () { sk.classList.remove('on'); sk.style.transform = ''; }, 700); }
    }
    vr.addEventListener('input', function () { setVol(Number(vr.value)); wake(); });
    mu.addEventListener('click', function () {
      if (!ready) return;
      if (P.isMuted() || !vol) { if (!vol) vol = 100; P.unMute(); P.setVolume(vol); } else P.mute();
      paintVol();
    });
    paintVol();

    function isFs() { return document.fullscreenElement === root || document.webkitFullscreenElement === root || root.classList.contains('full'); }
    function toggleFs() {
      if (isFs()) {
        if (root.classList.contains('full')) { root.classList.remove('full'); document.documentElement.style.overflow = ''; }
        else (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      } else {
        var rq = root.requestFullscreen || root.webkitRequestFullscreen;
        if (rq) { var p = rq.call(root); if (p && p.then) p.then(function () { try { screen.orientation.lock('landscape').catch(function () {}); } catch (_) {} }).catch(fake); }
        else fake();
      }
      setTimeout(paintFs, 60);
    }
    function fake() { root.classList.add('full'); document.documentElement.style.overflow = 'hidden'; paintFs(); }  // iPhone: soxta to'liq ekran
    function paintFs() { fsb.innerHTML = isFs() ? I.fsx : I.fs; }
    fsb.addEventListener('click', toggleFs);
    document.addEventListener('fullscreenchange', paintFs); document.addEventListener('webkitfullscreenchange', paintFs);

    root.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    root.addEventListener('mousemove', wake); root.addEventListener('touchstart', wake, { passive: true });
    root.addEventListener('keydown', function (e) {
      var k = e.key;
      if (k === ' ' || k === 'k') { e.preventDefault(); toggle(); }
      else if (k === 'ArrowRight' || k === 'l') { e.preventDefault(); seek(k === 'l' ? 10 : 5); }
      else if (k === 'ArrowLeft' || k === 'j') { e.preventDefault(); seek(k === 'j' ? -10 : -5); }
      else if (k === 'f') toggleFs();
      else if (k === 'm') mu.click();
      else if (k === 'ArrowUp') { e.preventDefault(); setVol(vol + 10, true); }
      else if (k === 'ArrowDown') { e.preventDefault(); setVol(vol - 10, true); }
      else if (k === 'Escape' && root.classList.contains('full')) toggleFs();
      wake();
    });

    every(tick, 250);
    if (wm) { setTimeout(drift, 300); every(drift, 7000); watch(); }
    // sahifadan chiqib ketilsa (SPA marshrut almashsa) — tozalanadi
    every(function () { if (!root.isConnected) destroy(); }, 1500);

    function destroy() {
      if (dead) return; dead = true;
      timers.forEach(clearInterval); clearTimeout(idleT); if (guard) guard.disconnect();
      document.removeEventListener('fullscreenchange', paintFs); document.removeEventListener('webkitfullscreenchange', paintFs);
      if (root.classList.contains('full')) document.documentElement.style.overflow = '';
      try { if (P && P.destroy) P.destroy(); } catch (_) {}
      if (host._vp === ctl) host._vp = null;
    }
    var ctl = { destroy: destroy, play: play };
    host._vp = ctl;
    if (o.autoplay) start();
    return ctl;
  }

  window.VPlayer = { mount: mount };
})();
