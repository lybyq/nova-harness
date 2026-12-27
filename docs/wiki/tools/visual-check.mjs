/** 保留旧命令但不伪装视觉验收；合并后只做 Node DOM 单元检查。 */
console.warn('当前入口只做 DOM 单元检查，不启动浏览器、不生成视觉验收结论。');
await import('../../learning-center/tools/check-reader-dom.mjs');
