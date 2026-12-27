/** 验证原始 npm 制品与冻结锁一致；测试只访问临时目录和 loopback HTTP。 */
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import {
  registryInventory,
  registryUrl,
  downloadRegistryMaterials,
  verifyRegistryMaterials,
} from '../../scripts/registry-materials.js';

test('按冻结锁解析精确版本，拒绝带凭据地址和未显式允许的 HTTP', async () => {
  const root = await mkdtemp(join(tmpdir(), 'hub-registry-'));
  try {
    await writeFile(
      join(root, 'pnpm-lock.yaml'),
      JSON.stringify({
        packages: {
          '@fixture/package@1.2.3': { resolution: { integrity: 'sha512-Zml4dHVyZQ==' } },
        },
      }),
    );
    const result = await registryInventory(root);
    expect(result.packages[0]).toMatchObject({ name: '@fixture/package', version: '1.2.3' });
    expect(registryUrl('http://registry.internal/', true).protocol).toBe('http:');
    expect(() => registryUrl('http://registry.internal/', false)).toThrow();
    expect(() => registryUrl('https://user:secret@registry.internal/', false)).toThrow();
    expect(() => registryUrl('https://registry.internal/?token=secret', false)).toThrow();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('下载原始字节并支持续传；本地损坏和锁变化不能通过验证', async () => {
  const root = await mkdtemp(join(tmpdir(), 'hub-registry-'));
  const bytes = Buffer.from('original fixture tarball');
  const integrity = 'sha512-' + createHash('sha512').update(bytes).digest('base64');
  let requests = 0;
  const server = createServer((request, response) => {
    requests++;
    if (request.url === '/fixture.tgz') {
      response.end(bytes);
      return;
    }
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('未绑定测试端口');
    response.setHeader('content-type', 'application/json');
    response.end(
      JSON.stringify({
        name: '@fixture/package',
        version: '1.2.3',
        dist: { tarball: `http://127.0.0.1:${address.port}/fixture.tgz` },
      }),
    );
  });
  try {
    await writeFile(
      join(root, 'pnpm-lock.yaml'),
      JSON.stringify({
        packages: {
          '@fixture/package@1.2.3': { resolution: { integrity } },
        },
      }),
    );
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('未绑定测试端口');
    const directory = join(root, 'materials');
    const source = `http://127.0.0.1:${address.port}/`;
    await downloadRegistryMaterials(root, directory, source, true);
    await downloadRegistryMaterials(root, directory, source, true);
    expect(requests).toBe(2);
    const inventory = await verifyRegistryMaterials(root, directory);
    const file = join(directory, inventory.packages[0]!.file);
    expect(await readFile(file)).toEqual(bytes);
    await writeFile(file, 'corrupt');
    await expect(downloadRegistryMaterials(root, directory, source, true)).rejects.toThrow(
      'differs from lock',
    );
    expect(await readFile(file, 'utf8')).toBe('corrupt');
    expect(requests).toBe(2);
    await writeFile(file, bytes);
    await writeFile(join(root, 'pnpm-lock.yaml'), '{}');
    await expect(verifyRegistryMaterials(root, directory)).rejects.toThrow();
  } finally {
    server.closeAllConnections();
    if (server.listening)
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
    await rm(root, { recursive: true, force: true });
  }
});
