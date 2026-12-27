import { describe, it, expect, vi } from 'vitest';
import { ref } from 'vue';
import { scenarioTemplate, copy } from './model';
import { enterpriseScene } from './enterprise-scenes';
import {
  preferences,
  previewPractice,
  sequenceHints,
  defaultAnchor,
  environment,
  contextInfo,
  fragmentOf,
  handoff,
} from './practices';
import { useSceneSteps } from './useSceneSteps';
import { initialId, outline, localEntry, validSkillId } from './entry-draft';

describe('实践组合和跨步骤交接', () => {
  it('在选中的实现前后补齐红绿与规格，保留已有步骤和规则，重复应用不叠加', () => {
    const scene = scenarioTemplate('analysis', 'dev');
    const original = copy(scene);
    const cfg = preferences(scene);
    cfg.enabled = ['sdd', 'tdd', 'aidd'];
    cfg.notes.sdd = '已有系统也要写兼容行为';
    cfg.notes.context = handoff;
    cfg.environment = true;
    const target = scene.steps[0]!.id;
    const next = previewPractice(scene, cfg, target, true, false);
    expect(next.issues).toEqual([]);
    expect(next.change.steps.map((s) => fragmentOf(s) || s.id)).toEqual([
      'sdd-spec',
      'tdd-red',
      target,
      'tdd-green',
      scene.steps[1]!.id,
      'aidd-review',
    ]);
    expect(next.change.rules).toEqual([
      ...original.rules,
      '【SDD】已有系统也要写兼容行为',
      '【上下文】' + handoff,
    ]);
    expect(next.change.inputs).toContain(environment);
    expect(scene).toEqual(original);
    expect(next.extra.every((s) => !s.workspaceWrite && !s.capabilityIds.length)).toBe(true);
    const updated = { ...scene, ...next.change };
    const again = previewPractice(updated, preferences(updated), target, true, false);
    expect(again.change).toEqual(next.change);
  });
  it('前后端模板不会重复插入，关闭实践只在明确要求时才移除对应步骤', () => {
    for (const track of ['frontend', 'backend'] as const) {
      const scene = enterpriseScene(track, 'a');
      const cfg = preferences(scene);
      const id = defaultAnchor(scene.steps);
      expect(id).toMatch(/^implement-/);
      expect(previewPractice(scene, cfg, id, true, false).extra).toHaveLength(0);
      expect(sequenceHints(scene)).toEqual([]);
      cfg.enabled = ['aidd'];
      expect(previewPractice(scene, cfg, id, false, false).change.steps).toHaveLength(
        scene.steps.length,
      );
      expect(previewPractice(scene, cfg, id, false, true).removed.map(fragmentOf)).toEqual([
        'sdd-spec',
        'tdd-red',
        'tdd-green',
      ]);
    }
  });
  it('保留业务范围步骤在规格前面，选择可写实现步骤作为默认锚点', () => {
    const scene = scenarioTemplate('analysis', 'dev');
    scene.steps[1]!.workspaceWrite = true;
    const cfg = preferences(scene);
    cfg.enabled = ['sdd', 'tdd'];
    const id = defaultAnchor(scene.steps, scene.steps[0]!.id);
    const result = previewPractice(scene, cfg, id, true, false);
    expect(result.change.steps.map((s) => fragmentOf(s) || s.id)).toEqual([
      scene.steps[0]!.id,
      'sdd-spec',
      'tdd-red',
      scene.steps[1]!.id,
      'tdd-green',
    ]);
  });
  it('缺少实现步骤或预算时拒绝补充，提示绿灯位置', () => {
    const scene = scenarioTemplate('analysis', 'd');
    const cfg = preferences(scene);
    cfg.enabled = ['tdd'];
    expect(previewPractice(scene, cfg, '', true, false).issues.length).toBeGreaterThan(0);
    scene.maxTurns = scene.steps.length;
    const next = previewPractice(scene, cfg, scene.steps[0]!.id, true, false);
    expect(next.issues.length).toBeGreaterThan(0);
    next.change.steps.reverse();
    expect(sequenceHints(next.change).join('')).toContain('红灯');
  });
  it('步骤、规则和环境要求原子撤销，保留手动规则编辑', () => {
    const scene = ref(scenarioTemplate('analysis', 'd'));
    const flow = useSceneSteps(scene, vi.fn());
    const cfg = preferences(scene.value);
    cfg.enabled = ['tdd'];
    cfg.notes.tdd = '必须提供唯一用例';
    cfg.environment = true;
    const original = copy(scene.value);
    flow.applyPractice(
      previewPractice(scene.value, cfg, defaultAnchor(scene.value.steps), true, false).change,
    );
    expect(flow.travel(true)).toBe(true);
    expect(scene.value).toEqual(original);
    expect(flow.travel(false)).toBe(true);
    expect(scene.value.inputs).toContain(environment);
    scene.value.rules.push('请保留');
    expect(flow.travel(true)).toBe(false);
    expect(scene.value.rules).toContain('请保留');
  });
  it('将派单正文、规划与步骤长度分开估算，定位重复技能', () => {
    const scene = scenarioTemplate('analysis', 'd');
    scene.entrySkill = 'start';
    scene.steps.forEach((s) => (s.capabilityIds = ['start', 'spec', 'mcp']));
    const before = contextInfo(scene, ['start', 'spec']);
    expect(before.repeats).toEqual(['spec']);
    scene.steps[1]!.instructions = '测'.repeat(3900);
    const after = contextInfo(scene, ['start', 'spec']);
    expect(after.base).toBe(before.base);
    expect(after.planning).toBeGreaterThan(before.planning);
    expect(after.largest).toBeGreaterThan(3900);
  });
  it('入口草稿仅默认引用摘要，省略规则原文、动作正文与工具标识', () => {
    const scene = enterpriseScene('frontend', 'd');
    scene.id = 'my_team.foo';
    scene.steps[0]!.instructions = '内部详情';
    scene.rules = ['不填充的内容'];
    scene.steps[0]!.capabilityIds = ['private-query'];
    const draft = localEntry('前端', '生成页面', outline(scene));
    expect(draft).toContain('前端');
    expect(draft).not.toMatch(/内部详情|不填充的内容|private-query/);
    expect(initialId(scene)).toBe('my-team-foo-entry');
    expect(validSkillId(initialId(scene))).toBe(true);
    for (const id of ['a--b', '../x', 'nul', 'com1', 'test-', 'a'.repeat(65)])
      expect(validSkillId(id)).toBe(false);
  });
});
