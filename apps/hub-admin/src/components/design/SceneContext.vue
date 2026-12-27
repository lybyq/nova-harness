<script setup lang="ts">
import { computed } from 'vue';
import type { Scenario } from './model';
import { contextInfo, handoff } from './practices';
const note = defineModel<string>({ required: true });
const props = defineProps<{ scene: Scenario; skills: string[] }>();
const info = computed(() => contextInfo(props.scene, props.skills));
const metrics = computed(() => [
  {
    name: '派单正文 · 固定部分',
    count: info.value.base,
    max: 8000,
    help: '还需留出工单、编号、上游摘要和反馈的空间。',
  },
  {
    name: 'AI 重新规划 · 配置估算',
    count: info.value.planning,
    max: 32000,
    help: '另计目标和反馈。已完成步骤只保留编号与输出。',
  },
]);
</script>
<template>
  <section class="ctx-list">
    <div class="metrics">
      <article v-for="m in metrics" :key="m.name" :class="{ risk: m.count >= m.max * 0.75 }">
        <b>{{ m.name }}</b>
        <div>
          <strong>{{ m.count }}</strong> / {{ m.max }} 字符
        </div>
        <div class="meter">
          <i :style="{ width: Math.min(100, (m.count / m.max) * 100) + '%' }"></i>
        </div>
        <small>{{ m.count >= m.max ? '配置已超限，请精简。' : m.help }}</small>
      </article>
    </div>
    <p>
      估算只统计文本字符，不等于模型 token
      数。派单正文和规划请求分别计算。工具响应、历史会话和技能正文也会占用模型窗口。
    </p>
    <section class="layer">
      <b>启动时</b
      ><span>载入入口技能、工单、全局规则及上游审批摘要。入口只写职责、限制与交接方式。</span>
      <b>每一步</b
      ><span
        >当前最长步骤指令约 {{ info.largest }} 字符。Wiki、画像、YApi
        分步查询。技能按绑定的步骤注入，MCP 只开放当前获准动作。</span
      >
      <b>跨场景</b
      ><span
        >上游交付用提交号和审批摘要引用。保留可回查的路径、版本与未决项，避免整份文档反复传递。</span
      >
    </section>
    <p class="alert" v-if="info.repeats.length">
      以下技能在多个步骤重复加载正文，请确认需要重复绑定。{{ info.repeats.join('、') }}
    </p>
    <div class="line">
      <b>上下文交接规则</b><el-button size="small" @click="note = handoff">套用精简交接</el-button>
    </div>
    <el-input
      v-model="note"
      type="textarea"
      aria-label="上下文交接规则"
      :autosize="{ minRows: 3, maxRows: 7 }"
      maxlength="1900"
      placeholder="例如，每步只输出摘要、引用、未解决项。留空则不追加。"
    />
    <small>保存到场景规则并随任务下发，约束模型输出。实际裁剪和上下文压缩由桌面运行时处理。</small>
  </section>
</template>
<style scoped>
.ctx-list {
  display: grid;
  gap: 13px;
  color: var(--ds-ink);
  font-size: 13px;
  line-height: 1.75;
  overflow-wrap: anywhere;
  grid-template-columns: minmax(0, 1fr);
}
.metrics {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
article {
  background: var(--ds-soft);
  padding: 14px 17px;
  border-radius: 10px;
}
article strong {
  font-size: 24px;
  color: var(--ds-forest);
  font-variant-numeric: tabular-nums;
}
.meter {
  height: 5px;
  margin: 5px 0 9px;
  border-radius: 8px;
  background: var(--ds-border);
  overflow: hidden;
}
.meter i {
  display: block;
  background: var(--ds-forest);
  height: 100%;
}
.risk strong,
.alert {
  color: var(--ds-amber);
}
.risk i {
  background: #d7953e;
}
.layer {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 10px 16px;
  padding: 15px;
  border: 1px solid var(--ds-border);
  border-radius: 10px;
}
p {
  margin: 0;
}
small {
  font-size: 12px;
  color: var(--ds-sub);
}
.line {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
@media (max-width: 550px) {
  .metrics {
    grid-template-columns: 1fr;
  }
}
</style>
