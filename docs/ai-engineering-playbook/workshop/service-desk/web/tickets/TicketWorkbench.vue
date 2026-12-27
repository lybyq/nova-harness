<script setup lang="ts">
/** 功能容器只组合视图与动作，查询与变更规则交给 composable／后端。 */
import { shallowRef, watch } from 'vue';
import TicketFilters from './TicketFilters.vue';
import TicketList from './TicketList.vue';
import TicketCreateForm from './TicketCreateForm.vue';
import PaginationFooter from './PaginationFooter.vue';
import { createTicketApi } from './api.js';
import { useTickets } from './useTickets.js';
import type { Audit, Ticket } from '../../shared/contracts.js';
const session = shallowRef('demo-alice');
const api = createTicketApi(() => session.value);
const { query, page, loading, writing, error, feedback, savedCount, pages, load, create, move } = useTickets(api, session);
const auditTitle = shallowRef('');
const auditRows = shallowRef<Audit[]>([]);
const auditError = shallowRef('');
let auditSequence = 0;
watch(session, () => { ++auditSequence; auditRows.value = []; auditTitle.value = ''; auditError.value = ''; });
/** @param ticket 所选工单；过期审计响应不能污染新账号。 */
async function inspect(ticket: Ticket) {
  const current = ++auditSequence;
  auditTitle.value = ticket.title; auditRows.value = []; auditError.value = '';
  try { const rows = await api.audits(ticket.id); if (current === auditSequence) auditRows.value = rows; }
  catch (reason) { if (current === auditSequence) auditError.value = reason instanceof Error ? reason.message : '审计加载失败'; }
}
</script>
<template>
  <div class="workspace">
    <header class="app-header"><a class="app-brand" href="#">N / SERVICE DESK</a><span class="demo-badge">本地教学 · 非生产登录</span><label class="account">教学账号<select v-model="session" aria-label="教学账号" :disabled="writing"><option value="demo-alice">Alice · alpha · 可写</option><option value="demo-bob">Bob · alpha · 只读</option><option value="demo-ivy">Ivy · beta · 可写</option></select></label></header>
    <main class="work-main"><div class="page-heading"><div><span class="overline">TEAM OPERATIONS</span><h1>企业工单协作中心</h1><p>从需求到处理结果，每一次变化都有记录。</p></div><span class="scope-chip">{{ session === 'demo-ivy' ? 'BETA' : 'ALPHA' }} 项目空间</span></div>
      <div class="work-grid"><section class="panel"><div class="panel-title"><h2>全部工单</h2><span>筛选 · 分页 · 版本控制</span></div><TicketFilters v-model:q="query.q" v-model:status="query.status" @refresh="load" /><p v-if="feedback" class="notice" role="status">{{ feedback }}</p><TicketList :tickets="page.items" :loading="loading" :error="error" :readonly="session === 'demo-bob'" :writing="writing" @retry="load" @move="move" @inspect="inspect" /><PaginationFooter :page="query.page" :pages="pages" :total="page.total" :loading="loading" @change="query.page=$event" /></section>
      <aside class="panel"><TicketCreateForm :key="session" :busy="writing" :readonly="session === 'demo-bob'" :saved-count="savedCount" @submit="create" /></aside></div>
      <section v-if="auditTitle" class="panel audit-panel"><h2>审计 · {{ auditTitle }}</h2><p v-if="auditError" role="alert">{{ auditError }}</p><p v-else-if="!auditRows.length" class="muted">暂无审计记录；教学种子数据不伪造历史。</p><ol><li v-for="row in auditRows" :key="row.id"><strong>{{ row.action }}</strong> · {{ row.actorId }} · {{ row.createdAt }}</li></ol></section>
    </main><footer class="app-footer">Vue 3 + TypeScript / NestJS + SQLite · 工程化实训项目，不是生产系统。</footer>
  </div>
</template>
