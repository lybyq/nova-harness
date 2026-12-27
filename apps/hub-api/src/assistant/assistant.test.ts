import 'reflect-metadata';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { DesignAssistant } from './assistant.module.js';

const goal = { kind: 'scenario', roleId: 'engineer', goal: '生成一个分析步骤' };
const step = {
  id: 'read',
  name: '核验',
  kind: 'reason',
  instructions: '检查来源',
  capabilityIds: [],
  output: '清单',
};
const scene = {
  name: '检查',
  description: '查证',
  triggers: ['检查'],
  exclusions: [],
  entrySkill: 'entry',
  roleId: 'other',
  inputs: [],
  rules: [],
  practices: ['aidd'],
  deliverable: '报告',
  reviewer: '经理',
  maxTurns: 8,
  maxRetries: 0,
  timeoutMinutes: 5,
  steps: [step],
};
const respond = (value: object) =>
  Response.json({ choices: [{ message: { content: JSON.stringify(value) } }] });
const preview = vi.fn(async () => ({
  valid: true,
  warnings: [] as string[],
  issues: [] as string[],
}));
const tool = new DesignAssistant({
  preview,
  async role() {
    return {
      roleId: 'engineer',
      roleVersion: '1',
      capabilities: [
        { id: 'entry', type: 'skill', version: '1', displayName: '入口', level: 'required' },
      ],
      denied: ['sensitive'],
    };
  },
  async catalog() {
    return { revision: '1', plans: [], blocked: [] };
  },
});
describe('模型建议仅产生通过预检的草稿', () => {
  beforeEach(() => {
    vi.stubEnv('NOVA_HUB_AUTH_ENABLED', 'true');
    vi.stubEnv('NOVA_DESIGN_MODEL_URL', 'https://model.example.invalid/v1/chat/completions');
    vi.stubEnv('NOVA_DESIGN_MODEL', 'test');
    vi.stubEnv('NOVA_DESIGN_MODEL_TOKEN', 'private');
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });
  it('未启用鉴权时不向模型发送需求', async () => {
    vi.stubEnv('NOVA_HUB_AUTH_ENABLED', 'false');
    const call = vi.fn();
    vi.stubGlobal('fetch', call);
    await expect(tool.suggest(goal)).rejects.toMatchObject({ status: 503 });
    expect(call).not.toHaveBeenCalled();
  });
  it('锁定用户选择的角色，过滤无关目录字段', async () => {
    const call = vi.fn(async (_url: URL, init: RequestInit) => {
      expect(init.redirect).toBe('error');
      expect(init.body).not.toContain('private');
      expect(init.body).not.toContain('sensitive');
      return respond(scene);
    });
    vi.stubGlobal('fetch', call);
    expect(await tool.suggest(goal)).toMatchObject({
      roleId: 'engineer',
      kind: 'scenario',
      version: '1.0.0',
    });
    expect(preview).toHaveBeenCalledOnce();
  });
  it('模型不能自行申请写权限，虚构能力无法绕过编译器', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => respond({ ...scene, steps: [{ ...step, workspaceWrite: true }] })),
    );
    await expect(tool.suggest(goal)).rejects.toMatchObject({ status: 502 });
    expect(preview).not.toHaveBeenCalled();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => respond(scene)),
    );
    preview.mockResolvedValueOnce({ valid: false, issues: ['引用无效'], warnings: [] });
    await expect(tool.suggest(goal)).rejects.toThrow('引用无效');
  });
  it('模型超限、无已发布场景时终止起草', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('x'.repeat(300000))),
    );
    await expect(tool.suggest(goal)).rejects.toMatchObject({ status: 502 });
    await expect(tool.suggest({ kind: 'team', goal: '创建协作团队' })).rejects.toMatchObject({
      status: 400,
    });
  });
  it('模型不能在步骤中使用候选范围外的能力', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => respond({ ...scene, steps: [{ ...step, capabilityIds: ['unlisted'] }] })),
    );
    await expect(tool.suggest(goal)).rejects.toThrow('角色未授权');
    expect(preview).not.toHaveBeenCalled();
  });
  it('限定团队候选时只发送已选场景，并拒绝缺项、重复和替换', async () => {
    const teamAssistant = new DesignAssistant({
      preview,
      role: async () => ({ roleId: 'test', roleVersion: '1', capabilities: [], denied: [] }),
      async catalog() {
        return {
          revision: '1',
          blocked: [],
          plans: ['front', 'back', 'private-data'].map((id) => ({
            id,
            version: '1',
            name: id,
            description: id,
            triggers: [],
            exclusions: [],
            kind: 'scenario' as const,
            checksum: id,
            nodes: [],
          })),
        };
      },
    });
    const args = { kind: 'team', goal: '交付前后端', scenarioIds: ['front', 'back'] };
    let selection = ['back', 'front'];
    const call = vi.fn(async (_url: URL, init: RequestInit) => {
      expect(init.body).not.toContain('private-data');
      return respond({
        name: '程序交付',
        description: '',
        triggers: [],
        exclusions: [],
        nodes: selection.map((scenarioId, i) => ({
          id: 'node-' + i,
          scenarioId,
          dependsOn: [],
          reviewer: '负责人',
        })),
      });
    });
    vi.stubGlobal('fetch', call);
    await expect(
      teamAssistant.suggest({ ...args, scenarioIds: ['missing'] }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      teamAssistant.suggest({ ...args, scenarioIds: ['front', 'front'] }),
    ).rejects.toMatchObject({ status: 400 });
    expect(call).not.toHaveBeenCalled();
    expect(await teamAssistant.suggest(args)).toMatchObject({
      kind: 'team',
      nodes: [{ scenarioId: 'back' }, { scenarioId: 'front' }],
    });
    for (const invalid of [['front', 'private-data'], ['back', 'back'], ['front']]) {
      selection = invalid;
      await expect(teamAssistant.suggest(args)).rejects.toThrow('未遵守场景选择');
    }
    expect(preview).toHaveBeenCalledOnce();
  });
});
