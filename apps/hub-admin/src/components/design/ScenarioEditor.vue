<script setup lang="ts">
import { computed, nextTick, shallowRef, useId, useTemplateRef, watch } from 'vue';
import {
  ArrowDown,
  ArrowUp,
  CopyDocument,
  EditPen,
  Plus,
  RefreshLeft,
  RefreshRight,
  Setting,
} from '@element-plus/icons-vue';
import { ElMessage } from 'element-plus';
import type { WorkDesignRole, WorkPlan } from '@nova-cbb/harness-contracts';
import type { Scenario, RoleRow } from './model';
import { kinds, type Step } from './scene-flow';
import { actionsFor, start, finish, useSceneSteps, type Focus } from './useSceneSteps';
import SceneCanvas from './SceneCanvas.vue';
import SceneInsert from './SceneInsert.vue';
import SceneStepFields from './SceneStepFields.vue';
import SceneCriteria from './SceneCriteria.vue';
import SceneReuse from './SceneReuse.vue';
import PracticeDialog from './PracticeDialog.vue';
import PracticeBar from './PracticeBar.vue';
import WorkflowDialog from './WorkflowDialog.vue';
import type { Intent, CatalogEntry } from './workflow-presets';
import EntrySkillDialog from './EntrySkillDialog.vue';
import { sequenceHints, contextInfo, type Practice, type PracticeChange } from './practices';
import './scene-flow.scss';

const scene = defineModel<Scenario>({ required: true });
const props = defineProps<{
  roles: RoleRow[];
  scenarios: WorkPlan[];
  allowed: WorkDesignRole | undefined;
  roleError: string;
  aiEnabled: boolean;
  readonly: boolean;
  initialPractice: Practice | undefined;
  initialWorkflow: Intent | undefined;
  catalog: CatalogEntry[];
}>();
const emit = defineEmits<{ roles: []; edit: []; refreshSkills: [] }>();
const uid = useId();
const {
  selected,
  index,
  current,
  capacity,
  applyPractice,
  canUndo,
  canRedo,
  insert,
  remove,
  duplicate,
  move,
  drop,
  travel,
} = useSceneSteps(scene, () => {
  if (props.readonly) emit('edit');
});
const workflow = shallowRef(props.initialWorkflow);
const practice = shallowRef(!!props.initialPractice),
  practiceKey = shallowRef<Practice>(props.initialPractice ?? 'sdd'),
  skillEditor = shallowRef(false),
  initialTab = shallowRef<'practice' | 'context'>('practice');
function configure(tab: 'practice' | 'context', key: Practice = 'sdd') {
  practiceKey.value = key;
  initialTab.value = tab;
  practice.value = true;
}
function apply(change: PracticeChange) {
  const firstInserted = change.steps.find(
    (step) => !scene.value.steps.some((s) => s.id === step.id),
  );
  applyPractice(change);
  if (firstInserted) selected.value = firstInserted.id;
  reveal(true);
  ElMessage.success('已应用到本地草稿。请复核步骤与权限，保存并预检后确认发布。');
}
function historyChange(back: boolean) {
  const ok = travel(back);
  reveal(ok);
  if (!ok) ElMessage.warning('输入或规则已单独编辑，保留这些修改。请在定制面板调整实践。');
}
const canvas = useTemplateRef('canvas');
const inspector = useTemplateRef('inspector');
const fields = useTemplateRef('fields');
const adding = shallowRef(false),
  reuse = shallowRef(false),
  position = shallowRef(0);
const actions = computed(() => actionsFor(scene.value.roleId, props.allowed));
const skills = computed(() => actions.value.filter((c) => c.type === 'skill'));
const names = computed(() => new Map(actions.value.map((c) => [c.id, c.displayName])));
const stepHints = computed(() => sequenceHints(scene.value));
const skillIds = computed(() => skills.value.map((c) => c.id));
const stats = computed(() => contextInfo(scene.value, skillIds.value));
const pending = computed(() =>
  scene.value.steps.filter((step) => step.kind === 'tool' && !step.capabilityIds.length),
);
const ready = computed(() => !!props.allowed && props.allowed.roleId === scene.value.roleId);
const missing = computed(() => {
  const ids = new Set<string>();
  if (!ready.value) return ids;
  const entry = scene.value.entrySkill;
  if (entry && !skills.value.some((s) => s.id === entry)) ids.add(entry);
  for (const s of scene.value.steps)
    for (const id of s.capabilityIds) if (!names.value.has(id)) ids.add(id);
  return ids;
});
const roleName = computed(
  () =>
    props.roles.find((r) => r.id === scene.value.roleId)?.displayName ||
    scene.value.roleId ||
    '请选择角色',
);
function placement(at: number) {
  return at === 0
    ? '在启动技能之后插入'
    : '在第 ' + at + ' 步「' + (scene.value.steps[at - 1]?.name || '未命名步骤') + '」之后插入';
}
const rail = useTemplateRef('rail');
watch(
  [selected, index],
  () => {
    const nav = rail.value;
    const active = nav?.querySelector<HTMLElement>('[aria-current="step"]');
    if (nav && active && nav.scrollWidth > nav.clientWidth) {
      const parent = nav.getBoundingClientRect(),
        rect = active.getBoundingClientRect();
      if (rect.right > parent.right || rect.left < parent.left)
        nav.scrollLeft += rect.left - parent.left - (parent.width - rect.width) / 2;
    }
  },
  { flush: 'post' },
);
const incoming = computed(() =>
  index.value === 0
    ? scene.value.inputs.join('、') || '本次任务与会话输入'
    : '上一步 · ' + (scene.value.steps[index.value - 1]?.output || '尚未设置输出'),
);
const after = computed(() =>
  selected.value === start ? 0 : index.value === -1 ? scene.value.steps.length : index.value + 1,
);
function roleChanged() {
  scene.value.entrySkill = '';
}
function pick(value: Focus) {
  selected.value = value;
  void nextTick(() => {
    canvas.value?.reveal();
    const box = inspector.value;
    if (box && getComputedStyle(box).getPropertyValue('--sf-stacked').trim() === '1')
      box.scrollIntoView({ block: 'start' });
  });
}
watch(scene, () => {
  adding.value = false;
  reuse.value = false;
});
watch(
  [selected, () => props.readonly],
  () => {
    if (fields.value) fields.value.scrollTop = 0;
  },
  { flush: 'post' },
);
function open(at: number, fromScene = false) {
  position.value = at;
  if (fromScene) reuse.value = true;
  else adding.value = true;
}
function reveal(done: boolean) {
  if (done) void nextTick(() => canvas.value?.reveal());
}
function receive(steps: Step[]) {
  if (!insert(position.value, steps)) {
    ElMessage.warning('无法插入，请检查执行轮次、步骤数量或刷新后重试。');
    return;
  }
  void nextTick(() => pick(selected.value));
}
function copyAt(at: number) {
  const write = scene.value.steps[at]?.workspaceWrite;
  const done = duplicate(at);
  if (done && write) ElMessage.info('已复制步骤。副本已关闭写入申请，请按需要重新勾选。');
  reveal(done);
}
function shortcut(e: KeyboardEvent) {
  if (
    !(e.ctrlKey || e.metaKey) ||
    e.altKey ||
    e.isComposing ||
    !(e.target instanceof HTMLElement) ||
    e.target.closest('input,textarea,[contenteditable],.el-select,.el-input-number')
  )
    return;
  const key = e.key.toLowerCase();
  if (key !== 'z' && key !== 'y') return;
  e.preventDefault();
  historyChange(key === 'z' && !e.shiftKey);
}
</script>
<template>
  <section class="sf-wrap" aria-label="场景设计" @keydown="shortcut">
    <div class="sf-header">
      <PracticeBar
        @workflow="workflow = 'product'"
        :scene="scene"
        @configure="(key) => configure('practice', key)"
      />
      <div class="sf-tools">
        <strong
          >场景流程 <small>{{ scene.steps.length }} 步</small></strong
        >
        <div class="sf-commands">
          <el-button
            :icon="RefreshLeft"
            aria-label="撤销步骤变更"
            title="撤销增删或排序（Ctrl+Z）"
            :disabled="!canUndo"
            @click="historyChange(true)"
          />
          <el-button
            :icon="RefreshRight"
            aria-label="重做步骤变更"
            title="重做增删或排序（Ctrl+Y）"
            :disabled="!canRedo"
            @click="historyChange(false)"
          />
          <el-button :icon="Setting" @click="pick(finish)">交付与验收</el-button>
          <el-button
            :icon="CopyDocument"
            :title="placement(after)"
            :disabled="!capacity"
            @click="open(after, true)"
            >复用步骤</el-button
          >
          <el-button
            :icon="Plus"
            type="primary"
            :disabled="!capacity"
            :title="placement(after)"
            @click="open(after)"
            >添加步骤</el-button
          >
        </div>
      </div>
      <div class="sf-custom">
        <button type="button" @click="pick(start)">
          <b>执行角色</b><em>{{ roleName }}</em>
        </button>
        <button type="button" @click="skillEditor = true">
          <b>入口技能</b><em>编写与导出</em>
        </button>
        <button type="button" @click="configure('context')">
          <b>AI 上下文</b>
          <em :class="{ 'sf-excess': stats.base >= 6000 || stats.planning >= 24000 }"
            >{{ stats.base }} / 8000 字符</em
          >
        </button>
        <small>点 ＋ 插入，拖动换序。并行和分段审批请到「团队」。</small>
      </div>
      <div v-if="pending[0]" class="sf-warning">
        <button type="button" class="sf-fix" @click="pick(pending[0]!.id)">
          {{ pending.length }} 步待绑定能力 · 前往「{{ pending[0].name }}」</button
        >　需要写文件的步骤请单独申请写入。
      </div>
      <div v-for="hint in stepHints" :key="hint" class="sf-warning">{{ hint }}</div>
      <nav ref="rail" class="sf-rail" aria-label="场景执行概览">
        <button
          type="button"
          :aria-current="selected === start ? 'step' : undefined"
          @click="pick(start)"
          :title="roleName"
        >
          {{ roleName }}启动
        </button>
        <template v-for="(step, i) in scene.steps" :key="step.id">
          <span aria-hidden="true">→</span>
          <button
            type="button"
            :aria-current="selected === step.id ? 'step' : undefined"
            @click="pick(step.id)"
            :title="step.name"
          >
            {{ i + 1 }}. {{ step.name || '未命名步骤' }}
          </button>
        </template>
        <span aria-hidden="true">→</span>
        <button
          type="button"
          :aria-current="selected === finish ? 'step' : undefined"
          @click="pick(finish)"
          :title="scene.reviewer"
        >
          {{ scene.reviewer || '人工' }}验收
        </button>
      </nav>
      <div v-if="roleError || missing.size" class="sf-warning">
        {{ roleError || '当前角色无法使用 ' + [...missing].join('、') + '，请重新选择或移除。' }}
      </div>
      <div v-if="!capacity" class="sf-warning">
        {{
          scene.steps.length >= 64
            ? '场景最多 64 步，请先移除步骤。'
            : '当前执行轮次不足以添加步骤，请在「交付与验收」调整最大轮次。'
        }}
      </div>
    </div>
    <div class="sf-stage">
      <SceneCanvas
        ref="canvas"
        :scene="scene"
        :role="roleName"
        :names="names"
        :selected="selected"
        :missing="missing"
        :capacity="capacity"
        @pick="pick"
        @add="open"
        @duplicate="copyAt"
        @remove="(i) => reveal(remove(i))"
        @drop="(from, gap) => reveal(drop(from, gap))"
      />
      <aside class="sf-config" ref="inspector">
        <div class="sf-title">
          <strong>{{
            selected === start
              ? '开始 · 角色与技能'
              : selected === finish
                ? '交付与验收'
                : '第 ' + (index + 1) + ' 步 · ' + (current ? kinds[current.kind] : '')
          }}</strong>
          <div class="sf-commands">
            <template v-if="current">
              <el-button
                size="small"
                :icon="ArrowUp"
                aria-label="上移一步"
                title="上移一步"
                :disabled="index <= 0"
                @click="reveal(move(index, index - 1))"
              />
              <el-button
                size="small"
                :icon="ArrowDown"
                aria-label="下移一步"
                title="下移一步"
                :disabled="index >= scene.steps.length - 1"
                @click="reveal(move(index, index + 1))"
              />
            </template>
            <el-button
              v-if="readonly"
              size="small"
              type="primary"
              :icon="EditPen"
              @click="emit('edit')"
              >{{ current ? '编辑步骤' : '编辑配置' }}</el-button
            >
          </div>
        </div>
        <div class="sf-scroll" ref="fields">
          <div v-if="readonly" class="sf-draft-note">
            编辑会创建本地草稿。保存并预检后确认发布，既有工作单保持原版本。
          </div>
          <div v-if="selected === start" class="sf-list">
            <div class="sf-field">
              <label :for="uid + '-role'">执行角色</label>
              <el-select
                :id="uid + '-role'"
                v-model="scene.roleId"
                :disabled="readonly"
                filterable
                placeholder="选择已发布角色"
                @change="roleChanged"
              >
                <el-option
                  v-for="r in roles"
                  :key="r.id"
                  :value="r.id"
                  :label="r.versions[0]?.document.metadata.displayName || r.displayName"
                />
              </el-select>
              <small
                >角色决定整个场景可以使用哪些能力。切换后请重新选择启动技能，并复核每步授权。</small
              >
            </div>
            <div class="sf-field">
              <label :for="uid + '-skill'">启动技能（Entry Skill）</label>
              <el-select
                :id="uid + '-skill'"
                v-model="scene.entrySkill"
                :disabled="readonly || !ready"
                filterable
                placeholder="选择一项角色技能"
              >
                <el-option
                  v-for="s in skills"
                  :key="s.id"
                  :value="s.id"
                  :label="s.displayName + ' · ' + s.id"
                />
              </el-select>
              <div class="sf-commands">
                <el-button size="small" @click="skillEditor = true">编写启动技能</el-button>
                <el-button size="small" @click="emit('refreshSkills')">刷新技能列表</el-button>
              </div>
              <small>会话选中该场景时会加载这项技能，再按图中顺序执行。</small>
            </div>
            <div v-if="!roles.length || (ready && !skills.length)" class="sf-warning">
              角色需要至少一项已发布的技能。<el-button text type="primary" @click="emit('roles')"
                >配置角色</el-button
              >
            </div>
            <div class="sf-context">
              <strong>可选能力</strong
              ><span>{{ actions.length }} 项技能、MCP 或插件。Agent、Hook 等由角色统一装配。</span>
            </div>
          </div>
          <SceneCriteria
            v-else-if="selected === finish"
            v-model="scene"
            :readonly="readonly"
            @configure="configure('practice')"
          />
          <SceneStepFields
            v-else-if="current"
            :key="current.id"
            :model-value="current"
            :actions="actions"
            :incoming="incoming"
            :ready="ready"
            :readonly="readonly"
          />
        </div>
      </aside>
    </div>
    <WorkflowDialog
      v-if="workflow"
      :initial="workflow"
      :model-value="true"
      @update:model-value="
        (show) => {
          if (!show) workflow = undefined;
        }
      "
      :role="allowed"
      :catalog="catalog"
      :scene="scene"
      :role-error="roleError"
      @apply="apply"
      @refresh="emit('refreshSkills')"
    />
    <PracticeDialog
      v-if="practice"
      v-model="practice"
      :initial="initialTab"
      :initial-practice="practiceKey"
      :scene="scene"
      :skills="skillIds"
      :role="allowed"
      @refresh="emit('refreshSkills')"
      :selected="typeof selected === 'string' ? selected : undefined"
      @apply="apply"
    />
    <EntrySkillDialog v-model="skillEditor" :scene="scene" :role="roleName" :enabled="aiEnabled" />
    <SceneInsert
      v-model="adding"
      :position="placement(position)"
      :actions="actions"
      :role="roleName"
      @insert="receive"
      @reuse="reuse = true"
    />
    <SceneReuse
      v-model="reuse"
      :position="placement(position)"
      :scene="scene"
      :scenarios="scenarios"
      :allowed="allowed"
      @insert="receive"
    />
  </section>
</template>
