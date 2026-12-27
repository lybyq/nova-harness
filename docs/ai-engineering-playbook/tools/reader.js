/** 两套离线文档共用交互；只存外观偏好，不请求网络或执行正文命令。 */
(() => {
  const themeButton = document.getElementById('theme-button');
  /** @param {string} theme 明暗主题。 @returns {void} 同步颜色与可访问开关状态。 */
  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    themeButton.setAttribute('aria-pressed', String(theme === 'dark'));
    themeButton.setAttribute('aria-label', theme === 'dark' ? '切换到浅色主题' : '切换到深色主题');
  }
  try { const saved = localStorage.getItem('nova-docs-theme'); applyTheme(saved === 'dark' ? 'dark' : 'light'); }
  catch (_error) { applyTheme('light'); /* file:// 存储受限仍可正常切换外观。 */ }
  themeButton.addEventListener('click', () => {
    const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(theme);
    try { localStorage.setItem('nova-docs-theme', theme); } catch (_error) { /* 不依赖持久化。 */ }
  });
  document.getElementById('print-button').addEventListener('click', () => window.print());
  for (const table of document.querySelectorAll('.prose table')) { const wrapper = document.createElement('div'); wrapper.className = 'table-scroll'; table.before(wrapper); wrapper.append(table); }
  if (document.body.dataset.standalone === 'true') return;
  const docs = JSON.parse(document.getElementById('wiki-data').textContent);
  const dialog = document.getElementById('search-dialog');
  const input = document.getElementById('search-input');
  const results = document.getElementById('search-results');
  let active = 'start';
  let toastTimer;

  /** @param {string} text 提示文本。 @returns {void} 显示短暂的可访问状态提示。 */
  function toast(text) {
    const element = document.getElementById('toast');
    element.textContent = text;
    element.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => element.classList.remove('visible'), 2200);
  }

  /** @returns {void} 选择已知章节，不用 URL 内容拼接 HTML。 */
  function route() {
    const requested = location.hash.slice(1) || document.body.dataset.defaultPage || 'start';
    const pageId = requested.split('--')[0];
    const doc = docs.find((item) => item.id === pageId) ?? docs.find((item) => item.aliases?.includes(pageId)) ?? docs.find((item) => item.id === document.body.dataset.defaultPage) ?? docs[0];
    const changed = active !== doc.id;
    active = doc.id;
    document.body.dataset.home = String(doc.id === 'start' || doc.landing === true);
    for (const article of document.querySelectorAll('[data-article]')) article.hidden = article.dataset.article !== doc.id;
    for (const link of document.querySelectorAll('[data-page]')) {
      const selected = link.dataset.page === doc.id;
      link.classList.toggle('active', selected);
      if (selected) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
    }
    document.getElementById('breadcrumb').textContent = doc.title;
    const siteTitle = document.body.dataset.book === 'combined' ? 'Nova 统一学习中心' : document.body.dataset.book === 'nova' ? 'Nova Agent' : 'Vibe Coding';
    document.title = `${doc.title} · ${siteTitle}`;
    for (const link of document.querySelectorAll('[data-section]')) {
      const selected = link.dataset.section === doc.group;
      link.classList.toggle('active', selected);
      if (selected) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
    }
    const toc = document.getElementById('toc-links');
    toc.replaceChildren();
    for (const heading of doc.headings.filter((item) => item.level === 2)) {
      const link = document.createElement('a');
      link.href = `#${heading.anchor}`;
      link.textContent = heading.title;
      toc.append(link);
    }
    document.getElementById('sidebar').classList.remove('open');
    document.body.dataset.menuOpen = 'false';
    document.getElementById('menu-button').setAttribute('aria-expanded', 'false');
    const headingId = requested.replace(pageId, doc.id);
    if (requested.includes('--') && document.getElementById(headingId)) document.getElementById(headingId).scrollIntoView();
    else if (changed) window.scrollTo(0, 0);
  }

  /** @returns {void} 用文本节点创建搜索结果，不把输入当 HTML。 */
  function search() {
    const query = input.value.trim().toLowerCase();
    results.replaceChildren();
    if (!query) {
      const hint = document.createElement('p'); hint.className = 'search-hint'; hint.textContent = '输入产品、能力或问题关键词，搜索全部章节正文。'; results.append(hint); return;
    }
    const terms = query.split(/\s+/);
    const matches = docs.map((doc) => ({ doc, score: terms.reduce((total, term) => total + (doc.title.toLowerCase().includes(term) ? 8 : 0) + (doc.text.toLowerCase().includes(term) ? 1 : 0), 0) })).filter(({ doc }) => terms.every((term) => `${doc.title} ${doc.text}`.toLowerCase().includes(term))).sort((a, b) => b.score - a.score);
    for (const { doc } of matches) {
      const link = document.createElement('a'); link.href = `#${doc.id}`;
      const title = document.createElement('strong'); title.textContent = doc.title;
      const snippet = document.createElement('p');
      const position = doc.text.toLowerCase().indexOf(terms[0]);
      snippet.textContent = position >= 0 ? `…${doc.text.slice(Math.max(0, position - 28), position + 115).replace(/\s+/g, ' ')}…` : doc.description;
      link.append(title, snippet); link.addEventListener('click', () => dialog.close()); results.append(link);
    }
    if (!matches.length) { const hint = document.createElement('p'); hint.className = 'search-hint'; hint.textContent = '没有找到匹配内容，请换一个关键词。'; results.append(hint); }
  }

  /** @returns {void} 打开原生模态搜索，浏览器负责焦点约束与 Escape。 */
  function openSearch() { if (!dialog.open) dialog.showModal(); input.focus(); search(); }
  document.getElementById('search-open').addEventListener('click', openSearch);
  document.getElementById('search-close').addEventListener('click', () => dialog.close());
  input.addEventListener('input', search);
  document.addEventListener('keydown', (event) => { if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); openSearch(); } });
  document.getElementById('menu-button').addEventListener('click', (event) => {
    const open = document.getElementById('sidebar').classList.toggle('open'); event.currentTarget.setAttribute('aria-expanded', String(open));
    document.body.dataset.menuOpen = String(open);
  });
  const scrim = document.createElement('button');
  scrim.id = 'sidebar-scrim';
  scrim.className = 'sidebar-scrim';
  scrim.tabIndex = -1;
  scrim.setAttribute('aria-label', '关闭章节导航');
  document.querySelector('.main-shell').before(scrim);
  scrim.addEventListener('click', () => {
    document.getElementById('sidebar').classList.remove('open');
    document.body.dataset.menuOpen = 'false';
    document.getElementById('menu-button').setAttribute('aria-expanded', 'false');
    document.getElementById('menu-button').focus();
  });
  window.addEventListener('resize', () => {
    if (innerWidth < 960) return;
    document.getElementById('sidebar').classList.remove('open');
    document.body.dataset.menuOpen = 'false';
    document.getElementById('menu-button').setAttribute('aria-expanded', 'false');
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || dialog.open) return;
    const sidebar = document.getElementById('sidebar');
    if (!sidebar.classList.contains('open')) return;
    sidebar.classList.remove('open');
    document.body.dataset.menuOpen = 'false';
    document.getElementById('menu-button').setAttribute('aria-expanded', 'false');
    document.getElementById('menu-button').focus();
  });
  for (const pre of document.querySelectorAll('.prose pre')) {
    const wrapper = document.createElement('div'); wrapper.className = 'code-wrap'; pre.before(wrapper); wrapper.append(pre);
    const button = document.createElement('button'); button.className = 'copy-button'; button.textContent = '复制'; button.setAttribute('aria-label', '复制代码');
    button.addEventListener('click', async () => {
      const value = pre.textContent;
      try { if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable'); await navigator.clipboard.writeText(value); toast('已复制代码'); }
      catch (_error) { const selection = window.getSelection(); const range = document.createRange(); range.selectNodeContents(pre); selection?.removeAllRanges(); selection?.addRange(range); toast('请按 Ctrl/Cmd+C 复制已选中的代码'); }
    }); wrapper.append(button);
  }
  window.addEventListener('hashchange', route);
  route();
})();
