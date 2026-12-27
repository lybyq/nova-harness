/** 合并编译产品文档和实训；管理汇报单独编译，不参与主站索引。 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve, relative, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderShell } from '../../reader-theme/layout.mjs';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const docsRoot = resolve(root, '..');
const require = createRequire(resolve(docsRoot, '../apps/hub-admin/package.json'));
const MarkdownIt = require('markdown-it');
const manifest = JSON.parse(await readFile(resolve(root, 'content-manifest.json'), 'utf8'));
const css = await readFile(resolve(docsRoot, 'reader-theme/harness.css'), 'utf8');
const client = await readFile(resolve(docsRoot, 'reader-theme/reader.js'), 'utf8');
/** @param {string} text 普通文本。 @returns {string} 安全 HTML 文本。 */
const escape = (text) => text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const entries = [{ id: 'start', source: resolve(root, 'README.md'), title: '统一学习入口', group: 'intro', category: '入口', landing: true, aliases: [] }];
for (const group of ['nova', 'vibe']) {
  const folder = group === 'nova' ? 'wiki' : 'ai-engineering-playbook';
  for (const [file, title, category] of manifest[group]) entries.push({ id: `${group}-${file === 'README.md' ? 'start' : basename(file, '.md')}`, source: resolve(docsRoot, folder, file), title, category, group, landing: file === 'README.md', aliases: file === 'README.md' ? [] : [basename(file, '.md')] });
}
const bySource = new Map(entries.map((item) => [item.source.toLowerCase(), item.id]));
/** @param {string} path 原稿路径。 @param {string} id 页面 ID。 @returns {object} 带本地资源重写的安全 Markdown 解析器。 */
function parser(path, id) {
  const md = new MarkdownIt({ html: false, linkify: false });
  const headings = [];
  md.renderer.rules.heading_open = (tokens, index, options, env, self) => {
    const anchor = `${id}--${headings.length}`;
    headings.push({ level: Number(tokens[index].tag.slice(1)), title: tokens[index + 1]?.content ?? '', anchor });
    tokens[index].attrSet('id', anchor); return self.renderToken(tokens, index, options);
  };
  md.renderer.rules.link_open = (tokens, index, options, env, self) => {
    const href = tokens[index].attrGet('href') ?? '';
    if (!/^(https?:|#|mailto:)/.test(href)) {
      const [file, fragment] = href.split('#');
      const target = resolve(dirname(path), file);
      const page = bySource.get(target.toLowerCase());
      tokens[index].attrSet('href', page ? `#${page}` : relative(resolve(root, 'site'), target).replaceAll('\\', '/') + (fragment ? `#${fragment}` : ''));
    }
    return self.renderToken(tokens, index, options);
  };
  const image = md.renderer.rules.image;
  md.renderer.rules.image = (tokens, index, options, env, self) => {
    const src = tokens[index].attrGet('src') ?? '';
    if (!/^(https?:|data:)/.test(src)) tokens[index].attrSet('src', relative(resolve(root, 'site'), resolve(dirname(path), src)).replaceAll('\\', '/'));
    return image(tokens, index, options, env, self);
  };
  return { md, headings };
}
const pages = [];
for (const entry of entries) {
  const source = await readFile(entry.source, 'utf8');
  const { md, headings } = parser(entry.source, entry.id);
  pages.push({ ...entry, content: md.render(source), headings, text: source.replace(/```[\s\S]*?```/g, ' ').replace(/[#*|>`]/g, ' '), minutes: Math.max(2, Math.ceil(source.length / 650)) });
}
/** @param {object[]} items 章节。 @returns {string} 首页入口卡片。 */
function cards(items) {
  return `<section class="chapter-grid">${items.map((page, index) => `<a class="chapter-card" href="#${page.id}"><span class="card-index">${String(index + 1).padStart(2, '0')}<small>${escape(page.category)}</small></span><strong>${escape(page.title)}</strong><p>${escape(page.headings.find((h) => h.level === 2)?.title ?? '原理、步骤与可用材料')}</p><span class="card-footer">约 ${page.minutes} 分钟 <span>↗</span></span></a>`).join('')}</section>`;
}
/** @param {object} page 当前分区入口。 @returns {string} 首页引导区。 */
function hero(page) {
  if (page.id === 'start') return `<section class="hero"><div class="eyebrow">Nova Agent × Vibe Coding</div><h1>理解平台，<br><em>从真实需求走到可靠交付。</em></h1><p>企业 Agent 产品手册与需求驱动工作流，合在一个学习入口。<br>描述本次需求，让规格、用例、代码与变更记录持续同步。</p><div class="hero-actions"><a class="primary" href="#vibe-15-change-driven-development">从本次需求开始 ↗</a><a class="quiet" href="#nova-start">阅读 Nova Agent</a></div><div class="hero-meta"><span>两个分区 · 全站搜索</span><span>需求工作流与项目实训</span><span>离线阅读</span></div></section>${cards([pages.find((p) => p.id === 'nova-start'), pages.find((p) => p.id === 'vibe-15-change-driven-development'), pages.find((p) => p.id === 'vibe-16-sdd-tdd-tools')])}`;
  const nova = page.group === 'nova';
  return `<section class="hero"><div class="eyebrow">${nova ? 'Nova Agent' : 'Vibe Coding'}</div><h1>${nova ? '让企业能力，<br>进入真实工作。' : '描述本次需求，<br>让 AI 有据可依地持续开发。'}</h1><p>${nova ? 'Hub、角色、工具与插件，从设计到内网使用。' : '规格、测试用例、状态、修订与交接；再用前后端项目练习实现细节。'}</p><div class="hero-actions"><a class="primary" href="#${nova ? 'nova-04-desktop-product' : 'vibe-15-change-driven-development'}">${nova ? '了解桌面工作台' : '建立需求工作流'} ↗</a><a class="quiet" href="#start">返回学习中心</a></div></section>${cards(pages.filter((p) => p.group === page.group && !p.landing))}`;
}
const navigation = `<a class="nav-link" href="#start" data-page="start">统一学习入口</a>${['nova', 'vibe'].map((group) => `<h3 class="nav-group-title">${group === 'nova' ? 'Nova Agent · 产品与开发' : 'Vibe Coding · 实训与方法'}</h3>${pages.filter((page) => page.group === group).map((page) => `<a class="nav-link" href="#${page.id}" data-page="${page.id}">${escape(page.title)}</a>`).join('')}`).join('')}`;
const articles = pages.map((page, index) => `<article id="page-${page.id}" class="article" data-article="${page.id}" ${index ? 'hidden' : ''}><div class="article-meta"><span>${escape(page.category)}</span><span>约 ${page.minutes} 分钟</span></div>${page.landing ? hero(page) : ''}<div class="prose">${page.content}</div><div class="article-bottom"><span>源码／示例与目标环境验证分开</span><a href="${relative(resolve(root, 'site'), page.source).replaceAll('\\', '/')}" download>下载 Markdown ↓</a></div><nav class="pager">${index ? `<a href="#${pages[index - 1].id}">← ${escape(pages[index - 1].title)}</a>` : '<span></span>'}${index + 1 < pages.length ? `<a href="#${pages[index + 1].id}">${escape(pages[index + 1].title)} →</a>` : '<a href="#start">返回学习入口</a>'}</nav></article>`).join('');
const data = JSON.stringify(pages.map(({ source, content, ...page }) => page)).replaceAll('<', '\\u003c');
const bookLinks = [{ title: 'Nova Agent', href: '#nova-start', section: 'nova' }, { title: 'Vibe Coding', href: '#vibe-start', section: 'vibe' }];
const buildManifest = { chapters: pages.map(({ id, title, group, source }) => ({ id, title, group, file: relative(docsRoot, source).replaceAll('\\', '/') })), excludedFromMain: ['Nova 管理汇报'], project: 'ai-engineering-playbook/workshop/service-desk', offlineRuntime: true };
for (const [folder, defaultPage] of [['learning-center', 'start'], ['wiki', 'nova-start'], ['ai-engineering-playbook', 'vibe-start']]) {
  const site = resolve(docsRoot, folder, 'site'); await mkdir(site, { recursive: true });
  const html = renderShell({ title: 'Nova Agent × Vibe Coding · 统一学习中心', book: 'combined', subtitle: '平台与工程实训', navigation, articles, data, css, client, count: pages.length, bookLinks, defaultPage, homeHref: '#start' });
  await writeFile(resolve(site, 'index.html'), html);
  await writeFile(resolve(site, 'build-manifest.json'), JSON.stringify(buildManifest, null, 2) + '\n');
  if (folder !== 'learning-center') { await writeFile(resolve(docsRoot, folder, 'tools/reader.css'), css); await writeFile(resolve(docsRoot, folder, 'tools/reader.js'), client); }
}
const leaderPath = resolve(docsRoot, 'leadership-brief/brief.md');
if (existsSync(leaderPath)) {
  const leader = parser(leaderPath, 'leader');
  const leaderHtml = renderShell({ title: 'Nova Agent · 独立管理汇报', book: 'nova', subtitle: '独立管理汇报资料', articles: `<div class="prose">${leader.md.render(await readFile(leaderPath, 'utf8'))}</div>`, css, client, standalone: true, bookLinks: [], homeHref: '#reading' });
  await mkdir(resolve(docsRoot, 'leadership-brief/site'), { recursive: true });
  await writeFile(resolve(docsRoot, 'leadership-brief/site/index.html'), leaderHtml);
  await writeFile(resolve(docsRoot, 'wiki/site/leadership.html'), leaderHtml);
}
console.log(JSON.stringify({ chapters: pages.length, main: resolve(root, 'site/index.html'), legacyEntriesUpdated: 2, separateBriefGenerated: existsSync(leaderPath) }));
