// This function is inlined into the published capsules. Keep it self-contained
// so the mobile controls work on both a static host and file://.
export function installMobileLabInfo(title) {
  function setup() {
    // Keep the explicit embedding mode as authored by the capsule.
    if (new URLSearchParams(location.search).get('embed') === '1') return;

    const root = document.documentElement;
    const media = matchMedia('(max-width: 640px), (max-width: 900px) and (max-height: 500px) and (pointer: coarse)');
    const identity = document.querySelector('[data-teaching-identity], #header-card, #top-left-card, #top-badge, #top-header, header.top-bar');
    const hud = document.querySelector('[data-teaching-hud], #bottom-left-wrap, #hud-panel, #hud-card');
    const dock = document.querySelector('.teaching-dock, #dock, #control-dock');
    const actions = document.querySelector('.teaching-actions, #top-actions');
    const drawer = document.querySelector('[data-teaching-drawer], #knowledge-drawer, #drawer');
    const drawerToggle = document.querySelector('#btn-drawer, #drawer-toggle');
    const drawerClose = drawer?.querySelector('#btn-close-drawer, #drawer-close, #drawer-close-btn');
    if (!identity || !hud || !dock || !actions || !drawer || !drawerToggle) return;

    const bar = document.createElement('div');
    bar.id = 'atlas-mobile-info-bar';
    const titleText = document.createElement('span');
    titleText.className = 'atlas-mobile-info-title';
    const toggle = document.createElement('button');
    toggle.id = 'atlas-mobile-info-toggle';
    toggle.type = 'button';
    const toggleIcon = document.createElement('span');
    toggleIcon.setAttribute('aria-hidden', 'true');
    const toggleLabel = document.createElement('span');
    toggle.append(toggleIcon, toggleLabel);
    bar.append(titleText, toggle);
    document.body.append(bar);

    if (!identity.id) identity.id = 'atlas-mobile-identity';
    if (!hud.id) hud.id = 'atlas-mobile-hud';
    toggle.setAttribute('aria-controls', `${identity.id} ${hud.id}`);
    identity.setAttribute('data-atlas-mobile-identity', '');
    hud.setAttribute('data-atlas-mobile-hud', '');
    dock.setAttribute('data-atlas-mobile-dock', '');
    actions.setAttribute('data-atlas-mobile-actions', '');
    drawer.setAttribute('data-atlas-mobile-drawer', '');
    drawerToggle.setAttribute('data-atlas-mobile-drawer-toggle', '');

    let active = false;
    let expanded = false;
    let originalDrawerOpen = false;
    let frame = 0;
    const drawerIsOpen = () => !drawer.classList.contains('collapsed') &&
      !drawer.hidden && getComputedStyle(drawer).display !== 'none';

    function closeDrawer() {
      // Use the capsule's own handlers so its button, aria state, and
      // control layout stay synchronized with the drawer's visibility.
      if (drawerIsOpen()) (drawerClose ?? drawerToggle).click();
    }

    function updateLabels() {
      const english = (root.dataset.lang || root.lang).toLowerCase().startsWith('en');
      const name = english ? title.en : title.zh;
      titleText.textContent = name;
      titleText.title = name;
      toggleLabel.textContent = english
        ? (expanded ? 'Hide info' : 'Show info')
        : (expanded ? '收起信息' : '展开信息');
      toggleIcon.textContent = expanded ? '−' : '+';
      toggle.setAttribute('aria-expanded', String(expanded));
    }

    function measure() {
      if (!active) return;
      const set = (name, value) => {
        const rounded = `${Math.max(0, Math.ceil(value))}px`;
        if (root.style.getPropertyValue(name) !== rounded) root.style.setProperty(name, rounded);
      };
      set('--atlas-actions-end', actions.getBoundingClientRect().bottom);
      set('--atlas-bar-end', bar.getBoundingClientRect().bottom);
      set('--atlas-dock-clearance', innerHeight - dock.getBoundingClientRect().top + 8);
      const identityBox = identity.getBoundingClientRect();
      set('--atlas-identity-end', identityBox.height ? identityBox.bottom : bar.getBoundingClientRect().bottom);
    }

    function refresh() {
      if (!active) return;
      root.toggleAttribute('data-atlas-mobile-drawer-open', drawerIsOpen());
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        measure();
      });
    }

    const resizeObserver = new ResizeObserver(refresh);
    const drawerObserver = new MutationObserver(refresh);
    const languageObserver = new MutationObserver(updateLabels);

    function setExpanded(value) {
      expanded = value;
      root.toggleAttribute('data-atlas-mobile-expanded', expanded);
      updateLabels();
      refresh();
    }

    function updateViewport() {
      if (media.matches === active) return;
      if (media.matches) {
        originalDrawerOpen = drawerIsOpen();
        active = true;
        root.setAttribute('data-atlas-mobile-lab', '');
        closeDrawer();
        setExpanded(false);
        for (const element of [actions, bar, dock, identity]) resizeObserver.observe(element);
        drawerObserver.observe(drawer, { attributes: true, attributeFilter: ['class', 'hidden', 'style'] });
        languageObserver.observe(root, { attributes: true, attributeFilter: ['lang', 'data-lang'] });
        refresh();
      } else {
        active = false;
        resizeObserver.disconnect();
        drawerObserver.disconnect();
        languageObserver.disconnect();
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        for (const attribute of ['data-atlas-mobile-lab', 'data-atlas-mobile-expanded', 'data-atlas-mobile-drawer-open']) {
          root.removeAttribute(attribute);
        }
        for (const property of ['--atlas-actions-end', '--atlas-bar-end', '--atlas-dock-clearance', '--atlas-identity-end']) {
          root.style.removeProperty(property);
        }
        if (originalDrawerOpen && !drawerIsOpen()) drawerToggle.click();
        if (!originalDrawerOpen) closeDrawer();
      }
    }

    toggle.addEventListener('click', () => {
      closeDrawer();
      setExpanded(!expanded);
    });
    media.addEventListener('change', updateViewport);
    window.addEventListener('resize', refresh, { passive: true });
    updateViewport();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', setup, { once: true });
  } else {
    setup();
  }
}
