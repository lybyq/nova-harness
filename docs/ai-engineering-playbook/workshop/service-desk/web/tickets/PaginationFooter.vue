<script setup lang="ts">
/** 分页只发意图，由容器修改查询并触发加载。 */
defineProps<{ page: number; pages: number; total: number; loading: boolean }>();
defineEmits<{ change: [page: number] }>();
</script>
<template><footer class="pagination"><span>共 {{ total }} 条 · 第 {{ page }} / {{ pages }} 页</span><div><button class="secondary" :disabled="page <= 1 || loading" @click="$emit('change',page-1)">上一页</button><button class="secondary" :disabled="page >= pages || loading" @click="$emit('change',page+1)">下一页</button></div></footer></template>
<style scoped>.pagination{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:20px;font-size:12px;color:#64748b}.pagination button{margin-left:8px}</style>
