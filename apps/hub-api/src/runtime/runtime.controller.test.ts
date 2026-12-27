import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';
import type { Response } from 'express';
import type { PrismaService } from '../prisma/prisma.service.js';
import { RuntimeController } from './runtime.controller.js';

describe('Plugin Marketplace 无审核限制', () => {
  it('发布插件按类型直接进入市场，不依赖历史 ACTIVE 状态', async () => {
    const findMany = vi.fn(async () => [
      {
        name: 'wiki',
        description: 'Wiki',
        sourceLocator: 'group/wiki',
        versions: [{ version: '1.0.0' }],
      },
    ]);
    const controller = new RuntimeController({
      capability: { findMany },
    } as unknown as PrismaService);
    const setHeader = vi.fn();
    const result = await controller.marketplace({ setHeader } as unknown as Response);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { type: 'PLUGIN', deletedAt: null },
      }),
    );
    expect(result.plugins[0]?.name).toBe('wiki');
    expect(setHeader).toHaveBeenCalledWith('ETag', expect.any(String));
  });
});
