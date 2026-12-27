<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue';
import { CircleCheck, Lock, Right, Warning } from '@element-plus/icons-vue';
import type { WorkDesignRole, WorkPlan } from '@nova-cbb/harness-contracts';
import type { Scenario } from './model';
import { kinds, type Step } from './scene-flow';
import { copySelectedSteps, reuseCapacity, reuseOptions, reuseSources } from './scene-reuse';

const visible = defineModel<boolean>({ required: true });
const props = defineProps<{
  position: string;
  scene: Scenario;
  scenarios: WorkPlan[];
  allowed: WorkDesignRole | undefined;
}>();
const emit = defineEmits<{ insert: [steps: Step[]] }>();
const sourceKey = shallowRef('');
const selected = shallowRef<string[]>([]);
const error = shallowRef('');
const sources = computed(() => reuseSources(props.scene, props.scenarios));
const source = computed(() => sources.value.find((item) => item.checksum === sourceKey.value));
const capacity = computed(() => reuseCapacity(props.scene));
const options = computed(() =>
  source.value ? reuseOptions(props.scene, source.value, props.allowed) : [],
);
const available = computed(() =>
  options.value.filter((item) => !item.reason).map((item) => item.step.id),
);
const excluded = computed(() => options.value.length - available.value.length);
const ready = computed(
  () =>
    Boolean(source.value) &&
    selected.value.length > 0 &&
    selected.value.length <= capacity.value &&
    selected.value.every((key) => available.value.includes(key)),
);
const all = computed(
  () => selected.value.length > 0 && selected.value.length === available.value.length,
);
const countAfter = computed(() => props.scene.steps.length + selected.value.length);

watch(
  visible,
  (open) => {
    if (open) sourceKey.value = sources.value[0]?.checksum ?? '';
    clear();
  },
  { immediate: true },
);
watch([sourceKey, () => props.scene.id, () => props.scene.roleId], clear);
watch(available, (ids) => {
  if (selected.value.some((id) => !ids.includes(id))) {
    clear();
    error.value = '角色授权或场景版本已变动，请重新确认步骤。';
  }
});
function clear() {
  selected.value = [];
  error.value = '';
}
function toggleAll() {
  if (all.value) clear();
  else if (available.value.length <= capacity.value) selected.value = [...available.value];
}
function submit() {
  if (!visible.value || !source.value || !ready.value) return;
  let steps: Step[];
  try {
    steps = copySelectedSteps(props.scene, source.value, props.allowed, selected.value);
  } catch (e) {
    error.value = e instanceof Error ? e.message : '无法复制，请重新选择。';
    return;
  }
  emit('insert', steps);
  visible.value = false;
}
</script>
<template>
  <el-dialog
    v-model="visible"
    title="复用步骤"
    width="min(720px, 94vw)"
    top="5vh"
    class="ds-dialog reuse-dialog"
    append-to-body
    :close-on-click-modal="false"
  >
    <div class="reuse-body">
      <p class="reuse-help">
        <strong>{{ position }}。</strong
        >按原顺序复制所选步骤，沿用当前角色、入口技能、审批和规则。两个场景可独立编辑。
      </p>
      <template v-if="sources.length">
        <label class="reuse-source">
          从已发布场景选择
          <el-select
            v-model="sourceKey"
            filterable
            placeholder="搜索场景名称或编号"
            aria-label="来源场景"
          >
            <el-option
              v-for="item in sources"
              :key="item.checksum"
              :label="item.name + ' · ' + item.version + ' · ' + item.id"
              :value="item.checksum"
            />
          </el-select>
        </label>
        <p v-if="!source" class="reuse-warning" role="status">来源已发生变化，请重新选择。</p>
        <template v-else>
          <div class="reuse-top">
            <span
              >可用 <strong>{{ available.length }}</strong> / {{ options.length }} 步
              <span v-if="excluded" class="reuse-muted"> · {{ excluded }} 步受限</span></span
            >
            <div class="reuse-actions">
              <el-button link :disabled="!selected.length" @click="clear">清空</el-button>
              <el-button
                link
                :disabled="!available.length || all || available.length > capacity"
                @click="toggleAll"
                >全选可用步骤</el-button
              >
            </div>
          </div>
          <div class="reuse-list" role="group" aria-label="选择需要复制的步骤">
            <div
              v-for="({ step, reason, names }, index) in options"
              :key="step.id"
              class="reuse-row"
              :class="{ unavailable: reason, picked: selected.includes(step.id) }"
            >
              <label class="reuse-choice">
                <input
                  v-model="selected"
                  :value="step.id"
                  type="checkbox"
                  :disabled="
                    Boolean(reason) || (!selected.includes(step.id) && selected.length >= capacity)
                  "
                />
                <span class="reuse-copy">
                  <span class="reuse-name"
                    ><small>{{ index + 1 }}</small
                    ><strong>{{ step.name }}</strong
                    ><span class="reuse-kind">{{ kinds[step.kind] }}</span></span
                  >
                  <span class="reuse-muted">产出 · {{ step.output }}</span>
                  <span v-if="names.length" class="reuse-muted">使用 · {{ names.join('、') }}</span>
                  <span v-if="reason" class="reuse-warning"
                    ><el-icon><Lock /></el-icon> {{ reason }}</span
                  >
                  <span v-else-if="step.workspaceWrite" class="reuse-warning"
                    ><el-icon><Warning /></el-icon>
                    复制时关闭工作区编辑权限，如需写入请重新确认。</span
                  >
                </span>
              </label>
              <details v-if="step.instructions" class="reuse-more">
                <summary>查看执行说明</summary>
                <p>{{ step.instructions }}</p>
              </details>
            </div>
          </div>
          <p v-if="capacity === 0" class="reuse-warning" role="status">
            {{
              scene.steps.length >= 64
                ? '已达 64 步上限，请先移除不需要的步骤。'
                : '当前轮次预算不足，请先在「验收与限制」中调整最大轮次。'
            }}
          </p>
          <p v-else-if="available.length > capacity" class="reuse-warning" role="status">
            本次最多可选 {{ capacity }} 步。每步至少占用一轮，单个场景最多 64 步。
          </p>
        </template>
      </template>
      <div v-else class="reuse-empty">
        暂无其他已发布的场景。先发布可复用的场景，再回到这里选择步骤。
      </div>
      <p v-if="error" class="reuse-warning" role="alert">{{ error }}</p>
    </div>
    <template #footer>
      <div class="reuse-footer">
        <span class="reuse-count" aria-live="polite">
          <el-icon><CircleCheck /></el-icon>
          已选 {{ selected.length }} 步
          <span v-if="selected.length" class="reuse-muted"> · 插入后共 {{ countAfter }} 步</span>
        </span>
        <div class="reuse-actions">
          <el-button @click="visible = false">取消</el-button>
          <el-button type="primary" :disabled="!ready" @click="submit"
            >插入画布<el-icon class="reuse-arrow"><Right /></el-icon
          ></el-button>
        </div>
      </div>
    </template>
  </el-dialog>
</template>
<style scoped lang="scss">
.reuse-body {
  color: var(--ds-ink);
  line-height: 1.65;
  font-size: 13px;
  max-height: calc(90dvh - 185px);
  min-height: 84px;
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  overflow-wrap: anywhere;
  padding-right: 4px;
}
.reuse-help,
.reuse-empty {
  margin: 0 0 16px;
  padding: 12px 15px;
  border-radius: 10px;
  background: var(--ds-wash);
  color: var(--ds-forest);
}
.reuse-empty {
  margin-bottom: 0;
  background: var(--ds-soft);
  color: var(--ds-sub);
}
.reuse-source :deep(.el-select) {
  width: 100%;
}
.reuse-top,
.reuse-footer,
.reuse-name,
.reuse-actions,
.reuse-count {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.reuse-top,
.reuse-footer {
  justify-content: space-between;
}
.reuse-top {
  margin: 16px 0 8px;
}
.reuse-top strong,
.reuse-count,
.reuse-actions :deep(.el-button.is-link:not(.is-disabled)) {
  color: var(--ds-forest);
}
.reuse-list {
  display: grid;
  gap: 9px;
}
.reuse-row {
  min-width: 0;
  border: 1px solid var(--ds-border, var(--ds-border));
  border-radius: 12px;
  background: var(--ds-paper);
  transition:
    border-color 0.16s,
    background-color 0.16s;
  &:focus-within {
    outline: 2px solid var(--ds-forest);
    outline-offset: -1px;
  }
  &.picked {
    border-color: var(--ds-edge);
    background: var(--ds-wash);
  }
  &.unavailable {
    background: var(--ds-soft);
  }
}
.reuse-row .reuse-choice {
  cursor: pointer;
  display: grid;
  grid-template-columns: 18px minmax(0, 1fr);
  align-items: start;
  gap: 11px;
  padding: 13px 14px;
  font-weight: 400;
  &:has(input:disabled) {
    cursor: not-allowed;
  }
  input {
    width: 17px;
    height: 17px;
    margin: 3px 0 0;
    accent-color: var(--ds-forest);
    cursor: inherit;
  }
}
.reuse-copy {
  display: grid;
  gap: 4px;
  min-width: 0;
}
.reuse-name {
  font-size: 14px;
  small {
    font-size: 12px;
    color: var(--ds-sub);
    font-variant-numeric: tabular-nums;
  }
  strong {
    min-width: 0;
  }
}
.reuse-kind {
  background: var(--ds-wash);
  color: var(--ds-forest);
  padding: 1px 7px;
  border-radius: 5px;
  font-size: 12px;
  font-weight: 500;
}
.reuse-muted,
.reuse-more {
  color: var(--ds-sub);
  font-size: 12px;
}
.reuse-warning {
  color: var(--ds-amber);
  font-size: 13px;
  line-height: 1.6;
  margin: 4px 0 0;
  .el-icon {
    vertical-align: -2px;
  }
}
p.reuse-warning {
  margin-top: 10px;
}
.reuse-more {
  margin: -4px 16px 12px 43px;
  summary {
    cursor: pointer;
    color: var(--ds-forest);
    width: fit-content;
  }
  p {
    white-space: pre-wrap;
    margin: 6px 0 0;
  }
}
.reuse-footer {
  width: 100%;
  text-align: left;
  gap: 12px;
}
.reuse-count {
  font-weight: 600;
  font-size: 13px;
  gap: 5px;
}
.reuse-arrow {
  margin-left: 6px;
}
@media (max-width: 520px) {
  .reuse-footer {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
  }
  .reuse-footer .reuse-actions {
    justify-content: flex-end;
  }
  .reuse-top {
    align-items: flex-start;
  }
  .reuse-body {
    max-height: calc(90dvh - 211px);
  }
  .reuse-row .reuse-choice {
    padding: 12px 10px;
  }
  .reuse-more {
    margin-left: 39px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .reuse-row {
    transition: none;
  }
}
</style>
