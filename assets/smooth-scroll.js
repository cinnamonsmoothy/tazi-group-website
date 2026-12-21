(() => {
  const root = document.documentElement;
  const desktop = matchMedia('(min-width:1025px)');
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  let instance = null;
  let rafId = null;
  let disposed = false;
  const blocked = () => ['charging','connecting-logo','menu-open','custom-page-frozen'].some(name => root.classList.contains(name));
  function stopInstance() {
    if (rafId !== null) cancelAnimationFrame(rafId);
    rafId = null;
    instance?.destroy();
    instance = null;
  }
  function syncLock() {
    if (!instance) return;
    if (blocked()) {
      if (!instance.isStopped) instance.stop();
    } else if (instance.isStopped) {
      instance.start();
      instance.resize();
      instance.scrollTo(scrollY, { immediate:true, force:true });
    }
  }
  function reconcile() {
    if (disposed || innerWidth <= 1024 || !desktop.matches || reduced.matches || root.classList.contains('custom-page-shell')) { stopInstance(); return; }
    if (!instance && window.Lenis) {
      instance = new Lenis({
        duration:1.2,
        easing:t => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        lerp:0.1,
        smoothWheel:true,
        wheelMultiplier:1,
        syncTouch:false,
        touchMultiplier:2,
        infinite:false,
        autoRaf:false,
        virtualScroll:({event}) => !event.defaultPrevented && !blocked()
      });
      function raf(time) {
        if (!instance || disposed) return;
        if (innerWidth <= 1024) { stopInstance(); return; }
        instance.raf(time);
        rafId = requestAnimationFrame(raf);
      }
      rafId = requestAnimationFrame(raf);
    }
    syncLock();
  }
  const observer = new MutationObserver(syncLock);
  observer.observe(root, { attributes:true, attributeFilter:['class'] });
  desktop.addEventListener('change', reconcile);
  addEventListener('resize', reconcile, {passive:true});
  reduced.addEventListener('change', reconcile);
  window.taziSmoothScroll = {
    get instance() { return instance; },
    destroy() {
      disposed = true;
      observer.disconnect();
      desktop.removeEventListener('change', reconcile);
      removeEventListener('resize', reconcile);
      reduced.removeEventListener('change', reconcile);
      stopInstance();
    }
  };
  reconcile();
})();
