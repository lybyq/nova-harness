<script setup lang="ts">
import { tracks } from './enterprise-scenes';
import { shallowRef, watch } from 'vue';
import { MagicStick, DocumentAdd, DataAnalysis, Cpu, Guide } from '@element-plus/icons-vue';
import type { RoleRow } from './model';
import type { WorkPlan } from '@nova-cbb/harness-contracts';
import type { StartMode, Pattern } from './scene-flow';
const selected = shallowRef<string[]>([]);
const pattern = shallowRef<Pattern>('series');
watch(selected, (v) => {
  if (v.length < 4 && pattern.value === 'fork') pattern.value = 'series';
});
const visible = defineModel<boolean>({ required: true });
const props = defineProps<{
  kind: 'scenario' | 'team';
  roles: RoleRow[];
  initialRole: string;
  scenarios: WorkPlan[];
  enabled: boolean;
  busy: boolean;
  error: string;
}>();
const emit = defineEmits<{
  create: [mode: StartMode, roleId: string, goal: string, selection?: string[]];
}>();
const role = shallowRef(
  props.roles.find((r) => r.id === props.initialRole)?.id ??
    (props.roles.length === 1 ? props.roles[0]!.id : ''),
);
const goal = shallowRef('');
const choices = [
  ['adaptive', '目标驱动', 'AI 拆解 · 依据反馈调整', Guide],
  ['analysis', '分析问题', '核实证据 · 评估影响', DataAnalysis],
  ['nest', '交付 NestJS 服务', 'SDD · TDD · AIDD', Cpu],
  ['blank', '空白设计', '从头编排步骤', DocumentAdd],
] as const;
</script>
<template>
  <el-dialog
    v-model="visible"
    :title="kind === 'team' ? '新建团队' : '新建场景'"
    :width="kind === 'scenario' ? 'min(790px,94vw)' : 'min(620px,94vw)'"
    top="5vh"
    :close-on-click-modal="false"
    :close-on-press-escape="!busy"
    :show-close="!busy"
    class="ds-dialog"
  >
    <label v-if="kind === 'scenario'"
      >工作角色<el-select v-model="role" filterable placeholder="选择已发布的角色"
        ><el-option
          v-for="r in roles"
          :key="r.id"
          :value="r.id"
          :label="r.displayName" /></el-select
    ></label>
    <template v-if="kind === 'scenario'">
      <p class="subhead">业务场景 <small>从可编辑流程开始，授权与入口需自行确认</small></p>
      <div class="track-grid">
        <button
          v-for="(track, key) in tracks"
          type="button"
          :key="key"
          :disabled="busy"
          @click="emit('create', key, role, '')"
        >
          <b>{{ track.title }}</b
          ><span>{{ track.summary }}</span>
          <small>{{ track.role }}</small>
        </button>
      </div>
    </template>
    <p class="subhead">{{ kind === 'team' ? '从已发布的场景开始' : '通用模板' }}</p>
    <div v-if="kind === 'scenario'" class="ds-choices ds-template">
      <button
        v-for="[id, name, hint, icon] in choices"
        :key="id"
        :disabled="busy"
        @click="emit('create', id, role, '')"
      >
        <el-icon><component :is="icon" /></el-icon><b>{{ name }}</b
        ><span>{{ hint }}</span>
      </button>
    </div>
    <div v-else class="starter">
      <el-select
        v-model="selected"
        multiple
        filterable
        clearable
        :disabled="busy"
        :multiple-limit="64"
        placeholder="按交付顺序选择场景，可多选"
      >
        <el-option v-for="s in scenarios" :key="s.id" :label="s.name" :value="s.id" />
      </el-select>
      <el-radio-group v-model="pattern" :disabled="busy">
        <el-radio-button value="series">依次交付</el-radio-button>
        <el-radio-button value="parallel">全部并行</el-radio-button>
        <el-radio-button value="fork" :disabled="selected.length < 4">分支汇合</el-radio-button>
      </el-radio-group>
      <small>{{
        pattern === 'parallel'
          ? '所有场景独立开始、分别验收。'
          : pattern === 'fork'
            ? '第一项通过后，中间各项并行。最后一项等待所有分支通过。'
            : '按选择顺序逐个交接。选满 4 项可切换到分支汇合。'
      }}</small>
      <div>
        <el-button
          type="primary"
          :disabled="busy || !selected.length"
          @click="emit('create', pattern, '', '', selected)"
          >生成团队图</el-button
        >
        <el-button text :disabled="busy" @click="emit('create', 'blank', '', '')"
          >从空白画布开始</el-button
        >
      </div>
    </div>
    <p class="subhead">用自然语言起草</p>
    <p v-if="kind === 'team'" class="fine">
      {{
        selected.length
          ? 'AI 仅组合上面选择的 ' + selected.length + ' 个场景，每个使用一次。'
          : '未限定场景，AI 可从全部已发布场景中选择。'
      }}
    </p>
    <el-input
      v-model="goal"
      :disabled="busy || !enabled"
      type="textarea"
      :rows="3"
      :placeholder="
        kind === 'team'
          ? '例如，产品确认后，前后端并行，最后一起验收。'
          : '例如，为订单服务新增撤回接口，发货后禁止撤回。'
      "
      maxlength="2000"
    />
    <p class="fine">
      {{
        enabled
          ? '仅将目标与候选能力或场景摘要发给已配置的模型。不要输入凭据或敏感数据。'
          : '请管理员在 Hub 上启用鉴权并配置设计模型，仍可直接手动设计。'
      }}
    </p>
    <el-alert v-if="error" :title="error" :closable="false" type="error" />
    <template #footer
      ><el-button :disabled="busy" @click="visible = false">取消</el-button
      ><el-button
        :icon="MagicStick"
        :disabled="!enabled || goal.trim().length < 3 || (kind === 'scenario' && !role)"
        type="primary"
        :loading="busy"
        @click="emit('create', 'ai', role, goal, selected)"
        >AI 起草并预检</el-button
      ></template
    >
  </el-dialog>
</template>
<style scoped>
.track-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.track-grid button {
  display: grid;
  text-align: left;
  gap: 5px;
  padding: 14px 16px;
  line-height: 1.55;
  font-size: 13px;
  color: var(--ds-sub);
  background: var(--ds-soft);
  border: 1px solid var(--ds-border);
  border-radius: 11px;
  transition:
    background 0.18s,
    border-color 0.18s;
}
.track-grid button:hover {
  border-color: var(--ds-forest);
  background: var(--ds-wash);
}
.track-grid b {
  font-size: 15px;
  color: var(--ds-forest);
}
.track-grid small,
.subhead small {
  font-size: 12px;
  font-weight: 400;
  color: var(--ds-sub);
}
@media (max-width: 560px) {
  .track-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

.ds-template.ds-choices {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.starter {
  display: grid;
  gap: 12px;
}
.starter small {
  color: var(--ds-sub);
  line-height: 1.7;
}
@media (max-width: 420px) {
  .ds-template.ds-choices button {
    padding: 12px 8px;
  }
  .starter :deep(.el-radio-button__inner) {
    font-size: 12px;
    padding: 8px;
  }
}
</style>
