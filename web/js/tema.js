/* OVA panel teması: açık (kâğıt) / koyu (kömür). Sahne iki temada da açık maket olarak kalır.
   <head> içinde, modüllerden önce yüklenir: sayfa yanlış temayla bir an görünmesin.
   Seçim localStorage'da saklanır; yoksa işletim sisteminin açık/koyu tercihine uyulur.
   color-scheme bildirildiği için tarayıcının "otomatik karartma"sı sayfayı kendi kafasına göre boyamaz. */
(function () {
  var ANAHTAR = 'ova-tema';
  var kok = document.documentElement;
  function sistem() { return window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'koyu' : 'acik'; }
  function uygula(t) {
    kok.dataset.tema = t;
    var d = document.getElementById('tema-ac');
    if (d) {
      d.title = t === 'koyu' ? 'Açık temaya geç' : 'Koyu temaya geç';
      d.setAttribute('aria-label', d.title);
      d.innerHTML = t === 'koyu'
        ? '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/></svg>'
        : '<svg viewBox="0 0 24 24"><path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10Z"/></svg>';
    }
  }
  var kayitli = null;
  try { kayitli = localStorage.getItem(ANAHTAR); } catch (e) {}
  var param = new URLSearchParams(location.search).get('tema');
  uygula(param === 'koyu' || param === 'acik' ? param : (kayitli || sistem()));

  document.addEventListener('DOMContentLoaded', function () {
    var kunye = document.getElementById('kunye-ac');
    if (!kunye || document.getElementById('tema-ac')) return;
    var d = document.createElement('button');
    d.id = 'tema-ac'; d.type = 'button'; d.className = 'ray-dugme kucuk tema-dugme';
    kunye.parentNode.insertBefore(d, kunye);
    d.addEventListener('click', function () {
      var t = kok.dataset.tema === 'koyu' ? 'acik' : 'koyu';
      try { localStorage.setItem(ANAHTAR, t); } catch (e) {}
      uygula(t);
    });
    uygula(kok.dataset.tema);
  });
})();
