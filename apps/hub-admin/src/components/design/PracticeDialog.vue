<script setup lang="ts">
import { computed, ref, shallowRef, useTemplateRef, nextTick } from 'vue';
import type { WorkDesignRole } from '@nova-cbb/harness-contracts';
import PracticeSkills from './PracticeSkills.vue';
import { bindSkills } from './practice-skills';
import { uid, type Scenario } from './model';
import {
  defaultAnchor,
  fragmentOf,
  fragments,
  fragmentLabel,
  policies,
  practiceKeys,
  practiceStatus,
  preferences,
  previewPractice,
  type Fragment,
  type Practice,
  type PracticeChange,
} from './practices';
import PracticeFlow from './PracticeFlow.vue';
import SceneContext from './SceneContext.vue';

const visible = defineModel<boolean>({ required: true });
const props = defineProps<{
  scene: Scenario;
  selected: string | undefined;
  skills: string[];
  role: WorkDesignRole | undefined;
  initial: 'practice' | 'context';
  initialPractice: Practice;
}>();
const emit = defineEmits<{ apply: [change: PracticeChange]; refresh: [] }>();
const tab = shallowRef(props.initial);
const key = shallowRef(props.initialPractice);
const config = ref(preferences(props.scene));
const panel = useTemplateRef('panel');
const form = useTemplateRef('form');
function selectPractice(k: Practice) {
  key.value = k;
  void nextTick(() => {
    if (panel.value) panel.value.scrollTop = 0;
    if (form.value) form.value.scrollTop = 0;
  });
}
const insert = ref<Practice[]>([]);
const remove = ref<Practice[]>([]);
const anchor = shallowRef(defaultAnchor(props.scene.steps, props.selected));
const anchors = computed(() => props.scene.steps.filter((s) => !fragmentOf(s)));
const fragmentKeys = Object.keys(fragments) as Fragment[];
const draftIds = new Map(fragmentKeys.map((k) => [k, uid(k)]));
const editedSkills = ref(new Map<string, string[]>());
const planned = computed(() =>
  previewPractice(props.scene, config.value, anchor.value, insert.value, remove.value, draftIds),
);
const preview = computed(() => {
  const plan = planned.value;
  const { steps, issues } = bindSkills(
    { roleId: props.scene.roleId, steps: plan.change.steps },
    editedSkills.value,
    props.role,
  );
  return { ...plan, issues: [...plan.issues, ...issues], change: { ...plan.change, steps } };
});
function changeSteps(list: Practice[], value: boolean | string | number) {
  const i = list.indexOf(key.value);
  if (value && i < 0) list.push(key.value);
  if (!value && i >= 0) list.splice(i, 1);
}
const prospective = computed(() => ({ ...props.scene, ...preview.value.change }));
const changed = computed(() => JSON.stringify(prospective.value) !== JSON.stringify(props.scene));
const current = computed(() => practiceStatus(props.scene, key.value));
const active = computed(() => config.value.enabled.includes(key.value));
const missing = computed(() =>
  config.value.enabled.filter(
    (k) =>
      practiceStatus(props.scene, k).missing.length &&
      !insert.value.includes(k) &&
      !remove.value.includes(k),
  ),
);
const addNames = computed(() => current.value.missing.map((k) => fragmentLabel[k]).join('、'));
const caption = computed(() => key.value.toUpperCase() + ' · ' + policies[key.value].title);
function toggle() {
  const k = key.value;
  if (active.value) {
    config.value.enabled = config.value.enabled.filter((item) => item !== k);
    insert.value = insert.value.filter((item) => item !== k);
  } else {
    config.value.enabled.push(k);
    if (!config.value.notes[k]) config.value.notes[k] = policies[k].rule;
  }
  remove.value = remove.value.filter((item) => item !== k);
}
function fill() {
  insert.value = [...insert.value, ...missing.value];
}
function apply() {
  if (!changed.value || preview.value.issues.length) return;
  emit('apply', preview.value.change);
  visible.value = false;
}
</script>
<template>
  <el-dialog
    v-model="visible"
    title="场景实践与上下文"
    class="ds-dialog practice-dialog"
    append-to-body
    align-center
    width="min(1030px,96vw)"
    :close-on-click-modal="false"
  >
    <div class="pr-tabs">
      <button type="button" :aria-pressed="tab === 'practice'" @click="tab = 'practice'">
        研发实践
      </button>
      <button type="button" :aria-pressed="tab === 'context'" @click="tab = 'context'">
        AI 上下文
      </button>
      <small :title="scene.name">{{ scene.name || '新场景' }} · v{{ scene.version }}</small>
    </div>
    <div class="pr-pane" ref="panel" :class="{ split: tab === 'practice' }">
      <SceneContext
        v-if="tab === 'context'"
        v-model="config.notes.context"
        :scene="prospective"
        :skills="skills"
      />
      <template v-else>
        <div class="pr-main" ref="form">
          <div class="pr-choices" aria-label="选择要配置的实践">
            <button
              v-for="k in practiceKeys"
              :key="k"
              type="button"
              :aria-pressed="key === k"
              @click="selectPractice(k)"
            >
              <strong>{{ k.toUpperCase() }}</strong> {{ policies[k].title }}
              <small :class="{ enabled: config.enabled.includes(k) }">{{
                config.enabled.includes(k) ? '已启用' : '未启用'
              }}</small>
            </button>
          </div>
          <div class="pr-detail" :key="key">
            <div class="pr-line">
              <strong>{{ caption }}</strong>
              <button
                class="pr-switch"
                type="button"
                role="switch"
                :aria-checked="active"
                :aria-label="'启用 ' + key.toUpperCase()"
                @click="toggle"
              >
                {{ active ? '已启用' : '启用实践' }}<i />
              </button>
            </div>
            <p>{{ policies[key].hint }}。{{ policies[key].evidence }}</p>
            <div class="pr-section">
              <div class="pr-line">
                <b>画布标准步骤</b>
                <small aria-live="polite">{{
                  remove.includes(key)
                    ? '待移除 ' + current.existing.length + ' 步'
                    : insert.includes(key)
                      ? '待插入 ' + current.missing.length + ' 步'
                      : current.status
                }}</small>
              </div>
              <el-checkbox
                v-if="current.missing.length"
                :model-value="insert.includes(key)"
                @change="changeSteps(insert, $event)"
                :disabled="!active || remove.includes(key)"
              >
                插入{{ addNames }}
              </el-checkbox>
              <el-checkbox
                v-if="current.existing.length"
                :model-value="remove.includes(key)"
                @change="changeSteps(remove, $event)"
                :disabled="insert.includes(key)"
              >
                移除 {{ current.existing.length }} 个 {{ key.toUpperCase() }} 标准步骤及其修改
              </el-checkbox>
              <small v-if="!active" class="warn"
                >关闭后移除专属规则，已有步骤默认保留。启用后可插入步骤或自行编排。</small
              >
              <small v-else
                >标准步骤按编号识别，手工编排请核对重复项。新增步骤默认无工具和写入权限。</small
              >
            </div>
            <PracticeSkills
              :practice="key"
              :scene="prospective"
              :edited="editedSkills"
              @reset="(id) => editedSkills.delete(id)"
              :role="role"
              @edit="(id, ids) => editedSkills.set(id, ids)"
              @refresh="emit('refresh')"
            />
            <div v-if="active" class="pr-section">
              <div class="pr-line">
                <b>交付规则</b>
                <el-button size="small" @click="config.notes[key] = policies[key].rule"
                  >填入参考规则</el-button
                >
              </div>
              <el-input
                v-model="config.notes[key]"
                type="textarea"
                :aria-label="key.toUpperCase() + ' 交付规则'"
                :autosize="{ minRows: 3, maxRows: 6 }"
                maxlength="1900"
                placeholder="填写内网规范和证据要求，也可以直接采用参考规则。"
              />
              <small
                >写入「交付与验收 → 输入与规则」。留空仅取消补充文字，保留项目中心证据要求。</small
              >
            </div>
          </div>
          <div class="pr-section">
            <b>场景环境</b>
            <el-checkbox v-model="config.environment"
              >派单前由调度员明确选择 dev 或 test</el-checkbox
            >
            <small>写入场景输入项，需 SuperAgent 支持。环境选择不授予基础设施权限。</small>
          </div>
        </div>
        <PracticeFlow
          v-model="anchor"
          :anchors="anchors"
          :scene="scene"
          :preview="preview"
          :can-fill="!!missing.length"
          :role="role"
          @fill="fill"
        />
      </template>
    </div>
    <template #footer>
      <div class="pr-actions">
        <small role="status" :class="{ warn: preview.issues.length }">{{
          preview.issues[0] || '仅更新本地草稿。保存并预检 → 确认发布 → Nova 同步后可选。'
        }}</small>
        <el-button @click="visible = false">取消</el-button>
        <el-button type="primary" :disabled="!changed || !!preview.issues.length" @click="apply">
          应用到画布{{
            preview.extra.length || preview.removed.length
              ? '　+' + preview.extra.length + ' / −' + preview.removed.length
              : ''
          }}
        </el-button>
      </div>
    </template>
  </el-dialog>
</template>
<style lang="scss" scoped>
.pr-tabs,
.pr-line,
.pr-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  justify-content: space-between;
  flex-wrap: wrap;
}
.pr-tabs {
  justify-content: flex-start;
  border-bottom: 1px solid var(--ds-border);
  margin-bottom: 14px;
}
.pr-tabs small {
  margin-left: auto;
  max-width: 56%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.pr-tabs button {
  font-weight: 600;
  font-size: 14px;
  line-height: 1.5;
  padding: 5px 10px 10px;
  border: 0;
  background: transparent;
  color: var(--ds-sub);
  border-bottom: 2px solid transparent;
}
.pr-tabs button[aria-pressed='true'] {
  color: var(--ds-forest);
  border-color: currentColor;
}
.pr-pane,
.pr-main,
.pr-detail,
.pr-section {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
  min-width: 0;
  align-content: start;
}
.pr-pane {
  max-height: min(67dvh, 710px);
  overflow: auto;
  scrollbar-width: thin;
  padding: 2px 5px 4px 2px;
  line-height: 1.65;
  color: var(--ds-ink);
  font-size: 13px;
  overflow-wrap: anywhere;
}
.pr-pane.split {
  grid-template-columns: minmax(0, 1.45fr) minmax(300px, 1fr);
  grid-template-rows: minmax(0, 1fr);
  gap: 20px;
}
.pr-main {
  overflow: auto;
  scroll-padding-top: 90px;
  scrollbar-width: thin;
  padding: 3px 10px 2px 3px;
}
.pr-choices {
  position: sticky;
  top: -3px;
  z-index: 5;
  background: var(--ds-paper);
  padding-bottom: 5px;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}
.pr-choices button {
  line-height: 1.6;
  text-align: left;
  color: var(--ds-ink);
  border: 1px solid var(--ds-border);
  background: var(--ds-paper);
  border-radius: 8px;
  padding: 9px 12px;
  font-size: 12px;
}
.pr-choices button[aria-pressed='true'],
.pr-choices button:hover {
  color: var(--ds-forest);
  background: var(--ds-wash);
  border-color: var(--ds-forest);
}
.pr-choices strong {
  font-size: 15px;
  display: inline-block;
  margin-right: 4px;
}
.pr-choices small {
  display: block;
}
.pr-choices small::before {
  display: inline-block;
  content: '';
  width: 6px;
  height: 6px;
  margin: 0 5px 1px 0;
  border-radius: 50%;
  background: currentColor;
}
.pr-choices small.enabled,
.pr-switch[aria-checked='true'] {
  color: var(--ds-good);
}
.pr-line strong {
  font-size: 16px;
}
.pr-switch {
  display: flex;
  align-items: center;
  gap: 8px;
  border: 0;
  background: transparent;
  font-size: 13px;
  color: var(--ds-sub);
  padding: 3px;
}
.pr-switch i {
  display: block;
  background: var(--ds-edge);
  width: 35px;
  padding: 3px;
  border-radius: 20px;
  transition: background-color 0.18s ease;
}
.pr-switch i::after {
  content: '';
  display: block;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: white;
  transition: transform 0.18s ease;
}
.pr-switch[aria-checked='true'] i {
  background: var(--ds-good);
}
.pr-switch[aria-checked='true'] i::after {
  transform: translateX(15px);
}
.pr-detail,
.pr-section {
  gap: 7px;
}
.pr-section {
  padding-top: 12px;
  border-top: 1px solid var(--ds-border);
}
.pr-detail p {
  margin: 0 0 6px;
}
.pr-pane :deep(.el-checkbox),
.pr-pane :deep(.el-checkbox__label) {
  white-space: normal;
  height: auto;
  line-height: 1.65;
  font-size: 13px;
}
small {
  font-weight: 400;
  color: var(--ds-sub);
  line-height: 1.65;
  font-size: 12px;
}
.warn {
  color: var(--ds-amber);
}
.pr-actions {
  width: 100%;
  justify-content: flex-end;
}
.pr-actions small {
  margin-right: auto;
  text-align: left;
}
@media (prefers-reduced-motion: no-preference) {
  .pr-detail {
    animation: ds-pop 0.18s ease-out;
  }
}
@media (max-width: 800px) {
  .pr-pane.split {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto auto;
    gap: 12px;
  }
  .pr-pane {
    max-height: max(150px, calc(100dvh - 280px));
    scroll-padding-top: 100px;
  }
  .pr-main {
    overflow: visible;
    padding: 0;
  }
  .pr-choices {
    top: -2px;
  }
  .pr-choices button {
    padding: 6px;
  }
  .pr-choices strong {
    display: block;
  }
  .pr-tabs small {
    display: none;
  }
  .pr-actions {
    gap: 6px;
  }
  .pr-actions small {
    width: 100%;
  }
}
</style>
