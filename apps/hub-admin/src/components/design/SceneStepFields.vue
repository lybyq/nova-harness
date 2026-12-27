<script setup lang="ts">
import { computed, useId } from 'vue';
import { publishingStep, suggestions } from './enterprise-scenes';
import type { Step } from './scene-flow';
import { kinds } from './scene-flow';
import type { Action } from './useSceneSteps';
const step = defineModel<Step>({ required: true });
const props = defineProps<{
  actions: Action[];
  readonly: boolean;
  incoming: string;
  ready: boolean;
}>();
const uid = useId();
const hints = computed(() => suggestions(step.value));
const publishing = computed(() => publishingStep(step.value));
const matches = computed(() =>
  publishing.value
    ? []
    : props.actions
        .filter(
          (c) =>
            !step.value.capabilityIds.includes(c.id) &&
            hints.value.some((key) =>
              (c.displayName + ' ' + c.id).toLowerCase().includes(key.toLowerCase()),
            ),
        )
        .slice(0, 6),
);
function add(id: string) {
  if (step.value.capabilityIds.length < 128 && !step.value.capabilityIds.includes(id))
    step.value.capabilityIds = [...step.value.capabilityIds, id];
}
const names = computed(() => new Map(props.actions.map((item) => [item.id, item.displayName])));
const missing = computed(() =>
  props.ready ? step.value.capabilityIds.filter((id) => !names.value.has(id)) : [],
);
</script>
<template>
  <div class="sf-list">
    <div class="sf-context">
      <strong>接收</strong><span>{{ incoming }}</span>
    </div>
    <template v-if="readonly">
      <div class="sf-field">
        <b>步骤名称</b>
        <p>{{ step.name }}</p>
      </div>
      <div class="sf-field">
        <b>AI 要做什么</b>
        <p>{{ step.instructions || '参照场景规则' }}</p>
      </div>
      <div class="sf-field">
        <b>本步可用能力</b>
        <p>
          {{ step.capabilityIds.map((id) => names.get(id) || id).join('、') || '无需额外能力' }}
        </p>
      </div>
      <div class="sf-field">
        <b>输出与完成依据</b>
        <p>{{ step.output }}</p>
      </div>
      <div class="sf-field">
        <b>隔离工作区</b>
        <p>
          {{ step.workspaceWrite ? '申请编辑文件，运行时还需项目和设备授权。' : '未申请写权限' }}
        </p>
      </div>
    </template>
    <template v-else>
      <div class="sf-field">
        <label :for="uid + '-name'">步骤名称</label>
        <el-input
          :id="uid + '-name'"
          v-model="step.name"
          maxlength="128"
          placeholder="例如，核对订单撤回条件"
        />
      </div>
      <div class="sf-field">
        <label :for="uid + '-kind'">执行方式</label>
        <el-select :id="uid + '-kind'" v-model="step.kind">
          <el-option v-for="(label, key) in kinds" :key="key" :value="key" :label="label" />
        </el-select>
      </div>
      <div class="sf-field">
        <label :for="uid + '-instruction'">AI 要做什么</label>
        <el-input
          :id="uid + '-instruction'"
          v-model="step.instructions"
          type="textarea"
          :autosize="{ minRows: 3, maxRows: 10 }"
          maxlength="4000"
          placeholder="写清使用哪些信息、执行什么动作、遇到什么情况要暂停。"
        />
      </div>
      <div class="sf-field">
        <label :for="uid + '-caps'"
          >本步可用能力{{ step.kind === 'tool' ? '（必选）' : '（可选）' }}</label
        >
        <el-select
          :id="uid + '-caps'"
          v-model="step.capabilityIds"
          multiple
          filterable
          clearable
          :multiple-limit="128"
          placeholder="选择技能、MCP 或插件"
        >
          <el-option
            v-for="c in actions"
            :key="c.id"
            :value="c.id"
            :label="c.displayName + ' · ' + c.type"
            :title="c.id"
          />
        </el-select>
        <template v-if="hints.length">
          <small v-if="publishing" class="sf-warn"
            >涉及外部写入，查询能力只能读取。请核对目标、版本及受控写入方法，未授权时只提供预览。</small
          >
          <small>建议核对 {{ hints.join('、') }}，以角色实际授权为准。</small>
          <div v-if="matches.length" class="suggested">
            <el-button
              v-for="item in matches"
              :key="item.id"
              :title="item.id"
              size="small"
              :disabled="step.capabilityIds.length >= 128"
              @click="add(item.id)"
              >＋ {{ item.displayName }} · {{ item.type }}</el-button
            >
          </div>
        </template>
        <small v-if="missing.length" class="sf-warn"
          >请移除当前角色不可用的能力 {{ missing.join('、') }}。</small
        >
        <small v-else-if="step.kind === 'tool' && !step.capabilityIds.length" class="sf-warn"
          >请至少选择一项当前角色可用的能力。</small
        >
        <small>多选表示本步可以使用这些能力。要指定调用顺序，请分成多个步骤。</small>
      </div>
      <div class="sf-field">
        <label :for="uid + '-out'">输出与完成依据</label>
        <el-input
          :id="uid + '-out'"
          v-model="step.output"
          type="textarea"
          :autosize="{ minRows: 2, maxRows: 8 }"
          maxlength="2000"
          placeholder="例如，列出检查结果和对应的测试记录"
        />
      </div>
      <div class="sf-field">
        <el-checkbox v-model="step.workspaceWrite">申请在隔离工作区编辑文件</el-checkbox>
        <small>实际写入仍需项目和设备授权。</small>
      </div>
    </template>
  </div>
</template>
<style scoped>
.suggested {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.suggested .el-button {
  max-width: 100%;
  height: auto;
  min-height: 30px;
  white-space: normal;
  overflow-wrap: anywhere;
}
</style>
