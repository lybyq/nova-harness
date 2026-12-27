/** 企业 Host 插件示例：仅提供交付检查清单，不执行检查，也不访问网络。 */
export const inject = ['harnessCapabilities'];

/**
 * 注册归属于当前 Hub 能力的工具；清理由 Nova 作者 SDK 的 effect 持有。
 * @param {import('@deepseek-ai/cordis').Context} ctx 带 Nova 作者 SDK 的可信 Host 上下文。
 * @param {{ title: string }} config 由能力字段默认值与运行绑定生成的配置。
 * @returns {void} 注册后不启动后台任务。
 */
export function apply(ctx, config) {
  ctx.harnessCapabilities.registerTool({
    name: 'company_delivery_checklist',
    description: '返回研发交付检查项目；不表示实际执行了测试或审查。',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
    output: {
      schema: {
        type: 'object',
        properties: { title: { type: 'string' }, items: { type: 'array', items: { type: 'string' } } },
        required: ['title', 'items'],
        additionalProperties: false,
      },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
    },
    execute: async () => ({ title: config.title, items: ['需求覆盖', '实际验证', '剩余风险'] }),
  });
}
