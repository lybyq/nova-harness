<script setup lang="ts">
import { computed, onBeforeUnmount, shallowRef, watch } from 'vue';
import { MagicStick, RefreshLeft, Check, Warning, Right } from '@element-plus/icons-vue';
import type { WorkDesign } from '@nova-cbb/harness-contracts';
import { useHubApi } from '../../composables/useHubApi';
import { copy, problems } from './model';
import {
  describeDiff,
  milestones,
  simulate,
  type PlanSuggestion,
  type SceneSummary,
} from './planning';
const props = defineProps<{
  document: WorkDesign;
  enabled: boolean;
  scenarios: SceneSummary[];
  releasedChecksum: string;
  locked: boolean;
  busy: boolean;
}>();
const emit = defineEmits<{ adopt: [value: WorkDesign] }>();
const visible = shallowRef(false),
  goal = shallowRef(''),
  feedback = shallowRef('');
const done = shallowRef<string[]>([]);
const suggestion = shallowRef<PlanSuggestion>();
const error = shallowRef('');
const processing = shallowRef(false);
const rows = computed(() => milestones(props.document, props.scenarios));
const pending = computed(() =>
  rows.value.filter(
    (r) => !done.value.includes(r.id) && r.parents.every((p) => done.value.includes(p)),
  ),
);
const issues = computed(() => problems(props.document));
const diff = computed(() =>
  suggestion.value ? describeDiff(props.document, suggestion.value.document, props.scenarios) : [],
);
const { request } = useHubApi();
let controller: AbortController | undefined;
const changed = computed(() => diff.value.filter((n) => n.changes.length).length);
function reset() {
  controller?.abort();
  processing.value = false;
  error.value = '';
  done.value = [];
  suggestion.value = undefined;
  goal.value = '';
  feedback.value = '';
}
function open() {
  reset();
  visible.value = true;
}
watch(
  () => [goal.value, feedback.value, done.value],
  () => {
    suggestion.value = undefined;
    error.value = '';
  },
  { flush: 'sync' },
);
watch(
  () => JSON.stringify(props.document),
  () => {
    if (visible.value) {
      reset();
      visible.value = false;
    }
  },
);
onBeforeUnmount(() => controller?.abort());
async function propose() {
  if (processing.value || !props.enabled) return;
  controller = new AbortController();
  const signal = controller.signal;
  processing.value = true;
  error.value = '';
  suggestion.value = undefined;
  try {
    const result = await request<PlanSuggestion>('/design-assistant/plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        document: props.document,
        goal: goal.value,
        feedback: feedback.value,
        completedIds: done.value,
      }),
    });
    if (signal.aborted) return;
    if (props.locked && (!props.releasedChecksum || props.releasedChecksum !== result.baseChecksum))
      throw new Error('引用版本发生变化，请刷新后转为新版本复核。');
    if (
      result.document.id !== props.document.id ||
      result.document.kind !== props.document.kind ||
      result.document.version !== props.document.version
    )
      throw new Error('返回的方案与当前设计不一致，请重新规划。');
    suggestion.value = result;
  } catch (e) {
    if (!signal.aborted) error.value = e instanceof Error ? e.message : '规划失败，请重试。';
  } finally {
    if (!signal.aborted) processing.value = false;
  }
}
function apply() {
  if (!suggestion.value || props.busy || !changed.value) return;
  const next = copy(suggestion.value.document);
  visible.value = false;
  emit('adopt', next);
}
</script>
<template>
  <el-button :icon="MagicStick" :disabled="busy" @click="open">演练与 AI 规划</el-button>
  <el-dialog
    v-model="visible"
    width="min(980px,95vw)"
    title="流程演练与 AI 规划"
    append-to-body
    class="ds-dialog"
    :close-on-click-modal="false"
    @close="reset"
  >
    <div class="playground">
      <div class="simulation">
        <div class="sim-head">
          <b>{{ document.name || '未命名设计' }}</b>
          <el-button
            :icon="RefreshLeft"
            :disabled="processing || !done.length"
            size="small"
            @click="done = []"
            >重置</el-button
          >
        </div>
        <p class="fine">
          点击可执行项模拟{{
            document.kind === 'team' ? '验收通过' : '完成'
          }}，查看后续步骤。撤回时同步撤销相关下游。此处不运行工具，也不写入真实工单。
        </p>
        <strong aria-live="polite"
          >{{ done.length }} / {{ rows.length }} 已完成 · {{ pending.length }} 项可继续</strong
        >
        <div class="sim-list">
          <button
            v-for="(r, i) in rows"
            :key="r.id"
            :disabled="processing || (!done.includes(r.id) && !pending.includes(r))"
            :aria-pressed="done.includes(r.id)"
            @click="done = simulate(rows, done, r.id)"
          >
            <i
              ><Check v-if="done.includes(r.id)" /><template v-else>{{ i + 1 }}</template></i
            >
            <span
              ><b>{{ r.name || '待命名' }}</b
              ><small>{{ r.evidence || '待补充交付物' }}</small
              ><small v-if="!done.includes(r.id) && !pending.includes(r)"
                >等待
                {{
                  r.parents
                    .filter((p) => !done.includes(p))
                    .map((p) => rows.find((x) => x.id === p)?.name ?? p)
                    .join('、')
                }}</small
              ></span
            >
          </button>
        </div>
        <p v-if="done.length && done.length === rows.length" class="fine">
          本轮演练已完成。重置或撤回某项后再规划。
        </p>
      </div>
      <div class="planning">
        <b>根据{{ done.length ? '反馈调整剩余工作' : '本次目标细化计划' }}</b>
        <p class="fine">
          {{
            document.kind === 'scenario'
              ? '保留原步骤、工具权限和核验顺序。AI 可补充分析步骤，调整未完成工作的安排。'
              : 'AI 可在已有场景间补充必要的前置依赖。已完成节点、必经审批和原有依赖保持不变。'
          }}
        </p>
        <label
          >工作目标<el-input
            v-model="goal"
            :disabled="processing"
            type="textarea"
            :rows="2"
            maxlength="2000"
            placeholder="例如，新增订单撤回，已发货的订单禁止撤回。"
        /></label>
        <label
          >新情况与阶段反馈（可选）<el-input
            v-model="feedback"
            :disabled="processing"
            type="textarea"
            :rows="2"
            maxlength="4000"
            placeholder="例如，库存服务暂时不可用，先核实哪些工作能继续。"
        /></label>
        <p class="fine">
          仅向已配置的模型提交规划所需的目标、反馈和设计信息。请勿填写凭据或未授权数据。
        </p>
        <div v-if="!enabled" class="model-off">
          <el-icon><Warning /></el-icon
          ><span
            >模型未连接，左侧仍可演练。请为 Hub 启用鉴权并配置设计模型。
            <details>
              <summary>查看接入项</summary>
              在 Hub API 服务端设置
              NOVA_HUB_AUTH_ENABLED=true、NOVA_HUB_DEV_TOKEN、NOVA_DESIGN_MODEL_URL、NOVA_DESIGN_MODEL，按需设置
              NOVA_DESIGN_MODEL_TOKEN。重启服务并刷新目录。
            </details></span
          >
        </div>
        <p v-if="issues.length" class="bad">{{ issues[0] }}</p>
        <p v-if="error" class="bad" role="alert">{{ error }}</p>
        <el-button
          type="primary"
          :loading="processing"
          :icon="MagicStick"
          :disabled="!enabled || goal.trim().length < 3 || !!issues.length || !pending.length"
          @click="propose"
          >{{ done.length ? '重新规划剩余工作' : '生成规划建议' }}</el-button
        >
        <div v-if="suggestion" class="proposal" aria-live="polite">
          <b>{{ changed ? '建议调整 ' + changed + ' 项' : '建议保持当前流程' }}</b>
          <p>{{ suggestion.summary }}</p>
          <p v-for="w in suggestion.warnings" :key="w" class="bad">{{ w }}</p>
          <details v-for="(r, i) in diff" :key="r.id" :open="!!r.changes.length">
            <summary>
              {{ i + 1 }}. {{ r.name }}　<em>{{ r.changes.join(' · ') || '保留' }}</em>
            </summary>
            <p v-if="document.kind === 'team' && r.old && r.changes.length">
              原前置　{{ r.previous?.join('、') || '无' }}
            </p>
            <p v-if="document.kind === 'team'">新前置　{{ r.upstream.join('、') || '无' }}</p>
            <p v-if="r.old && r.old.detail !== r.detail">原说明　{{ r.old.detail }}</p>
            <p>{{ r.detail }}</p>
            <p>交付　{{ r.evidence }}</p>
          </details>
        </div>
      </div>
    </div>
    <template #footer>
      <el-button @click="visible = false">{{ processing ? '取消规划' : '关闭' }}</el-button>
      <el-button
        v-if="suggestion"
        :disabled="!changed || busy"
        type="primary"
        :icon="Right"
        @click="apply"
        >{{ locked ? '采纳到新版本草稿' : '采纳到当前草稿' }}</el-button
      >
    </template>
  </el-dialog>
</template>
<style scoped lang="scss">
.playground {
  display: grid;
  grid-template-columns: minmax(0, 0.83fr) minmax(0, 1.17fr);
  gap: 24px;
  color: var(--ds-ink);
  max-height: 66vh;
  overflow: auto;
  line-height: 1.6;
  overflow-wrap: anywhere;
}
.sim-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.simulation,
.proposal {
  border-radius: 14px;
  background: var(--ds-soft);
  padding: 18px;
}
.simulation {
  align-self: start;
}
.simulation strong {
  font-size: 13px;
  color: var(--ds-good);
}
.sim-list {
  display: grid;
  gap: 9px;
  margin-top: 12px;
}
.sim-list button {
  padding: 12px;
  background: var(--ds-paper);
  border-radius: 10px;
  border: 1px solid var(--ds-edge);
  display: flex;
  gap: 12px;
  align-items: center;
  text-align: left;
  font-size: 13px;
  color: inherit;
  line-height: 1.65;
}
.sim-list i {
  font-style: normal;
  background: var(--ds-wash);
  border-radius: 50%;
  width: 24px;
  height: 24px;
  display: grid;
  place-items: center;
  flex: none;
}
.sim-list svg {
  width: 16px;
}
.sim-list button[aria-pressed='true'] {
  background: var(--ds-wash);
  color: var(--ds-forest);
}
.sim-list button[aria-pressed='true'] i {
  background: var(--ds-button);
  color: white;
}
.sim-list button:disabled {
  opacity: 0.67;
  border: 1px dashed var(--ds-edge);
}
.sim-list small {
  display: block;
  color: var(--ds-sub);
  font-size: 12px;
}
.planning {
  padding-right: 5px;
}
.planning label {
  margin-top: 12px;
}
.model-off {
  display: flex;
  gap: 8px;
  background: var(--ds-warning);
  color: var(--ds-amber);
  border-radius: 9px;
  font-size: 12px;
  padding: 12px;
  margin: 10px 0;
}
.model-off i {
  margin-top: 3px;
}
summary {
  cursor: pointer;
}
.proposal {
  margin-top: 15px;
  white-space: pre-line;
}
.proposal details {
  margin-top: 9px;
  padding: 10px;
  border-radius: 8px;
  background: var(--ds-paper);
  font-size: 13px;
}
.proposal em {
  font-style: normal;
  color: var(--ds-forest);
}
@media (max-width: 740px) {
  .playground {
    grid-template-columns: minmax(0, 1fr);
    gap: 15px;
  }
}
</style>
