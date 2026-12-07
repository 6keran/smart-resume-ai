(() => {
  'use strict';

  const root = document.documentElement;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');

  // Keep the classic CDN build compatible with a page opened from the filesystem.
  const sceneSettings = {
    libraryUrl: 'https://cdn.jsdelivr.net/npm/three@0.149.0/build/three.min.js',
    radius: 1.05,
    tube: 0.33,
    lengthSegments: 144,
    tubeSegments: 16,
    p: 2,
    q: 3,
    rotationSpeed: 0.16,
  };

  function initTheme() {
    const button = document.querySelector('.theme-toggle');
    const storageKey = 'sai-kiran-theme';
    let savedTheme;

    // Some browsers restrict storage for local files or private sessions.
    try {
      savedTheme = window.localStorage.getItem(storageKey);
    } catch {
      savedTheme = null;
    }

    function applyTheme(theme) {
      root.dataset.theme = theme;
      const label = `Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`;
      button?.setAttribute('aria-label', label);
      button?.setAttribute('title', label);
    }

    applyTheme(savedTheme === 'light' || savedTheme === 'dark' ? savedTheme : 'dark');
    button?.addEventListener('click', () => {
      const theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
      applyTheme(theme);

      try {
        window.localStorage.setItem(storageKey, theme);
      } catch {
        // The selected theme still applies for the current page.
      }
    });
  }

  function initNavigation() {
    const menuButton = document.querySelector('.menu-toggle');
    const nav = document.getElementById('site-navigation');
    const header = menuButton?.closest('header');
    const mobileMenu = window.matchMedia('(max-width: 760px)');
    const links = Array.from(nav?.querySelectorAll('[data-nav-link]') ?? []);
    const sections = links.map((link) => ({
      link,
      section: document.getElementById(link.hash.slice(1)),
    })).filter(({ section }) => section);
    let framePending = false;
    let activeLink;

    function setMenuOpen(open) {
      nav.classList.toggle('is-open', open);
      menuButton.setAttribute('aria-expanded', String(open));
      menuButton.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
    }

    if (menuButton && nav) {
      const isOpen = () => menuButton.getAttribute('aria-expanded') === 'true';
      menuButton.addEventListener('click', () => {
        const open = !isOpen();
        setMenuOpen(open);
        if (open) links[0]?.focus({ preventScroll: true });
      });
      nav.addEventListener('click', (event) => {
        const link = event.target.closest('[data-nav-link]');
        if (!link || !isOpen()) return;
        setMenuOpen(false);

        if (event.detail === 0) {
          const destination = sections.find((entry) => entry.link === link)?.section;
          destination?.setAttribute('tabindex', '-1');
          destination?.focus({ preventScroll: true });
        }
      });
      document.addEventListener('pointerdown', (event) => {
        if (isOpen() && !nav.contains(event.target) && !menuButton.contains(event.target)) {
          setMenuOpen(false);
        }
      });
      document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && isOpen()) {
          setMenuOpen(false);
          menuButton.focus();
        }
      });
      mobileMenu.addEventListener?.('change', () => setMenuOpen(false));
      setMenuOpen(false);
    }

    function updateActiveLink() {
      framePending = false;
      const viewportHeight = window.innerHeight;
      const marker = (header?.offsetHeight ?? 0) + viewportHeight * 0.2;
      let current = sections[0].link;

      for (const { link, section } of sections) {
        if (section.getBoundingClientRect().top <= marker) current = link;
      }

      // A short final section may reach the bottom before crossing the marker.
      if (window.scrollY > 0 && window.scrollY + viewportHeight >= root.scrollHeight - 2) {
        current = sections[sections.length - 1].link;
      }

      if (current === activeLink) return;
      links.forEach((link) => {
        if (link === current) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      });
      activeLink = current;
    }

    function queueActiveLinkUpdate() {
      if (framePending) return;
      framePending = true;
      window.requestAnimationFrame(updateActiveLink);
    }

    if (sections.length) {
      updateActiveLink();
      window.addEventListener('scroll', queueActiveLinkUpdate, { passive: true });
      window.addEventListener('resize', queueActiveLinkUpdate);
      window.addEventListener('hashchange', queueActiveLinkUpdate);
    }

    root.setAttribute('data-ui-ready', '');
  }

  function initReveal() {
    if (reducedMotion.matches || !('IntersectionObserver' in window)) return;
    const elements = document.querySelectorAll('[data-reveal]');

    function show(element) {
      element.classList.add('is-visible');
      observer.unobserve(element);
    }

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) show(entry.target);
      });
    }, { rootMargin: '0px 0px -28px' });

    // Keep the first screen visible and reveal off-screen content as it arrives.
    elements.forEach((element) => {
      if (element.getBoundingClientRect().top < window.innerHeight - 28) show(element);
      else observer.observe(element);
    });
    root.setAttribute('data-reveal-ready', '');

    document.addEventListener('focusin', (event) => {
      let element = event.target.closest('[data-reveal]');
      while (element) {
        show(element);
        element = element.parentElement?.closest('[data-reveal]');
      }
    });

    reducedMotion.addEventListener?.('change', () => {
      if (!reducedMotion.matches) return;
      elements.forEach(show);
      root.removeAttribute('data-reveal-ready');
    });
  }

  function initCardTilt() {
    document.querySelectorAll('[data-tilt]').forEach((card) => {
      let bounds;

      function reset() {
        bounds = null;
        card.style.removeProperty('--tilt-x');
        card.style.removeProperty('--tilt-y');
      }

      card.addEventListener('pointerenter', () => {
        if (finePointer.matches && !reducedMotion.matches) bounds = card.getBoundingClientRect();
      });
      card.addEventListener('pointermove', (event) => {
        if (!bounds || event.pointerType !== 'mouse') return;
        const x = (event.clientX - bounds.left) / bounds.width - 0.5;
        const y = (event.clientY - bounds.top) / bounds.height - 0.5;
        card.style.setProperty('--tilt-x', `${(-y * 7).toFixed(2)}deg`);
        card.style.setProperty('--tilt-y', `${(x * 7).toFixed(2)}deg`);
      });
      card.addEventListener('pointerleave', reset);
      card.addEventListener('pointercancel', reset);
      reducedMotion.addEventListener?.('change', reset);
    });
  }

  function initContactForm() {
    const form = document.getElementById('contact-form');
    const status = document.getElementById('form-status');
    if (!form || !status) return;

    const nameField = form.elements.namedItem('name');
    const messageField = form.elements.namedItem('message');

    form.addEventListener('input', (event) => {
      event.target.setCustomValidity?.('');
      status.textContent = '';
    });

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      status.textContent = '';
      nameField.setCustomValidity(nameField.value.trim() ? '' : 'Enter your name.');
      messageField.setCustomValidity(messageField.value.trim() ? '' : 'Enter a message.');
      if (!form.reportValidity()) return;

      // TODO: Send the validated form to an API endpoint or a service such as Formspree.
      // Show a delivery confirmation only after that service returns success.
      status.textContent = 'Your message passed validation. To send it, use the email link.';
    });

    const submitButton = form.querySelector('.form-submit');
    if (submitButton) submitButton.disabled = false;
  }

  function makeKnot(THREE) {
    const { radius, tube, lengthSegments, tubeSegments, p, q } = sceneSettings;
    const geometry = new THREE.TorusKnotGeometry(radius, tube, lengthSegments, tubeSegments, p, q);
    const surface = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 2,
    }));
    const vertices = geometry.getAttribute('position');
    const normals = geometry.getAttribute('normal');
    const linePositions = [];
    const lineTones = [];
    const stride = tubeSegments + 1;

    function appendVertex(index) {
      const x = vertices.getX(index);
      const y = vertices.getY(index);
      const z = vertices.getZ(index);
      linePositions.push(x, y, z);
      const light = 0.58 * normals.getZ(index) + 0.36 * normals.getY(index) - 0.25 * normals.getX(index);
      lineTones.push(THREE.MathUtils.clamp(0.42 + 0.42 * light - 0.1 * y, 0.12, 0.88));
    }

    // Trace the tube and its cross sections without the diagonals of triangle wireframes.
    for (let row = 0; row < lengthSegments; row += 1) {
      for (let column = 0; column < tubeSegments; column += 1) {
        const index = row * stride + column;
        appendVertex(index);
        appendVertex(index + stride);
        if (row % 2 === 0) {
          appendVertex(index);
          appendVertex(index + 1);
        }
      }
    }

    const wireGeometry = new THREE.BufferGeometry();
    wireGeometry.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
    const colors = new THREE.BufferAttribute(new Float32Array(linePositions.length), 3);
    wireGeometry.setAttribute('color', colors);
    const wires = new THREE.LineSegments(wireGeometry, new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      opacity: 0.88,
    }));
    const knot = new THREE.Group();
    knot.add(surface, wires);

    const shadow = new THREE.Color('#284da9');
    const highlight = new THREE.Color('#92b2ff');
    const color = new THREE.Color();
    surface.material.color.set('#121e35');
    lineTones.forEach((tone, index) => {
      color.copy(shadow).lerp(highlight, tone);
      colors.setXYZ(index, color.r, color.g, color.b);
    });

    return knot;
  }

  function makeOrbit(THREE, width, height, angle) {
    const vertices = [];
    for (let i = 0; i < 96; i += 1) {
      const point = i / 96 * Math.PI * 2;
      vertices.push(new THREE.Vector3(Math.cos(point) * width, Math.sin(point) * height, 0));
    }

    const geometry = new THREE.BufferGeometry().setFromPoints(vertices);
    const material = new THREE.LineBasicMaterial({
      color: '#5483ff',
      transparent: true,
      opacity: 0.29,
      depthWrite: false,
    });
    const orbit = new THREE.LineLoop(geometry, material);
    orbit.rotation.set(-0.42, 0.16, angle);
    return orbit;
  }

  function buildScene(THREE, canvas, context) {
    const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
    renderer.setClearColor(0x000000, 0);

    const camera = new THREE.PerspectiveCamera(37, 1, 0.1, 24);
    const scene = new THREE.Scene();
    const knot = makeKnot(THREE);
    const orbit = makeOrbit(THREE, 2.25, 0.88, -0.42);
    const core = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.115, 0),
      new THREE.MeshBasicMaterial({ color: '#faf2da' }),
    );
    const halo = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.235, 0),
      new THREE.MeshBasicMaterial({
        color: '#7499ff',
        transparent: true,
        opacity: 0.33,
        wireframe: true,
      }),
    );
    scene.add(knot, orbit, core, halo);

    function resize() {
      const { clientWidth: width, clientHeight: height } = canvas;
      if (!width || !height) return;
      camera.aspect = width / height;
      camera.position.z = 8.8 * Math.max(1, 0.84 / camera.aspect);
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, finePointer.matches ? 1.5 : 1.25));
      renderer.setSize(width, height, false);
    }

    function render(angle, pointerX, pointerY) {
      knot.rotation.set(0.4 + Math.sin(angle) * 0.12 + pointerY, 0.46 + angle + pointerX, -0.22);
      halo.rotation.set(angle * 0.45, angle, -0.22);
      renderer.render(scene, camera);
    }

    return { resize, render };
  }

  function initHero() {
    const visual = document.querySelector('.hero-visual');
    const canvas = document.getElementById('hero-canvas');
    const connection = navigator.connection;
    const lowPower = navigator.deviceMemory <= 2 || navigator.hardwareConcurrency <= 2;
    if (!visual || !canvas || lowPower || connection?.saveData || connection?.effectiveType?.endsWith('2g')) return;

    let scene;
    let loadScheduled = false;
    let loadStarted = false;
    let inView = !('IntersectionObserver' in window);
    let contextLost = false;
    let frame = 0;
    let lastRender = 0;
    let angle = 0;
    let targetX = 0;
    let targetY = 0;
    let pointerX = 0;
    let pointerY = 0;

    function canAnimate() {
      return inView && !document.hidden && !reducedMotion.matches && !contextLost;
    }

    function animate(time) {
      frame = window.requestAnimationFrame(animate);
      // Cap rendering near 30 fps and keep the rotation speed time-based.
      if (time - lastRender < 30) return;
      const step = lastRender ? Math.min((time - lastRender) / 1000, 0.08) : 0;
      lastRender = time;
      angle += step * sceneSettings.rotationSpeed;
      pointerX += (targetX - pointerX) * 0.1;
      pointerY += (targetY - pointerY) * 0.1;
      scene.render(angle, pointerX, pointerY);
      if (!visual.classList.contains('has-scene')) visual.classList.add('has-scene');
    }

    function syncAnimation() {
      if (!canAnimate()) {
        window.cancelAnimationFrame(frame);
        frame = 0;
        lastRender = 0;
        if (reducedMotion.matches || contextLost) visual.classList.remove('has-scene');
        return;
      }

      if (scene) {
        if (!frame) frame = window.requestAnimationFrame(animate);
      } else if (!loadScheduled && !loadStarted && navigator.onLine !== false) {
        loadScheduled = true;
        if ('requestIdleCallback' in window) window.requestIdleCallback(loadScene, { timeout: 1400 });
        else window.setTimeout(loadScene, 180);
      }
    }

    function loadScene() {
      loadScheduled = false;
      if (!canAnimate()) return;
      loadStarted = true;

      const options = { alpha: true, antialias: true, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true };
      let context;
      try {
        context = canvas.getContext('webgl2', options) || canvas.getContext('webgl', options);
      } catch {
        return;
      }
      if (!context) return;

      function startScene() {
        if (!window.THREE) return;
        try {
          scene = buildScene(window.THREE, canvas, context);
          scene.resize();
          syncAnimation();
        } catch {
          scene = undefined;
        }
      }

      if (window.THREE) {
        startScene();
        return;
      }

      const library = document.createElement('script');
      library.src = sceneSettings.libraryUrl;
      library.async = true;
      library.fetchPriority = 'low';
      library.addEventListener('load', startScene, { once: true });
      document.head.append(library);
      // The static artwork stays visible if the library or graphics context is unavailable.
    }

    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver(([entry]) => {
        inView = entry.isIntersecting;
        syncAnimation();
      });
      observer.observe(visual);
    }

    if ('ResizeObserver' in window) {
      const observer = new ResizeObserver(() => scene?.resize());
      observer.observe(canvas);
    } else {
      window.addEventListener('resize', () => scene?.resize());
    }

    visual.addEventListener('pointermove', (event) => {
      if (!scene || !finePointer.matches || reducedMotion.matches) return;
      if (event.pointerType !== 'mouse') return;
      const bounds = visual.getBoundingClientRect();
      targetX = ((event.clientX - bounds.left) / bounds.width - 0.5) * 0.32;
      targetY = ((event.clientY - bounds.top) / bounds.height - 0.5) * 0.22;
    }, { passive: true });
    visual.addEventListener('pointerleave', () => {
      targetX = 0;
      targetY = 0;
    });
    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      contextLost = true;
      syncAnimation();
    });
    canvas.addEventListener('webglcontextrestored', () => {
      // Three.js resets its renderer in its own handler before the next frame.
      contextLost = false;
      syncAnimation();
    });
    document.addEventListener('visibilitychange', syncAnimation);
    window.addEventListener('online', syncAnimation);
    reducedMotion.addEventListener?.('change', syncAnimation);
    syncAnimation();
  }

  initTheme();
  initNavigation();
  initReveal();
  initCardTilt();
  initContactForm();
  initHero();
})();
