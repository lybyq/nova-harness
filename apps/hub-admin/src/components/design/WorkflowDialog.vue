<script setup lang="ts">
import { computed, ref, shallowRef, watch, useTemplateRef } from 'vue';
import type { WorkDesignRole } from '@nova-cbb/harness-contracts';
import { Refresh } from '@element-plus/icons-vue';
import type { Scenario } from './model';
import type { PracticeChange } from './practices';
import {
  approaches,
  intents,
  intentLabels,
  prepareRecipe,
  recipePreview,
  templateSkills,
  type Intent,
  type CatalogEntry,
  type RecipeLine,
} from './workflow-presets';

const visible = defineModel<boolean>({ required: true });
const props = defineProps<{
  scene: Scenario;
  initial: Intent;
  role: WorkDesignRole | undefined;
  catalog: CatalogEntry[];
  roleError: string;
}>();
const emit = defineEmits<{ apply: [value: PracticeChange]; refresh: [] }>();
const intent = shallowRef(props.initial);
const drafts = ref(
  new Map<Intent, RecipeLine[]>([[intent.value, prepareRecipe(props.scene, intent.value)]]),
);
const rows = computed(() => drafts.value.get(intent.value)!);
const skills = computed(() => templateSkills(props.scene, props.role, props.catalog));
const preview = computed(() => recipePreview(props.scene, rows.value, props.role, props.catalog));
const change = computed(() => preview.value.change);
const details = computed(() => new Map(preview.value.detail.map((item) => [item.slot, item])));
const changed = computed(
  () => JSON.stringify({ ...props.scene, ...change.value }) !== JSON.stringify(props.scene),
);
const acknowledged = shallowRef(false);
const roleUrl = computed(
  () =>
    '/design?tab=role' +
    (props.scene.roleId ? '&id=' + encodeURIComponent(props.scene.roleId) : ''),
);
const skillNames = computed(() => new Map(skills.value.map((s) => [s.id, s.displayName])));
const blocking = computed(
  () =>
    props.roleError ||
    (!props.scene.roleId
      ? '请先在画布起点选定已发布角色。'
      : !props.role || props.role.roleId !== props.scene.roleId
        ? '正在核对角色授权…'
        : preview.value.issues[0]),
);
const disabled = computed(
  () => !!blocking.value || (preview.value.missing > 0 && !acknowledged.value) || !changed.value,
);
const form = useTemplateRef('form');
const flow = useTemplateRef('flow');
watch(
  () =>
    JSON.stringify(
      preview.value.detail.map((item) => [item.slot, item.missing, item.skill?.id, item.stepId]),
    ),
  () => (acknowledged.value = false),
);
function choose(id: Intent, reset = false) {
  if (reset || !drafts.value.has(id)) drafts.value.set(id, prepareRecipe(props.scene, id));
  intent.value = id;
  if (form.value) form.value.scrollTop = 0;
  if (flow.value) flow.value.scrollTop = 0;
}
function toggle(row: RecipeLine) {
  const state = !row.enabled;
  row.enabled = state;
  if (row.slot === 'nova-tdd' || row.slot === 'green' || (row.slot === 'implement' && !state))
    for (const item of rows.value) {
      if (item.slot === 'nova-tdd' || item.slot === 'green') item.enabled = state;
      if (state && item.slot === 'implement') item.enabled = true;
    }
}
function apply() {
  if (disabled.value) return;
  emit('apply', change.value);
  visible.value = false;
}
</script>
<template>
  <el-dialog
    v-model="visible"
    title="按业务装配实践"
    class="ds-dialog workflow-dialog"
    append-to-body
    align-center
    width="min(1180px,96vw)"
    :close-on-click-modal="false"
  >
    <div class="wf-tabs" aria-label="业务方向">
      <button
        v-for="id of intents"
        :key="id"
        type="button"
        :aria-pressed="id === intent"
        @click="choose(id)"
      >
        {{ intentLabels[id] }}
      </button>
    </div>
    <div class="wf-intro">
      <span>方法名只作参考。按完整 ID 绑定角色已授权的技能，可改选自有技能。</span>
      <el-button link type="primary" :icon="Refresh" @click="choose(intent, true)"
        >重置本模板</el-button
      >
    </div>
    <div class="wf-body">
      <div ref="form" class="wf-table">
        <div class="wf-row wf-heading">
          <b>执行环节</b><b>放到哪一步</b><b>绑定角色技能 · {{ skills.length }} 项可选</b>
        </div>
        <div v-for="row in rows" :key="row.slot" class="wf-row" :class="{ off: !row.enabled }">
          <label class="wf-title"
            ><input type="checkbox" :checked="row.enabled" @change="toggle(row)" />
            <div>
              <b>{{ row.name }}</b
              ><small
                v-if="row.standard && approaches[row.standard] && row.standard !== 'nova-sdd'"
                >{{ approaches[row.standard] }}</small
              >
            </div></label
          >
          <el-select
            v-model="row.target"
            :aria-label="row.name + '执行步骤'"
            :disabled="!row.enabled"
            filterable
            placeholder="新增步骤"
            :empty-values="[null, undefined]"
          >
            <el-option value="" :label="'＋ 新增 · ' + row.name" />
            <el-option
              v-for="(s, i) in scene.steps"
              :key="s.id"
              :value="s.id"
              :label="i + 1 + ' · ' + (s.name || '未命名步骤')"
            />
          </el-select>
          <div class="wf-ability">
            <el-select
              v-model="row.skill"
              :aria-label="row.name + '绑定技能'"
              :disabled="!row.enabled"
              filterable
              placeholder="仅步骤"
              :empty-values="[null, undefined]"
            >
              <el-option value="" label="仅步骤，不增加技能" />
              <el-option
                v-if="row.skill && !skillNames.has(row.skill)"
                disabled
                :value="row.skill"
                :label="row.skill"
              />
              <el-option
                v-for="skill in skills"
                :key="skill.id"
                :value="skill.id"
                :label="skill.displayName + ' · ' + skill.id + ' @ ' + skill.version"
              />
            </el-select>
            <small v-if="details.get(row.slot)?.missing" class="warn"
              >{{ details.get(row.slot)?.missing }} · {{ row.skill }}</small
            >
            <small v-else-if="row.enabled && row.skill" class="ok">已授权 · {{ row.skill }}</small>
          </div>
        </div>
      </div>
      <aside ref="flow" class="wf-flow" aria-label="装配预览">
        <div class="wf-cap">
          <b>画布预览</b><small>{{ scene.steps.length }} → {{ change.steps.length }} 步</small>
        </div>
        <p>
          {{ change.practices.join(' · ').toUpperCase() || '未启用实践' }}　·　{{
            change.rules.length
          }}
          条规则
        </p>
        <strong>入口 · {{ scene.entrySkill || '待指定' }}</strong>
        <ol>
          <li
            v-for="(s, i) in change.steps"
            :key="s.id"
            :class="{ insert: preview.inserted.has(s.id) }"
          >
            <span>{{ String(i + 1).padStart(2, '0') }}</span>
            <div>
              <b>{{ s.name || '未命名步骤' }}</b>
              <small v-if="s.capabilityIds.length">{{
                s.capabilityIds.map((id) => skillNames.get(id) || id).join(' · ')
              }}</small>
            </div>
            <em v-if="preview.inserted.has(s.id)">新增</em
            ><em v-else-if="preview.selected.has(s.id)">补技能</em>
          </li>
        </ol>
        <strong>人工验收 · {{ scene.reviewer || '待指定' }}</strong>
        <p>已有步骤保留原指令和权限。新增步骤不申请写入。套用后可在画布定制指令、顺序与规则。</p>
      </aside>
    </div>
    <div class="wf-meta">
      <b>技能来源</b>
      <span
        >查不到技能时，在<a :href="roleUrl" target="_blank" rel="noopener">角色配置 ↗</a
        >添加实践技能包并发布，再<el-button link type="primary" @click="emit('refresh')"
          >刷新技能</el-button
        >。</span
      >
      <span>模板不安装 CLI，不代替 GitLab 证据或人工验收。</span>
    </div>
    <template #footer>
      <div class="wf-foot">
        <span v-if="blocking" class="warn" role="alert">{{ blocking }}</span>
        <label v-else-if="preview.missing" class="wf-accept warn"
          ><input v-model="acknowledged" type="checkbox" />{{
            preview.missing
          }}
          个环节缺少技能，同意仅保留这些环节的步骤</label
        >
        <span v-else>{{
          changed
            ? '仅更新本地草稿，可撤销。预检并发布后生效。'
            : '没有新增内容，可调整选择或返回画布。'
        }}</span>
        <div>
          <el-button @click="visible = false">取消</el-button
          ><el-button type="primary" :disabled="disabled" @click="apply">应用到画布</el-button>
        </div>
      </div>
    </template>
  </el-dialog>
</template>
<style scoped lang="scss">
.wf-tabs,
.wf-intro,
.wf-meta,
.wf-cap,
.wf-foot,
.wf-foot > div {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.wf-tabs {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  background: var(--ds-soft);
  border-radius: 10px;
  padding: 4px;
  gap: 4px;
}
.wf-tabs button {
  border: 1px solid transparent;
  background: none;
  font-size: 14px;
  line-height: 1.5;
  padding: 8px;
  border-radius: 7px;
  color: var(--ds-sub);
}
.wf-tabs button:hover,
.wf-tabs button[aria-pressed='true'] {
  background: var(--ds-paper);
  color: var(--ds-forest);
  border-color: var(--ds-border);
  font-weight: 600;
}
.wf-intro,
.wf-meta,
.wf-foot {
  color: var(--ds-sub);
  font-size: 13px;
  line-height: 1.65;
}
.wf-intro,
.wf-cap,
.wf-foot {
  justify-content: space-between;
}
.wf-meta {
  margin-top: 10px;
  font-size: 12px;
}
.wf-meta a {
  margin-inline: 4px;
}
.wf-intro {
  margin-block: 12px;
}
.wf-body {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(270px, 29%);
  gap: 18px;
  grid-template-rows: minmax(0, 1fr);
  max-height: min(59dvh, 660px);
  font-size: 13px;
  color: var(--ds-ink);
  overflow-wrap: anywhere;
}
.wf-table,
.wf-flow {
  overflow: auto;
  scrollbar-width: thin;
  min-width: 0;
  min-height: 0;
}
.wf-row {
  display: grid;
  grid-template-columns: minmax(120px, 0.7fr) minmax(0, 1fr) minmax(0, 1.12fr);
  align-items: center;
  padding: 8px 5px;
  gap: 12px;
  border-bottom: 1px solid var(--ds-border);
}
.wf-heading {
  position: sticky;
  top: 0;
  z-index: 2;
  background: var(--ds-soft);
  padding: 10px 7px;
  color: var(--ds-sub);
  font-size: 12px;
}
.wf-ability,
.wf-flow li div {
  display: grid;
  gap: 3px;
  grid-template-columns: minmax(0, 1fr);
}
.wf-row .wf-title,
.wf-foot .wf-accept {
  display: flex;
  flex-direction: row;
  align-items: center;
  cursor: pointer;
  gap: 7px;
}
.wf-foot {
  text-align: left;
  width: 100%;
}
.wf-title small {
  display: block;
  color: var(--ds-sub);
  font-weight: 400;
  line-height: 1.5;
  margin-top: 3px;
}
.wf-title input,
.wf-accept input {
  width: 15px;
  height: 15px;
  margin: 0;
  accent-color: var(--ds-forest);
  flex-shrink: 0;
}
.wf-flow {
  background: var(--ds-soft);
  border-radius: 10px;
  padding: 15px;
  line-height: 1.6;
}
.wf-cap b {
  font-size: 15px;
}
.wf-flow p,
.wf-flow small {
  font-size: 12px;
  color: var(--ds-sub);
}
.wf-flow strong {
  color: var(--ds-forest);
  font-size: 12px;
}
.wf-flow ol {
  list-style: none;
  padding: 0;
  margin: 8px 0;
}
.wf-flow li {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 6px 0;
}
.wf-flow li b {
  font-weight: 500;
}
.wf-flow li span {
  font:
    12px/22px Consolas,
    monospace;
  color: var(--ds-sub);
  border-radius: 50%;
  background: var(--ds-paper);
  text-align: center;
  width: 22px;
  flex: none;
}
.wf-flow li em {
  flex: none;
  font-size: 11px;
  font-style: normal;
  margin-left: auto;
  color: var(--ds-forest);
}
.wf-flow .insert span {
  color: var(--ds-good);
  background: var(--ds-pass);
}
.off {
  color: var(--ds-sub);
}
.warn {
  color: var(--ds-amber);
}
.ok {
  color: var(--ds-good);
}
.wf-ability small {
  font-size: 11px;
  line-height: 1.4;
}
@media (max-width: 900px) {
  .wf-body {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto auto;
    overflow: auto;
    max-height: max(190px, calc(100dvh - 435px));
  }
  .wf-table,
  .wf-flow {
    overflow: visible;
  }
  .wf-tabs {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .wf-tabs button {
    font-size: 13px;
    padding: 6px;
  }
  .wf-meta span:last-child {
    display: none;
  }
}
@media (max-width: 590px) {
  .wf-row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px;
    align-items: start;
  }
  .wf-title {
    grid-column: 1/-1;
  }
  .wf-heading {
    display: none;
  }
  .wf-intro {
    font-size: 12px;
    margin: 6px 0;
  }
  .wf-foot > div {
    margin-left: auto;
  }
  .wf-meta {
    display: block;
  }
  .wf-body {
    max-height: max(156px, calc(100dvh - 470px));
  }
}
</style>
