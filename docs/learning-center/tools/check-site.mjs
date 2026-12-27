/** 纯文件校验：统一章节、资源、锚点与汇报剔除，不访问页面或调用浏览器。 */
import { readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const html = await readFile(resolve(root, 'site/index.html'), 'utf8');
const manifest = JSON.parse(await readFile(resolve(root, 'site/build-manifest.json'), 'utf8'));
const data = JSON.parse(html.match(/<script type="application\/json" id="wiki-data">([\s\S]*?)<\/script>/)[1]);
const sources = JSON.parse(await readFile(resolve(root, 'content-manifest.json'), 'utf8'));
const expected = 1 + sources.nova.length + sources.vibe.length;
assert.equal(manifest.chapters.length, expected);
assert.equal(data.length, expected);
for (const group of ['nova', 'vibe']) {
  for (const [file] of sources[group]) {
    const id = `${group}-${file === 'README.md' ? 'start' : file.replace(/\.md$/, '')}`;
    assert.ok(data.some((page) => page.id === id && page.group === group), `缺少注册章节 ${id}`);
  }
}
assert.equal(new Set(data.map((page) => page.id)).size, data.length);
assert.equal(data.filter((page) => page.group === 'nova').length, sources.nova.length);
assert.equal(data.filter((page) => page.group === 'vibe').length, sources.vibe.length);
assert.ok(!data.some((page) => /leadership|领导汇报/.test(page.id + page.title)));
assert.ok(!html.includes('Nova 企业 Agent 平台｜领导汇报版'));
assert.match(html, /connect-src 'none'/);
assert.doesNotMatch(html, /<(?:script|link|img|iframe)[^>]+(?:src|href)="https?:/i);
let links = 0;
for (const [, href] of html.matchAll(/href="([^"]+)"/g)) {
  if (/^(https?:|mailto:)/.test(href)) continue;
  if (href.startsWith('#')) {
    const id = href.slice(1);
    assert.ok(id === 'reading' || data.some((page) => page.id === id) || html.includes(`id="${id}"`), `无效锚点 ${id}`);
  } else { await stat(resolve(root, 'site', decodeURIComponent(href.split('#')[0].replaceAll('&amp;', '&')))); }
  links++;
}
for (const folder of ['wiki', 'ai-engineering-playbook']) {
  const alias = await readFile(resolve(root, '..', folder, 'site/index.html'), 'utf8');
  assert.ok(alias.includes('vibe-10-frontend-workshop') && alias.includes('nova-03-roles-and-teams'));
  assert.ok(alias.includes(`data-default-page="${folder === 'wiki' ? 'nova-start' : 'vibe-start'}"`));
}
const leaderPath = resolve(root, '../leadership-brief/site/index.html');
if (existsSync(leaderPath)) {
  const leader = await readFile(leaderPath, 'utf8');
  assert.ok(leader.includes('Nova 企业 Agent 平台｜领导汇报版'));
  assert.ok(!leader.includes('data-article='));
}
const receipt = { status: 'pass', chapters: data.length, nova: sources.nova.length, vibe: sources.vibe.length, links, leadershipExcludedFromMain: true, separateLeadershipChecked: existsSync(leaderPath), oldEntries: '对应分区兼容', runtime: 'offline', scope: '文件结构校验，不代表浏览器视觉与生产验收' };
await writeFile(resolve(root, 'site/static-check.json'), JSON.stringify(receipt, null, 2) + '\n');
for (const folder of ['wiki', 'ai-engineering-playbook']) await writeFile(resolve(root, '..', folder, 'site/static-check.json'), JSON.stringify(receipt, null, 2) + '\n');
console.log(JSON.stringify(receipt));
