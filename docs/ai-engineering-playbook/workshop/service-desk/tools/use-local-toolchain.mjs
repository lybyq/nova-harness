/** 仅供当前双仓开发机复用已安装工具链；创建目录链接，不联网、不安装、不覆盖已有依赖。 */
import { mkdir, readFile, realpath, symlink, lstat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repo = resolve(root, '../../../..');
const packageFile = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'));
if (packageFile.name !== 'enterprise-ticket-workshop') throw new Error('工具链目标不是本实训项目');
const api = createRequire(resolve(repo, 'apps/hub-api/package.json'));
const web = createRequire(resolve(repo, 'apps/hub-admin/package.json'));
const base = createRequire(resolve(repo, 'package.json'));
const sources = [
  ['@nestjs/common', api], ['@nestjs/core', api], ['@nestjs/platform-express', api], ['reflect-metadata', api], ['rxjs', api],
  ['vue', web], ['@vitejs/plugin-vue', web], ['vite', web], ['vue-tsc', web],
  ['zod', base], ['typescript', base], ['tsx', base], ['vitest', base], ['@types/node', base],
];
const links = [];
for (const [name, owner] of sources) {
  const metadata = owner.resolve.paths(name)?.map((directory) => resolve(directory, name, 'package.json')).find(existsSync);
  if (!metadata) throw new Error(`本机未安装 ${name}`);
  links.push([name, dirname(metadata)]);
}
const happy = resolve(repo, '../super-harness/node_modules/.pnpm/happy-dom@20.11.6/node_modules/happy-dom');
if (!existsSync(happy)) throw new Error('本机未找到已安装 happy-dom；请使用普通 pnpm install，不能假定内网有此依赖');
links.push(['happy-dom', happy]);
for (const [name, source] of links) {
  const destination = resolve(root, 'node_modules', name);
  await mkdir(dirname(destination), { recursive: true });
  if (existsSync(destination)) {
    if (await realpath(destination) !== await realpath(source)) throw new Error(`保留已有依赖，停止覆盖：${name}`);
  } else {
    try { await lstat(destination); throw new Error(`目标有失效链接，需人工核对：${destination}`); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    await symlink(source, destination, process.platform === 'win32' ? 'junction' : 'dir');
  }
  const metadata = JSON.parse(await readFile(resolve(source, 'package.json'), 'utf8'));
  console.log(`${name}: ${metadata.version}`);
}
