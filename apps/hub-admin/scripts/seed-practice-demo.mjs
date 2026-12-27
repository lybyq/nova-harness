import { parseArgs, isDeepStrictEqual } from 'node:util';
import { pathToFileURL } from 'node:url';
import { tsImport } from 'tsx/esm/api';

const { practiceRole, practiceDesigns, candidateRole, demoRoleId, demoVersion } = await tsImport(
  '../src/components/design/practice-demo.ts',
  import.meta.url,
);

export function apiBase(target) {
  if (typeof target !== 'string' || !target.trim()) throw Error('必须用 --hub 指定 Hub 地址。');
  const url = new URL(target);
  if (url.username || url.password || url.search || url.hash)
    throw Error('地址不能包含账号、密码、查询参数或片段。');
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:'))
    throw Error('只接受 HTTPS 或本机回环 HTTP 地址。');
  const trimmed = url.href.replace(/\/+$/, '');
  return trimmed.endsWith('/api/v1') ? trimmed : trimmed + '/api/v1';
}
function client(target, token) {
  const base = apiBase(target);
  if (token && !/^[!-~]+$/.test(token)) throw Error('请检查 NOVA_PRACTICE_TOKEN 的格式。');
  return async (path, method = 'GET', body) => {
    const headers = { Accept: 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    if (body) headers['Content-Type'] = 'application/json';
    const response = await fetch(base + path, {
      method,
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!response.ok) {
      const tip =
        response.status === 401 || response.status === 403
          ? '请检查管理端授权。'
          : response.status === 409
            ? '并发变更或同名记录，请核对后重试。'
            : '请检查 Hub 审计记录和请求配置。';
      throw Error(method + ' ' + path + ' 失败，HTTP ' + response.status + '。' + tip);
    }
    return response.json();
  };
}
function checkDocument(actual, expected, id) {
  if (!isDeepStrictEqual(actual, expected))
    throw Error(id + ' 已存在且内容不同，停止操作。不会覆盖或发布现有自定义配置。');
}
function validate(report, id, log) {
  if (report.valid !== true) {
    const detail = [
      ...(report.issues ?? []),
      ...(report.conflicts ?? []).map((item) => item.message),
      ...(report.missingCapabilities ?? []),
    ];
    throw Error(id + ' 预检失败，请检查上游版本、能力与运行时绑定。' + detail.join(' / '));
  }
  for (const text of report.warnings ?? []) log(id + ' 提示 · ' + text);
}
async function catalogFor(request, role) {
  const entries = [];
  for (const skill of role.capabilities) {
    const item = await request('/capabilities/' + skill.id);
    if (
      item.id !== skill.id ||
      item.type !== 'skill' ||
      !item.versions?.some((v) => v.version === demoVersion)
    )
      throw Error(skill.id + ' 缺少指定的 Skill 版本 ' + demoVersion + '，请先登记。');
    if (
      !item.versions.some(
        (row) => row.version === demoVersion && row.runtimeBindings?.['deepseek-harness'],
      )
    )
      throw Error(skill.id + ' 缺少 deepseek-harness 运行时绑定。');
    entries.push(item);
  }
  return entries;
}
export async function seed({
  hub,
  token,
  publish = false,
  log = console.log,
  request = client(hub, token),
}) {
  const role = practiceRole(),
    candidate = candidateRole();
  const catalog = await catalogFor(request, candidate);
  const designs = practiceDesigns(catalog, candidate);
  const readRole = async () => (await request('/roles')).find((r) => r.id === demoRoleId);
  let savedRole = await readRole();
  const rows = await request('/designs');
  const byId = new Map(rows.map((row) => [row.document.id, row]));
  if (savedRole) checkDocument(savedRole.versions[0]?.document, role, demoRoleId);
  for (const doc of designs) {
    const row = byId.get(doc.id);
    if (row) {
      checkDocument(row.document, doc, doc.id);
      if (row.publishedVersion && row.publishedVersion !== doc.version)
        throw Error(doc.id + ' 存在其他历史发布版本，停止操作。');
    }
  }
  const rolePath = '/roles/' + demoRoleId;
  validate(await request(rolePath + '/validate', 'POST', role), demoRoleId, log);
  if (!savedRole) {
    await request(rolePath, 'PUT', { ...role, expectedRowVersion: 0 });
    savedRole = await readRole();
    checkDocument(savedRole?.versions[0]?.document, role, demoRoleId);
    log('已创建角色草稿 · ' + demoRoleId);
  } else log('保留已有相同角色 · ' + demoRoleId);
  const version = savedRole.versions[0];
  if (!version.published && publish) {
    if (
      !version.checksum ||
      !Number.isInteger(savedRole.rowVersion) ||
      version.version !== role.metadata.version
    )
      throw Error('角色版本信息不完整，停止发布。');
    await request(rolePath + '/publish', 'POST', {
      expectedVersion: version.version,
      expectedChecksum: version.checksum,
      expectedRowVersion: savedRole.rowVersion,
    });
    log('已发布 · ' + demoRoleId);
  }
  const hasRole = version.published || publish;
  if (hasRole) {
    const resolved = await request('/designs/roles/' + demoRoleId);
    if (
      resolved.roleId !== demoRoleId ||
      resolved.roleVersion !== demoVersion ||
      candidate.capabilities.some(
        (s) =>
          !resolved.capabilities.some(
            (c) =>
              c.id === s.id && c.version === s.version && c.type === 'skill' && c.level === s.level,
          ),
      )
    )
      throw Error('Hub 解析出的角色权限或版本与示例不符，停止创建工作设计。');
    checkDocument(practiceDesigns(catalog, resolved), designs, demoRoleId);
  }
  const confirmed = new Set();
  for (const doc of designs) {
    let row = byId.get(doc.id);
    const path = '/designs/' + doc.id;
    const ready =
      hasRole && (doc.kind === 'scenario' || doc.nodes.every((n) => confirmed.has(n.scenarioId)));
    let checksum;
    if (ready) {
      const report = await request('/designs/preview', 'POST', { document: doc });
      validate(report, doc.id, log);
      checksum = report.plan?.checksum;
      if (!checksum || report.plan.id !== doc.id || report.plan.version !== doc.version)
        throw Error(doc.id + ' 缺少有效的预检校验和。');
    } else {
      if (publish) throw Error(doc.id + ' 上游未发布。');
      log('暂缓服务端预检 · ' + doc.id + ' 依赖尚未发布');
    }
    if (!row) {
      row = await request(path, 'PUT', { document: doc, expectedRevision: 0 });
      checkDocument(row.document, doc, doc.id);
      log('已创建草稿 · ' + doc.id);
    } else log('保留已有相同设计 · ' + doc.id);
    if (row.publishedVersion === doc.version) confirmed.add(doc.id);
    else if (publish) {
      if (!Number.isInteger(row.revision) || !checksum) throw Error(doc.id + ' 版本信息不完整。');
      const release = await request(path + '/publish', 'POST', {
        expectedRevision: row.revision,
        expectedChecksum: checksum,
      });
      checkDocument(release.document, doc, doc.id);
      if (release.publishedVersion !== doc.version)
        throw Error(doc.id + ' 发布结果尚未确认，请先检查 Hub。');
      confirmed.add(doc.id);
      log('已发布 · ' + doc.id);
    }
  }
  if (publish) {
    const active = await request('/designs/catalog');
    for (const doc of designs)
      if (!active.plans?.some((p) => p.id === doc.id && p.version === doc.version))
        throw Error(doc.id + ' 暂不可分发，请查看 Hub 预检和依赖状态。');
    log('演示角色、四个场景和团队已发布，未创建或派发真实工作单。');
  } else log('仅检查或新增草稿，未调用发布接口。请确认后用 --publish 逐层预检和发布。');
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const { values } = parseArgs({
      options: { hub: { type: 'string' }, publish: { type: 'boolean' }, help: { type: 'boolean' } },
    });
    if (values.help)
      console.log(
        'node apps/hub-admin/scripts/seed-practice-demo.mjs --hub <Hub 根地址> [--publish]。如需管理令牌，请通过 NOVA_PRACTICE_TOKEN 环境变量传入。',
      );
    else await seed({ ...values, token: process.env.NOVA_PRACTICE_TOKEN });
  } catch (error) {
    const token = process.env.NOVA_PRACTICE_TOKEN;
    const message = error instanceof Error ? error.message : '初始化失败。';
    console.error('演示配置已停止。' + (token ? message.replaceAll(token, '***') : message));
    process.exitCode = 1;
  }
}
