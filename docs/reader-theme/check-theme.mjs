/** 校验三处兼容入口共用主题；章节与独立汇报的验证交给统一站校验器。 */
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const root = dirname(fileURLToPath(import.meta.url));
const css = await readFile(resolve(root, 'harness.css'), 'utf8');
const client = await readFile(resolve(root, 'reader.js'), 'utf8');
for (const folder of ['learning-center', 'wiki', 'ai-engineering-playbook']) {
  const html = await readFile(resolve(root, '..', folder, 'site/index.html'), 'utf8');
  assert.ok(html.includes(css) && html.includes(client));
  assert.match(html, /data-book="combined"/);
}
console.log(JSON.stringify({ status: 'pass', entryFiles: 3, sharedCss: true, sharedClient: true, combinedSite: true }));
