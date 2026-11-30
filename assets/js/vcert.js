/* Vector sertifikati: canvas'da chizish, rasm va PDF qilib yuklab olish.
 * VCert.canvas(cert) → Promise<canvas>;  VCert.pdf(cert) → yuklab oladi
 * cert: { num, name, course, issuedAt, score, total }
 * Haqiqiylikni tekshirish: QR → https://vectortalim.uz/tekshirish?id=<num>
 */
(function () {
  'use strict';
  var W = 2000, H = 1414, BLUE = '#1E63F0', NAVY = '#0B1E4F', ORANGE = '#FF8A00';
  var base = (function () { var s = document.currentScript && document.currentScript.src; return s ? s.replace(/assets\/js\/vcert\.js.*$/, '') : ''; })();
  function site() { return /^https?:/.test(location.origin) && !/localhost|127\.0\.0\.1/.test(location.host) ? location.origin + '/' : 'https://vectortalim.uz/'; }
  function verifyUrl(n) { return site() + 'tekshirish?id=' + encodeURIComponent(n); }
  function load(src) {
    return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { no(new Error('Yuklanmadi: ' + src)); }; document.head.appendChild(s); });
  }
  var libs = {};
  function lib(name, test) { if (test()) return Promise.resolve(); return libs[name] || (libs[name] = load(base + 'assets/js/lib/' + name)); }
  function img(src) { return new Promise(function (ok) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { ok(null); }; i.src = src; }); }
  function date(s) { var d = new Date(s); if (isNaN(d)) return ''; return ('0' + d.getDate()).slice(-2) + '.' + ('0' + (d.getMonth() + 1)).slice(-2) + '.' + d.getFullYear(); }
  function rr(x, c, y, w, h, r) { x.beginPath(); x.moveTo(c + r, y); x.arcTo(c + w, y, c + w, y + h, r); x.arcTo(c + w, y + h, c, y + h, r); x.arcTo(c, y + h, c, y, r); x.arcTo(c, y, c + w, y, r); x.closePath(); }
  function wrap(x, text, maxW) {
    var words = String(text).split(/\s+/), lines = [], cur = '';
    words.forEach(function (w) { var t = cur ? cur + ' ' + w : w; if (x.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; });
    if (cur) lines.push(cur); return lines;
  }
  function fit(x, text, weight, size, maxW, family) {
    do { x.font = weight + ' ' + size + 'px ' + family; size -= 2; } while (x.measureText(text).width > maxW && size > 30);
  }

  function canvas(c) {
    var F = 'Inter, system-ui, sans-serif';
    var fonts = document.fonts ? Promise.all(['900 120px Inter', '800 80px Inter', '600 40px Inter', '400 34px Inter'].map(function (f) { return document.fonts.load(f).catch(function () {}); })) : Promise.resolve();
    return Promise.all([fonts, lib('qrcode.js', function () { return !!window.qrcode; }), img(base + 'assets/img/vector-logo.png'), img(base + 'assets/img/vector-logo-white.png')]).then(function (r) {
      var logo = r[2], logoW = r[3];
      var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      var x = cv.getContext('2d');
      // fon
      x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
      var g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, 'rgba(30,99,240,.06)'); g.addColorStop(1, 'rgba(30,99,240,0)');
      x.fillStyle = g; x.fillRect(0, 0, W, H);
      // nozik naqsh: katta V konturi
      x.save(); x.globalAlpha = .05; x.strokeStyle = BLUE; x.lineWidth = 60; x.lineJoin = 'round';
      x.beginPath(); x.moveTo(170, 300); x.lineTo(700, 1250); x.lineTo(1230, 300); x.stroke(); x.restore();
      // o'ng panel
      var px = 1440, pg = x.createLinearGradient(px, 0, W, H); pg.addColorStop(0, BLUE); pg.addColorStop(1, NAVY);
      x.fillStyle = pg; x.fillRect(px, 0, W - px, H);
      x.save(); x.beginPath(); x.rect(px, 0, W - px, H); x.clip(); x.strokeStyle = '#fff'; x.lineWidth = 2;
      for (var i = 0; i < 6; i++) { x.globalAlpha = .06 + i * .015; x.beginPath(); x.arc(W + 80, H + 80, 260 + i * 140, 0, 2 * Math.PI); x.stroke(); }
      x.restore();
      // ramka
      x.strokeStyle = 'rgba(30,99,240,.18)'; x.lineWidth = 4; rr(x, 40, 40, px - 80, H - 80, 36); x.stroke();

      // QR
      var url = verifyUrl(c.num), q = window.qrcode(0, 'M'); q.addData(url); q.make();
      var n = q.getModuleCount(), box = 380, cell = Math.floor((box - 60) / n), qs = cell * n, bx = px + (W - px - box) / 2, by = 170;
      x.fillStyle = '#fff'; rr(x, bx, by, box, box, 36); x.fill();
      x.fillStyle = NAVY; var ox = bx + (box - qs) / 2, oy = by + (box - qs) / 2;
      for (var rI = 0; rI < n; rI++) for (var cI = 0; cI < n; cI++) if (q.isDark(rI, cI)) x.fillRect(ox + cI * cell, oy + rI * cell, cell, cell);
      x.fillStyle = '#fff'; x.textAlign = 'center';
      x.font = '700 40px ' + F; x.fillText('ID: ' + c.num, px + (W - px) / 2, by + box + 70);
      x.font = '400 26px ' + F; x.globalAlpha = .85;
      x.fillText('Haqiqiyligini tekshirish:', px + (W - px) / 2, by + box + 130);
      x.font = '600 26px ' + F; x.fillText(site().replace(/^https?:\/\//, '') + 'tekshirish', px + (W - px) / 2, by + box + 170); x.globalAlpha = 1;
      // muhr
      var sx = px + (W - px) / 2, sy = 1040;
      x.beginPath(); x.arc(sx, sy, 150, 0, 2 * Math.PI); x.fillStyle = 'rgba(255,255,255,.12)'; x.fill();
      x.beginPath(); x.arc(sx, sy, 125, 0, 2 * Math.PI); x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 4; x.setLineDash([10, 10]); x.stroke(); x.setLineDash([]);
      if (logoW) x.drawImage(logoW, sx - 80, sy - 92, 160, 160);
      x.font = '800 24px ' + F; x.fillStyle = '#fff'; x.fillText('VECTOR · TASDIQLANGAN', sx, sy + 200);

      // chap qism
      x.textAlign = 'left';
      var L = 140;
      if (logo) { x.save(); rr(x, L, 120, 96, 96, 24); x.clip(); x.drawImage(logo, L, 120, 96, 96); x.restore(); }
      x.fillStyle = NAVY; x.font = '900 52px ' + F; x.fillText('VECTOR', L + 122, 168);
      x.fillStyle = '#64748B'; x.font = '500 28px ' + F; x.fillText("Onlayn ta'lim platformasi", L + 124, 208);

      var tg = x.createLinearGradient(L, 300, L + 900, 420); tg.addColorStop(0, BLUE); tg.addColorStop(1, '#7A5AF8');
      x.fillStyle = tg; x.font = '900 150px ' + F; x.fillText('SERTIFIKAT', L - 6, 440);
      x.fillStyle = ORANGE; rr(x, L, 480, 120, 10, 5); x.fill();

      x.fillStyle = '#475569'; x.font = '500 34px ' + F; x.fillText('Ushbu sertifikat egasi', L, 580);
      x.fillStyle = NAVY; fit(x, c.name, '800', 92, px - L - 120, F); x.fillText(c.name, L, 690);
      x.strokeStyle = '#CBD5E1'; x.lineWidth = 3; x.beginPath(); x.moveTo(L, 730); x.lineTo(px - 140, 730); x.stroke();

      var pct = c.total ? Math.round(c.score / c.total * 100) : 100;
      var body = '«' + c.course + "» kursini muvaffaqiyatli tamomladi va yakuniy imtihonni " + pct + '% natija bilan topshirdi.';
      x.fillStyle = '#334155'; x.font = '400 38px ' + F;
      wrap(x, body, px - L - 160).slice(0, 4).forEach(function (ln, k) { x.fillText(ln, L, 810 + k * 56); });

      // pastki qator: sana va imzo
      var yb = 1200;
      x.fillStyle = '#94A3B8'; x.font = '500 26px ' + F; x.fillText('Berilgan sana', L, yb - 60);
      x.fillStyle = NAVY; x.font = '700 38px ' + F; x.fillText(date(c.issuedAt), L, yb);
      x.fillStyle = '#94A3B8'; x.font = '500 26px ' + F; x.fillText('Ustoz', L + 420, yb - 60);
      x.fillStyle = NAVY; x.font = '700 38px ' + F; x.fillText(c.teacher || 'Xusniddin Sharofiddinov', L + 420, yb);
      x.strokeStyle = '#CBD5E1'; x.lineWidth = 2; x.beginPath(); x.moveTo(L, yb + 30); x.lineTo(L + 300, yb + 30); x.moveTo(L + 420, yb + 30); x.lineTo(px - 140, yb + 30); x.stroke();
      return cv;
    });
  }

  function pdf(c) {
    return Promise.all([canvas(c), lib('jspdf.umd.min.js', function () { return !!(window.jspdf && window.jspdf.jsPDF); })]).then(function (r) {
      var cv = r[0], doc = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
      doc.setProperties({ title: 'Vector sertifikati №' + c.num, subject: c.course, author: 'Vector', creator: 'vectortalim.uz' });
      doc.addImage(cv.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 297, 210);
      // QR ustiga bosiladigan havola
      doc.link(297 * 1440 / W + (297 * (W - 1440) / W - 297 * 380 / W) / 2, 210 * 170 / H, 297 * 380 / W, 210 * 380 / H, { url: verifyUrl(c.num) });
      doc.save('Vector-sertifikat-' + c.num + '.pdf');
    });
  }

  window.VCert = { canvas: canvas, pdf: pdf, verifyUrl: verifyUrl };
})();
