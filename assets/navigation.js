(() => {
  // Normalize even links supplied by an older cached page, including new-tab navigation.
  const pageUrl = new URL(document.baseURI);
  if (['http:', 'https:'].includes(pageUrl.protocol)) {
    document.querySelectorAll('a[href]').forEach(link => {
      const target = new URL(link.getAttribute('href'), pageUrl);
      if (target.origin === pageUrl.origin && /\/index\.html$/.test(target.pathname)) {
        target.pathname = target.pathname.replace(/index\.html$/, '');
        link.href = target.href;
      }
    });
  }
  // Directory URLs stay clean on web servers; file browsing needs an explicit file.
  if (location.protocol === 'file:') {
    document.querySelectorAll('a[href]').forEach(link => {
      const target = new URL(link.getAttribute('href'), location.href);
      if (target.protocol === 'file:' && target.pathname.endsWith('/')) {
        target.pathname += 'index.html';
        link.href = target.href;
      }
    });
  } else if (/\/index\.html$/.test(location.pathname)) {
    history.replaceState(history.state, '', location.pathname.replace(/index\.html$/, '') + location.search + location.hash);
  }

  const dropdowns = [...document.querySelectorAll('.sectors-dropdown')];
  document.addEventListener('click', event => {
    dropdowns.forEach(dropdown => {
      if (!dropdown.contains(event.target) || event.target.closest('a')) dropdown.open = false;
    });
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const dropdown = dropdowns.find(item => item.open && item.contains(document.activeElement));
    if (!dropdown) return;
    event.preventDefault();
    event.stopPropagation();
    dropdown.open = false;
    dropdown.querySelector('summary').focus();
  }, true);
  matchMedia('(min-width:701px)').addEventListener('change', () => {
    dropdowns.forEach(dropdown => { dropdown.open = false; });
  });
})();
