<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { Guide } from '@element-plus/icons-vue';
import { trialRoutes, type Catalog } from './model';
const props = defineProps<{ catalog: Catalog }>();
const open = shallowRef(false);
const goal = shallowRef('');
const result = computed(() => trialRoutes(props.catalog.plans, goal.value));
</script>
<template>
  <el-button :icon="Guide" @click="open = true">试匹配</el-button>
  <el-drawer v-model="open" title="试匹配一条业务需求" size="min(560px,96vw)" class="ds-dialog">
    <p class="fine">
      按当前已加载的发布目录与 SuperAgent 触发词规则试算。仅演示选路，不调用模型、不派单。
    </p>
    <el-input
      v-model="goal"
      type="textarea"
      :rows="3"
      maxlength="2000"
      placeholder="输入一条真实任务，看看会走哪个场景或团队。"
    />
    <template v-if="goal.trim()">
      <el-alert
        :type="result.winner ? 'success' : 'warning'"
        :closable="false"
        :title="
          result.winner
            ? '建议选择「' + result.winner.name + '」'
            : result.hits
              ? '有多个同等匹配的方案，请明确目标或补充排除词。'
              : '没有合适的方案，请补充描述或人工选择。'
        "
        show-icon
        style="margin-top: 16px"
      />
      <div v-for="{ plan, excluded, reasons } in result.choices" :key="plan.id" class="proof">
        <b>{{ plan.name }} · v{{ plan.version }}</b>
        <p v-if="excluded.length" class="bad">排除 · {{ excluded.join('、') }}</p>
        <template v-else
          ><p>命中 · {{ reasons.join('、') }}</p>
          <p v-for="node in plan.nodes" :key="node.id">
            {{ node.name }}　{{ node.steps.length }} 步 · {{ node.reviewer }} 审批
          </p>
          <p v-if="plan.nodes.some((n) => n.steps.some((s) => s.workspaceWrite))" class="bad">
            包含文件编辑申请，派单仍需项目和设备授权。
          </p></template
        >
      </div>
      <p v-if="result.unmatched" class="fine">{{ result.unmatched }} 个方案未命中名称或触发词。</p>
    </template>
    <div v-for="item in catalog.blocked" :key="item.id" class="notes">
      已暂停 {{ item.id }} · {{ item.reason }}
    </div>
  </el-drawer>
</template>
