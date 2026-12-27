<script setup lang="ts">
import { computed, shallowRef, watch, nextTick } from 'vue';
import { useRoute } from 'vue-router';
import { requestedPractice } from './practices';
import { intents } from './workflow-presets';
import {
  User,
  FullScreen,
  Close,
  InfoFilled,
  Connection,
  Share,
  Plus,
  Refresh,
  Search,
  CopyDocument,
  Clock,
  ArrowRight,
  EditPen,
  CircleCheck,
  Warning,
} from '@element-plus/icons-vue';
import { titles, type Tab, nextVersion } from './model';
import type { WorkDesign } from '@nova-cbb/harness-contracts';
import PlanStudio from './PlanStudio.vue';
import { frozenScenes } from './planning';
import StudioGuide from './StudioGuide.vue';
import { useStudio } from './useStudio';
import RoleEditor from './RoleEditor.vue';
import ScenarioEditor from './ScenarioEditor.vue';
import TeamEditor from './TeamEditor.vue';
import TrialRoute from './TrialRoute.vue';
import CreateDesign from './CreateDesign.vue';
import LineList from './LineList.vue';
import './studio.scss';
import './design-theme.scss';

const {
  tab,
  entries,
  visible,
  published,
  roles,
  docs,
  catalog,
  scenarios,
  capabilities,
  allowed,
  reloadSkills,
  roleError,
  draft,
  selected,
  ready,
  busy,
  dirty,
  error,
  query,
  creating,
  aiEnabled,
  confirming,
  report,
  valid,
  issues,
  blocked,
  showHistory,
  histories,
  select,
  change,
  refresh,
  begin,
  create,
  duplicate,
  revise,
  save,
  publish,
  history,
  restore,
} = useStudio();
const route = useRoute();
const initialWorkflow = shallowRef(
  route.query.panel === 'workflow'
    ? (intents.find((id) => id === route.query.intent) ?? 'product')
    : undefined,
);
const initialPractice = shallowRef(requestedPractice(route.query.panel, route.query.practice));
watch(ready, async (readyNow) => {
  if (readyNow) {
    await nextTick();
    initialPractice.value = undefined;
    initialWorkflow.value = undefined;
  }
});
const focus = shallowRef(false);
const guide = shallowRef(false);
const undoPlan = shallowRef<WorkDesign>();
const applied = shallowRef('');
const renderKey = shallowRef(0);
watch(selected, () => {
  undoPlan.value = undefined;
});
function adopt(next: WorkDesign) {
  if (
    !draft.value ||
    draft.value.kind === 'RoleProfile' ||
    draft.value.id !== next.id ||
    busy.value
  )
    return;
  undoPlan.value = draft.value;
  if (locked.value) next.version = nextVersion(next.version);
  draft.value = next;
  applied.value = JSON.stringify(next);
  renderKey.value++;
}
function revert() {
  if (!undoPlan.value || applied.value !== JSON.stringify(draft.value)) return;
  draft.value = undoPlan.value;
  undoPlan.value = undefined;
  renderKey.value++;
}
const tabs: Tab[] = ['role', 'scenario', 'team'];
const icons = { role: User, scenario: Connection, team: Share };
const hints = {
  role: '选择技能、工具与权限',
  scenario: '入口技能、实践与步骤',
  team: '串并行分工与人工审批',
};
const counts = computed(() => ({
  role: roles.value.length,
  scenario: docs.value.filter((r) => r.document.kind === 'scenario').length,
  team: docs.value.filter((r) => r.document.kind === 'team').length,
}));
const meta = computed(() =>
  draft.value?.kind === 'RoleProfile' ? draft.value.metadata : draft.value,
);
const locked = computed(
  () => !!selected.value?.published && selected.value.version === meta.value?.version,
);
const release = computed(() =>
  locked.value && tab.value !== 'role'
    ? catalog.value.plans.find(
        (p) =>
          p.id === selected.value?.id &&
          p.version === selected.value.version &&
          p.kind === tab.value,
      )
    : undefined,
);
const visibleScenes = computed(() =>
  locked.value && tab.value === 'team'
    ? release.value
      ? frozenScenes(release.value)
      : []
    : scenarios.value,
);
const newer = computed(
  () =>
    locked.value &&
    tab.value === 'team' &&
    visibleScenes.value.some(
      (s) => !scenarios.value.some((live) => live.id === s.id && live.version === s.version),
    ),
);
</script>

<template>
  <div class="studio" :class="{ concentrate: focus }">
    <div class="design-top">
      <div>
        <h1>工作设计中心</h1>
        <p>角色决定可用能力，场景规定如何交付，团队安排交接。</p>
      </div>
      <div class="btn-line">
        <el-button :icon="InfoFilled" @click="guide = true">使用指南</el-button>
        <TrialRoute v-if="ready" :catalog="catalog" />
        <el-button :icon="Refresh" :loading="busy" aria-label="刷新目录" @click="refresh"
          >刷新</el-button
        ><el-button type="primary" :icon="Plus" :disabled="!ready || busy" @click="begin"
          >新建{{ titles[tab] }}</el-button
        >
      </div>
    </div>
    <div class="switchboard">
      <button v-for="t in tabs" :key="t" type="button" :aria-pressed="t === tab" @click="change(t)">
        <i><component :is="icons[t]" /></i
        ><span
          ><b
            >{{ titles[t] }} <small v-if="counts[t] !== undefined">{{ counts[t] }}</small></b
          ><em>{{ hints[t] }}</em></span
        >
      </button>
    </div>
    <el-alert v-if="error" :title="error" type="error" show-icon @close="error = ''" />
    <div v-if="!ready" class="sheet idle">
      <el-skeleton v-if="busy" :rows="5" animated /><template v-else
        >请检查 Hub 连接和访问权限，再刷新目录。</template
      >
    </div>
    <div v-else class="design-grid">
      <aside class="sheet library">
        <div class="lib-top">
          <b>{{ titles[tab] }}目录</b><small>{{ visible.length }} / {{ entries.length }}</small>
        </div>
        <el-input
          v-model="query"
          :prefix-icon="Search"
          clearable
          :placeholder="'搜索' + titles[tab] + '或标识'"
        />
        <div class="lib-list">
          <button v-if="draft && !selected" class="chosen" type="button">
            <strong>{{
              (meta && ('displayName' in meta ? meta.displayName : meta.name)) ||
              '新建' + titles[tab]
            }}</strong
            ><span>尚未保存</span>
          </button>
          <button
            v-for="e in visible"
            :key="e.id"
            type="button"
            :class="{ chosen: selected?.id === e.id }"
            @click="select(e)"
          >
            <strong>{{ e.name }}</strong>
            <span
              ><i :class="{ off: !e.published }" />{{ e.published ? '已发布' : '草稿'
              }}<em>v{{ e.version }}</em></span
            >
          </button>
          <div v-if="!visible.length" class="fine">
            {{ query ? '未找到匹配项' : '还没有' + titles[tab] }}
          </div>
        </div>
        <div class="library-end">
          <el-icon><CircleCheck /></el-icon> 发布后由 Nova 同步
        </div>
      </aside>
      <div v-if="draft && meta" class="sheet editor">
        <div class="edit-tools">
          <div class="editor-status">
            <el-button
              :icon="focus ? Close : FullScreen"
              :aria-label="focus ? '退出专注' : '专注编辑'"
              :title="focus ? '退出专注' : '专注编辑'"
              @click="focus = !focus"
            />
            <span class="pill" :class="{ amber: dirty || !locked }">{{
              dirty ? '未保存' : locked ? '已发布' : '已存草稿'
            }}</span
            ><strong :title="meta.id">{{
              draft.kind === 'RoleProfile'
                ? draft.metadata.displayName || '新建角色'
                : draft.name || '新建' + titles[tab]
            }}</strong
            ><small>v{{ meta.version }}</small>
          </div>
          <div class="btn-line">
            <PlanStudio
              v-if="draft.kind !== 'RoleProfile'"
              :document="draft"
              :busy="busy"
              :enabled="aiEnabled"
              :locked="locked"
              :released-checksum="release?.checksum ?? ''"
              :scenarios="visibleScenes"
              @adopt="adopt"
            />
            <el-button
              v-if="selected && tab !== 'role'"
              :icon="Clock"
              title="查看发布历史"
              aria-label="发布历史"
              :disabled="busy"
              @click="history"
            />
            <el-button
              :icon="CopyDocument"
              title="复制到新草稿"
              aria-label="复制到新草稿"
              :disabled="busy"
              @click="duplicate"
            />
            <el-button
              v-if="locked && !dirty"
              :icon="EditPen"
              type="primary"
              :disabled="busy"
              @click="revise"
              >编辑新版本</el-button
            >
            <template v-else
              ><el-button :disabled="busy || locked || !dirty" @click="save()">保存草稿</el-button
              ><el-button
                type="primary"
                :disabled="busy || locked"
                :loading="busy"
                @click="save(true)"
                >保存并预检<el-icon><ArrowRight /></el-icon></el-button
            ></template>
          </div>
        </div>
        <div class="release-strip" aria-label="版本生效流程">
          <span :class="{ active: dirty }">本地编辑</span><el-icon><ArrowRight /></el-icon>
          <span :class="{ active: !locked && !dirty }">保存草稿</span
          ><el-icon><ArrowRight /></el-icon>
          <span :class="{ active: valid && !locked }">通过预检</span
          ><el-icon><ArrowRight /></el-icon>
          <span :class="{ released: locked && !dirty }">确认发布</span
          ><el-icon><ArrowRight /></el-icon>
          <span>Nova 同步</span>
          <small>{{
            locked && !dirty
              ? '编辑生成新版本，已有工作单不变'
              : '草稿不影响线上，确认发布后供新任务选择'
          }}</small>
        </div>
        <div class="edit-body">
          <el-alert
            v-if="newer"
            type="warning"
            :closable="false"
            title="团队锁定了历史场景。编辑新版本将重新引用最新发布的场景，请复核后再规划和发布。"
          />
          <el-alert
            v-if="blocked"
            type="error"
            :closable="false"
            :title="'当前暂停分发 · ' + blocked"
            show-icon
          />
          <el-alert
            v-if="locked && dirty"
            type="warning"
            :closable="false"
            title="已发布版本不可覆盖。保留本次修改并升级版本后再保存。"
            ><el-button type="warning" size="small" @click="revise">转为新版本</el-button></el-alert
          >
          <el-alert
            v-if="undoPlan && applied === JSON.stringify(draft)"
            type="success"
            :closable="false"
            title="已将建议放入草稿，保存并预检后方可发布。"
            ><el-button @click="revert" size="small">撤销采纳</el-button></el-alert
          >
          <fieldset
            :disabled="busy"
            :inert="busy"
            class="ds-fields"
            :key="(selected?.id ?? 'new') + tab + renderKey"
          >
            <details
              class="ds-meta"
              :key="String(locked)"
              :open="!locked && (!selected || tab === 'role')"
            >
              <summary>
                <span>{{ tab === 'role' ? '角色信息' : '基本信息与触发条件' }}</span
                ><small>{{ meta.id }} · {{ meta.description || '填写适用范围' }}</small>
              </summary>
              <div class="ds-meta-inner">
                <div v-if="locked && !dirty" class="read-head">
                  <b
                    >{{ selected?.name }} <small>v{{ meta.version }}</small></b
                  >
                  <p>{{ meta.description }}</p>
                  <span v-if="draft.kind !== 'RoleProfile'"
                    >适合 {{ draft.triggers.join('、') || '手动指定' }}　·　排除
                    {{ draft.exclusions.join('、') || '未配置' }}</span
                  >
                </div>
                <template v-else>
                  <div class="form-3">
                    <label
                      >{{ titles[tab] }}名称<el-input
                        v-if="draft.kind === 'RoleProfile'"
                        v-model="draft.metadata.displayName"
                        maxlength="128"
                        placeholder="例如 后端工程师" /><el-input
                        v-else
                        v-model="draft.name"
                        maxlength="128"
                        placeholder="为这项工作命名"
                    /></label>
                    <label
                      >唯一标识<el-input v-model="meta.id" maxlength="128" :disabled="!!selected"
                    /></label>
                    <label>版本<el-input v-model="meta.version" maxlength="128" /></label>
                  </div>
                  <label
                    >{{ tab === 'role' ? '职责描述' : '适用范围'
                    }}<el-input
                      v-model="meta.description"
                      type="textarea"
                      :autosize="{ minRows: 1, maxRows: 4 }"
                      maxlength="2000"
                      placeholder="适合完成哪些任务，遇到哪些问题应暂停？"
                  /></label>
                </template>
                <div v-if="draft.kind !== 'RoleProfile' && (!locked || dirty)" class="form-2">
                  <LineList
                    v-model="draft.triggers"
                    label="建议触发"
                    placeholder="如 新增接口，创建服务"
                  /><LineList
                    v-model="draft.exclusions"
                    label="排除条件"
                    placeholder="如 仅分析，只读审查"
                  />
                </div>
              </div>
            </details>
            <RoleEditor
              v-if="draft.kind === 'RoleProfile'"
              :key="selected?.id ?? 'new'"
              :readonly="locked && !dirty"
              v-model="draft"
              :roles="published"
              :catalog="capabilities"
            />
            <template v-else>
              <ScenarioEditor
                v-if="draft.kind === 'scenario'"
                v-model="draft"
                :scenarios="scenarios"
                :initial-practice="initialPractice"
                :catalog="capabilities"
                :initial-workflow="initialWorkflow"
                :roles="published"
                :allowed="allowed"
                :role-error="roleError"
                :ai-enabled="aiEnabled"
                @refresh-skills="reloadSkills"
                :readonly="locked && !dirty"
                @edit="revise"
                @roles="change('role')"
              />
              <TeamEditor
                v-else
                v-model="draft"
                :scenarios="visibleScenes"
                :readonly="locked && !dirty"
                @scenes="change('scenario')"
              />
            </template>
          </fieldset>
          <div v-if="issues.length" class="notes">
            <strong
              ><el-icon><Warning /></el-icon> 仍需补全</strong
            >
            <div v-for="i in issues" :key="i">{{ i }}</div>
          </div>
        </div>
      </div>
      <div v-else class="sheet idle">
        <div class="blank-icon"><component :is="icons[tab]" /></div>
        <h2>
          {{
            tab === 'role'
              ? '从一个真实岗位开始'
              : tab === 'scenario'
                ? '让角色完成一项工作'
                : '把多项成果串成团队交付'
          }}
        </h2>
        <p>
          {{
            tab === 'role'
              ? '按职责组合技能、工具、插件与权限。'
              : tab === 'scenario'
                ? '选择已发布角色，使用模板或 AI 起草工作步骤。'
                : '选择已发布场景，指定前置依赖与每一关的审批职责。'
          }}
        </p>
        <el-button
          v-if="(tab === 'team' && !scenarios.length) || (tab === 'scenario' && !published.length)"
          type="primary"
          @click="change(tab === 'team' ? 'scenario' : 'role')"
          >{{ tab === 'team' ? '先发布场景' : '先发布角色' }}</el-button
        >
        <el-button v-else type="primary" :icon="Plus" @click="begin"
          >新建{{ titles[tab] }}</el-button
        >
      </div>
    </div>
    <StudioGuide v-model="guide" />
    <CreateDesign
      v-if="creating && tab !== 'role'"
      v-model="creating"
      :kind="tab"
      :initial-role="draft?.kind === 'scenario' ? draft.roleId : ''"
      :roles="published"
      :enabled="aiEnabled"
      :scenarios="scenarios"
      :busy="busy"
      :error="error"
      @create="create"
    />
    <el-dialog
      v-model="confirming"
      title="发布前检查"
      width="min(670px,94vw)"
      :close-on-click-modal="false"
      class="ds-dialog"
    >
      <el-alert
        :type="valid ? 'success' : 'error'"
        :closable="false"
        :title="valid ? '配置有效，确认后可供 Nova 使用' : '暂时无法发布，请检查以下问题'"
        show-icon
      />
      <p v-for="item in report?.issues" :key="item" class="bad">{{ item }}</p>
      <p v-for="w in report?.warnings" :key="w" class="fine">{{ w }}</p>
      <p v-if="report?.order">安装顺序　{{ report.order.join(' → ') || '无依赖' }}</p>
      <div v-for="n in report?.plan?.nodes" :key="n.id" class="proof">
        <b>{{ n.name }} · {{ n.roleId }} @ {{ n.roleVersion }}</b>
        <p>
          入口 {{ n.entrySkill }}　最多 {{ n.maxTurns }} 轮 · {{ n.timeoutMinutes }} 分钟 ·
          {{ n.maxRetries }} 次重试
        </p>
        <p>
          研发实践　{{ n.practices.map((p) => p.toUpperCase()).join(' · ') || '未启用' }}　·　{{
            n.rules.length
          }}
          条交付规则
        </p>
        <p v-if="n.dependsOn.length">等待 {{ n.dependsOn.join('、') }}</p>
        <ol>
          <li v-for="s in n.steps" :key="s.id">
            {{ s.name }} · {{ s.capabilityIds.join('、') || '无附加能力' }} → {{ s.output }}
            <strong v-if="s.workspaceWrite" class="bad">申请编辑文件</strong>
          </li>
        </ol>
        <p>锁定依赖　{{ n.capabilities.map((c) => c.id + '@' + c.version).join('、') }}</p>
        <strong>交付给 {{ n.reviewer }} 人工验收</strong>
      </div>
      <p class="fine">
        此处核对 Hub 配置。实际执行仍须满足项目、人员、设备权限及检查条件。已有工作单保留原版本。
      </p>
      <template #footer
        ><el-button @click="confirming = false">返回编辑</el-button
        ><el-button :loading="busy" :disabled="!valid || dirty" type="primary" @click="publish"
          >确认发布</el-button
        ></template
      >
    </el-dialog>
    <el-drawer v-model="showHistory" title="发布历史" size="min(520px,95vw)" class="ds-dialog">
      <p class="fine">历史版本可以复制为新草稿。重新预检并确认发布后生效。</p>
      <el-empty v-if="!histories.length" description="暂无发布记录" />
      <div v-for="h in histories" :key="h.version" class="proof">
        <b>{{ h.document.name }} · v{{ h.version }}</b>
        <p>{{ new Date(h.publishedAt).toLocaleString() }}</p>
        <p v-for="n in h.plan.nodes" :key="n.id">
          {{ n.name }} · {{ n.roleId }} · {{ n.steps.length }} 步 · {{ n.reviewer }}
        </p>
        <el-button @click="restore(h)">恢复为新草稿</el-button>
      </div>
    </el-drawer>
  </div>
</template>
