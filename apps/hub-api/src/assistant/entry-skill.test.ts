import 'reflect-metadata';
import { crc32 } from 'node:zlib';
import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host.js';
import { gitLabSourceSchema, type WorkDesignRole } from '@nova-cbb/harness-contracts';
import { gitLabCapability } from '@nova-cbb/source-gitlab';
import { parse } from 'yaml';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthGuard } from '../auth/auth.guard.js';
import { DesignAssistant } from './assistant.module.js';

const identity = { skillId: 'order-review', name: '订单评审' };
const request = {
  ...identity,
  roleId: 'pm',
  goal: '按需求完成订单原型',
  context: 'Wiki 必填，Jira 选填。',
};
const role: WorkDesignRole = {
  roleId: 'pm',
  roleVersion: '1',
  denied: ['private'],
  capabilities: [
    { id: 'wiki', type: 'mcp', level: 'required', displayName: '知识库', version: '1.2.3' },
    { id: 'private', type: 'skill', level: 'optional', displayName: '私人资料', version: '1' },
    { id: 'guard', type: 'hook', level: 'required', displayName: '策略', version: '1' },
    { id: 'order-review', type: 'skill', level: 'optional', displayName: '旧入口', version: '1' },
  ],
};
const loadRole = vi.fn(async () => role);
const design = new DesignAssistant({
  role: loadRole,
  preview: vi.fn(),
  catalog: vi.fn(),
});
const answer = {
  description: '编写原型时核对订单。',
  body: '# 评审\n按需读取订单约束，将问题交给审批人。',
};
const respond = (output: object) =>
  Response.json({ choices: [{ message: { content: JSON.stringify(output) } }] });

/** 从 ZIP 中央目录定位两个未压缩条目，核对长度、路径与 CRC。 */
function filesOf(base64: string) {
  const zip = Buffer.from(base64, 'base64');
  const end = zip.length - 22;
  expect(zip.readUInt32LE(end)).toBe(0x06054b50);
  const count = zip.readUInt16LE(end + 10);
  expect(count).toBe(2);
  let cursor = zip.readUInt32LE(end + 16);
  expect(cursor + zip.readUInt32LE(end + 12)).toBe(end);
  const files = new Map<string, string>();
  for (let i = 0; i < count; i++) {
    expect(zip.readUInt32LE(cursor)).toBe(0x02014b50);
    const local = zip.readUInt32LE(cursor + 42);
    const size = zip.readUInt32LE(cursor + 20);
    expect(zip.readUInt32LE(local)).toBe(0x04034b50);
    expect(zip.readUInt16LE(local + 8)).toBe(0);
    const nameLength = zip.readUInt16LE(cursor + 28);
    const file = zip.toString('utf8', cursor + 46, cursor + 46 + nameLength);
    const dataOffset = local + 30 + nameLength;
    expect(zip.toString('utf8', local + 30, dataOffset)).toBe(file);
    const data = zip.subarray(dataOffset, dataOffset + size);
    expect(crc32(data)).toBe(zip.readUInt32LE(cursor + 16));
    files.set(file, data.toString('utf8'));
    cursor += 46 + nameLength;
  }
  expect(cursor).toBe(end);
  return files;
}

describe('入口技能草稿与本地导出', () => {
  beforeEach(() => {
    vi.stubEnv('NOVA_HUB_AUTH_ENABLED', 'true');
    vi.stubEnv('NOVA_DESIGN_MODEL_URL', 'https://model.example.invalid/chat');
    vi.stubEnv('NOVA_DESIGN_MODEL', 'example');
    vi.stubEnv('NOVA_DESIGN_MODEL_TOKEN', 'model-token');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => respond(answer)),
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it('草稿与导出均沿用 Hub 管理员权限', () => {
    vi.stubEnv('NOVA_HUB_DEV_TOKEN', 'admin');
    vi.stubEnv('NOVA_HUB_READER_TOKEN', 'reader');
    vi.stubEnv('NOVA_HUB_RUNTIME_TOKEN', 'runtime');
    vi.stubEnv('NOVA_HUB_PLANNER_TOKEN', 'planner');
    const guard = new AuthGuard(new Reflector());
    for (const name of ['entrySkill', 'exportSkill']) {
      const allow = (token: string) =>
        guard.canActivate(
          new ExecutionContextHost(
            [{ method: 'POST', headers: { authorization: 'Bearer ' + token } }],
            DesignAssistant,
            Object.getOwnPropertyDescriptor(DesignAssistant.prototype, name)!.value as () => void,
          ),
        );
      expect(allow('admin')).toBe(true);
      for (const token of ['reader', 'runtime', 'planner'])
        expect(() => allow(token)).toThrow(ForbiddenException);
    }
  });

  it('只发必要字段，生成前检查角色，导出后可被 GitLab 技能源识别', async () => {
    const call = vi.fn(async (_url: URL, init: RequestInit) => {
      expect(init.redirect).toBe('error');
      const payload = init.body;
      expect(typeof payload).toBe('string');
      expect(payload).toContain('wiki');
      for (const field of ['private', 'guard', '旧入口', '1.2.3', 'model-token'])
        expect(payload).not.toContain(field);
      return respond(answer);
    });
    vi.stubGlobal('fetch', call);
    const draft = await design.entrySkill(request);
    expect(loadRole).toHaveBeenCalledWith('pm');
    const archive = design.exportSkill({ ...identity, ...draft });
    expect(call).toHaveBeenCalledTimes(1);
    expect(archive.fileName).toBe('order-review.zip');
    const files = filesOf(archive.base64);
    const path = 'order-review/SKILL.md';
    expect(files.get(path)).toEqual(draft.markdown);
    expect(parse(draft.markdown.split('---')[1]!)).toEqual({
      name: identity.skillId,
      description: answer.description,
    });
    const source = gitLabSourceSchema.parse({
      id: 'local',
      displayName: 'GitLab',
      type: 'gitlab',
      baseUrl: 'https://gitlab.invalid',
      apiPath: '/api/v4',
      rootGroup: 'ai',
    });
    const manifestPath = 'order-review/' + source.manifestPath;
    const manifestContent = files.get(manifestPath)!;
    const capability = gitLabCapability(source, {
      capabilityType: 'skill',
      project: {
        id: 1,
        name: '产品组',
        path: 'pm',
        path_with_namespace: 'ai/pm',
        description: null,
        default_branch: 'main',
        archived: false,
        visibility: 'private',
        last_activity_at: new Date(0).toISOString(),
        web_url: 'https://gitlab.invalid/ai/pm',
      },
      entryPath: path,
      entryExists: true,
      manifestPath,
      manifestContent,
      defaultBranchCommitSha: 'a'.repeat(40),
      tags: [],
      tagManifests: [],
      maintainers: [],
    });
    expect(capability).toMatchObject({
      id: identity.skillId,
      displayName: identity.name,
      type: 'skill',
      description: answer.description,
      versions: [
        {
          runtimeBindings: { 'deepseek-harness': { type: 'skill' } },
          artifact: { entryPath: path, manifestPath },
        },
      ],
    });
  });

  it('未启用模型时仍可导出人工正文，头字段按 YAML 字符串编码', async () => {
    vi.stubEnv('NOVA_HUB_AUTH_ENABLED', 'false');
    await expect(design.entrySkill(request)).rejects.toMatchObject({ status: 503 });
    const name = '产品: "原型" #1';
    const file = design.exportSkill({ skillId: 'true', name, markdown: answer.body });
    const text = filesOf(file.base64).get('true/SKILL.md')!;
    expect(parse(text.split('---')[1]!)).toEqual({ name: 'true', description: name });
    expect(text).toContain(answer.body);
    expect(fetch).not.toHaveBeenCalled();
    expect(loadRole).not.toHaveBeenCalled();
  });

  it('路径、额外字段、敏感文本或超长参数不会发送给模型', async () => {
    for (const skillId of [
      '../escape',
      'dir\\file',
      '/path',
      'Abc',
      'aux',
      'lpt9',
      'con',
      'a--b',
      'x-',
      'x'.repeat(65),
    ]) {
      expect(() => design.exportSkill({ skillId, name: '检查', markdown: '草稿' })).toThrow(
        '技能标识',
      );
    }
    for (const input of [
      { goal: 'ok' },
      { name: 'a\nb' },
      { context: '字'.repeat(6001) },
      { token: 'hidden' },
      { goal: 'https://a:pass@local/issue' },
      { context: 'Authorization: Bearer sensitive' },
      { name: 'api_key=abc' },
    ]) {
      await expect(design.entrySkill({ ...request, ...input })).rejects.toMatchObject({
        status: 400,
      });
    }
    expect(loadRole).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('受限动作目录或角色已变化时停止起草', async () => {
    const cap = role.capabilities[0]!;
    for (const change of [
      { roleId: 'other' },
      { capabilities: [{ ...cap, displayName: 'secret=hidden' }] },
      { capabilities: Array.from({ length: 280 }, () => cap) },
    ]) {
      loadRole.mockResolvedValueOnce({ ...role, ...change });
      await expect(design.entrySkill(request)).rejects.toMatchObject({ status: 400 });
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it('拒绝模型传入 YAML 头、隐藏字段、超限、可疑凭据或不可用的正文', async () => {
    for (const invalid of [
      { body: '---\nname: custom' },
      { description: 'a\nb' },
      { scripts: ['x'] },
      { body: '字'.repeat(8001) },
      { body: 'password=abc' },
      { body: '   ' },
    ]) {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => respond({ ...answer, ...invalid })),
      );
      await expect(design.entrySkill(request)).rejects.toMatchObject({ status: 502 });
    }
  });

  it('导出不允许伪造技能标识、扩展其他配置或附带凭据', () => {
    const prefix = '---\nname: order-review\ndescription: 评审\n';
    for (const text of [
      prefix,
      prefix + '---\n',
      prefix + 'tools: [write]\n---\n正文',
      prefix.replace('order-review', 'other') + '---\n正文',
      prefix + '---\n密码：abc',
      '\x00',
      '字'.repeat(12001),
      'https://example.invalid/?token=abc',
      '{"password":"example"}',
    ]) {
      expect(() => design.exportSkill({ ...identity, markdown: text })).toThrow();
    }
    expect(fetch).not.toHaveBeenCalled();
  });
});
