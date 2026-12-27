<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { Search, Plus, Delete } from '@element-plus/icons-vue';
import type { RoleProfile } from '@nova-cbb/harness-contracts';
import { uid, categories, type RoleRow } from './model';
import type { Capability } from '../../types';
import RolePracticePacks from './RolePracticePacks.vue';
const role = defineModel<RoleProfile>({ required: true });
const props = defineProps<{ roles: RoleRow[]; catalog: Capability[]; readonly: boolean }>();
const levels = {
  required: '必需',
  recommended: '推荐',
  optional: '可选',
  denied: '禁用',
  none: '未选',
};
type Level = keyof typeof levels;
const categoriesList = Object.entries(categories);
const selected = shallowRef('all'),
  query = shallowRef(''),
  page = shallowRef(1);
const availableParents = computed(() => props.roles.filter((r) => r.id !== role.value.metadata.id));
const chosen = computed(() => {
  const result = new Map<string, Level>();
  for (const l of ['optional', 'recommended', 'required'] as const)
    for (const c of role.value.capabilities[l]) result.set(c.id, l);
  for (const id of role.value.capabilities.denied) result.set(id, 'denied');
  return result;
});
const source = computed(() => {
  const ids = new Set(props.catalog.map((x) => x.id));
  return [
    ...props.catalog,
    ...[...chosen.value.keys()]
      .filter((id) => !ids.has(id))
      .map((id) => ({
        id,
        type: 'missing',
        displayName: '目录缺失',
        description: '请修复来源或移除该能力。',
      })),
  ];
});
const filtered = computed(() =>
  source.value.filter(
    (c) =>
      (selected.value === 'all' ||
        (selected.value === 'chosen' ? chosen.value.has(c.id) : c.type === selected.value)) &&
      (c.displayName + ' ' + c.id + ' ' + c.description)
        .toLowerCase()
        .includes(query.value.trim().toLowerCase()),
  ),
);
const listed = computed(() => filtered.value.slice(0, page.value * 15));
const groups = computed(() =>
  categoriesList.map(([id, label]) => ({
    id,
    label,
    count: props.catalog.filter(
      (c) => c.type === id && chosen.value.has(c.id) && chosen.value.get(c.id) !== 'denied',
    ).length,
  })),
);
const agents = computed(() =>
  props.catalog.filter(
    (c) => c.type === 'agent' && chosen.value.has(c.id) && chosen.value.get(c.id) !== 'denied',
  ),
);
function details(id: string) {
  const c = role.value.capabilities;
  return [...c.required, ...c.recommended, ...c.optional].find((x) => x.id === id);
}
function setLevel(id: string, level: Level) {
  const item = details(id) ?? { id, range: '*', reason: '', configuration: {} };
  const c = role.value.capabilities;
  for (const l of ['required', 'recommended', 'optional'] as const)
    c[l] = c[l].filter((x) => x.id !== id);
  c.denied = c.denied.filter((x) => x !== id);
  if (level === 'denied') c.denied.push(id);
  else if (level !== 'none') c[level].push(item);
}
function setAgent(id: string | undefined) {
  if (id) role.value.runtime.defaultAgent = id;
  else delete role.value.runtime.defaultAgent;
}
</script>
<template>
  <div class="design-hint">
    角色定义可用能力。先为角色选配至少一项 Skill
    并发布，再到场景选定入口技能、每步授权和研发实践。Agent 与 Hook 随角色装配。
  </div>
  <div class="role-map">
    <div>
      <b>{{ role.metadata.displayName || '新角色' }}</b
      ><small>直接配置 · 不含继承</small>
    </div>
    <div class="role-types">
      <button
        v-for="g in groups"
        :key="g.id"
        :aria-pressed="selected === g.id"
        :class="{ uses: g.count }"
        @click="
          selected = selected === g.id ? 'all' : g.id;
          query = '';
          page = 1;
        "
      >
        {{ g.label }} <b>{{ g.count }}</b>
      </button>
    </div>
  </div>
  <RolePracticePacks
    :role="role"
    :roles="roles"
    :readonly="readonly"
    :catalog="catalog"
    @add="(ids) => ids.forEach((id) => setLevel(id, 'optional'))"
  />
  <div class="form-2">
    <label
      >继承已发布角色<el-select
        v-model="role.extends"
        :disabled="readonly"
        filterable
        multiple
        clearable
        placeholder="可选，沿用父角色能力"
        ><el-option
          v-for="r in availableParents"
          :key="r.id"
          :value="r.id"
          :label="r.displayName" /></el-select
    ></label>
    <label
      >默认 Agent<el-select
        :model-value="role.runtime.defaultAgent"
        :disabled="readonly"
        filterable
        allow-create
        clearable
        placeholder="按运行时选择"
        @change="setAgent"
        ><el-option
          v-for="a in agents"
          :key="a.id"
          :value="a.id"
          :label="a.displayName" /></el-select
    ></label>
  </div>
  <div class="section-title">
    <b
      >能力装配 <small>{{ chosen.size }}</small></b
    ><el-input
      v-model="query"
      clearable
      :prefix-icon="Search"
      placeholder="按能力名、描述查找"
      @input="page = 1"
    />
  </div>
  <div class="filter-row">
    <button
      v-for="[id, label] in [
        ['all', '全部'],
        ['chosen', '已配置'],
      ]"
      :key="id"
      :class="{ picked: selected === id }"
      @click="
        selected = id!;
        page = 1;
      "
    >
      {{ label }}
    </button>
  </div>
  <p class="fine">
    必需与推荐参与默认解析，可选项可由场景按需启用。禁用项优先。点击已选名称可编辑版本和用途。
  </p>
  <div class="caps">
    <div v-for="c in listed" :key="c.id" class="cap-row">
      <span class="kind-cap" :class="c.type">{{ c.type.toUpperCase() }}</span>
      <details v-if="details(c.id)" class="detail">
        <summary>
          {{ c.displayName }} <small>{{ c.id }}</small>
        </summary>
        <div class="form-2">
          <label
            >版本范围<el-input
              :disabled="readonly"
              v-model="details(c.id)!.range"
              size="small" /></label
          ><label
            >用途<el-input :disabled="readonly" v-model="details(c.id)!.reason" size="small"
          /></label>
        </div>
      </details>
      <div v-else class="detail">
        <strong>{{ c.displayName }}</strong
        ><small>{{ c.id }}</small>
      </div>
      <el-select
        :model-value="chosen.get(c.id) ?? 'none'"
        :disabled="readonly"
        :aria-label="c.id + ' 等级'"
        @change="(level: Level) => setLevel(c.id, level)"
      >
        <el-option v-for="(title, id) in levels" :key="id" :label="title" :value="id"
      /></el-select>
    </div>
  </div>
  <el-button v-if="listed.length < filtered.length" text type="primary" @click="page++"
    >加载更多 · 还剩 {{ filtered.length - listed.length }} 项</el-button
  >
  <p v-if="!listed.length" class="fine">没有匹配能力。可在能力市场中检查来源和同步状态。</p>
  <details class="more">
    <summary>权限与运行时 · {{ role.permissions.length }} 条规则</summary>
    <div :inert="readonly">
      <label>运行时标识<el-input v-model="role.runtime.default" /></label>
      <div v-for="(p, i) in role.permissions" :key="p.id" class="permission">
        <el-select v-model="p.effect" aria-label="权限策略"
          ><el-option label="允许" value="allow" /><el-option label="拒绝" value="deny" /><el-option
            label="需人工批准"
            value="requireApproval"
        /></el-select>
        <el-input v-model="p.action" placeholder="动作" /><el-input
          v-model="p.resource"
          placeholder="资源"
        /><el-checkbox v-model="p.enforced">强制</el-checkbox
        ><el-button :icon="Delete" aria-label="删除规则" @click="role.permissions.splice(i, 1)" />
      </div>
      <el-button
        :icon="Plus"
        @click="
          role.permissions.push({
            id: uid('rule'),
            effect: 'deny',
            action: '',
            resource: '*',
            enforced: true,
            conditions: {},
          })
        "
        >添加规则</el-button
      >
    </div>
  </details>
</template>
