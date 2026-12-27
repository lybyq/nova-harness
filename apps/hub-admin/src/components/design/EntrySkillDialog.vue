<script setup lang="ts">
import { computed, onBeforeUnmount, shallowRef, watch } from 'vue';
import { MagicStick, Download } from '@element-plus/icons-vue';
import { ElMessageBox } from 'element-plus';
import { useHubApi } from '../../composables/useHubApi';
import type { Scenario } from './model';
import { initialId, localEntry, outline, validSkillId } from './entry-draft';
const visible = defineModel<boolean>({ required: true });
const props = defineProps<{ scene: Scenario; enabled: boolean; role: string }>();
const { request } = useHubApi();
const id = shallowRef(''),
  name = shallowRef(''),
  goal = shallowRef(''),
  context = shallowRef(''),
  body = shallowRef(''),
  busy = shallowRef(''),
  notice = shallowRef(''),
  error = shallowRef('');
const valid = computed(() => validSkillId(id.value) && !!name.value.trim());
const length = computed(() => context.value.length);
const aiReady = computed(
  () =>
    valid.value &&
    props.enabled &&
    props.scene.roleId &&
    goal.value.trim().length >= 3 &&
    length.value <= 6000,
);
let controller: AbortController | undefined;
onBeforeUnmount(() => controller?.abort());
function init() {
  controller?.abort();
  id.value = initialId(props.scene);
  name.value = ((props.scene.name || '场景') + '启动技能').slice(0, 128);
  goal.value = props.scene.description;
  context.value = outline(props.scene);
  body.value = '';
  error.value = '';
  notice.value = '';
  busy.value = '';
}
watch(() => props.scene, init, { immediate: true });
watch(visible, (v) => {
  if (v && !body.value) {
    context.value = outline(props.scene);
    if (!goal.value) goal.value = props.scene.description;
  }
});
async function replaceBody() {
  if (!body.value.trim()) return true;
  return ElMessageBox.confirm('将替换编辑区的内容。已下载的文件不受影响。', '重新起草', {
    confirmButtonText: '替换正文',
    cancelButtonText: '保留正文',
  }).then(
    () => true,
    () => false,
  );
}
async function post<T>(endpoint: string, data: Record<string, string>) {
  const signal = controller!.signal;
  return request<T>('/design-assistant/entry-skill' + endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ skillId: id.value, name: name.value, ...data }),
    signal,
  });
}
async function run(action: 'template' | 'ai' | 'zip') {
  if (busy.value || !valid.value) return;
  if (action !== 'zip' && !(await replaceBody())) return;
  const ctrl = new AbortController();
  controller = ctrl;
  busy.value = action;
  error.value = '';
  notice.value = '';
  try {
    if (action === 'template') {
      body.value = localEntry(name.value, goal.value, context.value);
      notice.value = '已按当前摘要生成模板，导出时会补齐技能头。';
    } else if (action === 'ai') {
      const res = await post<{ markdown: string }>('', {
        goal: goal.value,
        context: context.value,
        roleId: props.scene.roleId,
      });
      if (!ctrl.signal.aborted) {
        body.value = res.markdown;
        notice.value = '请复核 AI 提出的工具、停止条件与交付要求。';
      }
    } else {
      const res = await post<{ base64: string; fileName: string }>('/export', {
        markdown: body.value,
      });
      if (ctrl.signal.aborted) return;
      const bytes = Uint8Array.from(atob(res.base64), (c) => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/zip' }));
      const anchor = document.createElement('a');
      anchor.download = res.fileName;
      anchor.href = url;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
      notice.value =
        '已生成 ' + res.fileName + '。同步并发布角色后，回到开始节点刷新技能列表再选择。';
    }
  } catch (e) {
    if (!ctrl.signal.aborted)
      error.value = e instanceof Error ? e.message : '生成失败，请检查 Hub 连接后重试。';
  } finally {
    if (!ctrl.signal.aborted) busy.value = '';
  }
}
</script>
<template>
  <el-dialog
    v-model="visible"
    class="ds-dialog"
    append-to-body
    title="编写启动技能"
    width="min(960px,95vw)"
    align-center
    :close-on-click-modal="false"
    :close-on-press-escape="!busy"
    :show-close="!busy"
  >
    <div class="sk-body">
      <section>
        <strong>1　说明场景目标</strong>
        <div class="sk-field">
          <b>技能名称</b
          ><el-input v-model="name" aria-label="技能名称" maxlength="128" :disabled="!!busy" />
        </div>
        <div class="sk-field">
          <b>技能标识</b
          ><el-input v-model="id" aria-label="技能标识" maxlength="64" :disabled="!!busy" />
          <small :class="{ bad: !validSkillId(id) }"
            >小写字母、数字和单个短横线。请使用独立标识。</small
          >
        </div>
        <div class="sk-field">
          <b>用自然语言描述要做的事</b
          ><el-input
            v-model="goal"
            aria-label="启动技能目标"
            type="textarea"
            :rows="3"
            maxlength="2000"
            :disabled="!!busy"
            placeholder="如读取 Wiki，缺少 Jira 时跳过，根据画像输出符合前端规范的原型。"
          />
        </div>
        <details>
          <summary>查看并精简场景摘要 · {{ length }} / 6000 字符</summary>
          <el-input
            v-model="context"
            type="textarea"
            aria-label="模型可见场景摘要"
            :rows="5"
            :disabled="!!busy"
          />
          <el-button size="small" :disabled="!!busy" @click="context = outline(scene)"
            >重新提取当前流程</el-button
          >
        </details>
        <small v-if="length > 6000" class="bad">请先精简场景摘要。</small>
        <small v-if="enabled"
          >AI 起草会发送目标、标识、摘要与「{{ role }}」的候选能力名和编号。请移除敏感信息。</small
        >
        <small v-else
          >当前未配置设计模型，可使用场景模板或直接手写。导出由 Hub 服务处理，不调用模型。</small
        >
        <div class="sk-row">
          <el-button :disabled="!!busy || !valid || length > 6000" @click="run('template')"
            >按场景套用模板</el-button
          >
          <el-button
            type="primary"
            :icon="MagicStick"
            :disabled="!!busy || !aiReady"
            :loading="busy === 'ai'"
            @click="run('ai')"
            >AI 起草</el-button
          >
        </div>
      </section>
      <section>
        <strong>2　审阅 SKILL.md</strong>
        <el-input
          v-model="body"
          type="textarea"
          aria-label="技能 Markdown 正文"
          :rows="15"
          :maxlength="12000"
          show-word-limit
          :disabled="!!busy"
          placeholder="支持手写 Markdown，或从左侧生成。写清启动条件、依据、缺失信息处理和交付格式。具体步骤与权限由画布配置。"
        />
        <small
          >可直接写正文。若带 YAML 头，仅允许 name 和 description，name
          必须等于技能标识。请勿放入令牌或真实业务数据。</small
        >
        <div class="sk-path">
          <b>3　复用到 Hub</b>
          <p>
            下载 ZIP → 解压至 GitLab 技能源 → Hub 同步并审核 → 角色装配并发布 →
            开始节点刷新并选择技能。
          </p>
          <small
            >导出不会自动注册或替换当前入口。草稿只保留在本次编辑页面，切换场景前请先下载。</small
          >
        </div>
      </section>
    </div>
    <template #footer
      ><div class="sk-foot">
        <small role="status" :class="{ bad: error }">{{ error || notice }}</small>
        <el-button @click="visible = false" :disabled="!!busy">返回画布</el-button>
        <el-button
          :icon="Download"
          type="primary"
          :loading="busy === 'zip'"
          :disabled="!!busy || !valid || !body.trim() || body.length > 12000"
          @click="run('zip')"
          >下载技能 ZIP</el-button
        >
      </div></template
    >
  </el-dialog>
</template>
<style scoped>
.sk-body {
  display: grid;
  grid-template-columns: minmax(0, 0.91fr) minmax(0, 1.1fr);
  gap: 25px;
  max-height: 66dvh;
  overflow: auto;
  padding: 3px 10px 4px 1px;
  line-height: 1.6;
  color: var(--ds-ink);
  scrollbar-width: thin;
}
section,
.sk-field {
  display: grid;
  align-content: start;
  grid-auto-rows: max-content;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
  font-size: 13px;
  min-width: 0;
}
strong {
  font-size: 15px;
  color: var(--ds-ink);
}
.sk-field {
  gap: 5px;
}
.sk-body small,
.sk-foot small {
  font-size: 12px;
  color: var(--ds-sub);
  line-height: 1.7;
  overflow-wrap: anywhere;
}
.sk-body small.bad,
.sk-foot small.bad {
  color: var(--ds-danger);
  margin: 0;
}
.sk-row,
.sk-foot {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
summary {
  cursor: pointer;
  color: var(--ds-forest);
  margin-bottom: 5px;
}
.sk-path {
  background: var(--ds-wash);
  border-radius: 10px;
  padding: 12px 14px;
}
p {
  margin: 6px 0;
}
.sk-foot {
  width: 100%;
  justify-content: flex-end;
}
.sk-foot small {
  margin-right: auto;
  flex: 1 1 240px;
  text-align: left;
}
@media (max-width: 680px) {
  .sk-body {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
