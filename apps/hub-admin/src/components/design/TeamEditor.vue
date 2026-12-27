<script setup lang="ts">
import { computed, nextTick, shallowRef, useTemplateRef } from 'vue';
import { Back, Right, Plus, Grid, Connection } from '@element-plus/icons-vue';
import { ElMessageBox } from 'element-plus';
import type { SceneSummary } from './planning';
import type { Team } from './model';
import { NODE_LIMIT, type Placement } from './team-graph';
import { useTeamEditor } from './team-history';
import TeamCanvas from './team-canvas.vue';
import TeamSide from './team-side.vue';
import './team-editor.scss';
const team = defineModel<Team>({ required: true });
const props = withDefaults(
  defineProps<{ scenarios: SceneSummary[]; readonly?: boolean; completedIds?: string[] }>(),
  { readonly: false, completedIds: () => [] },
);
defineEmits<{ scenes: [] }>();
const {
  chosen,
  layout,
  resetKey,
  plans,
  note,
  layoutNotice,
  history,
  canUndo,
  canRedo,
  move,
  select,
  auto,
  add,
  remove,
  update,
  parents,
  connect,
  unlink,
  endGroup,
} = useTeamEditor(team, props);
const pick = shallowRef(''),
  placement = shallowRef<Placement>('next');
const canvas = useTemplateRef<InstanceType<typeof TeamCanvas>>('canvas');
const linkCount = computed(() =>
  team.value.nodes.reduce((count, n) => count + n.dependsOn.length, 0),
);
function addStage() {
  const id = add(pick.value, placement.value);
  if (id) {
    pick.value = '';
    void nextTick(() => canvas.value?.reveal(id));
  }
}
function navigate(id: string) {
  if (!team.value.nodes.some((n) => n.id === id)) return;
  select(id);
  canvas.value?.reveal(id);
}
async function ask(id: string) {
  const original = team.value.nodes;
  const node = original.find((n) => n.id === id);
  if (!node || props.readonly) return;
  const downstream = original.filter((n) => n.dependsOn.includes(id));
  if (downstream.length) {
    try {
      await ElMessageBox.confirm(
        '移除后，' +
          downstream.length +
          ' 个下游场景将不再等待该节点审批。请复核修改后的交接顺序。',
        '移除节点并断开关联线？',
        { confirmButtonText: '移除并断开', cancelButtonText: '取消', type: 'warning' },
      );
    } catch {
      return;
    }
  }
  if (original === team.value.nodes && !props.readonly) remove(id);
}
function shortcut(event: KeyboardEvent) {
  if (
    props.readonly ||
    !(event.metaKey || event.ctrlKey) ||
    !(event.target instanceof Element) ||
    event.target.matches('input,textarea,[contenteditable]')
  )
    return;
  const k = event.key.toLowerCase();
  if (k === 'z' || k === 'y') {
    event.preventDefault();
    history(k === 'z' && !event.shiftKey);
  }
}
function arrangeGraph() {
  auto();
  void nextTick(() => canvas.value?.fit());
}
</script>
<template>
  <section class="tc" @keydown="shortcut">
    <div class="design-hint">
      先选场景，再连接审批顺序。无前置的节点可并行，所有上游通过人工验收后才可交接。点节点查看角色、实践和交付物。
    </div>
    <div class="tc-tools" style="margin-top: 12px">
      <div class="tc-head">
        <el-icon><Connection /></el-icon><b>团队画布</b
        ><small>{{ team.nodes.length }} 个节点 · {{ linkCount }} 条交接</small>
      </div>
      <div class="tc-history" v-if="!readonly">
        <button
          type="button"
          :disabled="!canUndo"
          title="撤销 Ctrl+Z"
          aria-label="撤销"
          @click="history(true)"
        >
          <el-icon><Back /></el-icon>
        </button>
        <button
          type="button"
          :disabled="!canRedo"
          title="重做 Ctrl+Shift+Z"
          aria-label="重做"
          @click="history(false)"
        >
          <el-icon><Right /></el-icon>
        </button>
        <button type="button" @click="arrangeGraph">
          <el-icon><Grid /></el-icon>自动排布
        </button>
      </div>
    </div>
    <div class="tc-add" v-if="!readonly && scenarios.length">
      <el-select
        v-model="pick"
        clearable
        filterable
        placeholder="选择已发布场景"
        aria-label="选择已发布场景"
      >
        <el-option
          v-for="s in scenarios"
          :key="s.id"
          :value="s.id"
          :label="s.name + ' · v' + s.version"
        />
      </el-select>
      <el-select v-if="chosen" v-model="placement" aria-label="新增节点关系">
        <el-option value="next" label="接在选中节点后" />
        <el-option value="parallel" label="与选中节点并行" />
        <el-option value="start" label="独立开始" />
      </el-select>
      <el-button
        type="primary"
        :icon="Plus"
        :disabled="!plans.has(pick) || team.nodes.length >= NODE_LIMIT"
        @click="addStage"
        >添加场景</el-button
      >
    </div>
    <div v-else-if="!readonly" class="notes">
      请先发布一个可用场景。<el-button text type="primary" @click="$emit('scenes')"
        >去配置</el-button
      >
    </div>
    <p v-if="layoutNotice" class="bad">{{ layoutNotice }}</p>
    <div v-if="chosen" class="tc-layout">
      <TeamCanvas
        :key="resetKey"
        ref="canvas"
        :selected="chosen.id"
        :layout="layout"
        :plans="plans"
        :note="note"
        :readonly="readonly"
        :completed-ids="completedIds"
        @select="select"
        @connect="connect"
        @unlink="unlink"
        @remove="ask"
        @move="move"
      />
      <TeamSide
        :key="chosen.id"
        :node="chosen"
        :nodes="team.nodes"
        :plans="plans"
        :readonly="readonly"
        :completed-ids="completedIds"
        @select="navigate"
        @remove="ask(chosen.id)"
        @review="update(chosen.id, { reviewer: $event })"
        @replace="update(chosen.id, { scenarioId: $event })"
        @parents="parents(chosen.id, $event)"
        @blur="endGroup"
      />
    </div>
    <div v-else class="tc-empty">
      <el-icon><Connection /></el-icon><b>从第一个场景开始</b
      ><span>先添加一个已发布场景，再串接或并行分工。</span>
    </div>
    <small v-if="!readonly && chosen" class="tc-help"
      >用 Tab
      切换到节点，方向键移动。聚焦右侧连接点按回车，再选目标节点，或在「前置审批」中修改。布局仅保存到此浏览器。</small
    >
  </section>
</template>
