import { capabilitySchema, type Capability } from '@nova-cbb/harness-contracts';
import type { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { toApiCapability } from './catalog.service.js';

/** 统一使用当前未禁用的版本、管理员推荐和运行时覆盖，废弃缓存中的版本信息。 */
export async function governedCatalog(
  tx: Pick<Prisma.TransactionClient, 'capability'>,
): Promise<Map<string, Capability>> {
  const catalog = new Map<string, Capability>();
  const rows = await tx.capability.findMany({
    where: { deletedAt: null },
    select: {
      id: true,
      type: true,
      riskLevel: true,
      effectiveData: true,
      versions: {
        where: { deletedAt: null },
        orderBy: [{ recommended: 'desc' }, { version: 'desc' }],
      },
    },
  });
  for (const row of rows) {
    try {
      const capability = capabilitySchema.parse(toApiCapability(row));
      if (capability.id === row.id) catalog.set(row.id, capability);
    } catch (error) {
      if (!(error instanceof ZodError)) throw error;
      // 非法条目不进入许可集合，引用它的场景在预检时明确阻断。
    }
  }

  return catalog;
}
