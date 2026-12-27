<script setup lang="ts">
import {
  Box,
  Connection,
  DataAnalysis,
  DocumentChecked,
  Grid,
  List,
  Monitor,
  Search,
  SetUp,
} from '@element-plus/icons-vue';
import { computed, onMounted, shallowRef } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useHubApi } from '../composables/useHubApi';
import { authenticationRequired, setAuthorization } from '../composables/useHubApi';
import { ElMessageBox } from 'element-plus';

async function connect() {
  const answer = await ElMessageBox.prompt(
    '凭据仅保留在当前页面内存中。请使用管理员授权或由内网网关完成认证。',
    '连接 Hub',
    {
      inputType: 'password',
      inputPlaceholder: '管理令牌',
      confirmButtonText: '连接',
      cancelButtonText: '取消',
      inputPattern: /^[!-~]+$/,
      inputErrorMessage: '请输入有效令牌',
    },
  ).catch(() => undefined);
  if (answer) {
    setAuthorization(answer.value);
    window.dispatchEvent(new Event('nova-hub-reconnect'));
  }
}

const route = useRoute();
const router = useRouter();
const { request } = useHubApi();
const query = shallowRef(typeof route.query.q === 'string' ? route.query.q : '');
const hubStatus = shallowRef<'checking' | 'online' | 'offline'>('checking');
const isCatalogRoute = computed(() => route.path.startsWith('/catalog'));

/** 从顶栏进入统一能力搜索，并把搜索词写入 URL 以支持复制链接与浏览器回退。 */
async function submitSearch(): Promise<void> {
  const value = query.value.trim();
  await router.push({ path: '/catalog', query: value ? { q: value } : {} });
}

/** 顶栏仅进行轻量健康探测，不触发来源同步或 Runtime 深度检查。 */
async function checkHealth(): Promise<void> {
  try {
    await request('/health');
    hubStatus.value = 'online';
  } catch {
    hubStatus.value = 'offline';
  }
}

onMounted(checkHealth);
</script>

<template>
  <div class="app-shell">
    <header class="site-header">
      <RouterLink class="brand" to="/catalog" aria-label="返回 Harness Hub 能力市场">
        <span class="brand-mark"><Box /></span>
        <span class="brand-name">Harness <strong>Hub</strong></span>
      </RouterLink>

      <nav class="primary-nav" aria-label="主导航">
        <RouterLink to="/catalog" :class="{ active: isCatalogRoute }">
          <el-icon><Grid /></el-icon><span>能力市场</span>
        </RouterLink>
        <RouterLink to="/design" aria-label="工作设计"
          ><el-icon><SetUp /></el-icon><span>工作设计</span></RouterLink
        >
        <RouterLink to="/overview" aria-label="运行总览"
          ><el-icon><DataAnalysis /></el-icon><span>运行总览</span></RouterLink
        >
        <el-dropdown trigger="click" popper-class="governance-menu">
          <button class="governance-trigger">
            <el-icon><Monitor /></el-icon><span>治理中心</span><i />
          </button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item @click="router.push('/sources')">
                <el-icon><Connection /></el-icon>来源与同步
              </el-dropdown-item>
              <el-dropdown-item @click="router.push('/manifests')">
                <el-icon><DocumentChecked /></el-icon>Manifest 实验室
              </el-dropdown-item>
              <el-dropdown-item @click="router.push('/audit')">
                <el-icon><List /></el-icon>审计记录
              </el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </nav>

      <form
        v-if="!isCatalogRoute"
        class="header-search"
        role="search"
        @submit.prevent="submitSearch"
      >
        <el-input v-model="query" clearable placeholder="搜索能力...">
          <template #prefix
            ><el-icon><Search /></el-icon
          ></template>
        </el-input>
      </form>

      <div class="header-actions">
        <span :class="['hub-state', `hub-state--${hubStatus}`]">
          <i />{{
            hubStatus === 'online' ? 'Hub 在线' : hubStatus === 'offline' ? 'Hub 离线' : '连接中'
          }}
        </span>
      </div>
    </header>

    <main class="workspace">
      <div v-if="authenticationRequired" class="auth-notice">
        Hub 需要授权或当前权限不足。<el-button text type="primary" @click="connect"
          >连接 Hub</el-button
        >
      </div>
      <RouterView />
    </main>
  </div>
</template>
<style scoped>
.auth-notice {
  text-align: center;
  padding: 7px;
  background: #fff6dc;
  color: #71490b;
  font-size: 14px;
}
</style>
