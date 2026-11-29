const normalize = value => value.normalize('NFKC').toLocaleLowerCase().trim();

function setupCatalog(root) {
  const form = root.querySelector('form');
  const query = root.querySelector('[data-search-input]');
  const category = root.querySelector('[data-category-select]');
  const reset = root.querySelector('[data-clear-filters]');
  const empty = root.querySelector('[data-empty-state]');
  const result = root.querySelector('[data-result-count]');
  const count = result.querySelector('strong');
  const resultUnit = result.querySelector('[data-result-unit]');
  const languageLinks = [...document.querySelectorAll('[data-language-link]')];
  const buttons = [...root.querySelectorAll('[data-series-filter]')];
  const items = [...root.querySelectorAll('[data-capsule]')].map(node => ({
    node,
    series: node.dataset.series,
    category: node.dataset.category,
    search: normalize(node.dataset.search),
  }));
  const knownSeries = new Set(buttons.map(button => button.dataset.seriesFilter));
  const isLocalFile = location.protocol === 'file:';
  let series = 'all';

  function restoreUrlState() {
    const remembered = isLocalFile ? history.state?.atlasFilters : undefined;
    const params = new URLSearchParams(remembered ?? location.search);
    const selected = params.get('series');
    series = knownSeries.has(selected) ? selected : 'all';
    query.value = (params.get('q') || '').slice(0, query.maxLength);
    category.value = params.get('category') || '';
  }

  function syncAvailableCategories() {
    const categories = new Set();
    for (const item of items) {
      if (series === 'all' || item.series === series) categories.add(item.category);
    }
    for (const option of category.options) {
      const available = !option.value || categories.has(option.value);
      option.disabled = !available;
      option.hidden = !available;
    }
    if (!categories.has(category.value)) category.value = '';
  }

  function filterParameters() {
    const params = new URLSearchParams(location.search);
    const filters = { series: series === 'all' ? '' : series, q: query.value.trim(), category: category.value };
    for (const [key, value] of Object.entries(filters)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    return params;
  }

  function writeUrlState(params) {
    const url = new URL(location.href);
    url.search = params.toString();
    if (url.href === location.href && !isLocalFile) return;
    const state = isLocalFile ? { ...history.state, atlasFilters: params.toString() } : history.state;
    try {
      history.replaceState(state, '', url);
    } catch (error) {
      if (!isLocalFile) throw error;
      // Some browsers disallow changing the query of a file:// URL.
      // Keep the state on this history entry; navigation still carries it.
      try { history.replaceState(state, ''); } catch { /* Filtering still works. */ }
    }
  }

  function render(updateUrl = false) {
    syncAvailableCategories();
    const tokens = normalize(query.value).split(/\s+/u).filter(Boolean);
    let visible = 0;
    for (const item of items) {
      const show = (series === 'all' || item.series === series)
        && (!category.value || item.category === category.value)
        && tokens.every(token => item.search.includes(token));
      item.node.hidden = !show;
      if (show) visible++;
    }
    for (const button of buttons) {
      button.setAttribute('aria-pressed', String(series === button.dataset.seriesFilter));
    }
    if (count.textContent !== String(visible)) count.textContent = String(visible);
    const unit = visible === 1 ? resultUnit.dataset.singular : resultUnit.dataset.plural;
    if (resultUnit.textContent !== unit) resultUnit.textContent = unit;
    empty.hidden = visible !== 0;
    reset.hidden = series === 'all' && !category.value && !tokens.length;
    const params = filterParameters();
    if (updateUrl) writeUrlState(params);
    for (const link of languageLinks) {
      const url = new URL(link.href);
      url.search = params.toString();
      link.href = url.href;
    }
  }

  function clearFilters() {
    series = 'all';
    category.value = '';
    query.value = '';
    render(true);
    query.focus();
  }

  query.addEventListener('input', () => render(true));
  category.addEventListener('change', () => render(true));
  for (const button of buttons) {
    button.addEventListener('click', () => {
      series = button.dataset.seriesFilter;
      render(true);
    });
  }
  form.addEventListener('submit', event => {
    event.preventDefault();
    render(true);
  });
  reset.addEventListener('click', clearFilters);
  root.querySelector('[data-reset-empty]').addEventListener('click', clearFilters);
  window.addEventListener('popstate', () => {
    if (location.hash === '#top') return;
    restoreUrlState();
    render();
  });
  restoreUrlState();
  render();
}

const catalog = document.querySelector('[data-catalog]');
if (catalog) setupCatalog(catalog);
