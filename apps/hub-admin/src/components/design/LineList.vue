<script setup lang="ts">
import { useId } from 'vue';

const items = defineModel<string[]>({ required: true });
defineProps<{ label: string; placeholder: string; disabled?: boolean }>();
const inputId = useId();
</script>
<template>
  <div class="ds-line-list">
    <template v-if="disabled">
      <strong>{{ label }}</strong>
      <ul v-if="items.length">
        <li v-for="(item, i) in items" :key="i">{{ item }}</li>
      </ul>
      <span v-else>未设置</span>
    </template>
    <template v-else>
      <label :for="inputId">{{ label }}</label>
      <el-select
        :id="inputId"
        v-model="items"
        :aria-label="label"
        multiple
        filterable
        allow-create
        default-first-option
        :reserve-keyword="false"
        :placeholder="placeholder + ' · 回车添加'"
        :multiple-limit="64"
        clearable
      >
        <el-option v-for="v in items" :key="v" :label="v" :value="v" />
      </el-select>
    </template>
  </div>
</template>
<style scoped lang="scss">
.ds-line-list {
  display: grid;
  min-width: 0;
  grid-template-columns: minmax(0, 1fr);
  align-content: start;
  gap: 7px;
  line-height: 1.65;
  font-size: 13px;
  overflow-wrap: anywhere;
  ul {
    margin: 0;
    padding-inline-start: 1.3em;
  }
  li + li {
    margin-top: 5px;
  }
  :deep(.el-select),
  :deep(.el-select__selection),
  :deep(.el-select__selected-item:not(.el-select__input-wrapper)) {
    min-width: 0;
    max-width: 100%;
  }
  :deep(.el-select__wrapper) {
    min-height: 38px;
    height: auto;
    padding-block: 6px;
  }
}
</style>
