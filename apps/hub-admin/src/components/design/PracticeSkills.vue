<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue';
import type { WorkDesignRole } from '@nova-cbb/harness-contracts';
import { practiceOf, type Practice } from './practices';
import { roleSkills, skillHint } from './practice-skills';
import type { Scenario } from './model';

const props = defineProps<{
  scene: Scenario;
  role: WorkDesignRole | undefined;
  practice: Practice;
  edited: ReadonlyMap<string, readonly string[]>;
}>();
const emit = defineEmits<{
  edit: [id: string, skills: string[]];
  refresh: [];
  reset: [id: string];
}>();
const choices = computed(() => roleSkills(props.scene.roleId, props.role));
const stepId = shallowRef('');
const target = computed(() => props.scene.steps.find((step) => step.id === stepId.value));
const standard = computed(() =>
  props.scene.steps.find((step) => practiceOf(step) === props.practice),
);
const selected = computed(
  () => target.value?.capabilityIds.filter((id) => choices.value.some((c) => c.id === id)) ?? [],
);
const available = computed(
  () => 128 - (target.value?.capabilityIds.length ?? 0) + selected.value.length,
);
const roleUrl = computed(
  () =>
    '/design?tab=role' +
    (props.scene.roleId ? '&id=' + encodeURIComponent(props.scene.roleId) : ''),
);
watch(
  [() => props.practice, () => standard.value?.id],
  () => {
    stepId.value = standard.value?.id ?? '';
  },
  { immediate: true },
);
watch(target, (step) => {
  if (!step) stepId.value = '';
});
function edit(ids: string[]) {
  if (target.value) emit('edit', target.value.id, ids);
}
</script>
<template>
  <div class="skill-bind">
    <div class="heading">
      <b>绑定角色技能</b><small>按步骤选配 · {{ choices.length }} 项可用</small>
    </div>
    <p>{{ skillHint[practice] }}名称仅供查找，需手动选择。技能不会替代项目证据和人工验收。</p>
    <div class="selectors">
      <div>
        <small>执行步骤</small>
        <el-select
          v-model="stepId"
          aria-label="绑定技能的执行步骤"
          filterable
          placeholder="请选择执行步骤"
        >
          <el-option
            v-for="(step, i) in scene.steps"
            :key="step.id"
            :value="step.id"
            :label="i + 1 + ' · ' + (step.name || '未命名步骤')"
          />
        </el-select>
      </div>
      <div>
        <small>本步骤的全部技能</small>
        <el-select
          :model-value="selected"
          @update:model-value="edit"
          aria-label="步骤授权技能"
          multiple
          filterable
          :disabled="!target || !choices.length || !available"
          :multiple-limit="available"
          placeholder="按名称或 ID 搜索"
        >
          <el-option
            v-for="s of choices"
            :key="s.id"
            :value="s.id"
            :label="s.displayName + ' · ' + s.id + ' @ ' + s.version"
            :title="s.id"
          />
        </el-select>
      </div>
    </div>
    <el-button
      v-if="target && edited.has(target.id)"
      class="reset"
      link
      type="primary"
      @click="emit('reset', target.id)"
      >撤销本步技能修改</el-button
    >
    <small v-if="!available" class="warn">本步已有 128 项能力，请先在画布减少绑定。</small>
    <small v-if="selected.includes(scene.entrySkill)">已选技能也是入口技能，启动时已加载。</small>
    <small :class="{ warn: !choices.length }"
      >{{ choices.length ? '找不到技能？' : '暂无已授权技能。' }}请在<a
        :href="roleUrl"
        target="_blank"
        rel="noopener"
        >角色配置 ↗</a
      >中添加技能并发布，再<el-button link type="primary" @click="emit('refresh')"
        >刷新技能</el-button
      >。</small
    >
  </div>
</template>
<style scoped lang="scss">
.skill-bind {
  display: grid;
  gap: 6px;
  grid-template-columns: minmax(0, 1fr);
  border-top: 1px solid var(--ds-border);
  padding-top: 12px;
}
.heading {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
}
.selectors {
  display: grid;
  grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
  gap: 8px;
}
.selectors > div {
  display: grid;
  gap: 4px;
  grid-template-columns: minmax(0, 1fr);
}
small,
p {
  font-size: 12px;
  line-height: 1.65;
  color: var(--ds-sub);
  margin: 0;
}
a {
  color: var(--ds-forest);
  margin: 0 3px;
}
.reset {
  justify-self: start;
}
.warn {
  color: var(--ds-amber);
}
@media (max-width: 580px) {
  .selectors {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
