import { describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { workDesignSchema, type WorkDesignRole } from '@nova-cbb/harness-contracts';
import { roleSkills, bindSkills } from './practice-skills';
import { scenarioTemplate, copy } from './model';
import {
  defaultAnchor,
  fragmentOf,
  practiceStatus,
  preferences,
  previewPractice,
  requestedPractice,
} from './practices';
import { useSceneSteps } from './useSceneSteps';

const role: WorkDesignRole = {
  roleId: 'backend',
  roleVersion: '1.1.0',
  denied: ['gstack.write'],
  capabilities: [
    'spec.review',
    'test-driven-development',
    'gstack.review',
    'gstack.qa',
    'gstack.write',
    'gateway',
  ].map((id) => ({
    id,
    displayName: id,
    version: '1.0.0',
    type: id === 'gateway' ? 'mcp' : 'skill',
    level: 'optional',
  })),
};
function example() {
  const scene = scenarioTemplate('analysis', 'backend');
  scene.steps[0]!.capabilityIds = ['gateway', 'legacy-plugin'];
  scene.entrySkill = 'spec.review';
  return scene;
}
describe('场景实践配置与技能授权', () => {
  it('仅打开深链接对应的面板，不把 URL 当成授权或实践开关', () => {
    expect(requestedPractice(undefined, 'tdd')).toBeUndefined();
    expect(requestedPractice('practice', 'tdd')).toBe('tdd');
    expect(requestedPractice('practice', ['aidd'])).toBe('sdd');
    expect(roleSkills('other', role)).toEqual([]);
    expect(roleSkills('backend', role).map((s) => s.id)).toEqual([
      'spec.review',
      'test-driven-development',
      'gstack.review',
      'gstack.qa',
    ]);
  });
  it('可单独补齐、移除指定实践，保留其他实践、普通步骤及输入原文', () => {
    const scene = example(),
      cfg = preferences(scene);
    cfg.enabled = ['sdd', 'tdd', 'aidd'];
    const anchor = defaultAnchor(scene.steps);
    const first = previewPractice(scene, cfg, anchor, ['sdd', 'tdd'], []);
    const placed = { ...scene, ...first.change };
    expect(practiceStatus(placed, 'aidd')).toMatchObject({
      active: true,
      existing: [],
      missing: ['aidd-review'],
    });
    expect(practiceStatus(placed, 'tdd').existing).toHaveLength(2);
    const second = previewPractice(placed, cfg, anchor, ['aidd'], ['tdd']);
    expect(second.removed.map(fragmentOf)).toEqual(['tdd-red', 'tdd-green']);
    expect(second.change.steps.map(fragmentOf)).toEqual([
      'sdd-spec',
      undefined,
      undefined,
      'aidd-review',
    ]);
    expect(second.change.practices).toEqual(cfg.enabled);
    expect(second.change.steps.slice(1, 3)).toEqual(scene.steps);
  });
  it('按步骤保存真实授权技能 ID，预览、校验和撤销不改动其他能力及写权限', () => {
    const scene = ref(example()),
      flow = useSceneSteps(scene, vi.fn());
    const before = copy(scene.value);
    const cfg = preferences(scene.value);
    cfg.enabled = ['sdd', 'tdd', 'aidd'];
    const ids = new Map([['tdd-red' as const, 'tdd-red-1111111111111111']]);
    const initial = previewPractice(
      scene.value,
      cfg,
      defaultAnchor(scene.value.steps),
      true,
      false,
      ids,
    );
    expect(initial.extra.every((s) => !s.capabilityIds.length)).toBe(true);
    cfg.notes.tdd = '先验证失败原因';
    const plan = previewPractice(
      scene.value,
      cfg,
      defaultAnchor(scene.value.steps),
      true,
      false,
      ids,
    );
    const idsByStep = new Map(plan.change.steps.map((s) => [fragmentOf(s), s.id]));
    const edits = new Map([
      [idsByStep.get('sdd-spec')!, ['spec.review']],
      [initial.extra.find((s) => fragmentOf(s) === 'tdd-red')!.id, ['test-driven-development']],
      [idsByStep.get('aidd-review')!, ['gstack.review', 'gstack.qa']],
      [scene.value.steps[0]!.id, ['test-driven-development']],
    ]);
    const result = bindSkills({ ...scene.value, ...plan.change }, edits, role);
    expect(result.issues).toEqual([]);
    flow.applyPractice({ ...plan.change, steps: result.steps });
    expect(workDesignSchema.parse(scene.value)).toMatchObject({ steps: result.steps });
    expect(scene.value.steps.map((s) => s.capabilityIds)).toEqual([
      ['spec.review'],
      ['test-driven-development'],
      ['gateway', 'legacy-plugin', 'test-driven-development'],
      [],
      [],
      ['gstack.review', 'gstack.qa'],
    ]);
    expect(scene.value.steps.every((s) => !s.workspaceWrite)).toBe(true);
    expect(flow.travel(true)).toBe(true);
    expect(scene.value).toEqual(before);
    expect(flow.travel(false)).toBe(true);
    expect(scene.value.steps).toEqual(result.steps);
  });
  it('不改写手工保留的其他实践规则', () => {
    const scene = example();
    scene.rules.push('【TDD】仅供历史用例查询');
    const cfg = preferences(scene);
    cfg.enabled = ['sdd'];
    cfg.notes.sdd = '规格审查';
    expect(previewPractice(scene, cfg, defaultAnchor(scene.steps), [], []).change.rules).toContain(
      '【TDD】仅供历史用例查询',
    );
  });
  it('拒绝禁用、非技能、越权、角色已切换及超过步骤容量的绑定', () => {
    const scene = example(),
      step = scene.steps[0]!;
    for (const id of ['gstack.write', 'gateway', 'unknown']) {
      const result = bindSkills(scene, new Map([[step.id, [id]]]), role);
      expect(result.issues).toHaveLength(1);
      expect(result.steps[0]).toEqual(step);
    }
    const edits = new Map([[step.id, ['gstack.qa']]]);
    expect(bindSkills(scene, edits, { ...role, denied: ['gstack.qa'] }).issues).toHaveLength(1);
    expect(bindSkills(scene, edits, { ...role, roleId: 'other' }).issues).toHaveLength(1);
    step.capabilityIds = Array.from({ length: 128 }, (_, i) => 'mcp' + i);
    expect(bindSkills(scene, edits, role).issues[0]).toContain('128');
    step.kind = 'tool';
    step.capabilityIds = ['gstack.review'];
    expect(bindSkills(scene, new Map([[step.id, []]]), role).issues[0]).toContain('至少保留');
  });
});
