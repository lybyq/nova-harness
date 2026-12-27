<script setup lang="ts">
import { computed } from 'vue';
import { ArrowRight, Operation } from '@element-plus/icons-vue';
import type { Scenario } from './model';
import { practiceKeys, practiceStatus, practiceBrief, type Practice } from './practices';
const props = defineProps<{ scene: Scenario }>();
const emit = defineEmits<{ workflow: []; configure: [key: Practice] }>();
const choices = computed(() =>
  practiceKeys.map((key) => ({ key, ...practiceStatus(props.scene, key) })),
);
</script>

<template>
  <section class="method-bar" aria-label="场景研发实践">
    <div class="method-actions">
      <button class="method-start" type="button" @click="emit('workflow')">
        <b
          ><el-icon><Operation /></el-icon> 按业务装配</b
        >
      </button>
      <button class="method-start" type="button" @click="emit('configure', 'sdd')">
        配置研发实践 <el-icon><ArrowRight /></el-icon>
      </button>
    </div>
    <button
      v-for="item in choices"
      :key="item.key"
      type="button"
      class="method-choice"
      :class="{ on: item.active }"
      :aria-label="
        '配置 ' +
        item.key.toUpperCase() +
        '，' +
        (item.active ? '已启用' : '未启用') +
        '，' +
        item.status
      "
      @click="emit('configure', item.key)"
    >
      <b
        >{{ item.key.toUpperCase() }} <span>{{ item.active ? '已启用' : '未启用' }}</span>
        <el-icon><ArrowRight /></el-icon>
      </b>
      <small>{{ practiceBrief[item.key] }}</small>
      <span
        class="method-status"
        :class="{
          attention: (item.active && item.missing.length) || (!item.active && item.existing.length),
        }"
        >{{ item.status }}</span
      >
    </button>
  </section>
</template>
<style scoped lang="scss">
.method-bar .method-actions {
  display: grid;
  align-content: center;
  background: var(--ds-wash);
  padding: 5px 0;
}
.method-bar .method-actions .method-start {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 6px 7px;
  font-size: 13px;
}
.method-bar .method-actions .method-start b {
  font-size: 14px;
}
@container flow (max-width:650px) {
  .method-bar .method-actions {
    grid-column: 1/-1;
    display: flex;
    justify-content: space-evenly;
    flex-wrap: wrap;
  }
}
.method-bar {
  display: grid;
  grid-template-columns: minmax(136px, 0.8fr) repeat(3, minmax(0, 1fr));
  align-items: stretch;
  border: 1px solid var(--ds-border);
  border-radius: 11px;
  margin: 0 0 14px;
  overflow: hidden;
  background: var(--ds-paper);
  button {
    display: grid;
    align-content: center;
    text-align: left;
    gap: 2px;
    padding: 10px clamp(10px, 1.5cqi, 20px);
    border: none;
    background: transparent;
    color: var(--ds-ink);
    font-size: 14px;
    &:hover {
      background: var(--ds-wash);
    }
    &:focus-visible {
      outline-offset: -3px;
    }
  }
  .method-start {
    background: var(--ds-wash);
    color: var(--ds-forest);
    gap: 5px;
    b {
      justify-content: start;
    }
    .el-icon {
      font-size: 18px;
    }
    &:hover {
      background: var(--ds-tint);
    }
  }
  b {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .method-choice {
    border-inline-start: 1px solid var(--ds-border);
    b span {
      font-size: 11px;
      font-weight: 500;
      color: var(--ds-sub);
    }
    .el-icon {
      font-size: 13px;
      margin-left: auto;
      color: var(--ds-sub);
    }
    &.on b span {
      color: var(--ds-good);
    }
    &.on b span::before {
      display: inline-block;
      content: '';
      height: 6px;
      width: 6px;
      border-radius: 50%;
      background: currentColor;
      margin: 0 5px 1px 0;
    }
  }
  small,
  .method-status {
    font-size: 12px;
    line-height: 1.45;
    color: var(--ds-sub);
  }
  .method-status {
    font-size: 11px;
  }
  .attention {
    color: var(--ds-amber);
  }
}
@container flow (max-width:650px) {
  .method-bar {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    .method-start {
      grid-column: 1/-1;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
    }
    .method-choice {
      padding: 8px;
      align-content: start;
    }
    .method-choice:nth-child(2) {
      border: 0;
    }
    .method-choice b {
      flex-wrap: wrap;
      gap: 2px 5px;
    }
    .method-choice .el-icon {
      display: none;
    }
    small {
      font-size: 11px;
    }
  }
}
</style>
