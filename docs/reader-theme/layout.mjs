/** 两套离线知识库共用的页面壳；仅生成 HTML，不引入 VitePress 运行时或网络依赖。 */

/** @param {string} text 纯文本。 @returns {string} 可安全嵌入 HTML 的转义文本。 */
function escape(text) { return text.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]); }

/** @param {string} name 图标名称。 @returns {string} 无远程资源的内联 SVG。 */
function icon(name) {
  const paths = {
    search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
    print: '<path d="M6 9V3h12v6M6 18H4V9h16v9h-2M6 14h12v7H6z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1"/>',
    moon: '<path d="M20.5 13A9 9 0 0 1 11 3.5 9 9 0 1 0 20.5 13Z"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  };
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
}

/**
 * 生成相同导航、主题开关与离线搜索容器；工件内容由已转义的 Markdown 渲染器提供。
 * @param {object} options 构建期受信页面参数，包含标题、书籍 ID、HTML 正文、JSON、样式与脚本。
 * @returns {string} 可直接使用 file:// 打开的完整页面。
 */
function renderBase({ title, book, subtitle, navigation = '', articles, data = '[]', css, client, count = 0, standalone = false, bookLinks }) {
  const label = book === 'combined' ? 'Nova Agent × Vibe Coding' : book === 'nova' ? 'Nova Agent' : 'Vibe Coding';
  const globalNav = bookLinks ? `<nav class="book-nav" aria-label="知识库分区">${bookLinks.map((link) => `<a href="${escape(link.href)}" data-section="${escape(link.section)}">${escape(link.title)}</a>`).join('')}</nav>` : `<nav class="book-nav" aria-label="知识库切换"><a href="../../wiki/site/index.html" ${book === 'nova' ? 'class="active" aria-current="true"' : ''}>Nova Agent</a><a href="../../ai-engineering-playbook/site/index.html" ${book === 'vibe' ? 'class="active" aria-current="true"' : ''}>Vibe Coding</a></nav>`;
  const theme = `<button id="theme-button" aria-label="切换明暗模式" aria-pressed="false"><span class="theme-thumb"><span class="sun">${icon('sun')}</span><span class="moon">${icon('moon')}</span></span></button>`;
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data: file:; frame-src 'self' file:; connect-src 'none'; font-src 'none'; base-uri 'none'; form-action 'none'"><title>${escape(title)}</title><style>${css}</style></head><body data-home="${!standalone}" data-book="${book}" data-standalone="${standalone}"><a class="skip" href="#reading">跳至内容</a><header class="topbar"><a class="site-brand" href="${standalone ? 'index.html#start' : '#start'}"><span class="wordmark">Nova</span><span class="release-tag">知识库</span></a>${standalone ? '' : `<button id="search-open" class="search-open" aria-label="搜索文档">${icon('search')}<span>搜索文档</span><kbd>Ctrl K</kbd></button>`}${globalNav}<div class="top-actions">${theme}<button id="print-button" aria-label="打印当前章节">${icon('print')}<span>打印</span></button></div></header>${standalone ? '' : `<div class="mobile-nav"><button class="menu-button" id="menu-button" aria-label="展开章节导航" aria-controls="sidebar" aria-expanded="false">${icon('menu')}菜单</button><div class="breadcrumb" id="breadcrumb">开始阅读</div></div><aside class="sidebar" id="sidebar"><div class="nav-caption">${label}<span>${count} 章</span></div><nav aria-label="章节导航">${navigation}</nav><div class="sidebar-foot"><span class="status-dot"></span>离线文档<small>${escape(subtitle)}</small></div></aside>`}<div class="main-shell"><div class="read-layout"><main id="reading" tabindex="-1">${articles}</main>${standalone ? '' : '<aside class="toc" aria-label="本页目录"><div class="toc-label">本页目录</div><nav id="toc-links"></nav></aside>'}</div><footer class="site-footer"><span>${label} · ${escape(subtitle)}</span><span>本地阅读 · 无外部加载</span></footer></div>${standalone ? '' : '<dialog id="search-dialog" aria-labelledby="search-label"><div class="search-heading"><label for="search-input" id="search-label">搜索文档</label><button id="search-close" aria-label="关闭搜索">Esc ×</button></div><input id="search-input" type="search" placeholder="搜索标题、概念或问题…" autocomplete="off"><div id="search-results" aria-live="polite"></div></dialog><div class="toast" id="toast" role="status"></div>'}<script type="application/json" id="wiki-data">${data}</script><script>${client}</script></body></html>`;
}

/** @param {object} options 受信构建参数；支持合并入口和独立汇报。 @returns {string} 单文件离线页面。 */
export function renderShell(options) {
  let html = renderBase(options);
  html = html.replace('<body ', `<body data-default-page="${escape(options.defaultPage ?? 'start')}" `);
  if (options.homeHref) html = html.replace(/(class="site-brand" href=")[^"]+/, `$1${escape(options.homeHref)}`);
  return html;
}
