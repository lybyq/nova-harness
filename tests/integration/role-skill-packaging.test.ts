/** 角色离线材料验收：固定资源 ID、真实导入 CLI dry-run 和零远端写入。 */
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readdir, readFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';
import { capabilitySchema, roleProfileSchema } from '@nova-cbb/harness-contracts';
import { roleSkillId } from '../../scripts/package-role-skills.js';

const execute = promisify(execFile);
const delivery = process.env.NOVA_ROLE_SKILL_DELIVERY;

describe('role skill packaging', () => {
  it('IDs remain independent of a GitLab repository rename and reject excessive length', () => {
    expect(roleSkillId('vercel/ai', 'ai-sdk')).toBe('skill-vercel-ai-sdk');
    expect(roleSkillId('affaan-m/ECC', 'nuxt4-patterns')).toBe('skill-affaan-m-nuxt4-patterns');
    expect(() => roleSkillId('owner/repo', 'x'.repeat(200))).toThrow('SKILL_ID_TOO_LONG');
  });

  it.skipIf(!delivery)(
    'generated roles pass the real CLI --directory path without any writes',
    async () => {
      const rolesDirectory = resolve(delivery!, 'roles');
      const roles = await Promise.all(
        (await readdir(rolesDirectory))
          .filter((name) => name.endsWith('.yaml'))
          .map(async (name) =>
            roleProfileSchema.parse(parse(await readFile(join(rolesDirectory, name), 'utf8'))),
          ),
      );
      expect(roles).toHaveLength(9);
      const catalog = new Map<string, ReturnType<typeof capabilitySchema.parse>>();
      for (const role of roles) {
        expect(role.metadata.id.endsWith('-skill-pack')).toBe(true);
        expect(
          role.capabilities.recommended.filter((item) => !item.id.startsWith('skill-')),
        ).toHaveLength(10);
        for (const item of [
          ...role.capabilities.required,
          ...role.capabilities.recommended,
          ...role.capabilities.optional,
        ]) {
          const type = item.id.startsWith('skill-') ? 'skill' : 'mcp';
          catalog.set(
            item.id,
            capabilitySchema.parse({
              id: item.id,
              type,
              name: item.id,
              displayName: item.id,
              source: { sourceId: 'fixture', kind: 'local', locator: item.id },
              versions: [
                {
                  version: '1.0.0',
                  recommended: true,
                  manifestChecksum: 'a'.repeat(64),
                  runtimeBindings: {
                    'deepseek-harness': { type, compatibility: '*', configuration: {} },
                  },
                },
              ],
            }),
          );
        }
      }
      const requests: string[] = [];
      const server = createServer((request, response) => {
        requests.push(request.method ?? '');
        if (request.method !== 'GET') {
          response.writeHead(405).end();
          return;
        }
        response.setHeader('Content-Type', 'application/json');
        const id = request.url?.split('/').at(-1);
        if (request.url === '/api/v1/roles') response.end('[]');
        else if (id && catalog.has(id)) response.end(JSON.stringify(catalog.get(id)));
        else response.writeHead(404).end('{}');
      });
      await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
      try {
        const address = server.address();
        if (!address || typeof address === 'string') throw new Error('FIXTURE_ADDRESS_MISSING');
        const result = await execute(
          process.execPath,
          [
            resolve('node_modules/tsx/dist/cli.mjs'),
            'scripts/import-desktop-roles.ts',
            '--hub',
            `http://127.0.0.1:${address.port}/api/v1`,
            '--directory',
            rolesDirectory,
            '--mapping',
            'manifests/role-skills/mcp-id-mapping.example.json',
          ],
          {
            cwd: resolve('.'),
            windowsHide: true,
            timeout: 30000,
            env: Object.fromEntries(
              Object.entries(process.env).filter(
                ([key]) => !/KEY|TOKEN|SECRET|PASSWORD/i.test(key),
              ),
            ),
          },
        );
        const output = JSON.parse(result.stdout) as { mode: string; roles: { id: string }[] };
        expect(output.mode).toBe('dry-run');
        expect(output.roles).toHaveLength(9);
        expect(requests.every((method) => method === 'GET')).toBe(true);
        expect(requests.length).toBeGreaterThan(100);
      } finally {
        server.closeAllConnections();
        await new Promise<void>((done) => server.close(() => done()));
      }
    },
    40000,
  );
});
