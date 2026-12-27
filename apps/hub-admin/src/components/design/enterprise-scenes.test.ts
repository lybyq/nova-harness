import { describe, expect, it } from 'vitest';
import { workDesignSchema } from '@nova-cbb/harness-contracts';
import {
  publishingStep,
  enterpriseScene,
  suggestions,
  tracks,
  type Track,
} from './enterprise-scenes';
import { problems } from './model';

const all = Object.keys(tracks) as Track[];
describe('企业场景范本', () => {
  it.each(all)('%s 只生成可编辑的流程，不预授技能、工具或写权限', (track) => {
    const scene = enterpriseScene(track, 'chosen');
    expect(scene.roleId).toBe('chosen');
    expect(scene.entrySkill).toBe('');
    expect(scene.steps.length).toBeLessThanOrEqual(scene.maxTurns);
    expect(scene.steps.every((s) => !s.workspaceWrite && !s.capabilityIds.length)).toBe(true);
    expect(scene.rules.join('')).toContain('长文、日志与截图只传引用');
    expect(scene.steps.at(-1)?.id).toMatch(/^aidd-review-/);
    const toolSteps = scene.steps.filter((s) => s.kind === 'tool');
    expect(toolSteps.length).toBeGreaterThan(0);
    expect(problems(scene)).toHaveLength(toolSteps.length + 1);
    scene.entrySkill = 'approved-entry';
    for (const s of toolSteps) {
      expect(suggestions(s).length).toBeGreaterThan(0);
      s.capabilityIds.push('approved-action');
    }
    expect(problems(scene)).toEqual([]);
    expect(workDesignSchema.parse(scene)).toEqual(scene);
  });
  it.each(all)('%s 的步骤标识、可编辑内容与能力建议相互隔离', (track) => {
    const first = enterpriseScene(track, 'one');
    const second = enterpriseScene(track, 'two');
    const ids = [...first.steps, ...second.steps].map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    const step = first.steps[0]!;
    const before = suggestions(step);
    suggestions(step).push('临时名称');
    step.name = first.steps.at(-1)!.name;
    expect(suggestions(step)).toEqual(before);
    step.instructions = '只保留自定义规则';
    expect(suggestions(step)).toEqual([]);
    first.steps.splice(0);
    first.rules.splice(0);
    first.practices.splice(0);
    first.inputs.splice(0);
    expect(enterpriseScene(track, 'two')).toMatchObject({
      rules: second.rules,
      practices: second.practices,
      inputs: second.inputs,
    });
    expect(second.steps[0]?.instructions).not.toBe(step.instructions);
    expect(second.rules.length).toBeGreaterThan(0);
    expect(second.inputs.length).toBeGreaterThan(0);
    expect(second.practices).toContain('aidd');
  });
  it('产品保留 Wiki 来源、可选 Jira、业务画像与前端交接', () => {
    const scene = enterpriseScene('product', 'product-role');
    expect(scene.practices).toEqual(['aidd']);
    expect(scene.inputs).toContain('目标 Wiki 链接或页面 ID');
    const jira = scene.steps.find((s) => suggestions(s).includes('Jira'))!;
    expect(jira.kind).toBe('reason');
    expect(jira.instructions).toContain('未提供 Jira 单号就跳过');
    expect(scene.steps.some((s) => suggestions(s).includes('系统画像'))).toBe(true);
    expect(scene.deliverable).toContain('Vue 3 原型');
  });
  it.each(['frontend', 'backend'] as const)(
    '%s 先核实规格和红灯，再实现、验证、交由独立人员评审',
    (track) => {
      const scene = enterpriseScene(track, 'engineer');
      expect(scene.practices).toEqual(['sdd', 'tdd', 'aidd']);
      const stages = scene.steps
        .filter((s) => !s.id.startsWith('step-'))
        .map((s) => s.id.replace(/-[0-9a-f]+$/, ''));
      expect(stages).toEqual(['sdd-spec', 'tdd-red', 'implement', 'tdd-green', 'aidd-review']);
      const text = scene.steps.map((s) => s.instructions).join(' ');
      for (const item of [
        'openspec/changes/',
        'proposal.md',
        'design.md',
        'tasks.md',
        'specs/<capability>/spec.md',
        '#### Scenario:',
        'WHEN',
        'THEN',
        '必需作业',
        '同名用例',
        '最终 SHA',
      ])
        expect(text).toContain(item);
    },
  );
  it('前端先核对 YApi，按现有封装生成 service/，以浏览器证据验收', () => {
    const scene = enterpriseScene('frontend', 'frontend-role');
    const implementation = scene.steps.find((s) => s.id.startsWith('implement-'))!;
    expect(suggestions(implementation)).toContain('YApi');
    expect(implementation.instructions).toContain('根目录 service/');
    expect(implementation.instructions).toContain('Axios');
    expect(scene.steps.some((s) => s.instructions.includes('Vue 3、Vite 8+、TypeScript'))).toBe(
      true,
    );
    expect(
      scene.steps.some(
        (s) => s.instructions.includes('Playwright') && s.instructions.includes('延迟'),
      ),
    ).toBe(true);
  });
  it('后端先确认派单环境再查询受管资源，同步文档前须确认', () => {
    const scene = enterpriseScene('backend', 'architect');
    expect(scene.inputs).toContain('运行环境（dev/test，派单前必选）');
    expect(scene.steps[0]?.instructions).toContain('dev 还是 test');
    expect(scene.steps[1]?.instructions).toContain('数据库、Redis、MQ、Apollo');
    expect(scene.steps[2]?.instructions).toContain('LangChain、LangGraph、DeepAgents');
    expect(scene.steps.find((s) => s.id.startsWith('implement-'))?.instructions).toContain('Zod');
    expect(scene.steps.find((s) => suggestions(s).includes('YApi'))?.instructions).toContain(
      '经授权和确认才同步',
    );
  });
  it('区分文档写回与只读查询', () => {
    expect(
      enterpriseScene('backend', 'dev')
        .steps.filter(publishingStep)
        .map((s) => s.name),
    ).toEqual(['校验并同步 YApi 分类']);
    expect(
      enterpriseScene('product', 'pm')
        .steps.filter(publishingStep)
        .map((s) => s.name),
    ).toEqual(['评审与交接 PRD']);
    expect(enterpriseScene('frontend', 'dev').steps.filter(publishingStep)).toEqual([]);
  });
  it('测试场景区分真实与模拟范围，核对数据并清理测试记录', () => {
    const scene = enterpriseScene('qa', 'qa-role');
    expect(scene.practices).toEqual(['aidd']);
    const instructions = scene.steps.map((s) => s.instructions).join('');
    for (const item of [
      'Playwright',
      '授权只读数据源',
      '清理本次测试数据',
      '真实与模拟范围',
      '未执行项',
      'Markdown',
    ])
      expect(instructions).toContain(item);
  });
});
