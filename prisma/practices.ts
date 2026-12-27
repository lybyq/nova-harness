import { Prisma, type PrismaClient } from '@prisma/client';
import { bundledPractices, practiceSource } from '../packages/installer/src/practices.js';

/** 只登记内置技能，不调整角色授权、已有推荐版本或已发布场景。 */
export async function registerPractices(prisma: PrismaClient) {
  const items = bundledPractices();
  return prisma.$transaction(
    async (tx) => {
      const source = await tx.catalogSource.upsert({
        where: { id: practiceSource },
        create: {
          id: practiceSource,
          displayName: 'Nova 研发实践',
          type: 'BUNDLED',
          config: {},
        },
        update: {},
      });
      if (source.deletedAt || !source.enabled || source.type !== 'BUNDLED')
        throw new Error('请检查内置研发实践来源的状态及来源 ID 冲突');
      let added = 0;
      for (const { capability } of items) {
        const { id, name, displayName, description, tags, categories } = capability;
        const version = capability.versions[0]!;
        const current = await tx.capability.findUnique({
          where: { id },
          include: { versions: { where: { version: version.version } } },
        });
        if (
          current &&
          (current.deletedAt ||
            current.sourceId !== practiceSource ||
            current.sourceLocator !== capability.source.locator ||
            current.type !== 'SKILL')
        ) {
          throw new Error('保留现有能力，停止导入。请先核对 ID 和来源 ' + id);
        }
        const existing = current?.versions[0];
        if (existing) {
          if (existing.deletedAt || existing.manifestChecksum !== version.manifestChecksum)
            throw new Error('同一版本正文不同或已停用，请核对 ' + id + '@' + version.version);
          continue;
        }
        const data = {
          version: version.version,
          recommended: !current,
          manifestChecksum: version.manifestChecksum,
          metadata: JSON.parse(JSON.stringify(version)) as Prisma.InputJsonObject,
        };
        if (current) {
          await tx.capability.update({
            where: { id },
            data: { versions: { create: data }, rowVersion: { increment: 1 } },
          });
        } else {
          await tx.capability.create({
            data: {
              id,
              name,
              displayName,
              description,
              tags,
              categories,
              type: 'SKILL',
              riskLevel: 'MEDIUM',
              sourceId: practiceSource,
              sourceLocator: capability.source.locator,
              effectiveData: JSON.parse(JSON.stringify(capability)) as Prisma.InputJsonObject,
              versions: { create: data },
            },
          });
        }
        added++;
      }
      return { total: items.length, added };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}
