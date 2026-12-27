import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { it, expect, vi } from 'vitest';
import { deploymentProfileSchema } from '@nova-cbb/harness-contracts';
import { ArtifactInstaller } from './artifact-installer.js';
import { bundledPractices } from './practices.js';
import { harnessLayout } from './layout.js';

it('按工作区安装离线实践，不读取密钥；重复安装校验正文、来源与发布摘要', async () => {
  const root = await mkdtemp(resolve(tmpdir(), 'nova-practice-'));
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
        baseUrl: 'http://127.0.0.1:1',
        rootGroup: 'ai',
      },
    ],
    trust: {},
    runtime: { default: 'deepseek-harness' },
  });
  const get = vi.fn(async () => undefined);
  const installer = new ArtifactInstaller(harnessLayout(root), profile, { get });
  try {
    const skills = bundledPractices();
    expect(new Set(skills.map((item) => item.capability.id)).size).toBe(11);
    for (const { capability, body } of skills) {
      const version = capability.versions[0]!;
      const install = () => installer.install(capability, version);
      const receipt = await install();
      expect(await install()).toEqual(receipt);
      const file = resolve(receipt.storePath, 'SKILL.md');
      expect(await readFile(file, 'utf8')).toBe(body);
      await expect(
        installer.install(capability, { ...version, manifestChecksum: 'b'.repeat(64) }),
      ).rejects.toMatchObject({ code: 'INTEGRITY_FAILED' });
      await expect(
        installer.install(
          { ...capability, source: { ...capability.source, locator: root } },
          version,
        ),
      ).rejects.toMatchObject({ code: 'INTEGRITY_FAILED' });
      await writeFile(file, body + 'changed');
      await expect(install()).rejects.toMatchObject({ code: 'INTEGRITY_FAILED' });
    }
    expect(get).not.toHaveBeenCalled();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
