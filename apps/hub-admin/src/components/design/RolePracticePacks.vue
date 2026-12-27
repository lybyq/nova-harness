<script setup lang="ts">
import { computed, ref } from 'vue';
import type { RoleProfile } from '@nova-cbb/harness-contracts';
import type { RoleRow } from './model';
import {
  intents,
  intentLabels,
  methods,
  packFor,
  packCandidates,
  coveredLevels,
  type CatalogEntry,
  type Intent,
  type StandardSkill,
} from './workflow-presets';
const props = defineProps<{
  role: RoleProfile;
  roles: RoleRow[];
  catalog: CatalogEntry[];
  readonly: boolean;
}>();
const emit = defineEmits<{ add: [ids: StandardSkill[]] }>();
const selected = ref<Intent[]>([]);
const coverage = computed(() => coveredLevels(props.role, props.roles));
const candidates = computed(() =>
  packCandidates(
    [...new Set(selected.value.flatMap(packFor))],
    props.catalog,
    coverage.value.levels,
  ),
);
const additions = computed(() =>
  candidates.value.filter((item) => !item.issue).map((item) => item.id),
);
function apply() {
  if (props.readonly || !additions.value.length || coverage.value.missing.size) return;
  emit('add', additions.value);
}
</script>
<template>
  <details class="role-packs">
    <summary>实践技能包 <small>按业务方向批量添加 · 可多选</small></summary>
    <div class="packs">
      <label v-for="id of intents" :key="id" class="pack-option"
        ><input v-model="selected" type="checkbox" :value="id" />{{ intentLabels[id] }}</label
      >
    </div>
    <div class="pack-results" v-if="selected.length">
      <div v-for="item of candidates" :key="item.id">
        <div>
          <b>{{ methods[item.id][0] }}</b
          ><small>{{ item.id }}</small>
        </div>
        <span :class="{ missing: item.issue && item.issue !== '已配置' }">{{
          item.issue || '可添加'
        }}</span>
      </div>
    </div>
    <p v-if="coverage.missing.size" class="missing">
      父角色不可用，请先检查 {{ [...coverage.missing].join('、') }}。
    </p>
    <div class="pack-foot">
      <small
        >{{
          readonly ? '先点「编辑新版本」再添加。' : ''
        }}只将已登记的技能设为可选。已配置、继承和禁用项保持原样。缺失时请先在来源与同步中登记。</small
      >
      <el-button
        type="primary"
        :disabled="readonly || !additions.length || !!coverage.missing.size"
        @click="apply"
        >添加 {{ additions.length }} 项可选技能</el-button
      >
    </div>
  </details>
</template>
<style scoped lang="scss">
.role-packs {
  border-block: 1px solid var(--ds-border);
  padding: 14px 0;
  font-size: 13px;
}
.role-packs summary small {
  margin-left: 10px;
}
.packs,
.pack-foot,
.pack-results > div {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}
.packs {
  margin: 16px 0;
  gap: 12px 22px;
}
.packs label.pack-option {
  flex-direction: row;
  align-items: center;
  cursor: pointer;
  font-weight: 500;
}
.packs input {
  width: 15px;
  height: 15px;
  margin: 0;
  accent-color: var(--ds-forest);
}
.pack-results {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 255px), 1fr));
  gap: 8px 18px;
  padding: 12px;
  background: var(--ds-soft);
  border-radius: 9px;
  margin-bottom: 12px;
}
.pack-foot,
.pack-results > div {
  justify-content: space-between;
}
.pack-results small {
  display: block;
  line-height: 1.6;
}
.pack-results span {
  font-size: 12px;
  color: var(--ds-good);
}
.role-packs .missing {
  color: var(--ds-amber);
}
.pack-foot small {
  flex: 1 1 270px;
  line-height: 1.65;
}
</style>
