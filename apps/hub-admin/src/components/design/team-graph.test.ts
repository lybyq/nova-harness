import { afterEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick, ref } from 'vue';
import type { WorkPlan } from '@nova-cbb/harness-contracts';
import { scenarioTemplate, type Team } from './model';
import {
  CARD,
  graphLayout,
  linkProblem,
  overlaps,
  parentsOf,
  readPositions,
  removeStage,
  serializePositions,
  setParents,
  wire,
  type Stage,
} from './team-graph';
import { useTeamEditor } from './team-history';

function node(id: string, ...dependsOn: string[]): Stage {
  return { id, scenarioId: 'api-' + id, dependsOn, reviewer: '技术负责人' };
}
const graph = [node('entry'), node('web', 'entry'), node('api', 'entry'), node('qa', 'api', 'web')];

describe('交接关系', () => {
  it('串行等待选中节点，并行只继承其前置审批，独立开始没有前置', () => {
    const selected = node('qa', 'api', 'web');
    expect(parentsOf('next', selected)).toEqual(['qa']);
    expect(parentsOf('parallel', selected)).toEqual(['api', 'web']);
    expect(parentsOf('parallel', selected)).not.toBe(selected.dependsOn);
    expect(parentsOf('start', selected)).toEqual([]);
    expect(parentsOf('next')).toEqual([]);
  });
  it('画布和前置选择均拒绝自环、间接环、重复和失效引用', () => {
    for (const from of ['entry', 'web', 'qa', 'deleted']) {
      expect(linkProblem(graph, from, 'entry')).toBeTruthy();
      expect(setParents(graph, 'entry', [from])).toBeNull();
    }
    expect(linkProblem(graph, 'entry', 'web')).toContain('已连接');
    expect(setParents(graph, 'web', ['entry', 'entry'])).toBeNull();
    expect(setParents(graph, 'web', ['api'])?.[1]?.dependsOn).toEqual(['api']);
    expect(graph[1]?.dependsOn).toEqual(['entry']);
  });
  it('移除上游只清理直接连线，保留其余审批', () => {
    const nodes = removeStage(graph, 'web');
    expect(nodes.map((n) => n.id)).toEqual(['entry', 'api', 'qa']);
    expect(nodes.at(-1)?.dependsOn).toEqual(['api']);
    expect(graph.at(-1)?.dependsOn).toEqual(['api', 'web']);
  });
  it('旧的缺失引用可见且能解除', () => {
    const nodes = [node('api', 'missing'), node('qa', 'api')];
    expect(graphLayout(nodes, new Map()).cards.every((c) => c.invalid)).toBe(true);
    const repaired = setParents(nodes, 'api', []);
    expect(graphLayout(repaired!, new Map()).cards.map((c) => c.level)).toEqual([1, 2]);
  });
});

describe('本地排版', () => {
  it('按审批层排布并行分支，手工位置与其它场景冲突时保持可见', () => {
    const initial = graphLayout(graph, new Map());
    expect(initial.cards.map((c) => c.level)).toEqual([1, 2, 2, 3]);
    const point = { x: initial.cards[1]!.x, y: initial.cards[1]!.y };
    const moved = graphLayout(graph, new Map([['entry', point]]));
    expect(moved.cards[0]).toMatchObject(point);
    for (const [i, c] of moved.cards.entries()) {
      expect(moved.cards.slice(i + 1).some((other) => overlaps(c, other))).toBe(false);
      expect(moved.height).toBeGreaterThan(c.y + CARD.height);
    }
  });
  it('恶意或陈旧的浏览器布局不能注入节点内容', () => {
    const parsed = readPositions(
      '[["entry",40,48],["orphan",44,56],["api",-100,1],["web",1e40,99],["qa",{},[]]]',
      graph,
    );
    expect([...parsed]).toEqual([['entry', { x: 40, y: 48 }]]);
    expect(readPositions(serializePositions(parsed), graph)).toEqual(parsed);
    expect(readPositions('broken', graph).size).toBe(0);
  });
  it('跨列连线和反向连线的断开按钮避开中间节点', () => {
    const a = { x: 140, y: 164 },
      b = { x: 500, y: 164 },
      cards = [{ x: 196, y: 100 }];
    expect(wire(a, b, cards).y).toBeLessThan(100);
    expect(wire(b, a, cards).y).toBeLessThan(100);
    expect(wire(a, b).y).toBe(164);
  });
});

const teamModel = (): Team => ({
  id: 'team',
  kind: 'team',
  name: '交付',
  description: '',
  triggers: [],
  exclusions: [],
  version: '1.0.0',
  nodes: graph,
});
const scenario = scenarioTemplate('nest', 'backend');
const plan: WorkPlan = {
  id: 'backend',
  kind: 'scenario',
  name: '后端开发',
  description: '',
  triggers: [],
  exclusions: [],
  version: '1',
  checksum: 'test',
  nodes: [
    {
      ...scenario,
      scenarioId: 'backend',
      scenarioVersion: '1',
      dependsOn: [],
      roleVersion: '1',
      capabilities: [],
    },
  ],
};

describe('团队编辑', () => {
  const scopes: ReturnType<typeof effectScope>[] = [];
  function editor(readonly = false, scenarios = [plan]) {
    const scope = effectScope();
    scopes.push(scope);
    const team = ref<Team>(teamModel());
    const view = scope.run(() => useTeamEditor(team, { readonly, scenarios }))!;
    return { team, view };
  }
  afterEach(() => {
    scopes.splice(0).forEach((scope) => scope.stop());
    vi.unstubAllGlobals();
  });
  it('添加并行场景继承审批职责，不合并同场景的两个独立步骤', () => {
    const { team, view } = editor();
    view.select('web');
    const first = view.add('backend', 'parallel'),
      second = view.add('backend', 'next');
    expect(first).not.toBe(second);
    expect(team.value.nodes.at(-2)).toMatchObject({
      scenarioId: 'backend',
      reviewer: scenario.reviewer,
      dependsOn: ['entry'],
    });
    expect(team.value.nodes.at(-1)?.dependsOn).toEqual([first]);
    expect(view.add('absent', 'next')).toBeUndefined();
  });
  it('更换场景时更新默认审批职责，保留自定义职责', () => {
    const qa = { ...plan, id: 'accept', nodes: [{ ...plan.nodes[0]!, reviewer: '业务负责人' }] };
    const { team, view } = editor(false, [plan, qa]);
    const id = view.add('backend', 'next')!;
    view.update(id, { scenarioId: 'accept' });
    expect(team.value.nodes.at(-1)?.reviewer).toBe('业务负责人');
    view.update(id, { reviewer: '联合评审人' });
    view.update(id, { scenarioId: 'backend' });
    expect(team.value.nodes.at(-1)?.reviewer).toBe('联合评审人');
  });
  it('撤销、重做保留表单字段，输入审批职责只产生一次记录', async () => {
    const { team, view } = editor();
    view.unlink('web', 'qa');
    await nextTick();
    team.value.name = '需求交付';
    view.update('qa', { reviewer: '验' });
    view.update('qa', { reviewer: '验收人' });
    await nextTick();
    view.history(true);
    expect(team.value.nodes.at(-1)).toMatchObject({ reviewer: '技术负责人', dependsOn: ['api'] });
    view.history(true);
    expect(team.value.nodes.at(-1)?.dependsOn).toEqual(['api', 'web']);
    view.history(false);
    expect(team.value.nodes.at(-1)?.dependsOn).toEqual(['api']);
    expect(team.value.name).toBe('需求交付');
    view.connect('web', 'qa');
    expect(view.canRedo.value).toBe(false);
    team.value = { ...teamModel(), id: 'other' };
    await nextTick();
    expect(view.canUndo.value).toBe(false);
  });
  it('拖动不改写团队数据，浏览器按团队分别恢复，自动排版也可撤销', async () => {
    const storage = new Map<string, string>();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (key: string) => storage.get(key),
        setItem: (key: string, value: string) => storage.set(key, value),
        removeItem: (key: string) => storage.delete(key),
      },
    });
    const { team, view } = editor();
    const point = { x: 40, y: 40 };
    view.move('entry', point);
    expect(team.value).toEqual(teamModel());
    expect(editor().view.layout.value.cards[0]).toMatchObject(point);
    view.auto();
    expect(storage.size).toBe(0);
    view.history(true);
    expect(view.layout.value.cards[0]).toMatchObject(point);
    team.value = { ...teamModel(), id: 'other' };
    await nextTick();
    expect(view.layout.value.cards[0]).not.toMatchObject(point);
  });
  it('发布预览允许选择节点，拒绝编辑和撤销', () => {
    const { team, view } = editor(true);
    view.select('qa');
    view.add('backend', 'next');
    view.move('qa', { x: 80, y: 44 });
    view.unlink('entry', 'api');
    view.update('qa', { reviewer: '业务经理' });
    view.remove('web');
    view.history(true);
    expect(view.chosen.value?.id).toBe('qa');
    expect(view.canUndo.value).toBe(false);
    expect(team.value).toEqual(teamModel());
  });
});
