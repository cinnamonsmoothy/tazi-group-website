(() => {
  const header = document.querySelector('header');
  function updateHeader() { header.classList.toggle('scrolled', scrollY > 30); }
  addEventListener('scroll', updateHeader, { passive: true });
  updateHeader();
  const menu = document.querySelector('.mobile-menu');
  const toggle = document.querySelector('.menu-toggle');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let closing = false;
  function closeMenu() {
    if (!menu.open || closing) return;
    if (motion.matches) { menu.close(); return; }
    closing = true;
    menu.classList.add('closing');
    menu.addEventListener('animationend', () => {
      menu.close();
      menu.classList.remove('closing');
      closing = false;
    }, { once: true });
  }
  toggle.addEventListener('click', () => {
    menu.showModal();
    document.documentElement.classList.add('menu-open');
    toggle.setAttribute('aria-expanded', 'true');
  });
  menu.querySelector('.menu-close').addEventListener('click', closeMenu);
  menu.addEventListener('cancel', event => { event.preventDefault(); closeMenu(); });
  menu.addEventListener('close', () => {
    document.documentElement.classList.remove('menu-open');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.focus({ preventScroll: true });
  });
  menu.querySelectorAll('nav a').forEach(link => link.addEventListener('click', closeMenu));
  matchMedia('(min-width:701px)').addEventListener('change', event => {
    if (event.matches && menu.open) closeMenu();
  });
})();
