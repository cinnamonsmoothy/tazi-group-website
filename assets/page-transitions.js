(() => {
  const cleanUrl = url => {
    if (['http:', 'https:'].includes(url.protocol)) url.pathname = url.pathname.replace(/\/index\.html$/, '/');
    return url;
  };
  if (['http:', 'https:'].includes(location.protocol) && /\/index\.html$/.test(location.pathname)) {
    history.replaceState(history.state, '', location.pathname.replace(/index\.html$/, '') + location.search + location.hash);
  }
  const root = document.documentElement;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const channel = 'tazi-navigation';
  const meta = document.querySelector('meta[name="tazi-document-url"]');
  const documentUrl = cleanUrl(new URL(meta?.content || location.href));
  const embedded = self !== top && (meta || documentUrl.searchParams.has('tazi-page-preview'));
  documentUrl.searchParams.delete('tazi-page-preview');
  if (embedded) {
    root.setAttribute('data-page-navigation', '');
    root.classList.add('custom-page-frozen');
    const send = (type, data = {}) => parent.postMessage({ channel, type, ...data }, '*');
    document.addEventListener('click', event => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target.closest('a[href]');
      if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self')) return;
      const target = cleanUrl(new URL(link.href, documentUrl));
      target.searchParams.delete('tazi-page-preview');
      const normal = path => path.replace(/index\.html$/, '');
      const refreshHome = link.classList.contains('brand') && !!link.closest('header');
      if (refreshHome) {
        event.preventDefault();
        send('navigate', { url:target.href, refresh:true });
        return;
      }
      if (normal(target.pathname) === normal(documentUrl.pathname) && target.search === documentUrl.search && target.hash) {
        event.preventDefault();
        const element = document.getElementById(decodeURIComponent(target.hash.slice(1)));
        element?.scrollIntoView({ behavior: motion.matches ? 'instant' : 'smooth' });
        send('hash', { url:target.href });
      } else if (target.origin === documentUrl.origin && /\/$|\.html?$/i.test(target.pathname)) {
        event.preventDefault();
        if (link.closest('.mobile-menu')) event.stopPropagation();
        send('navigate', { url:target.href });
      } else if (['http:', 'https:'].includes(target.protocol)) {
        link.target = '_top';
      }
    }, true);
    let queued = false;
    addEventListener('scroll', () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; send('scroll', { y:scrollY }); });
    }, { passive:true });
    addEventListener('message', event => {
      if (event.source !== parent || event.data?.channel !== channel) return;
      if (event.data.type === 'freeze') root.classList.add('custom-page-frozen');
      if (event.data.type === 'activate') { root.classList.remove('custom-page-frozen'); send('scroll', { y:scrollY, title:document.title }); }
      if (event.data.type === 'restore-scroll') scrollTo({ top:event.data.y || 0, behavior:'instant' });
      if (event.data.type === 'hash') document.getElementById(decodeURIComponent(event.data.hash.slice(1)))?.scrollIntoView({ behavior:'instant' });
    });
    send('ready', { title:document.title });
    return;
  }

  // The initial document's scripts are disposed once; later pages have isolated
  // document lifecycles, so removing a page also removes its listeners and timers.
  const clock = { raf:requestAnimationFrame.bind(window), timeout:setTimeout.bind(window) };
  let disposeInitial = () => {};
  let activePage = null;
  const localFiles = location.protocol === 'file:';
  const shellUrl = new URL(location.href);
  const siteRoot = new URL('../', document.currentScript.src);
  const requestedLocalPage = shellUrl.searchParams.get('tazi-page');
  shellUrl.searchParams.delete('tazi-page');
  let currentUrl = shellUrl.href;
  const address = raw => {
    if (!localFiles) return cleanUrl(new URL(raw)).href;
    const result = new URL(shellUrl);
    if (raw !== shellUrl.href) {
      const target = new URL(raw);
      const route = target.pathname.startsWith(siteRoot.pathname) ? target.pathname.slice(siteRoot.pathname.length) + target.search + target.hash : raw;
      result.searchParams.set('tazi-page', route);
      result.hash = '';
    }
    return result.href;
  };
  let bootPage = null;
  if (localFiles && requestedLocalPage) {
    try {
      const candidate = new URL(requestedLocalPage, siteRoot);
      if (candidate.protocol === 'file:' && candidate.pathname.startsWith(siteRoot.pathname)) bootPage = candidate.href;
    } catch {}
  }
  let currentScroll = scrollY;
  let navigating = false;
  let pendingTraversal;
  const state = (url, y) => ({ ...history.state, taziPage:{ url, y } });
  history.replaceState(state(bootPage || currentUrl, currentScroll), '', bootPage ? address(bootPage) : address(currentUrl));
  history.scrollRestoration = 'manual';
  const normal = path => path.replace(/index\.html$/, '');
  const notify = (frame, type, data = {}) => frame?.contentWindow?.postMessage({ channel, type, ...data }, '*');

  async function prepare(target, restoreY) {
    const frame = document.createElement('iframe');
    frame.className = 'custom-page-layer custom-page-incoming';
    frame.title = 'Next page';
    frame.setAttribute('aria-hidden', 'true');
    frame.inert = true;
    const loaded = new Promise((resolve, reject) => {
      frame.addEventListener('load', resolve, { once:true });
      frame.addEventListener('error', reject, { once:true });
    });
    if (target.protocol === 'file:') {
      const preview = new URL(target);
      preview.searchParams.set('tazi-page-preview', '1');
      frame.src = preview.href;
    } else {
      const response = await fetch(target.href, { credentials:'same-origin', cache:'no-cache' });
      if (!response.ok) throw new Error(`Page request failed (${response.status})`);
      const parsed = new DOMParser().parseFromString(await response.text(), 'text/html');
      parsed.querySelector('base')?.remove();
      const base = parsed.createElement('base'); base.href = target.href;
      const marker = parsed.createElement('meta'); marker.name = 'tazi-document-url'; marker.content = target.href;
      parsed.head.prepend(base, marker);
      frame.srcdoc = '<!doctype html>' + parsed.documentElement.outerHTML;
    }
    root.append(frame);
    await loaded;
    // Scripts, styles and eager images finish before either animation starts.
    if (restoreY != null) notify(frame, 'restore-scroll', { y:restoreY });
    else if (target.hash) notify(frame, 'hash', { hash:target.hash });
    await new Promise(resolve => clock.raf(() => clock.raf(resolve)));
    return frame;
  }

  function play(frame) {
    if (motion.matches) return Promise.resolve();
    return new Promise(resolve => {
      frame.addEventListener('animationend', event => {
        if (event.target === frame && event.animationName === 'page-in') resolve();
      });
      root.classList.add('custom-page-animating');
    });
  }

  async function navigate(rawUrl, options = {}) {
    const target = cleanUrl(new URL(rawUrl, currentUrl));
    if (target.origin !== new URL(currentUrl).origin) return;
    if (target.protocol === 'file:' && target.pathname.endsWith('/')) target.pathname += 'index.html';
    if (navigating) { if (options.traversal) pendingTraversal = [target.href, options]; return; }
    navigating = true;
    let incoming;
    const fixedStyles = [];
    try {
      if (!options.traversal) history.replaceState(state(currentUrl, activePage ? currentScroll : scrollY), '', address(currentUrl));
      incoming = await prepare(target, options.y);
      if (activePage) {
        notify(activePage, 'freeze');
        activePage.classList.add('custom-page-outgoing');
        activePage.inert = true;
      } else {
        window.taziSmoothScroll?.destroy();
        disposeInitial();
        // A modal dialog lives above the page layers. Keep its appearance while
        // returning it to the outgoing document so the exact page-out animation
        // can carry the menu away together with the rest of that document.
        document.querySelectorAll('dialog[open]').forEach(dialog => {
          dialog.addEventListener('close', event => event.stopImmediatePropagation(), {capture:true,once:true});
          dialog.classList.add('navigation-menu-snapshot');
          dialog.close();
          dialog.show();
        });
        const fixed = [...document.body.querySelectorAll('*')].filter(e => getComputedStyle(e).position === 'fixed')
          .map(e => ({ e, rect:e.getBoundingClientRect(), style:e.getAttribute('style') }));
        root.classList.add('custom-page-initial');
        fixed.forEach(({e,rect,style}) => {
          fixedStyles.push([e,style]);
          Object.assign(e.style,{position:'absolute',top:(rect.top+scrollY)+'px',left:rect.left+'px',right:'auto',bottom:'auto',width:rect.width+'px',height:rect.height+'px',margin:'0'});
        });
      }
      if (!options.skipAnimation) await play(incoming);
      if (!options.traversal && !options.replace) history.pushState(state(target.href, options.y || 0), '', address(target.href));
      else history.replaceState(state(target.href, options.y || 0), '', address(target.href));
      if (activePage) activePage.remove();
      else { document.body.replaceChildren(); document.body.removeAttribute('style'); document.body.className = ''; }
      root.classList.remove('custom-page-animating','custom-page-initial','charging','connecting-logo','connection-armed','menu-open');
      root.classList.add('custom-page-shell');
      incoming.classList.remove('custom-page-incoming');
      incoming.classList.add('custom-page-active');
      root.classList.remove('custom-page-boot');
      incoming.removeAttribute('aria-hidden');
      incoming.inert = false;
      activePage = incoming;
      notify(incoming, 'activate');
      currentUrl = target.href;
      currentScroll = options.y || 0;
      try { document.title = incoming.contentDocument.title; } catch {}
      incoming.title = document.title;
      incoming.focus({ preventScroll:true });
      // Keep this exact incoming document alive. No reload or second initialization.
    } catch (error) {
      incoming?.remove();
      root.classList.remove('custom-page-animating','custom-page-initial');
      activePage?.classList.remove('custom-page-outgoing');
      if (activePage) { activePage.inert = false; notify(activePage,'activate'); }
      fixedStyles.forEach(([e,style]) => style === null ? e.removeAttribute('style') : e.setAttribute('style',style));
      root.classList.remove('custom-page-boot');
      console.error('Page navigation failed; existing page retained.', error);
    } finally {
      navigating = false;
      if (pendingTraversal) { const next = pendingTraversal; pendingTraversal = null; navigate(...next); }
    }
  }

  addEventListener('message', event => {
    if (event.data?.channel !== channel) return;
    if (event.source !== activePage?.contentWindow) return;
    const data = event.data;
    if (data.type === 'navigate') navigate(data.url, {replace:!!data.refresh && normal(new URL(data.url).pathname) === normal(new URL(currentUrl).pathname)});
    if (data.type === 'scroll') {
      if(data.title) { document.title=data.title; activePage.title=data.title; }
      currentScroll = data.y;
      if (!navigating) history.replaceState(state(currentUrl,currentScroll),'',address(currentUrl));
    }
    if (data.type === 'hash') { currentUrl = data.url; history.pushState(state(currentUrl,currentScroll),'',address(currentUrl)); }
  });
  addEventListener('popstate', event => {
    const target = event.state?.taziPage?.url || (localFiles ? new URL(location.href).searchParams.get('tazi-page') || shellUrl.href : location.href);
    if (normal(new URL(target).pathname) === normal(new URL(currentUrl).pathname) && activePage) {
      currentUrl = target;
      notify(activePage,'restore-scroll',{ y:event.state?.taziPage?.y || 0 });
    } else navigate(target,{ traversal:true,y:event.state?.taziPage?.y || 0 });
  });
  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('a[href]');
    if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self')) return;
    const target = cleanUrl(new URL(link.href, currentUrl));
    if (!['http:','https:','file:'].includes(target.protocol) || target.origin !== new URL(currentUrl).origin || !/\/$|\.html?$/i.test(target.pathname)) return;
    const refreshHome = link.classList.contains('brand') && !!link.closest('header');
    const samePage = normal(target.pathname) === normal(new URL(currentUrl).pathname) && target.search === new URL(currentUrl).search;
    if (samePage && !refreshHome) return;
    event.preventDefault();
    if (link.closest('.mobile-menu')) event.stopPropagation();
    navigate(target.href, {replace:refreshHome && samePage});
  }, true);

  if (bootPage) {
    root.setAttribute('data-page-navigation','');
    root.classList.add('custom-page-boot');
    document.addEventListener('DOMContentLoaded',()=>navigate(bootPage,{traversal:true,skipAnimation:true,y:history.state?.taziPage?.y || 0}),{once:true});
  }

  // Track the initial page's long-running work without changing its scripts.
  const cleanup = [];
  const rafIds = new Set(), timeoutIds = new Set(), intervalIds = new Set();
  const original = { raf:window.requestAnimationFrame,caf:window.cancelAnimationFrame,timeout:window.setTimeout,clearTimeout:window.clearTimeout,interval:window.setInterval,clearInterval:window.clearInterval };
  let disposed = false;
  window.requestAnimationFrame = callback => { let id=original.raf.call(window,time=>{rafIds.delete(id);if(!disposed)callback(time)});rafIds.add(id);return id };
  window.setTimeout = (callback,delay,...args) => { let id=original.timeout.call(window,()=>{timeoutIds.delete(id);if(!disposed)callback(...args)},delay);timeoutIds.add(id);return id };
  window.setInterval = (callback,delay,...args) => { const id=original.interval.call(window,()=>{if(!disposed)callback(...args)},delay);intervalIds.add(id);return id };
  for (const owner of [window,document]) {
    const add = owner.addEventListener;
    owner.addEventListener = function(type,listener,options){cleanup.push(()=>owner.removeEventListener(type,listener,options));return add.call(owner,type,listener,options)};
    cleanup.push(()=>{owner.addEventListener=add});
  }
  for (const name of ['IntersectionObserver','ResizeObserver','MutationObserver']) {
    const Native=window[name]; if(!Native)continue;
    window[name]=class extends Native{constructor(...args){super(...args);cleanup.push(()=>this.disconnect())}};
    cleanup.push(()=>{window[name]=Native});
  }
  disposeInitial = () => {
    if(disposed)return;disposed=true;
    rafIds.forEach(id=>original.caf.call(window,id));timeoutIds.forEach(id=>original.clearTimeout.call(window,id));intervalIds.forEach(id=>original.clearInterval.call(window,id));
    cleanup.reverse().forEach(fn=>fn());
    window.requestAnimationFrame=original.raf;window.setTimeout=original.timeout;window.setInterval=original.interval;
  };
})();
