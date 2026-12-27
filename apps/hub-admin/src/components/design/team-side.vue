<script setup lang="ts">
import { computed, useId } from 'vue';
import { Delete, Check } from '@element-plus/icons-vue';
import type { SceneSummary } from './planning';
import { linkProblem, type Stage } from './team-graph';
const props = defineProps<{
  node: Stage;
  nodes: Stage[];
  plans: Map<string, SceneSummary>;
  readonly: boolean;
  completedIds: string[];
}>();
const emit = defineEmits<{
  parents: [values: string[]];
  review: [value: string];
  replace: [id: string];
  remove: [];
  blur: [];
  select: [id: string];
}>();
const choices = computed(() =>
  props.nodes.filter(
    (n) => props.node.dependsOn.includes(n.id) || !linkProblem(props.nodes, n.id, props.node.id),
  ),
);
const next = computed(() => props.nodes.filter((n) => n.dependsOn.includes(props.node.id)));
const scene = computed(() => props.plans.get(props.node.scenarioId)?.nodes[0]);
const reviewers = computed(() =>
  [
    ...new Set(
      [...props.plans.values()]
        .flatMap((plan) => plan.nodes.map((n) => n.reviewer))
        .concat(props.nodes.map((n) => n.reviewer)),
    ),
  ].filter(Boolean),
);
const list = useId();
function origin(id: string) {
  return props.nodes.find((n) => n.id === id)?.scenarioId ?? '';
}
const title = (id: string) => props.plans.get(origin(id))?.name ?? id;
const distinct = (id: string) =>
  props.nodes.filter((n) => n.scenarioId === origin(id)).length > 1
    ? title(id) + ' · ' + id
    : title(id);
</script>
<template>
  <aside class="tc-inspector">
    <div class="tc-head">
      <b>{{ readonly ? '节点详情' : '节点设置' }}</b
      ><small v-if="completedIds.includes(node.id)"
        ><el-icon><Check /></el-icon>已完成</small
      >
      <button v-else-if="!readonly" type="button" class="tc-delete" @click="emit('remove')">
        <el-icon><Delete /></el-icon>移除
      </button>
    </div>
    <template v-if="!readonly">
      <label
        >执行场景<el-select
          :model-value="node.scenarioId"
          filterable
          @change="emit('replace', $event)"
        >
          <el-option
            v-for="s in plans.values()"
            :key="s.id"
            :label="s.name"
            :value="s.id"
          /> </el-select
      ></label>
      <label
        >审批职责<input
          class="tc-approver"
          :value="node.reviewer"
          :list="list"
          maxlength="128"
          placeholder="选择或输入审批职责"
          @input="emit('review', ($event.target as HTMLInputElement).value)"
          @blur="emit('blur')"
      /></label>
      <datalist :id="list"><option v-for="name in reviewers" :key="name" :value="name" /></datalist>
      <label
        >前置审批<el-select
          :model-value="node.dependsOn"
          multiple
          filterable
          clearable
          placeholder="无前置，独立开始"
          @change="emit('parents', $event)"
        >
          <el-option
            v-for="n in choices"
            :key="n.id"
            :value="n.id"
            :label="distinct(n.id)"
          /> </el-select
      ></label>
      <small>上游全部批准后才能继续。审批职责不授予系统权限。</small>
    </template>
    <template v-else
      ><strong>{{ title(node.id) }}</strong>
      <p>审批职责 · {{ node.reviewer }}</p></template
    >
    <p v-if="!scene" class="bad">场景已不可用，请更换或重新发布。</p>
    <template v-else>
      <div class="tc-facts">
        <span>场景 v{{ scene.scenarioVersion }} · {{ scene.roleId }} @ {{ scene.roleVersion }}</span
        ><span>入口 · {{ scene.entrySkill }}</span>
        <span v-if="scene.practices.length">{{ scene.practices.join(' · ').toUpperCase() }}</span>
      </div>
      <div class="tc-hand">
        <b>场景实践</b>
        <p>规则和步骤由场景版本决定。调整后请重新发布场景，再升级团队版本。</p>
        <a
          :href="
            '/design?tab=scenario&id=' + encodeURIComponent(node.scenarioId) + '&panel=practice'
          "
          target="_blank"
          rel="noopener"
          >打开当前场景配置 ↗</a
        >
      </div>
      <div class="tc-hand">
        <b>交接内容</b>
        <p v-for="id in node.dependsOn" :key="id">
          <button type="button" @click="emit('select', id)">{{ title(id) }}</button> ·
          {{ plans.get(origin(id))?.nodes[0]?.deliverable || '上游待修复' }}
        </p>
        <p v-if="scene.inputs.length">所需输入 · {{ scene.inputs.join('、') }}</p>
        <p>本次交付 · {{ scene.deliverable }}</p>
        <div v-if="next.length">
          批准后交给
          <button
            v-for="item in next"
            :key="item.id"
            type="button"
            @click="emit('select', item.id)"
          >
            {{ title(item.id) }}
          </button>
        </div>
        <div v-else>验收后结束本分支</div>
      </div>
    </template>
  </aside>
</template>
