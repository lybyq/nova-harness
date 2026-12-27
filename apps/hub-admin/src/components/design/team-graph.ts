/** 团队只保存场景引用及审批关系。位置、缩放和选中态属于编辑器。 */
import { arrange, type Team } from './model';

export type Stage = Team['nodes'][number];
export type Point = { x: number; y: number };
export type Positions = Map<string, Point>;
export type Placement = 'next' | 'parallel' | 'start';
export type GraphSnapshot = { nodes: Stage[]; positions: Positions; selected: string };
export const CARD = { width: 194, height: 98 };
export const NODE_LIMIT = 64;
const column = 254,
  row = 140,
  pad = 36,
  limit = 20000;

export function parentsOf(placement: Placement, current?: Stage) {
  if (!current || placement === 'start') return [];
  return placement === 'parallel' ? [...current.dependsOn] : [current.id];
}

/** 所有编辑路径共同拒绝自环、重复和间接循环。允许旧依赖先移除再修复。 */
export function linkProblem(nodes: Stage[], from: string, to: string) {
  const target = nodes.find((n) => n.id === to);
  if (!target || !nodes.some((n) => n.id === from)) return '场景已不存在，请重新选择';
  if (from === to) return '不能连接到场景自身';
  if (target.dependsOn.includes(from)) return '这两个场景已连接';
  const upstream = new Map(nodes.map((n) => [n.id, n.dependsOn]));
  const queue = [from],
    seen = new Set<string>();
  while (queue.length) {
    const next = queue.pop()!;
    if (next === to) return '这条连线会形成循环，请先调整上游关系';
    if (seen.has(next)) continue;
    seen.add(next);
    queue.push(...(upstream.get(next) ?? []));
  }
  return '';
}

export function setParents(nodes: Stage[], id: string, dependsOn: string[]) {
  const target = nodes.find((n) => n.id === id);
  if (!target || new Set(dependsOn).size !== dependsOn.length) return null;
  if (dependsOn.some((from) => !target.dependsOn.includes(from) && linkProblem(nodes, from, id)))
    return null;
  return nodes.map((n) => (n.id === id ? { ...n, dependsOn: [...dependsOn] } : n));
}

/** 删除仅断开直接引用，绝不猜测跨场景替代关系。 */
export function removeStage(nodes: Stage[], id: string) {
  return nodes
    .filter((n) => n.id !== id)
    .map((n) =>
      n.dependsOn.includes(id)
        ? { ...n, dependsOn: n.dependsOn.filter((other) => other !== id) }
        : n,
    );
}

export function readPositions(raw: string | null, nodes: Stage[]): Positions {
  const saved: Positions = new Map();
  if (!raw || raw.length > 64 * 1024) return saved;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return saved;
  }
  const list = (v: unknown): v is unknown[] => Array.isArray(v);
  if (!list(value)) return saved;
  const ids = new Set(nodes.map((n) => n.id));
  for (const tuple of value) {
    if (!list(tuple) || tuple.length !== 3) continue;
    const [id, x, y] = tuple;
    if (
      typeof id === 'string' &&
      ids.has(id) &&
      typeof x === 'number' &&
      typeof y === 'number' &&
      Number.isFinite(x) &&
      Number.isFinite(y) &&
      x >= pad &&
      y >= pad &&
      x <= limit &&
      y <= limit
    )
      saved.set(id, { x, y });
  }
  return saved;
}

export function serializePositions(positions: Positions) {
  return JSON.stringify([...positions].map(([id, { x, y }]) => [id, x, y]));
}

export function snap(point: Point) {
  const bound = (n: number) => Math.min(limit, Math.max(pad, Math.round(n / 4) * 4));
  return { x: bound(point.x), y: bound(point.y) };
}

export function overlaps(a: Point, b: Point) {
  return Math.abs(a.x - b.x) < CARD.width + 20 && Math.abs(a.y - b.y) < CARD.height + 14;
}

export interface Card extends Point {
  node: Stage;
  level: number;
  invalid: boolean;
}

/** 每列是一个依赖层。旧节点失去引用时保留在最右侧，允许逐一修正。 */
export function graphLayout(nodes: Stage[], positions: Positions) {
  const { layers, pending } = arrange(nodes);
  if (pending.length) layers.push(pending);
  const columns = Math.max(3, layers.length);
  const width = pad * 2 + column * (columns - 1) + CARD.width;
  const height = Math.max(
    408,
    2 * pad + CARD.height + (Math.max(1, ...layers.map((group) => group.length)) - 1) * row,
  );
  const cards: Card[] = layers.flatMap((group, i) =>
    group.map((node, j) => ({
      node,
      level: i + 1,
      invalid: pending.includes(node),
      x: Math.round((width - CARD.width) / 2 + (i - (layers.length - 1) / 2) * column),
      y: Math.round((height - CARD.height) / 2 + (j - (group.length - 1) / 2) * row),
    })),
  );
  const placed: Point[] = [];
  const pinned = cards.filter((c) => positions.has(c.node.id));
  for (const card of [...pinned, ...cards.filter((c) => !positions.has(c.node.id))]) {
    const preferred = positions.get(card.node.id);
    if (preferred) Object.assign(card, preferred);
    while (placed.some((other) => overlaps(card, other))) card.y += row;
    placed.push(card);
  }
  return {
    cards,
    width: Math.max(width, ...cards.map((c) => c.x + CARD.width + pad)),
    height: Math.max(height, ...cards.map((c) => c.y + CARD.height + pad)),
  };
}

export function inlet(p: Point) {
  return { x: p.x, y: p.y + CARD.height / 2 };
}
export function outlet(p: Point) {
  return { x: p.x + CARD.width, y: p.y + CARD.height / 2 };
}

/** 相邻场景使用曲线，跨层和反向连接绕过中间列。 */
export function wire(a: Point, b: Point, obstacles: Point[] = []) {
  const mid = (a.x + b.x) / 2;
  const crossed = obstacles.filter(
    (c) =>
      c.x < Math.max(a.x, b.x) &&
      c.x + CARD.width > Math.min(a.x, b.x) &&
      c.y < Math.max(a.y, b.y) + 10 &&
      c.y + CARD.height > Math.min(a.y, b.y) - 10,
  );
  if (!crossed.length && b.x - a.x >= 20) {
    return {
      d: `M${a.x} ${a.y} C${mid} ${a.y},${mid} ${b.y},${b.x} ${b.y}`,
      x: mid,
      y: (a.y + b.y) / 2,
    };
  }
  const x1 = a.x + 20,
    x2 = b.x - 20;
  const between = obstacles.filter(
    (c) => c.x < Math.max(x1, x2) + 8 && c.x + CARD.width > Math.min(x1, x2) - 8,
  );
  const y = Math.max(
    14,
    Math.min(Math.min(a.y, b.y) - CARD.height / 2, ...between.map((c) => c.y)) - 20,
  );
  const direction = x2 >= x1 ? 1 : -1;
  const r = Math.min(8, Math.abs(x2 - x1) / 3);
  return {
    d: `M${a.x} ${a.y} H${x1 - r} Q${x1} ${a.y} ${x1} ${a.y - r} V${y + r} Q${x1} ${y} ${x1 + r * direction} ${y} H${x2 - r * direction} Q${x2} ${y} ${x2} ${y + r} V${b.y - r} Q${x2} ${b.y} ${x2 + r} ${b.y} H${b.x}`,
    x: mid,
    y,
  };
}
