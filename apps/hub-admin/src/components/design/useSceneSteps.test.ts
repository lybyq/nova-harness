import { describe, it, expect, vi } from 'vitest';
import { ref } from 'vue';
import { scenarioTemplate, freshDesign, problems, type Scenario } from './model';
import { makeStep } from './scene-flow';
import { actionsFor, actionStep, start, finish, useSceneSteps, type Action } from './useSceneSteps';

function setup() {
  const scene = ref(scenarioTemplate('analysis', 'r'));
  scene.value.entrySkill = 'skill';
  const changed = vi.fn();
  const flow = useSceneSteps(scene, changed);
  return { scene, flow, changed };
}
describe('场景流程画布', () => {
  it('空白场景允许逐步组合、删除最后一步，未补齐前不得提交', () => {
    const scene = ref(freshDesign('scenario', 'r') as Scenario);
    const flow = useSceneSteps(scene, vi.fn());
    expect(scene.value.steps).toEqual([]);
    expect(flow.insert(0, [makeStep('reason')])).toBe(true);
    expect(problems(scene.value)).not.toContain('至少添加一个步骤。');
    expect(flow.remove(0)).toBe(true);
    expect(flow.selected.value).toBe(start);
    expect(problems(scene.value)).toContain('至少添加一个步骤。');
    expect(flow.travel(true)).toBe(true);
    expect(flow.current.value?.kind).toBe('reason');
    expect(flow.travel(false)).toBe(true);
    expect(scene.value.steps).toHaveLength(0);
  });
  it('拖入连线以间隙为准，忽略两侧原位拖放和越界，不创建多余草稿', () => {
    const { flow, scene, changed } = setup();
    const ids = () => scene.value.steps.map((s) => s.id);
    const prev = ids();
    expect(flow.drop(0, 0)).toBe(false);
    expect(flow.drop(0, 1)).toBe(false);
    expect(flow.drop(0, prev.length + 1)).toBe(false);
    expect(flow.move(-1, 1)).toBe(false);
    expect(flow.remove(-1)).toBe(false);
    expect(changed).not.toHaveBeenCalled();
    flow.drop(0, prev.length);
    expect(ids()).toEqual([...prev.slice(1), prev[0]]);
    flow.drop(prev.length - 1, 0);
    expect(ids()).toEqual(prev);
    expect(changed).toHaveBeenCalledTimes(2);
  });
  it('复制赋新 ID，原步骤写权限和能力独立，恢复顺序保留后来填写的内容', () => {
    const { flow, scene } = setup();
    const item = scene.value.steps[0]!;
    item.workspaceWrite = true;
    item.capabilityIds = ['git'];
    flow.duplicate(0);
    const other = flow.current.value!;
    expect(other.id).not.toEqual(item.id);
    expect(other.workspaceWrite).toBe(false);
    other.capabilityIds.push('jira');
    expect(item.capabilityIds).toEqual(['git']);
    flow.move(1, 0);
    flow.current.value!.instructions = '已编辑';
    flow.travel(true);
    expect(scene.value.steps[1]!.instructions).toEqual('已编辑');
    flow.remove(1);
    expect(flow.canRedo.value).toBe(false);
    flow.travel(true);
    expect(flow.current.value?.instructions).toBe('已编辑');
  });
  it('批量插入在同一位置整体撤销，切换场景清空历史，额度不足时整批拒绝', () => {
    const { flow, scene, changed } = setup();
    const items = [makeStep('plan'), makeStep('check')];
    const length = scene.value.steps.length;
    scene.value.maxTurns = length + 1;
    expect(flow.insert(1, items)).toBe(false);
    expect(flow.insert(0, [scene.value.steps[0]!])).toBe(false);
    expect(flow.insert(length + 1, [items[0]!])).toBe(false);
    expect(changed).not.toHaveBeenCalled();
    scene.value.maxTurns++;
    flow.selected.value = finish;
    expect(flow.insert(1, items)).toBe(true);
    expect(scene.value.steps.slice(1, 3)).toEqual(items);
    flow.travel(true);
    expect(flow.selected.value).toBe(finish);
    expect(scene.value.steps).toHaveLength(length);
    scene.value = scenarioTemplate('nest', 'r');
    expect(flow.canUndo.value).toBe(false);
    expect(flow.canRedo.value).toBe(false);
    expect(flow.selected.value).toBe(start);
  });
  it('只从当前角色允许的直接动作生成步骤，过滤禁用项、Hook 和切换角色时的旧查询结果', () => {
    const tool: Action = {
      id: 'git',
      type: 'mcp',
      displayName: '仓库查询',
      level: 'required',
      version: '1',
    };
    const role = {
      roleId: 'r',
      roleVersion: '1',
      denied: ['del'],
      capabilities: [
        tool,
        { ...tool, id: 'del' },
        { ...tool, id: 'listen', type: 'hook' as const },
      ],
    };
    expect(actionsFor('r', undefined)).toEqual([]);
    expect(actionsFor('next', role)).toEqual([]);
    expect(actionsFor('r', role)).toEqual([tool]);
    expect(actionStep(tool)).toMatchObject({
      capabilityIds: ['git'],
      name: '仓库查询',
      kind: 'tool',
    });
  });
});
