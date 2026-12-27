<script setup lang="ts">
interface Filters {
  q: string;
  type: string;
  tag: string;
}

interface FilterOption {
  value: string;
  label: string;
  count?: number;
}

const props = withDefaults(
  defineProps<{
    typeCounts?: Record<string, number>;
  }>(),
  { typeCounts: () => ({}) },
);
const model = defineModel<Filters>({ required: true });
const emit = defineEmits<{ search: [] }>();

const typeOptions: FilterOption[] = [
  { value: 'skill', label: 'Skills' },
  { value: 'mcp', label: 'MCP 服务' },
  { value: 'plugin', label: 'Plugins' },
  { value: 'agent', label: 'Agents' },
  { value: 'hook', label: 'Hooks' },
  { value: 'policy', label: 'Policies' },
  { value: 'pack', label: '能力包' },
];

/** 单选式切换能力类型；重复点击当前项时恢复“全部”。 */
function selectType(value: string): void {
  model.value.type = model.value.type === value ? '' : value;
  emit('search');
}

/** 清空所有筛选项并立即刷新市场列表。 */
function clearFilters(): void {
  Object.assign(model.value, { q: '', type: '', tag: '' });
  emit('search');
}
</script>

<template>
  <aside class="market-filter-panel" aria-label="能力市场筛选">
    <div class="filter-group">
      <div class="filter-group__heading"><strong>能力类型</strong><span>TYPE</span></div>
      <button
        v-for="option in typeOptions"
        :key="option.value"
        :class="['filter-option', { active: model.type === option.value }]"
        type="button"
        @click="selectType(option.value)"
      >
        <span><i />{{ option.label }}</span
        ><small>{{ props.typeCounts[option.value] ?? 0 }}</small>
      </button>
    </div>

    <button
      v-if="model.q || model.type || model.tag"
      class="clear-filters"
      type="button"
      @click="clearFilters"
    >
      清除全部条件
    </button>
  </aside>
</template>
