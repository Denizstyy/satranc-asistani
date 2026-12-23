/* Masaüstü (Electron) eklentisi: başlığı sürüklenebilir yapar, pencere düğmelerini ekler,
   ⧉ düğmesini "ayrıntılar" açma/kapama düğmesine çevirir. Tarayıcıda hiçbir şey yapmaz. */
(function () {
  "use strict";
  const d = window.desktop;
  if (!d) return;
  const $ = (id) => document.getElementById(id);
  document.body.classList.add("desktop");

  const setExpanded = (v, tell) => {
    document.body.classList.toggle("expanded", v);
    $("btnPip").setAttribute("aria-pressed", String(v));
    $("btnPip").title = v ? "Ayrıntıları gizle" : "Ayrıntılar (FEN, ayarlar)";
    if (tell) d.setExpanded(v);
  };

  // app.js'teki "yüzen pencere" dinleyicisinden önce çalışıp onu devre dışı bırakır.
  const pip = $("btnPip");
  pip.textContent = "☰";
  pip.addEventListener("click", (e) => {
    e.stopImmediatePropagation();
    setExpanded(!document.body.classList.contains("expanded"), true);
  });

  const head = document.querySelector(".panel-head");
  const mk = (txt, title, fn) => {
    const b = document.createElement("button");
    b.className = "icon";
    b.textContent = txt;
    b.title = title;
    b.setAttribute("aria-label", title);
    b.addEventListener("click", fn);
    head.appendChild(b);
    return b;
  };
  mk("—", "Küçült", () => d.minimize());
  mk("✕", "Kapat", () => d.close());

  // Saydamlık + her zaman üstte ayarları (ayrıntılar bölümünde)
  const card = document.createElement("div");
  card.className = "card";
  card.innerHTML =
    '<div class="label">Pencere</div>' +
    '<div class="row settings-grid">' +
    '<label>Saydamlık <input id="rngOpacity" type="range" min="30" max="100" step="5"></label>' +
    '<label class="check"><input id="chkOnTop" type="checkbox"> Her zaman üstte</label>' +
    '</div>' +
    '<div class="meta">Göster/gizle kısayolu: <b>Ctrl+Alt+S</b> · Başlıktan tutup sürükleyin</div>';
  document.querySelector(".side").prepend(card);

  d.getState().then((s) => {
    $("rngOpacity").value = Math.round(s.opacity * 100);
    $("chkOnTop").checked = s.onTop;
    setExpanded(!!s.expanded, false);
  });
  $("rngOpacity").addEventListener("input", (e) => d.setOpacity(e.target.value / 100));
  $("chkOnTop").addEventListener("change", (e) => d.setOnTop(e.target.checked));
  d.onExpanded((v) => setExpanded(v, false));

  // Masaüstünde Bilgi kartı (PiP açıklaması) gereksiz
  const note = document.querySelector(".card.note");
  if (note) note.remove();
})();
