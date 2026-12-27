<script setup lang="ts">
import { onBeforeUnmount, shallowRef, useTemplateRef } from 'vue';
import {
  CircleCheck,
  CopyDocument,
  Cpu,
  Delete,
  DocumentChecked,
  Plus,
  Rank,
  Tools,
  VideoPlay,
} from '@element-plus/icons-vue';
import type { Scenario } from './model';
import { fragmentOf, fragmentLabel } from './practices';
import { kinds, type Step } from './scene-flow';
import { start, finish, type Focus } from './useSceneSteps';

const props = defineProps<{
  scene: Scenario;
  role: string;
  names: Map<string, string>;
  selected: Focus;
  missing: Set<string>;
  capacity: number;
}>();
const emit = defineEmits<{
  pick: [value: Focus];
  add: [at: number];
  remove: [at: number];
  duplicate: [at: number];
  drop: [from: number, gap: number];
}>();
const icons = { reason: Cpu, tool: Tools, check: CircleCheck };
const canvas = useTemplateRef('canvas');
const drag = shallowRef<number>();
const over = shallowRef<number>();
function invalid(s: Step) {
  return (
    !s.name.trim() ||
    !s.output.trim() ||
    s.capabilityIds.some((id) => props.missing.has(id)) ||
    (s.kind === 'tool' && !s.capabilityIds.length)
  );
}
type Gesture = { id: number; from: number; x: number; y: number; target: HTMLElement };
let gesture: Gesture | undefined;
let animation: number | undefined;
let ignoreClick = false;

function beginDrag(e: PointerEvent, from: number, handle = false) {
  if (!e.isPrimary || e.button !== 0 || !(e.currentTarget instanceof HTMLElement) || gesture)
    return;
  ignoreClick = false;
  if (e.pointerType === 'touch' && !handle) return;
  gesture = { id: e.pointerId, from, x: e.clientX, y: e.clientY, target: e.currentTarget };
  e.currentTarget.setPointerCapture(e.pointerId);
}
function gapAt(x: number, y: number) {
  const pane = canvas.value;
  if (!pane) return;
  const area = pane.getBoundingClientRect();
  if (y < area.top || y > area.bottom || x < area.left || x > area.right) return;
  const cards = pane.querySelectorAll<HTMLElement>('.sf-card');
  for (const [i, node] of cards.entries()) {
    const rect = node.getBoundingClientRect();
    if (y < rect.top + rect.height / 2) return i;
  }
  return cards.length;
}
function follow() {
  const pane = canvas.value;
  if (!gesture || !pane || drag.value === undefined) return;
  const { x, y } = gesture;
  animation = undefined;
  over.value = gapAt(x, y);
  if (over.value === undefined) return;
  const rect = pane.getBoundingClientRect();
  const dir =
    y < Math.max(rect.top, 0) + 38
      ? -1
      : y > Math.min(rect.bottom, window.innerHeight) - 38
        ? 1
        : 0;
  if (!dir) return;
  const prev = pane.scrollTop;
  pane.scrollTop += dir * 8;
  if (pane.scrollTop !== prev) animation = requestAnimationFrame(follow);
}
function movePointer(e: PointerEvent) {
  if (gesture?.id !== e.pointerId) return;
  if (drag.value === undefined && Math.hypot(e.clientX - gesture.x, e.clientY - gesture.y) < 6)
    return;
  drag.value = gesture.from;
  gesture.x = e.clientX;
  gesture.y = e.clientY;
  if (animation === undefined) follow();
}
function reset() {
  if (animation !== undefined) cancelAnimationFrame(animation);
  animation = undefined;
  const previous = gesture;
  gesture = undefined;
  if (previous?.target.hasPointerCapture(previous.id))
    previous.target.releasePointerCapture(previous.id);
  drag.value = undefined;
  over.value = undefined;
}
onBeforeUnmount(reset);
function drop(e: PointerEvent) {
  if (gesture?.id !== e.pointerId) return;
  const from = drag.value;
  const gap = gapAt(e.clientX, e.clientY);
  ignoreClick = from !== undefined;
  reset();
  if (from !== undefined && gap !== undefined) emit('drop', from, gap);
}
function suppressClick(e: MouseEvent) {
  if (ignoreClick && e.detail) {
    e.preventDefault();
    e.stopPropagation();
  }
  ignoreClick = false;
}
function reveal() {
  const pane = canvas.value;
  const active = pane?.querySelector<HTMLElement>('[aria-pressed="true"]');
  if (!pane || !active) return;
  const view = pane.getBoundingClientRect(),
    node = active.getBoundingClientRect();
  if (node.top < view.top + 20 || node.bottom > view.bottom - 20)
    pane.scrollTop += node.top - view.top - (view.height - node.height) / 2;
}
defineExpose({ reveal });
</script>
<template>
  <div
    ref="canvas"
    class="sf-canvas"
    role="group"
    aria-label="场景执行顺序"
    @pointermove="movePointer"
    @pointerup="drop"
    @pointercancel="reset"
    @lostpointercapture="reset"
    @pointerdown.capture="ignoreClick = false"
    @click.capture="suppressClick"
    @keydown.esc="reset"
    :class="{ 'is-dragging': drag !== undefined }"
  >
    <div class="sf-path">
      <button
        type="button"
        class="sf-anchor"
        :aria-pressed="selected === start"
        @click="emit('pick', start)"
      >
        <el-icon><VideoPlay /></el-icon>
        <span
          ><b>开始 · {{ role }}</b
          ><small :class="{ 'sf-warn': !scene.entrySkill || missing.has(scene.entrySkill) }"
            >启动技能 · {{ names.get(scene.entrySkill) || scene.entrySkill || '请选择技能' }}</small
          ></span
        >
        <em>配置</em>
      </button>
      <div v-if="!scene.steps.length" class="sf-blank">
        流程还没有步骤。点击下方按钮添加第一步，或复用已发布场景的步骤。
      </div>
      <TransitionGroup name="sf-slide">
        <div
          v-for="(item, i) in [...scene.steps, null]"
          :key="item?.id ?? '@end'"
          class="sf-segment"
        >
          <div class="sf-gap" :class="{ 'is-target': over === i }">
            <button
              type="button"
              :aria-label="
                i === scene.steps.length ? '在交付前添加步骤' : '在第 ' + (i + 1) + ' 步前添加步骤'
              "
              :disabled="!capacity"
              @click="emit('add', i)"
            >
              <el-icon><Plus /></el-icon
              >{{ over === i ? '放在这里' : !scene.steps.length ? '添加第一步' : '添加步骤' }}
            </button>
          </div>
          <div
            v-if="item"
            :class="[
              'sf-card',
              item.kind,
              { 'is-selected': selected === item.id, 'is-moving': drag === i },
            ]"
          >
            <button
              type="button"
              class="sf-open"
              @pointerdown="beginDrag($event, i)"
              :aria-pressed="selected === item.id"
              @click="emit('pick', item.id)"
            >
              <span class="sf-kind"
                ><el-icon><component :is="icons[item.kind]" /></el-icon
              ></span>
              <span class="sf-card-text">
                <span class="sf-tags"
                  ><b>{{ String(i + 1).padStart(2, '0') }}</b
                  >{{ kinds[item.kind]
                  }}<em v-if="fragmentOf(item)" class="sf-method">{{
                    fragmentLabel[fragmentOf(item)!]
                  }}</em
                  ><em v-if="invalid(item)">待补全</em
                  ><em v-if="item.workspaceWrite">申请写入</em></span
                >
                <strong :title="item.name">{{ item.name || '未命名步骤' }}</strong>
                <small
                  v-if="item.capabilityIds.length"
                  :title="item.capabilityIds.map((id) => names.get(id) || id).join('、')"
                  >使用 ·
                  {{ item.capabilityIds.map((id) => names.get(id) || id).join('、') }}</small
                >
                <small :title="item.output">输出 · {{ item.output || '待填写完成依据' }}</small>
              </span>
            </button>
            <div class="sf-card-tools">
              <span
                class="sf-handle"
                title="拖动步骤调整顺序"
                @pointerdown="beginDrag($event, i, true)"
                ><el-icon><Rank /></el-icon
              ></span>
              <button
                type="button"
                :aria-label="'复制第 ' + (i + 1) + ' 步'"
                title="复制到下方，写权限默认关闭"
                :disabled="!capacity"
                @click="emit('duplicate', i)"
              >
                <el-icon><CopyDocument /></el-icon>
              </button>
              <button
                type="button"
                :aria-label="'删除第 ' + (i + 1) + ' 步'"
                title="删除，可撤销"
                @click="emit('remove', i)"
              >
                <el-icon><Delete /></el-icon>
              </button>
            </div>
          </div>
        </div>
      </TransitionGroup>
      <button
        type="button"
        class="sf-anchor"
        :aria-pressed="selected === finish"
        @click="emit('pick', finish)"
      >
        <el-icon><DocumentChecked /></el-icon
        ><span
          ><b>人工验收 · {{ scene.reviewer || '待分配' }}</b
          ><small :title="scene.deliverable"
            >交付 · {{ scene.deliverable || '设置交付物与审批职责' }}</small
          ></span
        ><em>配置</em>
      </button>
    </div>
  </div>
</template>
