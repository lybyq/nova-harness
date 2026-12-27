import { describe, expect, it } from 'vitest';
import { capabilitySchema } from './capability.js';

const document = {
  id: 'jira',
  type: 'mcp',
  name: 'jira',
  displayName: 'Jira',
  source: { sourceId: 'npm', kind: 'npm', locator: '@nova/jira-mcp' },
};

describe('无审批能力目录契约', () => {
  it('接受不带状态的发布文档，高风险说明不产生审批字段', () => {
    const parsed = capabilitySchema.parse({ ...document, riskLevel: 'critical' });
    expect(parsed.riskLevel).toBe('critical');
    expect(parsed).not.toHaveProperty('status');
  });

  it.each(['needs-review', 'disabled', 'experimental', 'deprecated', 'active'])(
    '剥离旧状态 %s，不丢失配置声明和其他元数据',
    (status) => {
      const parsed = capabilitySchema.parse({
        ...document,
        status,
        sourceMetadata: { status, path: 'group/project' },
        adminOverrides: { status, displayName: 'Jira' },
        configuration: [{ key: 'JIRA_URL', schema: { type: 'string' } }],
      });
      expect(parsed).not.toHaveProperty('status');
      expect(parsed.sourceMetadata).toEqual({ path: 'group/project' });
      expect(parsed.adminOverrides).toEqual({ displayName: 'Jira' });
      expect(parsed.configuration[0]?.key).toBe('JIRA_URL');
    },
  );

  it('移除审核流程不放宽来源和不可变版本校验', () => {
    expect(() => capabilitySchema.parse({ ...document, source: {} })).toThrow();
    expect(() =>
      capabilitySchema.parse({ ...document, versions: [{ version: '1.0.0' }] }),
    ).toThrow();
  });
});
