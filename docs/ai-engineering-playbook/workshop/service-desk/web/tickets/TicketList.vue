<script setup lang="ts">
/** 列表以 props 显示结果，以事件发起操作；不直接修改工单。 */
import type { Ticket } from '../../shared/contracts.js';
defineProps<{ tickets: readonly Ticket[]; loading: boolean; error: string; readonly: boolean; writing: boolean }>();
defineEmits<{ retry: []; move: [ticket: Ticket, status: string]; inspect: [ticket: Ticket] }>();
const labels = { OPEN: '待处理', IN_PROGRESS: '处理中', DONE: '已完成' };
</script>
<template>
  <section aria-label="工单列表" :aria-busy="loading">
    <p v-if="error" class="alert" role="alert">{{ error }} <button class="link" @click="$emit('retry')">重试</button></p>
    <p v-else-if="loading" class="empty" role="status">正在加载工单…</p>
    <p v-else-if="!tickets.length" class="empty">没有匹配工单，请调整筛选或创建一条。</p>
    <div v-else class="table-wrap"><table><thead><tr><th>工单</th><th>优先级</th><th>状态</th><th>版本</th><th>操作</th></tr></thead><tbody>
      <tr v-for="ticket in tickets" :key="ticket.id"><td><strong>{{ ticket.title }}</strong><small>{{ ticket.description }}</small></td><td>{{ ticket.priority === 'HIGH' ? '高' : '普通' }}</td><td><span class="status" :data-status="ticket.status">{{ labels[ticket.status] }}</span></td><td>v{{ ticket.version }}</td><td class="actions"><button class="link" @click="$emit('inspect',ticket)">审计</button><button v-if="ticket.status !== 'DONE'" :disabled="readonly || writing" class="link" @click="$emit('move',ticket,ticket.status === 'OPEN' ? 'IN_PROGRESS' : 'DONE')">{{ ticket.status === 'OPEN' ? '开始处理' : '完成工单' }}</button></td></tr>
    </tbody></table></div>
  </section>
</template>
<style scoped>.table-wrap{overflow:auto;margin-top:20px}table{border-collapse:collapse;width:100%;font-size:13px}th,td{padding:16px 12px;text-align:left;border-bottom:1px solid #edf0f5}th{color:#64748b;font-size:11px}td:first-child{min-width:230px}small{display:block;color:#64748b;max-width:400px;line-height:1.6;margin-top:6px}.actions{white-space:nowrap}.status{border-radius:5px;padding:4px 7px;font-size:11px;white-space:nowrap;background:#eef2f7;color:#5d6b7f}.status[data-status=IN_PROGRESS]{background:#eaf0ff;color:#3451b2}.status[data-status=DONE]{background:#e4f5ed;color:#16764c}.empty{padding:55px 15px;text-align:center;color:#64748b}</style>
