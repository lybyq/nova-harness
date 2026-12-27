<script setup lang="ts">
import { computed, nextTick, ref, useId } from 'vue';
import { ArrowRight, Plus, Delete } from '@element-plus/icons-vue';
import type { Scenario } from './model';
import LineList from './LineList.vue';
import './scene-criteria.scss';

const scene = defineModel<Scenario>({ required: true });
const props = defineProps<{ readonly: boolean }>();
defineEmits<{ configure: [] }>();
const uid = useId();
const practices = [
  ['sdd', 'SDD', '用 OpenSpec 明确规格和验收例'],
  ['tdd', 'TDD', '先写失败用例，再实现和重构'],
  ['aidd', 'AIDD', 'AI 辅助执行，人工复核证据'],
] as const;
const limits = [
  ['maxTurns', '最大轮次', 1, 500],
  ['timeoutMinutes', '超时分钟数', 1, 1440],
  ['maxRetries', '重试上限', 0, 10],
] as const;
const selectedPractices = computed(() =>
  practices.filter(([id]) => scene.value.practices.includes(id)),
);
const rulesIncomplete = computed(() => scene.value.rules.some((text) => !text.trim()));
const invalidLimits = computed(
  () =>
    scene.value.maxTurns < scene.value.steps.length ||
    limits.some(
      ([key, , min, max]) =>
        !Number.isInteger(scene.value[key]) || scene.value[key] < min || scene.value[key] > max,
    ),
);
const showRules = ref(props.readonly || rulesIncomplete.value);
const showLimits = ref(invalidLimits.value);
const ruleId = (index: number) => uid + '-rule-' + index;

async function addRule() {
  if (props.readonly || scene.value.rules.length >= 64) return;
  const index = scene.value.rules.push('') - 1;
  await nextTick();
  document.getElementById(ruleId(index))?.focus();
}
</script>
<template>
  <section class="scene-criteria" aria-label="交付与验收">
    <div class="sc-primary">
      <template v-if="readonly">
        <div class="sc-field">
          <strong>最终交付物</strong>
          <p class="sc-value">{{ scene.deliverable || '未设置' }}</p>
        </div>
        <div class="sc-field">
          <strong>审批职责</strong>
          <p class="sc-value">{{ scene.reviewer || '未设置' }}</p>
        </div>
      </template>
      <template v-else>
        <div class="sc-field">
          <label :for="uid + '-delivery'">最终交付物</label>
          <el-input
            :id="uid + '-delivery'"
            v-model="scene.deliverable"
            type="textarea"
            :autosize="{ minRows: 2, maxRows: 6 }"
            maxlength="2000"
            placeholder="如 合并请求、测试报告和回滚说明"
            aria-required="true"
          />
        </div>
        <div class="sc-field">
          <label :for="uid + '-reviewer'">审批职责</label>
          <el-input
            :id="uid + '-reviewer'"
            v-model="scene.reviewer"
            maxlength="128"
            placeholder="如 项目负责人"
            aria-required="true"
          />
          <small>填写负责验收的岗位或角色。实际审批权限由项目控制。</small>
        </div>
      </template>
    </div>

    <section class="sc-section" :aria-labelledby="uid + '-practices'">
      <div class="sc-heading">
        <strong :id="uid + '-practices'">实践与验收</strong>
        <el-button size="small" @click="$emit('configure')">选择与定制</el-button>
      </div>
      <p v-if="!selectedPractices.length" class="sc-value">暂未指定实践</p>
      <div v-for="[id, title, hint] in selectedPractices" :key="id" class="sc-selected">
        <b>{{ title }}</b
        ><span>{{ hint }}</span>
      </div>
      <small>可多选。打开定制面板设置规则、补充步骤，并查看项目中心需要的证据。</small>
    </section>

    <section class="sc-section">
      <button
        type="button"
        class="sc-toggle"
        :aria-expanded="showRules"
        :aria-controls="uid + '-rules'"
        @click="showRules = !showRules"
      >
        <strong>输入与规则</strong>
        <small :class="{ 'sc-warning': rulesIncomplete }">{{
          rulesIncomplete
            ? '有空白规则'
            : scene.inputs.length + ' 项输入 · ' + scene.rules.length + ' 条规则'
        }}</small>
        <el-icon><ArrowRight /></el-icon>
      </button>
      <div v-if="showRules" :id="uid + '-rules'" class="sc-body">
        <LineList
          v-model="scene.inputs"
          :disabled="readonly"
          label="所需输入"
          placeholder="如 业务需求"
        />
        <div class="sc-field">
          <strong>场景规则与例外</strong>
          <template v-if="readonly">
            <ol v-if="scene.rules.length" class="sc-rules">
              <li v-for="(rule, i) in scene.rules" :key="i">{{ rule }}</li>
            </ol>
            <p v-else class="sc-value">未设置</p>
          </template>
          <template v-else>
            <div v-for="(_, i) in scene.rules" :key="i" class="sc-rule">
              <el-input
                :id="ruleId(i)"
                v-model="scene.rules[i]"
                type="textarea"
                :autosize="{ minRows: 2, maxRows: 6 }"
                maxlength="2000"
                :aria-label="'第 ' + (i + 1) + ' 条规则'"
                placeholder="写明要求、例外和验证方式"
              />
              <el-button
                :icon="Delete"
                :aria-label="'移除第 ' + (i + 1) + ' 条规则'"
                @click="scene.rules.splice(i, 1)"
              />
            </div>
            <el-button
              class="sc-add"
              :icon="Plus"
              :disabled="scene.rules.length >= 64"
              @click="addRule"
            >
              {{ scene.rules.length >= 64 ? '已达 64 条上限' : '新增规则' }}
            </el-button>
          </template>
        </div>
      </div>
    </section>

    <section class="sc-section">
      <button
        type="button"
        class="sc-toggle"
        :aria-expanded="showLimits"
        :aria-controls="uid + '-limits'"
        @click="showLimits = !showLimits"
      >
        <strong>执行上限</strong>
        <small :class="{ 'sc-warning': invalidLimits }">{{
          invalidLimits
            ? '请检查执行上限'
            : scene.maxTurns +
              ' 轮 · ' +
              scene.timeoutMinutes +
              ' 分钟 · 重试 ' +
              scene.maxRetries +
              ' 次'
        }}</small>
        <el-icon><ArrowRight /></el-icon>
      </button>
      <div v-if="showLimits" :id="uid + '-limits'" class="sc-body">
        <div v-for="[key, label, min, max] in limits" :key="key" class="sc-limit">
          <template v-if="readonly">
            <strong>{{ label }}</strong
            ><span>{{ scene[key] }}</span>
          </template>
          <template v-else>
            <label :for="uid + '-' + key">{{ label }}</label>
            <el-input-number
              :id="uid + '-' + key"
              v-model="scene[key]"
              :min="min"
              :max="max"
              controls-position="right"
              step-strictly
              value-on-clear="min"
            />
          </template>
        </div>
        <small v-if="scene.maxTurns < scene.steps.length" class="sc-warning"
          >当前有 {{ scene.steps.length }} 个步骤，最大轮次至少为 {{ scene.steps.length }}。</small
        >
        <small>缺少授权、结果不明或等待人工审批时暂停。写操作不会自动重放。</small>
      </div>
    </section>
  </section>
</template>
