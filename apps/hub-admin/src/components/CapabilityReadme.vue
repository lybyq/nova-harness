<script setup lang="ts">
import { computed, onBeforeUnmount, shallowRef, watch } from 'vue';
import { Refresh } from '@element-plus/icons-vue';
import { useHubApi } from '../composables/useHubApi';
import type { CapabilityReadme } from '../types';
import MarkdownDocument from './MarkdownDocument.vue';

const props = defineProps<{ capabilityId: string }>();
const { request } = useHubApi();
const document = shallowRef<CapabilityReadme>();
const loading = shallowRef(false);
const error = shallowRef('');
let pending: AbortController | undefined;
const originLabel = computed(() => {
  const value = document.value;
  if (!value) return '';
  if (value.source === 'npm') return value.ref ? `npm · 版本 ${value.ref}` : 'npm · 包级文档';
  return value.ref === 'HEAD'
    ? 'GitLab · 仓库默认引用'
    : `GitLab · 提交 ${value.ref?.slice(0, 12) ?? ''}`;
});

/**
 * 自动或手动读取当前能力文档；取消旧请求，避免快速切换后展示其他能力的 README。
 * @returns 文档加载完成或取消后结束，不将文档错误升级为整页“能力不存在”。
 */
async function load(): Promise<void> {
  pending?.abort();
  const controller = new AbortController();
  pending = controller;
  document.value = undefined;
  error.value = '';
  loading.value = true;
  try {
    const value = await request<CapabilityReadme>(
      `/capabilities/${encodeURIComponent(props.capabilityId)}/readme`,
      { signal: controller.signal },
    );
    if (!controller.signal.aborted) document.value = value;
  } catch (cause) {
    if (!controller.signal.aborted)
      error.value = cause instanceof Error ? cause.message : 'README 加载失败';
  } finally {
    if (pending === controller) loading.value = false;
  }
}

watch(
  () => props.capabilityId,
  () => void load(),
  { immediate: true },
);
onBeforeUnmount(() => pending?.abort());
</script>

<template>
  <section class="readme-panel" aria-label="能力 README" :aria-busy="loading">
    <header class="readme-panel__heading">
      <div>
        <span class="detail-section-kicker">DOCUMENTATION</span>
        <h2>{{ document?.path || 'README' }}</h2>
        <small v-if="document?.found">{{ originLabel }}</small>
      </div>
      <el-button text :icon="Refresh" :loading="loading" @click="load">重新读取</el-button>
    </header>
    <p v-if="loading" role="status" class="detail-lead">正在从能力来源读取 README…</p>
    <template v-else-if="error">
      <el-alert
        title="README 读取失败"
        :description="error"
        type="error"
        show-icon
        :closable="false"
      />
      <el-button class="readme-retry" plain @click="load">重试读取</el-button>
    </template>
    <template v-else-if="document?.found">
      <el-alert
        v-if="document.truncated"
        title="文档较长，当前展示前 256000 个字符"
        type="info"
        :closable="false"
      />
      <MarkdownDocument :content="document.content" />
    </template>
    <el-empty
      v-else
      description="该来源尚未返回 README；请在 GitLab 仓库或 npm 包中补充 README.md 后重新读取。"
      :image-size="72"
    />
  </section>
</template>

<style scoped>
.readme-panel__heading {
  display: flex;
  align-items: start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 20px;
}
.readme-panel__heading h2 {
  margin: 8px 0;
  font-size: 22px;
}
.readme-panel__heading small {
  color: var(--muted, #758079);
  font-size: 11px;
}
.readme-retry {
  margin-top: 14px;
}
</style>
