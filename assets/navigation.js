(() => {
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
