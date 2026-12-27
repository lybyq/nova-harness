/** 显式使用客户端 SFC 转换的 DOM 环境；不依赖 Vitest 安装位置的可选 peer 解析。 */
import { Window } from 'happy-dom';
import type { Environment } from 'vitest/environments';
export default {
  name: 'workshop-dom',
  transformMode: 'web',
  async setup(global) {
    const window = new Window({ url: 'http://localhost/' });
    const saved = new Map<string, PropertyDescriptor | undefined>();
    for (const [key, value] of Object.entries({ window, document: window.document, HTMLElement: window.HTMLElement, Element: window.Element, SVGElement: window.SVGElement, Node: window.Node, Event: window.Event, CustomEvent: window.CustomEvent })) {
      saved.set(key, Object.getOwnPropertyDescriptor(global, key));
      Object.defineProperty(global, key, { configurable: true, writable: true, value });
    }
    return { async teardown() { await window.happyDOM.close(); for (const [key, descriptor] of saved) { if (descriptor) Object.defineProperty(global, key, descriptor); else Reflect.deleteProperty(global, key); } } };
  },
} satisfies Environment;
