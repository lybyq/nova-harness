import { describe, expect, it } from 'vitest';
import { workDesignSchema, type WorkDesignRole } from '@nova-cbb/harness-contracts';
import { freshDesign, freshRole, copy, type RoleRow, type Scenario } from './model';
import { enterpriseScene } from './enterprise-scenes';
import {
  prepareRecipe,
  recipePreview,
  intents,
  packFor,
  standardIds,
  packCandidates,
  coveredLevels,
  templateSkills,
  type CatalogEntry,
} from './workflow-presets';
import { fragmentOf } from './practices';

const catalog: CatalogEntry[] = standardIds.map((id) => ({
  id,
  type: 'skill',
  versions: [{ version: '1.0.0', recommended: true }],
}));
const role: WorkDesignRole = {
  roleId: 'backend',
  roleVersion: '1.0.0',
  denied: [],
  capabilities: standardIds.map((id) => ({
    id,
    displayName: id,
    type: 'skill',
    level: 'optional',
    version: '1.0.0',
  })),
};
const scenario = (): Scenario => ({
  ...(freshDesign('scenario', 'backend') as Scenario),
  name: '订单状态',
  entrySkill: 'nova-discovery',
  deliverable: '提交与测试证据',
  rules: ['已有业务规则'],
});

describe('按业务装配与角色技能包', () => {
  it.each(intents)('%s 模板使用确切 ID 生成可提交的场景，不复制既有步骤或授予写权限', (intent) => {
    const scene = scenario(),
      original = copy(scene);
    const rows = prepareRecipe(scene, intent);
    const result = recipePreview(scene, rows, role, catalog);
    expect(scene).toEqual(original);
    expect(result.issues).toEqual([]);
    expect(result.missing).toBe(0);
    expect(new Set(result.change.steps.flatMap((s) => s.capabilityIds))).toEqual(
      new Set(packFor(intent)),
    );
    expect(result.change.steps.every((s) => !s.workspaceWrite)).toBe(true);
    expect(result.change.rules).toContain('已有业务规则');
    const document = { ...scene, ...result.change };
    expect(workDesignSchema.parse(document)).toEqual(document);
    expect(recipePreview(document, prepareRecipe(document, intent), role, catalog).change).toEqual(
      result.change,
    );
  });
  it('覆盖 11 个 ID，拒绝展示名匹配、同名 MCP、未发布、禁用与跨角色绑定', () => {
    expect(new Set(intents.flatMap(packFor))).toEqual(new Set(standardIds));
    expect(standardIds).toHaveLength(11);
    const scene = scenario();
    const other: WorkDesignRole = {
      ...role,
      denied: ['nova-review'],
      capabilities: [
        ...role.capabilities.filter((c) => c.id !== 'nova-sdd'),
        {
          id: 'custom-spec',
          type: 'skill',
          displayName: 'nova-sdd',
          level: 'required',
          version: '1.0.0',
        },
      ],
    };
    const mismatch = catalog.map((item) =>
      item.id === 'nova-plan'
        ? { ...item, type: 'mcp' }
        : item.id === 'nova-verify'
          ? { ...item, versions: [] }
          : item,
    );
    mismatch.push({
      id: 'custom-spec',
      type: 'skill',
      versions: [{ version: '1.0.0', recommended: true }],
    });
    expect(templateSkills({ ...scene, roleId: 'other' }, role, catalog)).toEqual([]);
    const rows = prepareRecipe(scene, 'frontend');
    const result = recipePreview(scene, rows, other, mismatch);
    expect(result.detail.find((d) => d.slot === 'nova-sdd')?.missing).toBe('角色未授权');
    expect(result.detail.find((d) => d.slot === 'nova-plan')?.missing).toContain('不是技能');
    expect(result.detail.find((d) => d.slot === 'nova-verify')?.missing).toContain('无可用版本');
    expect(result.detail.find((d) => d.slot === 'nova-review')?.missing).toContain('已禁用');
    expect(result.change.steps.flatMap((s) => s.capabilityIds)).not.toContain('custom-spec');
    rows.find((s) => s.slot === 'nova-sdd')!.skill = 'custom-spec';
    expect(
      recipePreview(scene, rows, other, mismatch).change.steps.flatMap((s) => s.capabilityIds),
    ).toContain('custom-spec');
  });
  it('在手工步骤补技能，保留原指令、权限、MCP 及定制规则', () => {
    const scene = enterpriseScene('backend', 'backend');
    const step = scene.steps[0]!;
    step.capabilityIds = ['gateway'];
    scene.rules.push('【SDD】保留内部规则');
    const rows = prepareRecipe(scene, 'backend');
    rows[0]!.target = step.id;
    const result = recipePreview(scene, rows, role, catalog);
    expect(result.issues).toEqual([]);
    expect(result.change.rules).toEqual(scene.rules);
    expect(result.change.steps[0]).toEqual({
      ...step,
      capabilityIds: ['gateway', 'nova-discovery'],
    });
    expect(result.change.steps.filter((s) => fragmentOf(s) === 'tdd-red')).toHaveLength(1);
    expect(result.change.steps.filter((s) => s.workspaceWrite)).toHaveLength(
      scene.steps.filter((s) => s.workspaceWrite).length,
    );
  });
  it('拒绝缺少红灯、乱序、超预算和超过单步能力上限', () => {
    const scene = scenario();
    scene.maxTurns = 1;
    const rows = prepareRecipe(scene, 'fix');
    rows.find((r) => r.slot === 'nova-tdd')!.enabled = false;
    const issues = recipePreview(scene, rows, role, catalog).issues.join('');
    expect(issues).toContain('TDD');
    expect(issues).toContain('轮次');
    const enterprise = enterpriseScene('frontend', 'backend');
    const invalid = prepareRecipe(enterprise, 'frontend');
    invalid[0]!.target = enterprise.steps.at(-1)!.id;
    enterprise.steps.at(-1)!.capabilityIds = Array.from({ length: 128 }, (_, i) => 'custom' + i);
    const fail = recipePreview(enterprise, invalid, role, catalog).issues.join('');
    expect(fail).toContain('上游');
    expect(fail).toContain('128');
  });
  it('不覆盖继承、禁用和未登记项，也不把任意同名能力视作技能', () => {
    const child = freshRole(),
      parent = freshRole();
    child.extends = [parent.metadata.id];
    parent.capabilities.required.push({ id: 'nova-qa', range: '*', reason: '', configuration: {} });
    parent.capabilities.denied.push('nova-review');
    const roleRow: RoleRow = {
      id: parent.metadata.id,
      displayName: '测试',
      rowVersion: 1,
      description: '',
      versions: [{ version: '1', document: parent, published: true, checksum: 'hash' }],
    };
    const { levels } = coveredLevels(child, [roleRow]);
    const candidates = packCandidates(
      ['nova-qa', 'nova-review', 'nova-verify', 'nova-plan'],
      catalog.filter((s) => s.id !== 'nova-verify'),
      levels,
    );
    expect(candidates.map((s) => s.issue)).toEqual(['已配置', '角色已禁用', '目录未登记', '']);
    expect(coveredLevels(child, []).missing.has(parent.metadata.id)).toBe(true);
  });
});
