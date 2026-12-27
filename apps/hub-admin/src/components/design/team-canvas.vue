<script setup lang="ts">
import {
  computed,
  nextTick,
  onMounted,
  onBeforeUnmount,
  shallowRef,
  useId,
  useTemplateRef,
  watch,
} from 'vue';
import {
  Check,
  Close,
  Connection,
  Lock,
  ZoomIn,
  ZoomOut,
  FullScreen,
  User,
} from '@element-plus/icons-vue';
import {
  CARD,
  inlet,
  linkProblem,
  outlet,
  wire,
  type Card,
  type Point,
  type Stage,
} from './team-graph';
import type { SceneSummary } from './planning';

const props = defineProps<{
  layout: { width: number; height: number; cards: Card[] };
  selected: string;
  plans: Map<string, SceneSummary>;
  readonly: boolean;
  completedIds: string[];
  note: string;
}>();
const emit = defineEmits<{
  select: [id: string];
  connect: [from: string, to: string];
  unlink: [from: string, to: string];
  move: [id: string, point: Point];
  remove: [id: string];
}>();
const surface = useTemplateRef<HTMLElement>('surface'),
  world = useTemplateRef<HTMLElement>('world');
const arrow = 'handoff-' + useId();
const zoom = shallowRef(1),
  automatic = shallowRef(true),
  overview = shallowRef(false);
const start = shallowRef(''),
  target = shallowRef(''),
  edge = shallowRef('');
type Gesture = {
  pointer: number;
  mode: 'wire' | 'card' | 'pan';
  id: string;
  origin: Point;
  at: Point;
  moved: boolean;
};
const drag = shallowRef<Gesture>(),
  preview = shallowRef<Point>();
const nodes = computed(() => props.layout.cards.map((c) => c.node));
const cards = computed(() =>
  props.layout.cards.map((c) =>
    drag.value?.mode === 'card' && drag.value.id === c.node.id && preview.value
      ? { ...c, ...preview.value }
      : c,
  ),
);
const byId = computed(() => new Map(cards.value.map((c) => [c.node.id, c])));
const done = computed(() => new Set(props.completedIds));
const links = computed(() =>
  cards.value.flatMap((card) =>
    card.node.dependsOn.flatMap((from) => {
      const source = byId.value.get(from);
      if (!source) return [];
      const to = card.node.id;
      return [
        {
          id: from + '/' + to,
          from,
          to,
          ...wire(outlet(source), inlet(card), cards.value),
          hot: props.selected === from || props.selected === to,
          complete: done.value.has(from),
        },
      ];
    }),
  ),
);
const selectedEdge = computed(() => links.value.find((l) => l.id === edge.value));
const ghost = computed(() => {
  const d = drag.value;
  if (d?.mode !== 'wire' || !preview.value || !d.moved) return '';
  const from = byId.value.get(d.id);
  if (!from) return '';
  const point = outlet(from),
    end = preview.value;
  const dX = Math.max(50, Math.abs(end.x - point.x) / 2);
  return `M${point.x} ${point.y} C${point.x + dX} ${point.y},${end.x - dX} ${end.y},${end.x} ${end.y}`;
});
function label(node: Stage) {
  return props.plans.get(node.scenarioId)?.name ?? node.scenarioId;
}
function title(id: string) {
  const node = byId.value.get(id)?.node;
  return node ? label(node) : id;
}
function linkLabel(l: { from: string; to: string }) {
  return title(l.from) + ' → ' + title(l.to);
}
const helper = computed(() => {
  if (start.value) return '从「' + title(start.value) + '」连接到下游 · Esc 取消';
  if (selectedEdge.value) return linkLabel(selectedEdge.value) + ' · 按 Delete 断开';
  if (props.note) return props.note;
  return props.readonly
    ? '选择节点查看交付与人工审批'
    : '拖动节点排版 · 从右侧圆点连到下一节点 · 点击连线可断开';
});
const source = computed(() => (drag.value?.mode === 'wire' ? drag.value.id : start.value));
const validTargets = computed(
  () =>
    new Set(
      source.value
        ? nodes.value.filter((n) => !linkProblem(nodes.value, source.value, n.id)).map((n) => n.id)
        : [],
    ),
);

const factor = (n: number) => Math.max(0.05, Math.min(1.6, n));
function fit(all = false) {
  const s = surface.value;
  if (!s || !s.clientWidth) return;
  automatic.value = true;
  overview.value = all;
  const scaleToFit = Math.min(
    1,
    s.clientWidth / props.layout.width,
    s.clientHeight / props.layout.height,
  );
  zoom.value = all ? scaleToFit : Math.max(0.75, scaleToFit);
  void nextTick(() => {
    if (!all && scaleToFit < 0.75) reveal(props.selected);
    else s.scrollTo?.(0, 0);
  });
}
function scale(delta: number) {
  const s = surface.value;
  if (!s) return;
  automatic.value = false;
  const old = zoom.value;
  const x = (s.scrollLeft + s.clientWidth / 2) / Math.max(old * props.layout.width, s.clientWidth);
  const y =
    (s.scrollTop + s.clientHeight / 2) / Math.max(old * props.layout.height, s.clientHeight);
  zoom.value = factor(Math.round((old + delta) * 100) / 100);
  void nextTick(() =>
    s.scrollTo?.(x * s.scrollWidth - s.clientWidth / 2, y * s.scrollHeight - s.clientHeight / 2),
  );
}
function reveal(id: string) {
  const s = surface.value,
    card = byId.value.get(id);
  if (!s || !card) return;
  s.scrollTo?.(
    (card.x + CARD.width / 2) * zoom.value - s.clientWidth / 2,
    (card.y + CARD.height / 2) * zoom.value - s.clientHeight / 2,
  );
}
let observer: ResizeObserver | undefined;
onMounted(() => {
  fit();
  if (surface.value && typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(() => {
      if (automatic.value && !drag.value) fit(overview.value);
    });
    observer.observe(surface.value);
  }
});
onBeforeUnmount(() => observer?.disconnect());
watch(nodes, cancel);
watch(
  () => [props.layout.width, props.layout.height],
  ([width, height], [oldWidth, oldHeight]) => {
    if ((width !== oldWidth || height !== oldHeight) && automatic.value) fit(overview.value);
  },
);
watch(
  () => props.selected,
  () => {
    edge.value = '';
    start.value = '';
  },
);
defineExpose({ fit, reveal });

function cancel() {
  drag.value = undefined;
  preview.value = undefined;
  start.value = '';
  target.value = '';
  edge.value = '';
}
function select(id: string) {
  const from = start.value;
  cancel();
  if (from && !props.readonly) emit('connect', from, id);
  else emit('select', id);
}
let movedNode = '';
function clickNode(event: MouseEvent, id: string) {
  if (event.detail > 0 && movedNode === id) return;
  select(id);
}
function begin(id: string) {
  const same = start.value === id;
  cancel();
  if (!same && !props.readonly) start.value = id;
}
function pointer(event: PointerEvent): Point {
  const box = world.value!.getBoundingClientRect();
  return { x: (event.clientX - box.left) / zoom.value, y: (event.clientY - box.top) / zoom.value };
}
function down(event: PointerEvent, mode: Gesture['mode'], card?: Card) {
  if (!event.isPrimary || event.button !== 0 || drag.value) return;
  movedNode = '';
  if (mode !== 'pan' && (props.readonly || !card || (mode === 'card' && start.value))) return;
  const el = event.currentTarget;
  if (!(el instanceof HTMLElement) || el.matches(':disabled')) return;
  const s = surface.value!;
  const origin = card ? { x: card.x, y: card.y } : { x: s.scrollLeft, y: s.scrollTop };
  drag.value = {
    pointer: event.pointerId,
    id: card?.node.id ?? '',
    mode,
    origin,
    at: { x: event.clientX, y: event.clientY },
    moved: false,
  };
  edge.value = '';
  el.setPointerCapture?.(event.pointerId);
}
function hit(event: PointerEvent) {
  const el = document
    .elementFromPoint(event.clientX, event.clientY)
    ?.closest<HTMLElement>('[data-team-node]');
  return el && world.value?.contains(el) ? (el.dataset.teamNode ?? '') : '';
}
function move(event: PointerEvent) {
  const d = drag.value;
  if (!d || d.pointer !== event.pointerId) return;
  const dx = event.clientX - d.at.x,
    dy = event.clientY - d.at.y;
  if (!d.moved && Math.hypot(dx, dy) < 4) return;
  if (!d.moved) drag.value = { ...d, moved: true };
  if (d.mode === 'pan') {
    surface.value?.scrollTo(d.origin.x - dx, d.origin.y - dy);
  } else if (d.mode === 'card') {
    preview.value = {
      x: Math.max(12, d.origin.x + dx / zoom.value),
      y: Math.max(12, d.origin.y + dy / zoom.value),
    };
  } else {
    target.value = hit(event);
    preview.value = pointer(event);
  }
}
function end(event: PointerEvent) {
  const d = drag.value;
  if (!d || d.pointer !== event.pointerId) return;
  const to = hit(event),
    point = preview.value;
  drag.value = undefined;
  preview.value = undefined;
  target.value = '';
  if (d.mode === 'pan') {
    if (!d.moved) cancel();
    return;
  }
  if (props.readonly) return;
  if (d.mode === 'wire') {
    if (!d.moved) {
      begin(d.id);
      return;
    }
    cancel();
    if (to) emit('connect', d.id, to);
  } else if (d.moved && point) {
    movedNode = d.id;
    emit('move', d.id, point);
  }
}
function disconnect() {
  const link = selectedEdge.value;
  if (link && !props.readonly) emit('unlink', link.from, link.to);
  cancel();
}
function key(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    cancel();
    return;
  }
  if (props.readonly) return;
  const el = event.target;
  if (!(el instanceof Element)) return;
  const id = el.closest<HTMLElement>('[data-team-node]')?.dataset.teamNode;
  if (event.key === 'Delete' || event.key === 'Backspace') {
    event.preventDefault();
    if (selectedEdge.value) disconnect();
    else if (id) emit('remove', id);
    return;
  }
  const card = id ? byId.value.get(id) : undefined;
  if (!card) return;
  const arrows: Record<string, Point> = {
    ArrowUp: { x: 0, y: -1 },
    ArrowDown: { x: 0, y: 1 },
    ArrowLeft: { x: -1, y: 0 },
    ArrowRight: { x: 1, y: 0 },
  };
  const delta = arrows[event.key];
  if (delta && event.key.startsWith('Arrow')) {
    event.preventDefault();
    cancel();
    const size = event.shiftKey ? 40 : 8;
    emit('move', card.node.id, { x: card.x + delta.x * size, y: card.y + delta.y * size });
  }
}
</script>
<template>
  <section class="tc-drawing" @keydown="key">
    <div
      class="tc-surface"
      ref="surface"
      role="group"
      aria-label="团队场景连线图"
      tabindex="0"
      @pointermove="move"
      @pointerup="end"
      @pointercancel="cancel"
      @lostpointercapture="drag && cancel()"
    >
      <div
        class="tc-page"
        :class="{ panning: drag?.mode === 'pan' }"
        :style="{ minWidth: layout.width * zoom + 'px', minHeight: layout.height * zoom + 'px' }"
        @pointerdown.self="down($event, 'pan')"
      >
        <div
          class="tc-paper"
          :style="{ width: layout.width * zoom + 'px', height: layout.height * zoom + 'px' }"
        >
          <div
            class="tc-world"
            ref="world"
            :style="{
              width: layout.width + 'px',
              height: layout.height + 'px',
              transform: 'scale(' + zoom + ')',
            }"
            @pointerdown.self="down($event, 'pan')"
          >
            <svg :width="layout.width" :height="layout.height" class="tc-wires">
              <defs>
                <marker
                  :id="arrow"
                  viewBox="0 0 8 8"
                  refX="7"
                  refY="4"
                  markerWidth="5"
                  markerHeight="5"
                  orient="auto"
                >
                  <path d="M0 0L8 4L0 8Z" fill="#68a68b" />
                </marker>
              </defs>
              <g
                v-for="link in links"
                :key="link.id"
                :class="{ hot: link.hot, on: link.id === edge, done: link.complete }"
              >
                <path class="tc-line" :d="link.d" :marker-end="'url(#' + arrow + ')'" />
                <path
                  v-if="!readonly"
                  class="tc-hit"
                  :d="link.d"
                  role="button"
                  tabindex="0"
                  :aria-label="'选择连线 ' + linkLabel(link)"
                  @click.stop="
                    cancel();
                    edge = link.id;
                  "
                  @keydown.enter.prevent="
                    cancel();
                    edge = link.id;
                  "
                  @keydown.space.prevent="
                    cancel();
                    edge = link.id;
                  "
                />
              </g>
              <path
                v-if="ghost"
                :d="ghost"
                stroke="#1d946b"
                stroke-width="2.5"
                stroke-dasharray="6 4"
                fill="none"
              />
            </svg>
            <div
              v-for="card in cards"
              :key="card.node.id"
              :data-team-node="card.node.id"
              :class="[
                'tc-node',
                {
                  picked: card.node.id === selected,
                  finished: done.has(card.node.id),
                  broken:
                    card.invalid || !plans.has(card.node.scenarioId) || !card.node.reviewer.trim(),
                  dragging: drag?.mode === 'card' && drag.id === card.node.id,
                  origin: card.node.id === source,
                  reachable: validTargets.has(card.node.id),
                  over: target === card.node.id,
                },
              ]"
              :style="{
                left: card.x + 'px',
                top: card.y + 'px',
                width: CARD.width + 'px',
                height: CARD.height + 'px',
              }"
            >
              <button
                type="button"
                class="tc-face"
                :aria-pressed="selected === card.node.id"
                :title="label(card.node) + ' · ' + card.node.id"
                @pointerdown="down($event, 'card', card)"
                @click="clickNode($event, card.node.id)"
              >
                <span class="tc-cap"
                  ><i
                    ><el-icon><Check v-if="done.has(card.node.id)" /><Connection v-else /></el-icon
                  ></i>
                  <strong>{{ label(card.node) }}</strong></span
                >
                <span class="tc-person"
                  ><el-icon><User /></el-icon>{{ card.node.reviewer || '待指定审批人' }}</span
                >
                <span class="tc-foot"
                  ><span>阶段 {{ card.level }}</span>
                  <span v-if="done.has(card.node.id)">已完成</span>
                  <span v-else-if="card.invalid || !plans.has(card.node.scenarioId)">待修复</span>
                  <span v-else-if="card.node.dependsOn.length > 1"
                    >等待 {{ card.node.dependsOn.length }} 项批准</span
                  >
                  <span v-else>{{ card.node.dependsOn.length ? '人工验收' : '起始场景' }}</span>
                </span>
              </button>
              <button
                v-if="!readonly"
                type="button"
                class="tc-pin input"
                :aria-label="'连入 ' + label(card.node)"
                :title="start ? '连接至此节点' : '点击上游节点右侧圆点发起连线'"
                @click="select(card.node.id)"
              ></button>
              <button
                v-if="!readonly"
                type="button"
                class="tc-pin output"
                :aria-label="'从 ' + label(card.node) + ' 连线'"
                :aria-pressed="source === card.node.id"
                title="拖动或点击，连接到下一节点"
                @pointerdown="down($event, 'wire', card)"
                @click.stop="$event.detail === 0 && begin(card.node.id)"
              ></button>
            </div>
            <button
              v-if="selectedEdge && !readonly"
              type="button"
              class="tc-cut"
              :style="{ left: selectedEdge.x + 'px', top: selectedEdge.y + 'px' }"
              :aria-label="'断开连线 ' + linkLabel(selectedEdge)"
              title="断开这条连线"
              @click="disconnect"
            >
              <el-icon><Close /></el-icon>
            </button>
          </div>
        </div>
      </div>
    </div>
    <div class="tc-strip">
      <div role="status">
        <el-icon v-if="readonly"><Lock /></el-icon>{{ helper }}
      </div>
      <div class="tc-scale">
        <button type="button" aria-label="缩小画布" :disabled="zoom <= 0.15" @click="scale(-0.1)">
          <el-icon><ZoomOut /></el-icon>
        </button>
        <button type="button" aria-label="还原到 100%" @click="scale(1 - zoom)">
          {{ Math.round(zoom * 100) }}%
        </button>
        <button type="button" aria-label="放大画布" :disabled="zoom >= 1.6" @click="scale(0.1)">
          <el-icon><ZoomIn /></el-icon>
        </button>
        <button type="button" title="适应可见区域" aria-label="适应可见区域" @click="fit(true)">
          <el-icon><FullScreen /></el-icon>
        </button>
      </div>
    </div>
  </section>
</template>
