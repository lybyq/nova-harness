import { computed, shallowRef, watch, type Ref } from 'vue';
import type { SceneSummary } from './planning';
import { uid, type Team } from './model';
import {
  graphLayout,
  linkProblem,
  NODE_LIMIT,
  overlaps,
  parentsOf,
  readPositions,
  removeStage,
  serializePositions,
  setParents,
  snap,
  type GraphSnapshot,
  type Placement,
  type Point,
  type Positions,
  type Stage,
} from './team-graph';

/** 图操作统一写入 v-model，撤销不会覆盖名称、描述或其他表单字段。 */
export function useTeamEditor(
  team: Ref<Team>,
  options: { readonly?: boolean; scenarios: SceneSummary[] },
) {
  const active = shallowRef(''),
    note = shallowRef(''),
    layoutNotice = shallowRef('');
  const positions = shallowRef<Positions>(new Map());
  const before = shallowRef<GraphSnapshot[]>([]),
    after = shallowRef<GraphSnapshot[]>([]);
  const chosen = computed(
    () =>
      team.value.nodes.find((n) => n.id === active.value) ??
      team.value.nodes.find((n) => !n.dependsOn.length) ??
      team.value.nodes[0],
  );
  const plans = computed(() => new Map(options.scenarios.map((p) => [p.id, p])));
  const layout = computed(() => graphLayout(team.value.nodes, positions.value));
  const resetKey = computed(() =>
    [team.value.id, team.value.version, !!options.readonly].join('|'),
  );
  const storageKey = () => 'nova-hub:team-layout:v1:' + team.value.id;
  let lastNodes = '',
    group = '';
  const clear = () => {
    before.value = [];
    after.value = [];
    group = '';
    note.value = '';
  };
  watch(
    resetKey,
    () => {
      clear();
      active.value = '';
      layoutNotice.value = '';
      lastNodes = JSON.stringify(team.value.nodes);
      try {
        positions.value = readPositions(
          window.localStorage.getItem(storageKey()),
          team.value.nodes,
        );
      } catch {
        positions.value = new Map();
        layoutNotice.value = '浏览器未开放布局存储，位置仅本次有效';
      }
    },
    { immediate: true },
  );
  watch(
    () => JSON.stringify(team.value.nodes),
    (value) => {
      if (value !== lastNodes) {
        clear();
        active.value = '';
        positions.value = new Map(
          [...positions.value].filter(([id]) => team.value.nodes.some((n) => n.id === id)),
        );
      }
      lastNodes = value;
    },
  );
  function snapshot(): GraphSnapshot {
    return {
      nodes: team.value.nodes,
      selected: chosen.value?.id ?? '',
      positions: positions.value,
    };
  }
  function apply(s: GraphSnapshot) {
    if (options.readonly) return;
    lastNodes = JSON.stringify(s.nodes);
    if (lastNodes !== JSON.stringify(team.value.nodes))
      team.value = { ...team.value, nodes: s.nodes };
    if (s.positions !== positions.value) {
      positions.value = s.positions;
      try {
        if (s.positions.size)
          window.localStorage.setItem(storageKey(), serializePositions(s.positions));
        else window.localStorage.removeItem(storageKey());
        layoutNotice.value = '';
      } catch {
        layoutNotice.value = '布局暂未保存，工作流程仍可编辑';
      }
    }
    active.value = s.selected;
  }
  function edit(change: Partial<GraphSnapshot>, hint = '', bucket = '') {
    if (options.readonly) return;
    const current = snapshot();
    if (!bucket || bucket !== group) before.value = [...before.value.slice(-49), current];
    after.value = [];
    group = bucket;
    apply({ ...current, ...change });
    note.value = hint;
  }
  function history(undo: boolean) {
    if (options.readonly) return;
    const src = undo ? before : after,
      dest = undo ? after : before;
    const state = src.value.at(-1);
    if (!state) return;
    dest.value = [...dest.value, snapshot()];
    src.value = src.value.slice(0, -1);
    group = '';
    apply(state);
    note.value = undo ? '已撤销上一步' : '已重做上一步';
  }
  function select(id: string) {
    active.value = id;
    group = '';
    note.value = '';
  }
  function add(id: string, placement: Placement) {
    const plan = plans.value.get(id);
    if (options.readonly || !plan || team.value.nodes.length >= NODE_LIMIT) return;
    const stage: Stage = {
      id: uid('stage'),
      scenarioId: plan.id,
      reviewer: plan.nodes[0]?.reviewer ?? '',
      dependsOn: parentsOf(placement, chosen.value),
    };
    edit(
      { nodes: [...team.value.nodes, stage], selected: stage.id },
      '已添加「' + plan.name + '」',
    );
    return stage.id;
  }
  function update(id: string, patch: Partial<Pick<Stage, 'reviewer' | 'scenarioId'>>) {
    const node = team.value.nodes.find((n) => n.id === id);
    if (!node) return;
    const updated = { ...node, ...patch };
    let message = '';
    if (patch.scenarioId !== undefined) {
      const replacement = plans.value.get(patch.scenarioId)?.nodes[0];
      if (!replacement) return;
      const previous = plans.value.get(node.scenarioId)?.nodes[0];
      if (
        patch.reviewer === undefined &&
        (!node.reviewer || node.reviewer === previous?.reviewer)
      ) {
        updated.reviewer = replacement.reviewer;
        message = '已采用新场景的审批职责，请复核交接内容';
      } else message = '保留节点自定义审批职责，请复核交接内容';
    }
    const nodes = team.value.nodes.map((n) => (n.id === id ? updated : n));
    edit({ nodes }, message, patch.reviewer === undefined ? '' : 'reviewer-' + id);
  }
  function remove(id: string) {
    const nodes = removeStage(team.value.nodes, id);
    const next = new Map(positions.value);
    next.delete(id);
    edit({ nodes, positions: next, selected: nodes[0]?.id ?? '' }, '已移除节点及关联线，可撤销');
  }
  function parents(id: string, ids: string[]) {
    const nodes = setParents(team.value.nodes, id, ids);
    if (!nodes) {
      note.value = '请检查上游节点，避免重复或循环依赖';
      return;
    }
    edit(
      { nodes, selected: id },
      ids.length ? '全部前置场景批准后进入该节点' : '该节点已成为起始场景',
    );
  }
  function connect(from: string, to: string) {
    const reason = linkProblem(team.value.nodes, from, to);
    if (reason) {
      note.value = reason;
      return;
    }
    parents(to, [...team.value.nodes.find((n) => n.id === to)!.dependsOn, from]);
  }
  function unlink(from: string, to: string) {
    const target = team.value.nodes.find((n) => n.id === to);
    if (target?.dependsOn.includes(from))
      parents(
        to,
        target.dependsOn.filter((id) => id !== from),
      );
  }
  function move(id: string, position: Point) {
    const point = snap(position);
    const existing = layout.value.cards.find((c) => c.node.id === id);
    if (!existing || (point.x === existing.x && point.y === existing.y)) return;
    if (layout.value.cards.some((c) => c.node.id !== id && overlaps(point, c))) {
      note.value = '节点不能重叠，请拖到其他空白处';
      return;
    }
    edit(
      { positions: new Map(positions.value).set(id, point), selected: id },
      '布局已调整，依赖关系不变',
    );
  }
  function auto() {
    if (positions.value.size) edit({ positions: new Map() }, '已按前置审批顺序排布');
  }
  function endGroup() {
    group = '';
  }
  return {
    plans,
    layout,
    chosen,
    active,
    note,
    layoutNotice,
    resetKey,
    select,
    add,
    remove,
    update,
    parents,
    connect,
    unlink,
    move,
    auto,
    history,
    endGroup,
    canUndo: computed(() => before.value.length > 0),
    canRedo: computed(() => after.value.length > 0),
  };
}
