<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue';
import {
  MagicStick,
  Cpu,
  Tools,
  CircleCheck,
  Search,
  CopyDocument,
  Plus,
} from '@element-plus/icons-vue';
import { makeStep, type Preset, type Step } from './scene-flow';
import { actionStep, type Action } from './useSceneSteps';

const visible = defineModel<boolean>({ required: true });
const props = defineProps<{ position: string; actions: Action[]; role: string }>();
const emit = defineEmits<{ insert: [steps: Step[]]; reuse: [] }>();
const options = [
  ['reason', Cpu, 'AI 研判', '分析需求，给出判断和依据'],
  ['plan', MagicStick, 'AI 自主拆解', '根据目标列计划，标出依赖和风险'],
  ['tool', Tools, '调用能力', '自行选择当前步骤要用的工具或技能'],
  ['check', CircleCheck, '结果核验', '比对验收标准，找出遗漏'],
] as const;
const query = shallowRef('');
watch(visible, () => {
  query.value = '';
});
const filtered = computed(() =>
  props.actions.filter((c) =>
    [c.displayName, c.id, c.type]
      .join(' ')
      .toLowerCase()
      .includes(query.value.trim().toLowerCase()),
  ),
);
function add(item: Preset | Action) {
  emit('insert', [typeof item === 'string' ? makeStep(item) : actionStep(item)]);
  visible.value = false;
}
</script>
<template>
  <el-dialog
    v-model="visible"
    title="添加步骤"
    width="min(620px,94vw)"
    class="ds-dialog sf-insert"
    append-to-body
    align-center
  >
    <div class="picker-body">
      <div class="position">
        <span>{{ position }}</span
        ><button
          type="button"
          @click="
            visible = false;
            emit('reuse');
          "
        >
          <el-icon><CopyDocument /></el-icon>复用其他场景的步骤
        </button>
      </div>
      <div class="choices">
        <button
          v-for="[kind, icon, name, hint] in options"
          :key="kind"
          type="button"
          @click="add(kind)"
        >
          <el-icon><component :is="icon" /></el-icon
          ><span
            ><b>{{ name }}</b
            ><small>{{ hint }}</small></span
          >
        </button>
      </div>
      <b>直接用「{{ role }}」的能力创建步骤</b>
      <el-input
        v-if="actions.length"
        v-model="query"
        :prefix-icon="Search"
        clearable
        placeholder="搜索技能、MCP 或插件"
        aria-label="搜索角色能力"
      />
      <div class="actions">
        <button type="button" v-for="item in filtered" :key="item.id" @click="add(item)">
          <span class="kind">{{ item.type }}</span>
          <span
            ><b>{{ item.displayName }}</b
            ><small>{{ item.id }}</small></span
          ><el-icon><Plus /></el-icon>
        </button>
        <small v-if="!filtered.length">{{
          actions.length
            ? '没有匹配的能力，请换个关键词。'
            : '当前没有可用的动作，请在起点选择已配置能力的角色。'
        }}</small>
      </div>
    </div>
  </el-dialog>
</template>
<style scoped lang="scss">
.picker-body {
  max-height: min(72dvh, 670px);
  overflow: auto;
  padding: 1px 6px 5px 1px;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-auto-rows: max-content;
  gap: 12px;
  color: var(--ds-ink);
  overflow-wrap: anywhere;
  button {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 13px;
    border: 1px solid var(--ds-border);
    border-radius: 10px;
    background: var(--ds-paper);
    text-align: left;
    color: inherit;
    line-height: 1.5;
    font-size: 14px;
    min-width: 0;
  }
  button:hover {
    border-color: var(--ds-edge);
    background: var(--ds-wash);
  }
  button span {
    min-width: 0;
  }
  small {
    font-size: 12px;
    color: var(--ds-sub);
    display: block;
    line-height: 1.6;
  }
  .el-icon {
    font-size: 18px;
    color: var(--ds-forest);
    flex-shrink: 0;
  }
  .position {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    flex-wrap: wrap;
    font-size: 13px;
    color: var(--ds-sub);
  }
  .position span {
    max-width: 100%;
    white-space: nowrap;
    text-overflow: ellipsis;
    overflow: hidden;
    flex: 1 1 150px;
  }
  .position button {
    font-size: 13px;
    padding: 4px;
    color: var(--ds-forest);
    border: 0;
    gap: 5px;
  }
  .choices {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 9px;
    margin-bottom: 8px;
  }
  .choices .el-icon {
    width: 33px;
    height: 33px;
    background: var(--ds-wash);
    border-radius: 9px;
  }
  .actions button {
    width: 100%;
    border: 0;
    padding: 10px;
  }
  .actions .el-icon {
    margin-left: auto;
  }
  .kind {
    text-transform: uppercase;
    color: var(--ds-forest);
    font-weight: 600;
    font-size: 11px;
    flex: 0 0 53px;
  }
  @media (max-width: 570px) {
    .choices {
      grid-template-columns: minmax(0, 1fr);
    }
  }
}
</style>
