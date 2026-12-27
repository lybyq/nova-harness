import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { roleProfileSchema } from '@nova-cbb/harness-contracts';
import { checksumOf } from '@nova-cbb/harness-shared';
import { PrismaClient, type Prisma } from '@prisma/client';
import { registerPractices } from './practices.js';
import { parse } from 'yaml';

const prisma = new PrismaClient();
const directory = resolve(process.cwd(), 'manifests', 'roles');

try {
  const practices = await registerPractices(prisma);
  console.info('Nova practices', practices);
  const files = process.argv.includes('--practices-only') ? [] : await readdir(directory);
  for (const file of files.filter((name) => name.endsWith('.yaml')).sort()) {
    const role = roleProfileSchema.parse(
      parse(await readFile(resolve(directory, file), 'utf8')) as unknown,
    );
    // Seed 只补充缺失角色；内网服务重启时不能重置管理员维护的映射与发布状态。
    if (await prisma.role.findUnique({ where: { id: role.metadata.id } })) continue;
    await prisma.role.upsert({
      where: { id: role.metadata.id },
      create: {
        id: role.metadata.id,
        displayName: role.metadata.displayName,
        description: role.metadata.description,
        // 能力尚未同步时不能发布空壳角色；显式迁移脚本验证后负责直接发布，无管理员审批。
        published: false,
      },
      update: {},
    });
    await prisma.roleVersion.upsert({
      where: { roleId_version: { roleId: role.metadata.id, version: role.metadata.version } },
      create: {
        roleId: role.metadata.id,
        version: role.metadata.version,
        document: toJson(role),
        checksum: checksumOf(role),
        published: false,
      },
      update: {},
    });
  }
} finally {
  await prisma.$disconnect();
}

function toJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}
