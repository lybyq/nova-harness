import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdtemp, mkdir, readFile, writeFile, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import * as tar from 'tar';
import { describe, expect, it } from 'vitest';
import { capabilitySchema, deploymentProfileSchema } from '@nova-cbb/harness-contracts';
import { ArtifactInstaller, resolveMcpCommand } from './artifact-installer.js';
import { harnessLayout } from './layout.js';

describe('private npm artifact installation', () => {
  it('多 bin 必须明确选择，入口路径不能逃逸安装目录', async () => {
    const root = await mkdtemp(resolve(tmpdir(), 'harness-bins-'));
    await writeFile(
      resolve(root, 'package.json'),
      JSON.stringify({ bin: { jira: 'jira.js', wiki: 'wiki.js', bad: '../outside.js' } }),
    );
    await writeFile(resolve(root, 'jira.js'), '');
    await expect(resolveMcpCommand(root)).rejects.toMatchObject({ code: 'CONFIG_INVALID' });
    expect((await resolveMcpCommand(root, 'jira')).arguments).toEqual([resolve(root, 'jira.js')]);
    await expect(resolveMcpCommand(root, 'bad')).rejects.toMatchObject({
      code: 'INTEGRITY_FAILED',
    });
  });
  it('多 Skill 仓库加载对应子目录，并保留 references 辅助内容', async () => {
    const root = await mkdtemp(resolve(tmpdir(), 'harness-multi-skill-'));
    const source = resolve(root, 'repo');
    await mkdir(resolve(source, 'skills/frontend/references'), { recursive: true });
    await writeFile(
      resolve(source, 'skills/frontend/SKILL.md'),
      '---\nname: frontend\ndescription: example\n---\n',
    );
    await writeFile(resolve(source, 'skills/frontend/references/guide.md'), '# guide');
    const archive = resolve(root, 'repo.tgz');
    await tar.c({ file: archive, cwd: root, gzip: true }, ['repo']);
    const bytes = await readFile(archive);
    const server = createServer((_request, response) => response.end(bytes));
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    try {
      const address = server.address() as { port: number };
      const profile = deploymentProfileSchema.parse({
        apiVersion: 'harness.nova/v1',
        kind: 'DeploymentProfile',
        metadata: { id: 'test', displayName: 'Test' },
        hub: { url: 'http://127.0.0.1:1/api/v1' },
        downloads: { allowedHosts: ['127.0.0.1'] },
        sources: [
          {
            id: 'git',
            type: 'gitlab',
            displayName: 'Git',
            baseUrl: `http://127.0.0.1:${address.port}`,
            rootGroup: 'ai',
          },
        ],
        trust: {},
        runtime: { default: 'deepseek-harness' },
      });
      const capability = capabilitySchema.parse({
        id: 'bundle--frontend',
        type: 'skill',
        name: 'frontend',
        displayName: 'Frontend',
        source: { sourceId: 'git', kind: 'gitlab', locator: 'ai/bundle' },
        versions: [
          {
            version: '1.0.0',
            manifestChecksum: 'a'.repeat(64),
            artifact: {
              kind: 'gitlab-archive',
              url: `http://127.0.0.1:${address.port}/repo.tgz`,
              entryPath: 'skills/frontend/SKILL.md',
            },
          },
        ],
      });
      const receipt = await new ArtifactInstaller(harnessLayout(resolve(root, 'home')), profile, {
        get: async () => undefined,
      }).install(capability, capability.versions[0]!);
      expect(await readFile(resolve(receipt.storePath, 'references/guide.md'), 'utf8')).toBe(
        '# guide',
      );
      expect(
        receipt.storePath.endsWith(resolve('skills/frontend').slice(process.cwd().length + 1)),
      ).toBe(true);
    } finally {
      await new Promise<void>((done) => server.close(() => done()));
    }
  });
  it('authenticates both artifact download and transitive dependency installation', async () => {
    const root = await mkdtemp(resolve(tmpdir(), 'nova-private-npm-'));
    const archives: Record<string, Buffer> = {};
    for (const [name, pkg] of Object.entries({
      main: {
        name: 'private-mcp',
        version: '1.0.0',
        bin: 'server.js',
        dependencies: { 'private-helper': '1.0.0' },
      },
      helper: { name: 'private-helper', version: '1.0.0', main: 'server.js' },
    })) {
      const directory = resolve(root, name);
      await mkdir(resolve(directory, 'package'), { recursive: true });
      await writeFile(resolve(directory, 'package/package.json'), JSON.stringify(pkg));
      await writeFile(resolve(directory, 'package/server.js'), 'module.exports = {};\n');
      const path = resolve(directory, 'package.tgz');
      await tar.c({ file: path, cwd: directory, gzip: true }, ['package']);
      archives[name] = await readFile(path);
    }
    const requests: Array<{ path: string; authorized: boolean }> = [];
    let origin = '';
    const server = createServer((request, response) => {
      const path = new URL(request.url!, origin).pathname;
      const authorized = request.headers.authorization === 'Bearer private-test-token';
      requests.push({ path, authorized });
      if (!authorized) {
        response.writeHead(401);
        response.end();
        return;
      }
      if (path === '/registry/main.tgz' || path === '/registry/helper.tgz') {
        response.end(archives[path.endsWith('main.tgz') ? 'main' : 'helper']);
        return;
      }
      if (path === '/registry/private-helper') {
        response.setHeader('Content-Type', 'application/json');
        response.end(
          JSON.stringify({
            name: 'private-helper',
            'dist-tags': { latest: '1.0.0' },
            versions: {
              '1.0.0': {
                name: 'private-helper',
                version: '1.0.0',
                dist: {
                  tarball: `${origin}/registry/helper.tgz`,
                  integrity: `sha512-${createHash('sha512').update(archives.helper!).digest('base64')}`,
                },
              },
            },
          }),
        );
        return;
      }
      response.writeHead(404);
      response.end();
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    try {
      const profile = deploymentProfileSchema.parse({
        apiVersion: 'harness.nova/v1',
        kind: 'DeploymentProfile',
        metadata: { id: 'corp', displayName: 'Corp' },
        hub: { url: `${origin}/api/v1` },
        downloads: { allowedHosts: ['127.0.0.1'] },
        runtime: { default: 'claude-code' },
        trust: {},
        sources: [
          {
            id: 'npm',
            displayName: 'Private npm',
            type: 'npm',
            registry: `${origin}/registry`,
            adapter: 'static-index',
            authRef: 'CORP/NPM_TOKEN',
          },
        ],
      });
      const capability = capabilitySchema.parse({
        id: 'private-mcp',
        name: 'private-mcp',
        displayName: 'Private MCP',
        type: 'mcp',
        source: { sourceId: 'npm', kind: 'npm', locator: 'private-mcp' },
        versions: [
          {
            version: '1.0.0',
            manifestChecksum: 'a'.repeat(64),
            artifact: { kind: 'npm-tarball', url: `${origin}/registry/main.tgz` },
          },
        ],
      });
      const layout = harnessLayout(resolve(root, 'home'));
      const installer = new ArtifactInstaller(layout, profile, {
        get: async () => 'private-test-token',
      });
      const receipt = await installer.install(capability, capability.versions[0]!);
      expect(
        JSON.parse(
          await readFile(
            resolve(receipt.storePath, 'node_modules/private-helper/package.json'),
            'utf8',
          ),
        ) as { name: string },
      ).toMatchObject({ name: 'private-helper' });
      expect(
        requests.some((item) => item.path === '/registry/private-helper' && item.authorized),
      ).toBe(true);
      expect(requests.every((item) => item.authorized)).toBe(true);
      expect(await readdir(layout.temp)).toEqual([]);
      expect(await readdir(receipt.storePath)).not.toContain('npm-auth.npmrc');
    } finally {
      await new Promise<void>((done, reject) =>
        server.close((error) => (error ? reject(error) : done())),
      );
      await rm(root, { recursive: true, force: true });
    }
  }, 30_000);
});
