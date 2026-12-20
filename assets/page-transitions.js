(() => {
  const root = document.documentElement;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const key = 'tazi-page-transition';
  let navigating = false;
  let timer;
  const clear = () => {
    clearTimeout(timer);
    root.classList.remove('page-arriving', 'page-revealing', 'page-leaving', 'page-covered');
    navigating = false;
  };
  try {
    const pending = JSON.parse(sessionStorage.getItem(key) || 'null');
    sessionStorage.removeItem(key);
    if (!motion.matches && pending && pending.url === location.href && Date.now() - pending.time < 15000) {
      root.classList.add('page-arriving');
    }
  } catch { /* Navigation still works when storage is unavailable. */ }
  function afterWipe(name, fallback, done) {
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      root.removeEventListener('animationend', onEnd);
      clearTimeout(timer);
      done();
    };
    const onEnd = event => {
      if (event.target === root && event.pseudoElement === '::after' && event.animationName === name) finish();
    };
    root.addEventListener('animationend', onEnd);
    timer = setTimeout(finish, fallback);
  }
  function reveal() {
    if (!root.classList.contains('page-arriving')) return;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      setTimeout(() => {
        afterWipe('page-wipe-reveal', 1000, clear);
        root.classList.add('page-revealing');
      }, 100);
    }));
  }
  document.addEventListener('DOMContentLoaded', reveal, { once: true });
  addEventListener('pageshow', event => {
    if (!event.persisted) return;
    clear();
    if (!motion.matches) { root.classList.add('page-arriving'); reveal(); }
  });
  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || motion.matches) return;
    const link = event.target.closest('a[href]');
    if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self')) return;
    const url = new URL(link.href, location.href);
    if (!['http:', 'https:', 'file:'].includes(url.protocol) || url.origin !== location.origin) return;
    if (!/\/$|\.html?$/i.test(url.pathname)) return;
    const normal = path => path.replace(/index\.html$/, '');
    if (normal(url.pathname) === normal(location.pathname) && url.search === location.search) return;
    event.preventDefault();
    if (navigating) return;
    navigating = true;
    document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close());
    clearTimeout(timer);
    root.classList.remove('page-arriving', 'page-revealing');
    root.classList.add('page-leaving');
    afterWipe('page-wipe-cover', 850, () => {
      try { sessionStorage.setItem(key, JSON.stringify({ url: url.href, time: Date.now() })); } catch {}
      location.assign(url.href);
      timer = setTimeout(clear, 3000);
    });
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('page-covered')));
  });
})();
