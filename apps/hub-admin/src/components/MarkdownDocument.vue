<script setup lang="ts">
import { computed } from 'vue';
import { renderMarkdown } from '../utils/markdown';

const props = defineProps<{ content: string }>();
const html = computed(() => renderMarkdown(props.content));
</script>

<template>
  <!-- 只渲染关闭原始 HTML 和危险 URL 的解析结果，不渲染来源 HTML。 -->
  <div class="markdown-document" v-html="html" />
</template>

<style scoped>
.markdown-document {
  color: var(--text, #343b36);
  font-size: 14px;
  line-height: 1.8;
  overflow-wrap: anywhere;
}
.markdown-document :deep(h1) {
  margin: 28px 0 16px;
  font-size: 28px;
  line-height: 1.3;
}
.markdown-document :deep(h2) {
  margin: 28px 0 14px;
  padding-bottom: 9px;
  border-bottom: 1px solid #e8ece9;
  font-size: 22px;
  line-height: 1.4;
}
.markdown-document :deep(h3) {
  margin: 22px 0 10px;
  font-size: 17px;
}
.markdown-document :deep(p) {
  margin: 12px 0;
}
.markdown-document :deep(ul),
.markdown-document :deep(ol) {
  padding-left: 24px;
}
.markdown-document :deep(li + li) {
  margin-top: 5px;
}
.markdown-document :deep(a) {
  color: var(--accent, #18794e);
  text-decoration: underline;
  text-underline-offset: 3px;
}
.markdown-document :deep(pre) {
  padding: 18px;
  overflow-x: auto;
  border: 1px solid #e1e7e2;
  border-radius: 8px;
  background: #f5f8f5;
  white-space: pre;
}
.markdown-document :deep(code) {
  padding: 2px 5px;
  border-radius: 4px;
  background: #f0f4f0;
  font-family: 'Cascadia Code', monospace;
  font-size: 12px;
}
.markdown-document :deep(pre code) {
  padding: 0;
  background: transparent;
}
.markdown-document :deep(blockquote) {
  margin: 18px 0;
  padding: 1px 16px;
  color: #69736b;
  border-left: 3px solid #b9d7c2;
  background: #f7faf7;
}
.markdown-document :deep(table) {
  display: block;
  width: 100%;
  overflow-x: auto;
  border-collapse: collapse;
  font-size: 13px;
}
.markdown-document :deep(th),
.markdown-document :deep(td) {
  padding: 10px 14px;
  border: 1px solid #e1e7e2;
  text-align: left;
}
.markdown-document :deep(th) {
  background: #f5f8f5;
}
.markdown-document :deep(hr) {
  margin: 24px 0;
  border: 0;
  border-top: 1px solid #e1e7e2;
}
.markdown-document :deep(.markdown-image-note) {
  color: #758079;
  font-size: 12px;
}
</style>
