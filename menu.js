/* menu.js — phone hamburger menu (Work, About, Contact, LinkedIn) */
(function () {
  var btn = document.querySelector('.menu-btn'), menu = document.getElementById('m-menu');
  if (!btn || !menu) return;
  var root = document.documentElement, closeBtn = menu.querySelector('.m-close');
  function open() {
    menu.hidden = false; root.classList.add('m-lock');
    btn.setAttribute('aria-expanded', 'true');
    requestAnimationFrame(function () { menu.classList.add('open'); closeBtn.focus(); });
  }
  function close(focusBtn) {
    menu.classList.remove('open'); root.classList.remove('m-lock');
    btn.setAttribute('aria-expanded', 'false');
    setTimeout(function () { if (!menu.classList.contains('open')) menu.hidden = true; }, 280);
    if (focusBtn) btn.focus();
  }
  btn.addEventListener('click', open);
  closeBtn.addEventListener('click', function () { close(true); });
  menu.querySelectorAll('.m-links a').forEach(function (a) {
    a.addEventListener('click', function () { close(false); });   // the browser then scrolls to the section
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !menu.hidden) close(true); });
  matchMedia('(min-width:761px)').addEventListener('change', function (m) { if (m.matches && !menu.hidden) close(false); });
})();
