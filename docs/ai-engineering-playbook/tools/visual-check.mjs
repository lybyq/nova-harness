/** 保留旧命令但明确检查层级；真实浏览器和视觉按实训清单人工验收。 */
console.warn('当前入口只做 DOM 单元检查，不启动浏览器、不生成视觉验收结论。');
await import('../../learning-center/tools/check-reader-dom.mjs');
