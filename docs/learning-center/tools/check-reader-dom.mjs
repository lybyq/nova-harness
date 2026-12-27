/** Node DOM 单元检查，不启动浏览器，不访问 file:// 页面，也不声称视觉验收。 */
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(resolve(root, '../ai-engineering-playbook/workshop/service-desk/package.json'));
const { Window } = await import(pathToFileURL(require.resolve('happy-dom')).href);
const html = await readFile(resolve(root, 'site/index.html'), 'utf8');
const client = await readFile(resolve(root, '../reader-theme/reader.js'), 'utf8');
const window = new Window({ url: 'https://dom-unit.invalid/' });
// 默认禁用 HTML 脚本执行；只在 Node VM 中执行本仓库受信的阅读器脚本。
window.document.write(html);
const storage = new Map();
const context = { document: window.document, window, location: window.location, localStorage: { getItem: (key) => storage.get(key), setItem: (key, value) => storage.set(key, value) }, navigator: {}, innerWidth: 1440, setTimeout, clearTimeout };
runInNewContext(client, context);
const data = JSON.parse(window.document.getElementById('wiki-data').textContent);
let checked = 0;
for (const page of data) {
  window.location.hash = page.id;
  window.dispatchEvent(new window.HashChangeEvent('hashchange'));
  assert.equal(window.document.querySelectorAll('.article:not([hidden])').length, 1);
  assert.equal(window.document.querySelector('.article:not([hidden])').dataset.article, page.id);
  checked++;
}
const input = window.document.getElementById('search-input');
input.value = 'Vue 前端'; input.dispatchEvent(new window.Event('input'));
assert.ok(window.document.querySelectorAll('#search-results a').length > 0);
input.value = 'Nova 企业 Agent 平台｜领导汇报版'; input.dispatchEvent(new window.Event('input'));
assert.equal(window.document.querySelectorAll('#search-results a').length, 0);
window.document.getElementById('theme-button').click();
assert.equal(window.document.documentElement.dataset.theme, 'dark');
window.document.getElementById('menu-button').click();
assert.equal(window.document.getElementById('menu-button').getAttribute('aria-expanded'), 'true');
window.document.getElementById('sidebar-scrim').click();
assert.equal(window.document.getElementById('menu-button').getAttribute('aria-expanded'), 'false');
const receipt = { status: 'pass', chapterRoutes: checked, crossSectionSearch: true, leadershipNotSearchable: true, theme: true, menu: true, scope: 'Node DOM 单元验证，未做浏览器视觉／布局验收' };
await writeFile(resolve(root, 'site/dom-check.json'), JSON.stringify(receipt, null, 2) + '\n');
console.log(JSON.stringify(receipt));
await window.happyDOM.close();
