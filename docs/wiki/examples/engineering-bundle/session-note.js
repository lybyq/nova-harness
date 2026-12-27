/** 纯官方插件示例：观察新会话事件，仅写静态日志，不记录会话正文或凭据。 */

/**
 * 使用官方事件生命周期注册监听，插件卸载时自动撤销。
 * @param {import('@deepseek-ai/cordis').Context} ctx 官方运行上下文。
 * @returns {void} 不创建进程或后台任务。
 */
export function apply(ctx) {
  ctx.on('agent/created', () => {
    ctx.logger.info('企业扩展：已观察到新 Agent。');
  });
}
