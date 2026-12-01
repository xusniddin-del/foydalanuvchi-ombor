/* Yangi o'zbek lotin alifbosi (O'RQ-1184, 2026-yil 21-oktabr):  O‘ → Ö,  G‘ → Ğ,  Sh → Ş,  Ch → Ç
 * VXAlif.convert(matn) — eski yozuvni yangisiga o'giradi.
 * VXAlif.attach(ildiz) — ildiz ichidagi matn maydonlarida yozish paytida avtomatik o'giradi:
 *   probel yoki Enter bosilganda — oxirgi so'z, maydondan chiqqanda yoki forma saqlanganda — butun matn.
 * Tegilmaydi: havolalar, e-pochta, @username, #teg, raqamli kodlar, inglizcha so'zlar (w, c, ph, th, ee, oo… bor so'zlar),
 *   brend nomlari ro'yxati, s'h (Is'hoq kabi tutuq bilan ajratilgan) va "data-noalif" belgili maydonlar.
 */
(function (root) {
  'use strict';
  var AP = "'‘’ʻʼ`´";                 // turli apostroflar: ' ‘ ’ ʻ ʼ ` ´
  var BRAND = /^(photoshop|chatgpt|chrome|shopify|whatsapp|youtube|google|microsoft|excel|scratch|chat|check|tezcheck|push|flash|cash|touch|search|english|fresh|dash|hash|bash|ssh|shell|chart|charts|channel|chef|cherry|chess|chip|chips|choice|shop|show|share|sheet|sheets|ship|short|shot|shift|shadow|sharp|sheikh|bunch|lunch|match|watch|beach|teach|teacher|coach|french|batch|patch|sketch|switch)$/i;
  var FOREIGN = /[wW]|c(?![hH])|C(?![hH])|ph|th|ee|oo|ck|n't|[äàâéèêëïîôûÿœæ]/;   // inglizcha/boshqa til yoki allaqachon yangi alifbo
  var SKIP = /^(https?:\/\/|www\.|[\w.+-]+@[\w-]+\.|@|#|[\d\s+()-]+$)/i;
  var AL = '[' + AP + ']';
  var R = [
    [new RegExp('O' + AL + '(?=\\p{L})', 'gu'), 'Ö'], [new RegExp('o' + AL + '(?=\\p{L})', 'gu'), 'ö'],
    [new RegExp('G' + AL, 'g'), 'Ğ'], [new RegExp('g' + AL, 'g'), 'ğ'],
    [/SH/g, 'Ş'], [/Sh/g, 'Ş'], [/sh/g, 'ş'], [/sH/g, 'ş'],
    [/CH/g, 'Ç'], [/Ch/g, 'Ç'], [/ch/g, 'ç'], [/cH/g, 'ç']
  ];
  function word(w) {
    if (!w || SKIP.test(w)) return w;
    var bare = w.replace(new RegExp('^[^\\p{L}]+|[^\\p{L}' + AP + ']+$', 'gu'), '');
    if (!bare || BRAND.test(bare.replace(new RegExp(AL, 'g'), '')) || FOREIGN.test(bare.replace(/ch|Ch|CH|cH/g, ''))) return w;
    var out = w;
    // s'h (tutuq bilan ajratilgan s va h) — sh harfi emas, o'zgarmaydi
    out = out.replace(new RegExp('([sScC])' + AL + '([hH])', 'g'), '$1\u0000$2');
    R.forEach(function (r) { out = out.replace(r[0], r[1]); });
    return out.replace(/\u0000/g, '’');
  }
  function convert(s) {
    if (s == null) return s;
    return String(s).split(/(\s+)/).map(function (p) { return /^\s+$/.test(p) ? p : word(p); }).join('');
  }

  var NO = /image|img|photo|url|link|youtube|video|key|token|phone|tel|email|mail|pass|code|slug|login|card|amount|price|sum|order|stock|num|id$/i;
  function eligible(el) {
    if (!el || el.dataset && el.dataset.noalif != null || el.closest && el.closest('[data-noalif]') || /^#sms/.test(location.hash || '')) return false;
    if (el.tagName === 'TEXTAREA') return !NO.test(el.name || '');
    if (el.tagName !== 'INPUT') return false;
    var t = (el.type || 'text').toLowerCase();
    return (t === 'text' || t === 'search') && !NO.test(el.name || '') && el.inputMode !== 'numeric' && el.inputMode !== 'tel';
  }
  function setVal(el, v) {
    if (v === el.value) return;
    var pos = el.selectionStart, before = el.value.slice(0, pos), nb = convert(before);
    el.value = v;
    try { var p = pos - (before.length - nb.length); el.setSelectionRange(p, p); } catch (_) {}
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function attach(rootEl) {
    rootEl = rootEl || document;
    rootEl.addEventListener('keyup', function (e) {
      var el = e.target; if (!eligible(el)) return;
      if (e.key !== ' ' && e.key !== 'Enter' && e.key !== ',' && e.key !== '.') return;
      // faqat kursor oldidagi so'z(lar)ni o'giramiz — kursor joyidan siljimaydi
      var pos = el.selectionStart, before = el.value.slice(0, pos), after = el.value.slice(pos), nb = convert(before);
      if (nb !== before) { el.value = nb + after; try { el.setSelectionRange(nb.length, nb.length); } catch (_) {} el.dispatchEvent(new Event('input', { bubbles: true })); }
    }, true);
    rootEl.addEventListener('blur', function (e) { var el = e.target; if (eligible(el)) setVal(el, convert(el.value)); }, true);
    rootEl.addEventListener('submit', function (e) {
      var f = e.target; if (!f || !f.elements) return;
      Array.prototype.forEach.call(f.elements, function (el) { if (eligible(el)) { var v = convert(el.value); if (v !== el.value) el.value = v; } });
    }, true);
  }
  var api = { convert: convert, word: word, attach: attach };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.VXAlif = api;
})(this);
