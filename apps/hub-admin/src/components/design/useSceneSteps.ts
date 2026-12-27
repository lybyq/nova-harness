import { computed, shallowRef, watch, type Ref } from 'vue';
import type { WorkDesignRole } from '@nova-cbb/harness-contracts';
import { uid, type Scenario } from './model';
import { makeStep, reindex, type Step } from './scene-flow';
import type { PracticeChange, Settings } from './practices';
import { reuseCapacity } from './scene-reuse';

export const start = Symbol('start');
export const finish = Symbol('finish');
export type Focus = string | typeof start | typeof finish;
type Frame = { steps: Step[]; focus: Focus; settings?: Settings; expected?: string };
export type Action = WorkDesignRole['capabilities'][number];

export function actionsFor(roleId: string, role: WorkDesignRole | undefined) {
  if (!role || !roleId || role.roleId !== roleId) return [];
  return role.capabilities.filter(
    (item) => !role.denied.includes(item.id) && ['skill', 'mcp', 'plugin'].includes(item.type),
  );
}

export function actionStep(action: Action): Step {
  const step = makeStep('tool');
  const title = action.displayName || action.id;
  return {
    ...step,
    name: title.slice(0, 128),
    capabilityIds: [action.id],
    instructions:
      (action.type === 'skill'
        ? '按技能「' + title + '」的要求完成本步任务。'
        : '使用「' + title + '」完成本步任务，记录调用参数摘要和结果。') +
      '缺少必要条件或结果不明时暂停并说明原因。',
  };
}

/** 结构调整保留同一步后来编辑过的内容，实践与规则作为一个变更恢复。 */
export function useSceneSteps(scene: Ref<Scenario>, beforeChange: () => void) {
  const initial = (): Focus =>
    scene.value.entrySkill && scene.value.steps[0] ? scene.value.steps[0].id : start;
  const selected = shallowRef<Focus>(initial());
  const past = shallowRef<Frame[]>([]);
  const future = shallowRef<Frame[]>([]);
  const index = computed(() => scene.value.steps.findIndex((s) => s.id === selected.value));
  const current = computed(() => scene.value.steps[index.value]);
  const capacity = computed(() => reuseCapacity(scene.value));
  watch(
    scene,
    () => {
      past.value = [];
      future.value = [];
      selected.value = initial();
    },
    { flush: 'sync' },
  );
  const snapshot = (): Frame => ({ steps: [...scene.value.steps], focus: selected.value });
  function settings(value: Settings): Settings {
    return { practices: [...value.practices], inputs: [...value.inputs], rules: [...value.rules] };
  }
  function checkpoint(value: Settings): Frame {
    return {
      ...snapshot(),
      settings: settings(scene.value),
      expected: JSON.stringify(settings(value)),
    };
  }
  function applyPractice(change: PracticeChange) {
    past.value = [...past.value.slice(-39), checkpoint(change)];
    future.value = [];
    const focus =
      typeof selected.value === 'string' && !change.steps.some((s) => s.id === selected.value)
        ? start
        : selected.value;
    restore({ steps: change.steps, focus, settings: settings(change) });
  }
  function restore(frame: Frame) {
    beforeChange();
    if (frame.settings) Object.assign(scene.value, frame.settings);
    scene.value.steps = frame.steps;
    selected.value = frame.focus;
  }
  function commit(steps: Step[], focus: Focus) {
    if (scene.value.steps === steps) return false;
    past.value = [...past.value.slice(-39), snapshot()];
    future.value = [];
    restore({ steps, focus });
    return true;
  }
  function travel(back: boolean) {
    const from = back ? past : future,
      to = back ? future : past;
    const target = from.value.at(-1);
    if (!target) return false;
    if (target.settings && target.expected !== JSON.stringify(settings(scene.value))) return false;
    to.value = [...to.value, target.settings ? checkpoint(target.settings) : snapshot()];
    from.value = from.value.slice(0, -1);
    restore(target);
    return true;
  }
  function insert(at: number, steps: Step[]) {
    const next = [...scene.value.steps];
    if (
      !steps[0] ||
      steps.length > capacity.value ||
      !Number.isInteger(at) ||
      at < 0 ||
      at > next.length
    )
      return false;
    next.splice(at, 0, ...steps);
    if (new Set(next.map((step) => step.id)).size !== next.length) return false;
    return commit(next, steps[0].id);
  }
  function duplicate(at: number) {
    const original = scene.value.steps[at];
    if (!original) return false;
    return insert(at + 1, [
      {
        ...original,
        id: uid('step'),
        name: (original.name || '步骤').slice(0, 123) + ' · 副本',
        capabilityIds: [...original.capabilityIds],
        workspaceWrite: false,
      },
    ]);
  }
  function remove(at: number) {
    const next = [...scene.value.steps];
    if (!next[at]) return false;
    next.splice(at, 1);
    const focus = index.value === at ? (next[at]?.id ?? next[at - 1]?.id ?? start) : selected.value;
    return commit(next, focus);
  }
  function move(from: number, to: number) {
    const steps = scene.value.steps;
    return commit(reindex(steps, from, to), steps[from]?.id ?? start);
  }
  function drop(from: number, gap: number) {
    if (!Number.isInteger(gap) || gap < 0 || gap > scene.value.steps.length) return false;
    return move(from, gap > from ? gap - 1 : gap);
  }
  return {
    selected,
    index,
    current,
    capacity,
    applyPractice,
    insert,
    remove,
    duplicate,
    move,
    drop,
    travel,
    canUndo: computed(() => !!past.value.length),
    canRedo: computed(() => !!future.value.length),
  };
}
