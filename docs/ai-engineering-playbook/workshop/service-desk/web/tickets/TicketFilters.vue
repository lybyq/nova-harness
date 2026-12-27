<script setup lang="ts">
/** 筛选栏只编辑查询输入，不请求接口。 */
const q = defineModel<string>('q', { required: true });
const status = defineModel<string>('status', { required: true });
defineEmits<{ refresh: [] }>();
</script>
<template>
  <div class="filters">
    <label class="search-label">搜索工单<input v-model="q" aria-label="搜索工单" maxlength="80" placeholder="输入标题关键词" /></label>
    <label>状态<select v-model="status" aria-label="工单状态"><option value="ALL">全部状态</option><option value="OPEN">待处理</option><option value="IN_PROGRESS">处理中</option><option value="DONE">已完成</option></select></label>
    <button class="secondary" @click="$emit('refresh')">刷新列表</button>
  </div>
</template>
<style scoped>.filters{display:flex;gap:14px;align-items:end}.search-label{flex:1}@media(max-width:650px){.filters{flex-wrap:wrap}.search-label{flex-basis:100%}}</style>
