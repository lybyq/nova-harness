import { z } from 'zod';
import { capabilityTypeSchema } from './capability.js';
import { identifierSchema as id } from './common.js';

const name = z.string().trim().min(1).max(128);
const text = z.string().trim().min(1).max(2000);
const lines = z.array(text).max(64);
const version = z.string().trim().min(1).max(128);

/** 只将明确列入步骤清单的动作能力交给运行时。 */
export const designStepSchema = z.strictObject({
  id,
  name,
  kind: z.enum(['reason', 'tool', 'check']),
  instructions: z.string().trim().max(4000),
  capabilityIds: z.array(id).max(128),
  workspaceWrite: z.boolean().optional(),
  output: text,
});

const base = {
  id,
  name,
  version,
  description: z.string().trim().max(2000),
  triggers: lines,
  exclusions: lines,
};

const scenarioFields = {
  roleId: id,
  entrySkill: id,
  practices: z.array(z.enum(['sdd', 'tdd', 'aidd'])).max(3),
  rules: lines,
  deliverable: text,
  inputs: lines,
  steps: z.array(designStepSchema).min(1).max(64),
  maxTurns: z.number().int().min(1).max(500),
  timeoutMinutes: z.number().int().min(1).max(1440),
  maxRetries: z.number().int().min(0).max(10),
  reviewer: name,
};

const reference = { id, scenarioId: id, dependsOn: z.array(id).max(64), reviewer: name };

/** 草稿与已发布配置共用数据格式，发布前解析所有引用。 */
export const workDesignSchema = z.discriminatedUnion('kind', [
  z.strictObject({ ...base, kind: z.literal('scenario'), ...scenarioFields }),
  z.strictObject({
    ...base,
    kind: z.literal('team'),
    nodes: z.array(z.strictObject(reference)).min(1).max(64),
  }),
]);

/** 固定角色、场景与全部传递依赖版本。每个节点都必须由指定职责的人员验收。 */
export const workPlanNodeSchema = z.strictObject({
  ...reference,
  ...scenarioFields,
  scenarioVersion: version,
  roleVersion: version,
  name,
  capabilities: z.array(z.strictObject({ id, type: capabilityTypeSchema, version })),
});

/** 发布后可下发的不可变工作计划，不含能力配置与凭据。 */
export const workPlanSchema = z.strictObject({
  ...base,
  kind: z.enum(['scenario', 'team']),
  checksum: z.string().min(1),
  nodes: z.array(workPlanNodeSchema).min(1).max(64),
});

/** 管理端提交的配置。 */
export type WorkDesign = z.infer<typeof workDesignSchema>;
/** 可执行计划。 */
export type WorkPlan = z.infer<typeof workPlanSchema>;
/** 单个审批节点。 */
export type WorkPlanNode = z.infer<typeof workPlanNodeSchema>;
/** 设计草稿与事务锁版本。 */
export interface WorkDesignRow {
  document: WorkDesign;
  revision: number;
  publishedVersion: string | null;
  updatedAt: string;
}
/** 模拟和正式发布使用同一编译器。 */
export interface WorkDesignPreview {
  valid: boolean;
  issues: string[];
  warnings: string[];
  plan?: WorkPlan;
}
/** 解析继承后的角色可选能力，不授予设备访问权。 */
export interface WorkDesignRole {
  roleId: string;
  roleVersion: string;
  capabilities: Array<
    WorkPlanNode['capabilities'][number] & {
      displayName: string;
      level: 'required' | 'recommended' | 'optional';
    }
  >;
  denied: string[];
}
/** 用于从历史版本恢复草稿的发布记录。 */
export interface WorkDesignRelease {
  document: WorkDesign;
  plan: WorkPlan;
  version: string;
  checksum: string;
  publishedAt: string;
}
