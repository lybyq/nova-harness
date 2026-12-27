<script setup lang="ts">
/** 创建表单自己维护草稿；仅成功后重置，网络失败后同内容沿用同一幂等键。 */
import { reactive, shallowRef, watch } from 'vue';
import type { CreateTicket } from '../../shared/contracts.js';
const props = defineProps<{ busy: boolean; readonly: boolean; savedCount: number }>();
const emit = defineEmits<{ submit: [draft: CreateTicket] }>();
const draft = reactive({ title: '', description: '', priority: 'NORMAL' as 'NORMAL' | 'HIGH' });
const validation = shallowRef('');
let requestKey = crypto.randomUUID();
watch(() => JSON.stringify(draft), () => { requestKey = crypto.randomUUID(); }, { flush: 'sync' });
watch(() => props.savedCount, () => { draft.title = ''; draft.description = ''; draft.priority = 'NORMAL'; validation.value = ''; });
/** 校验可见业务输入，服务端仍需独立校验。 */
function submit() {
  if (props.busy || props.readonly) return;
  if (draft.title.trim().length < 3 || draft.description.trim().length < 5) { validation.value = '标题至少 3 字，描述至少 5 字'; return; }
  validation.value = '';
  emit('submit', { title: draft.title.trim(), description: draft.description.trim(), priority: draft.priority, requestKey });
}
</script>
<template>
  <form aria-label="创建工单" @submit.prevent="submit">
    <h2>创建工单</h2><p class="muted">描述问题，留下可追踪的工作记录。</p>
    <label>标题<input v-model="draft.title" aria-label="工单标题" maxlength="80" :disabled="readonly || busy" placeholder="例如：知识库搜索返回空结果" /></label>
    <label>详细描述<textarea v-model="draft.description" aria-label="详细描述" maxlength="2000" :disabled="readonly || busy" rows="5" placeholder="当前行为、期望结果、复现步骤" /></label>
    <label>优先级<select v-model="draft.priority" aria-label="优先级" :disabled="readonly || busy"><option value="NORMAL">普通</option><option value="HIGH">高</option></select></label>
    <p v-if="validation" role="alert" class="alert">{{ validation }}</p>
    <p v-if="readonly" class="muted">当前账号只读，后端也会拒绝写入。</p>
    <button class="primary full" type="submit" :disabled="busy || readonly">{{ busy ? '正在提交…' : '创建工单' }}</button>
  </form>
</template>
<style scoped>form{display:grid;gap:14px}h2{margin:0;font-size:17px}.muted{font-size:12px;margin:0}.full{width:100%;margin-top:6px}</style>
