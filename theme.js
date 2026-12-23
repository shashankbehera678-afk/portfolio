/* theme.js — day / night toggle. The choice is remembered; night (dark) is the default. */
(function () {
  var root = document.documentElement, btn = document.querySelector('.theme-toggle');
  if (!btn) return;
  function paint() {
    var day = root.dataset.theme === 'light';
    btn.setAttribute('aria-label', day ? 'Switch to night mode' : 'Switch to day mode');
    btn.setAttribute('aria-pressed', String(day));
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.content = day ? '#f2f5f1' : '#070b09';
  }
  btn.addEventListener('click', function () {
    var next = root.dataset.theme === 'light' ? 'dark' : 'light';
    root.classList.add('theme-anim');                      // smooth colour change, only while switching
    root.dataset.theme = next;
    try { localStorage.setItem('sb-theme', next); } catch (e) {}
    paint();
    setTimeout(function () { root.classList.remove('theme-anim'); }, 500);
  });
  paint();
})();
