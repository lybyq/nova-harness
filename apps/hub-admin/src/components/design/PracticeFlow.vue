<script setup lang="ts">
import { computed } from 'vue';
import type { WorkDesignRole } from '@nova-cbb/harness-contracts';
import { roleSkills } from './practice-skills';
import type { Scenario } from './model';
import type { Step } from './scene-flow';
import { fragmentOf, fragmentLabel, sequenceHints, type previewPractice } from './practices';
const props = defineProps<{
  scene: Scenario;
  preview: ReturnType<typeof previewPractice>;
  anchors: Step[];
  canFill: boolean;
  role: WorkDesignRole | undefined;
}>();
const emit = defineEmits<{ fill: [] }>();
const anchor = defineModel<string>({ required: true });
const hints = computed(() => sequenceHints(props.preview.change));
const added = computed(() => new Set(props.preview.extra.map((s) => s.id)));
const skills = computed(
  () =>
    new Map(
      roleSkills(props.scene.roleId, props.role).map((skill) => [skill.id, skill.displayName]),
    ),
);
const rows = computed(() =>
  props.preview.change.steps.map((step) => {
    const fragment = fragmentOf(step);
    return {
      id: step.id,
      skills: step.capabilityIds
        .filter((id) => skills.value.has(id))
        .map((id) => skills.value.get(id) || id),
      label: step.name || '未命名步骤',
      stage: fragment ? fragmentLabel[fragment] : '',
      added: added.value.has(step.id),
    };
  }),
);
</script>
<template>
  <section class="pr-flow" aria-label="画布变更预览">
    <div class="pr-caption">
      <b>流程预览</b
      ><span aria-live="polite"
        >{{ scene.steps.length }} → {{ rows.length }} 步 · 最多
        {{ Math.min(64, scene.maxTurns) }} 步</span
      >
    </div>
    <div class="pr-guide">
      <div class="pr-caption">
        <strong>实现步骤</strong>
        <el-button text type="primary" size="small" :disabled="!canFill" @click="emit('fill')"
          >补齐已启用的标准步骤</el-button
        >
      </div>
      <el-select
        v-model="anchor"
        aria-label="实现步骤"
        :disabled="!anchors.length"
        placeholder="请先在画布添加实现步骤"
      >
        <el-option
          v-for="step of anchors"
          :key="step.id"
          :value="step.id"
          :label="step.name || '未命名步骤'"
        />
      </el-select>
      <small>新增规格、红灯放在实现前，绿灯放在实现后。AI 评审放在末尾。已有步骤保留原位。</small>
    </div>
    <div class="pr-lines">
      <strong>入口技能 · {{ scene.entrySkill || '待选' }}</strong>
      <TransitionGroup name="pr-shift" tag="ol">
        <li
          v-for="(row, index) of rows"
          :key="row.id"
          :class="{ fresh: row.added, anchor: row.id === anchor }"
        >
          <span>{{ String(index + 1).padStart(2, '0') }}</span>
          <div>
            <small v-if="row.stage">{{ row.stage }}</small
            >{{ row.label
            }}<small v-if="row.skills.length" class="selected-skills"
              >技能 · {{ row.skills.join('、') }}</small
            >
          </div>
          <b v-if="row.added">新增</b><b v-else-if="row.id === anchor">实现</b>
        </li>
      </TransitionGroup>
      <strong>人工验收 · {{ scene.reviewer || '待指定' }}</strong>
      <p v-for="step in preview.removed" :key="step.id" class="danger">
        将移除「{{ step.name }}」及其手动修改
      </p>
      <p v-for="hint in hints" :key="hint" class="warn">{{ hint }}</p>
    </div>
  </section>
</template>
<style lang="scss" scoped>
.pr-flow {
  display: flex;
  flex-direction: column;
  min-height: 0;
  gap: 10px;
  background: var(--ds-soft);
  padding: 16px 18px;
  border-radius: 12px;
  color: var(--ds-ink);
}
.pr-caption {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 14px;
  gap: 5px;
  flex-wrap: wrap;
}
.pr-caption span,
small {
  font-size: 12px;
  color: var(--ds-sub);
}
.pr-guide {
  display: grid;
  gap: 6px;
  grid-template-columns: minmax(0, 1fr);
}
.pr-guide strong {
  font-size: 13px;
}
.pr-guide .el-button {
  padding: 0 3px;
}
.pr-lines {
  min-height: 0;
  overflow: auto;
  scrollbar-width: thin;
  padding-right: 5px;
}
.pr-lines strong {
  display: block;
  font-size: 12px;
  color: var(--ds-sub);
  line-height: 1.7;
}
ol {
  position: relative;
  margin: 6px 0;
  padding: 0;
  list-style: none;
}
ol::before {
  content: '';
  position: absolute;
  left: 11px;
  top: 6px;
  bottom: 6px;
  border-left: 1px solid var(--ds-edge);
}
li {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
  min-height: 34px;
  padding: 4px 0;
}
li span {
  font:
    600 11px/24px Consolas,
    monospace;
  color: var(--ds-sub);
  background: var(--ds-paper);
  box-shadow: inset 0 0 0 1px var(--ds-border);
  border-radius: 50%;
  flex: none;
  width: 24px;
  text-align: center;
}
li div {
  flex: 1;
}
li small {
  display: block;
  font-size: 11px;
}
.selected-skills {
  color: var(--ds-forest);
}
.anchor {
  color: var(--ds-forest);
}
.fresh {
  color: var(--ds-good);
}
.anchor span {
  background: var(--ds-wash);
  color: var(--ds-forest);
}
.fresh span {
  background: var(--ds-pass);
  color: var(--ds-good);
}
li b {
  font-weight: 500;
  flex: none;
  font-size: 11px;
}
.warn,
.danger {
  font-size: 12px;
  margin: 6px 0 0;
  padding: 5px 8px;
  border-radius: 5px;
}
.warn {
  color: var(--ds-amber);
  background: var(--ds-warning);
}
.danger {
  color: var(--ds-danger);
  background: var(--ds-risk);
}
@media (prefers-reduced-motion: no-preference) {
  .pr-shift-move,
  .pr-shift-enter-active,
  .pr-shift-leave-active {
    transition:
      opacity 0.17s ease,
      transform 0.21s cubic-bezier(0.2, 0.7, 0.3, 1);
  }
  .pr-shift-leave-active {
    position: absolute;
    width: 100%;
  }
  .pr-shift-enter-from,
  .pr-shift-leave-to {
    opacity: 0;
    transform: translateY(5px);
  }
}
</style>
