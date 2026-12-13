(function () {
  var TAB_KEY = 'sra_tab_id';
  var TAB_HEADER = 'X-Tab-Id';
  var TAB_RE = /^[a-zA-Z0-9_-]{12,64}$/;

  // A new tab cannot own another tab's HttpOnly cookie. Decide before hydration.
  var loginPath = document.documentElement.getAttribute('data-tab-login');
  if (loginPath === '/login' || loginPath === '/admin/login') {
    var stored = '';
    try { stored = window.sessionStorage.getItem(TAB_KEY) || ''; } catch (_e) {}
    if (!TAB_RE.test(stored)) {
      window.location.replace(loginPath + '?from=' + encodeURIComponent(location.pathname + location.search));
      return;
    }
  }

  function generateTabId() {
    try {
      var bytes = new Uint8Array(12);
      window.crypto.getRandomValues(bytes);
      var hex = '';
      for (var i = 0; i < bytes.length; i++) {
        hex += ('0' + bytes[i].toString(16)).slice(-2);
      }
      return 't_' + hex;
    } catch (_e) {
      return 't_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
    }
  }

  function getTabId() {
    try {
      var existing = window.sessionStorage.getItem(TAB_KEY);
      if (existing && TAB_RE.test(existing)) {
        return existing;
      }
      var fresh = generateTabId();
      window.sessionStorage.setItem(TAB_KEY, fresh);
      return fresh;
    } catch (_e) {
      if (!window.__sraFallbackTabId || !TAB_RE.test(window.__sraFallbackTabId)) {
        window.__sraFallbackTabId = generateTabId();
      }
      return window.__sraFallbackTabId;
    }
  }

  function rotateTabId() {
    var fresh = generateTabId();
    try {
      window.sessionStorage.setItem(TAB_KEY, fresh);
    } catch (_e) {
      window.__sraFallbackTabId = fresh;
    }
    return fresh;
  }

  function clearTabId() {
    try {
      window.sessionStorage.removeItem(TAB_KEY);
    } catch (_e) {
      window.__sraFallbackTabId = undefined;
    }
  }

  function isSameOriginUrl(input) {
    try {
      var rawUrl = typeof input === 'string'
        ? input
        : (input && typeof input.url === 'string'
            ? input.url
            : (input && typeof input.href === 'string' ? input.href : ''));
      if (!rawUrl) return false;
      if (rawUrl.charAt(0) === '/' && rawUrl.charAt(1) !== '/') return true;
      var parsed = new URL(rawUrl, window.location.origin);
      return parsed.origin === window.location.origin;
    } catch (_e) {
      return false;
    }
  }

  getTabId();

  window.__sraTabSession = {
    getTabId: getTabId,
    rotateTabId: rotateTabId,
    clearTabId: clearTabId,
  };

  if (typeof window.fetch === 'function' && !window.__sraFetchPatched) {
    var nativeFetch = window.fetch.bind(window);
    window.__sraFetchPatched = true;
    window.fetch = function (input, init) {
      try {
        if (isSameOriginUrl(input)) {
          var tabId = getTabId();
          var nextInit = init ? Object.assign({}, init) : {};
          var headers = new Headers(
            nextInit.headers || (input && typeof input !== 'string' && input.headers ? input.headers : undefined)
          );
          if (!headers.has(TAB_HEADER)) {
            headers.set(TAB_HEADER, tabId);
          }
          nextInit.headers = headers;
          return nativeFetch(input, nextInit);
        }
      } catch (_e) {
        // Fall back to native fetch if header cloning fails
      }
      return nativeFetch(input, init);
    };
  }
})();
