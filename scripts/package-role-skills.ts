/** 按固定 Git 提交准备角色 Skill 离线材料；不执行第三方代码、不安装全局 Skill、不写入任何远端。 */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  lstat,
  copyFile,
  writeFile,
  rename,
} from 'node:fs/promises';
import { resolve, join, dirname, relative, isAbsolute, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, stringify } from 'yaml';
import { z } from 'zod';
import { sourceManifestSchema, roleProfileSchema } from '@nova-cbb/harness-contracts';

const selectionSchema = z.object({
  source: z.string().regex(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/),
  folder: z.string(),
  use: z.string(),
  recommendation: z.string(),
});
const skillSchema = z.object({
  source: selectionSchema.shape.source,
  path: z.string(),
  upstreamCommit: z.string().regex(/^[a-f0-9]{40}$/),
  name: z.string(),
});
const catalogSchema = z.object({
  checkedOn: z.string(),
  defaultMcpIds: z.array(z.string().regex(/^[a-zA-Z0-9._-]+$/)),
  skills: z.array(skillSchema),
  roles: z.array(
    z.object({
      id: z.string().regex(/^[a-z0-9-]+$/),
      name: z.string(),
      output: z.string(),
      mcpViewSuggestion: z.string(),
      skills: z.array(selectionSchema),
    }),
  ),
  exclusions: z
    .array(z.object({ source: z.string(), folder: z.string(), reason: z.string() }))
    .default([]),
});
type Skill = z.infer<typeof skillSchema>;

/** @param root 允许的根目录。 @param path 计算后的路径。 @returns 拒绝路径穿越后的绝对路径。 */
function inside(root: string, path: string): string {
  const absolute = resolve(path),
    suffix = relative(resolve(root), absolute);
  if (
    suffix === '..' ||
    suffix.startsWith('..\\') ||
    suffix.startsWith('../') ||
    isAbsolute(suffix)
  )
    throw new Error('SKILL_PATH_OUTSIDE_ROOT');
  return absolute;
}

/** @param executable 固定本地工具。 @param args 分离参数，不经 shell。 @param cwd 本次材料目录。 @returns 完整退出后的输出，超时和非零退出均拒绝。 */
async function command(executable: string, args: string[], cwd: string): Promise<string> {
  return new Promise((resolveCommand, reject) => {
    const child = spawn(executable, args, {
      cwd,
      windowsHide: true,
      shell: false,
      env: {
        ...Object.fromEntries(
          Object.entries(process.env).filter(([key]) => !/KEY|SECRET|TOKEN|PASSWORD/i.test(key)),
        ),
        GIT_TERMINAL_PROMPT: '0',
        GCM_INTERACTIVE: 'Never',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '',
      errors = '',
      failure: Error | undefined,
      timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, 300000);
    child.on('error', (error) => {
      failure = error;
    });
    child.stdout.on('data', (data: Buffer) => {
      output += data.toString('utf8');
    });
    child.stderr.on('data', (data: Buffer) => {
      errors = (errors + data.toString('utf8')).slice(-8000);
    });
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      if (failure || timedOut || signal || code !== 0)
        reject(
          new Error(
            `SKILL_COMMAND_FAILED:${executable}:${timedOut ? 'timeout' : (signal ?? code)}:${errors}`,
          ),
        );
      else resolveCommand(output);
    });
  });
}

/** @param root 已核对来源的仓库。 @param from 单个 Skill 内的文件或目录。 @param to 新生成材料目标。 @param links Git 明确记录的符号链接。 @param seen 当前递归链。 @returns 仅复制仓库内部链接目标，不跟随越界链接。 */
async function copyTree(
  root: string,
  from: string,
  to: string,
  links: Set<string>,
  seen = new Set<string>(),
): Promise<void> {
  inside(root, from);
  let source = from;
  const info = await lstat(source);
  const link = relative(root, source).replaceAll('\\', '/');
  if (info.isSymbolicLink()) source = inside(root, await realpath(source));
  else if (links.has(link))
    source = inside(root, resolve(dirname(source), (await readFile(source, 'utf8')).trim()));
  if (seen.has(source)) throw new Error(`SKILL_LINK_CYCLE:${link}`);
  const nextSeen = new Set([...seen, source]),
    stat = await lstat(source);
  if (stat.isDirectory()) {
    await mkdir(to, { recursive: true });
    for (const name of await readdir(source)) {
      if (['.git', 'node_modules', '__pycache__', '.env'].includes(name)) continue;
      await copyTree(root, join(source, name), join(to, name), links, nextSeen);
    }
  } else if (stat.isFile()) {
    await mkdir(dirname(to), { recursive: true });
    await copyFile(source, to);
  } else throw new Error(`SKILL_FILE_UNSUPPORTED:${link}`);
}

/** @param path 生成材料根。 @returns 文件清单与 SHA-256，验证材料和 ZIP 内容使用同一份文件。 */
async function files(path: string): Promise<{ path: string; sha256: string; bytes: number }[]> {
  const output: { path: string; sha256: string; bytes: number }[] = [];
  const visit = async (directory: string): Promise<void> => {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const target = join(directory, entry.name);
      if (entry.isDirectory()) await visit(target);
      else if (entry.isFile()) {
        const content = await readFile(target);
        output.push({
          path: relative(path, target).replaceAll('\\', '/'),
          sha256: createHash('sha256').update(content).digest('hex'),
          bytes: content.length,
        });
      } else throw new Error('SKILL_OUTPUT_LINK_NOT_ALLOWED');
    }
  };
  await visit(path);
  return output.sort((a, b) => a.path.localeCompare(b.path));
}

/** @param source 来源仓库。 @param name Skill 名称。 @returns 不依赖 GitLab 仓库重命名的稳定 Hub 资源 ID。 */
export function roleSkillId(source: string, name: string): string {
  const id = `skill-${source.split('/')[0]}-${name}`.toLowerCase().replace(/[^a-z0-9._-]/g, '-');
  if (id.length > 128) throw new Error('SKILL_ID_TOO_LONG');
  return id;
}

/** @param catalogFile 已固定来源提交的清单。 @param outputRoot 专用 D/E 盘材料目录。 @param archiver 本机 7z 可执行文件。 @returns 九个角色包和共享库；单个文件超过 2GB 时拒绝交付。 */
export async function packageRoleSkills(catalogFile: string, outputRoot: string, archiver: string) {
  const catalog = catalogSchema.parse(JSON.parse(await readFile(catalogFile, 'utf8')));
  const root = resolve(outputRoot),
    upstreams = join(root, 'upstreams');
  await mkdir(upstreams, { recursive: true });
  const staging = await mkdtemp(join(root, 'prepared-'));
  const library = join(staging, 'library'),
    archives = join(staging, 'archives');
  await mkdir(library, { recursive: true });
  await mkdir(archives);
  const repositories = new Map<string, Skill[]>();
  for (const skill of catalog.skills) {
    if (
      catalog.exclusions.some(
        (item) => item.source === skill.source && skill.path.endsWith(`/${item.folder}/SKILL.md`),
      )
    )
      continue;
    if (
      isAbsolute(skill.path) ||
      skill.path.split('/').some((segment) => !segment || segment === '..' || segment.includes(':'))
    )
      throw new Error('SKILL_ENTRY_INVALID');
    const items = repositories.get(skill.source) ?? [];
    items.push(skill);
    repositories.set(skill.source, items);
  }
  const exported: {
    id: string;
    source: string;
    path: string;
    name: string;
    commit: string;
    sha256: string;
    notes: string[];
  }[] = [];
  const omitted: { source: string; name: string; reason: string }[] = catalog.exclusions.map(
    (item) => ({ source: item.source, name: item.folder, reason: item.reason }),
  );
  const repoGroups = [...repositories];
  // 只并发来源下载；单个来源内的文件生成保持确定顺序，不执行来源提供的 hooks 或脚本。
  for (let index = 0; index < repoGroups.length; index += 3) {
    await Promise.all(
      repoGroups.slice(index, index + 3).map(async ([source, skills]) => {
        const checkout = inside(upstreams, join(upstreams, source.replace('/', '--')));
        const commit = skills[0]!.upstreamCommit;
        if (skills.some((skill) => skill.upstreamCommit !== commit))
          throw new Error('SKILL_REPOSITORY_REVISION_CONFLICT');
        console.log(`Source ${source} @ ${commit.slice(0, 12)}`);
        const exists = await lstat(checkout).then(
          () => true,
          (error: NodeJS.ErrnoException) => {
            if (error.code === 'ENOENT') return false;
            throw error;
          },
        );
        if (!exists)
          await command(
            'git',
            [
              'clone',
              '--filter=blob:none',
              '--no-checkout',
              `https://github.com/${source}.git`,
              checkout,
            ],
            root,
          );
        const remote = (await command('git', ['remote', 'get-url', 'origin'], checkout)).trim();
        if (remote.toLowerCase() !== `https://github.com/${source}.git`.toLowerCase())
          throw new Error('SKILL_CACHE_SOURCE_MISMATCH');
        if ((await command('git', ['status', '--porcelain'], checkout)).trim()) {
          // 新建 --no-checkout 仓库的索引尚为空；只有尚无实际工作文件时允许初次物化。
          const present = (await readdir(checkout)).filter((name) => name !== '.git');
          if (present.length) throw new Error(`SKILL_CACHE_DIRTY:${source}`);
        }
        await command('git', ['fetch', '--filter=blob:none', 'origin', commit], checkout);
        const folders = [...new Set(skills.map((skill) => skill.path.split('/')[0]!))];
        if (source === 'nextlevelbuilder/ui-ux-pro-max-skill') folders.push('src');
        if (source === 'vercel/ai') folders.push('content');
        await command('git', ['sparse-checkout', 'set', '--cone', ...folders], checkout);
        await command(
          'git',
          [
            '-c',
            'core.autocrlf=false',
            '-c',
            'core.hooksPath=NUL',
            '-c',
            'filter.lfs.required=false',
            '-c',
            'filter.lfs.smudge=',
            '-c',
            'filter.lfs.process=',
            'checkout',
            '--detach',
            commit,
          ],
          checkout,
        );
        if ((await command('git', ['rev-parse', 'HEAD'], checkout)).trim() !== commit)
          throw new Error('SKILL_REVISION_MISMATCH');
        const tree = await command('git', ['ls-tree', '-r', '-z', commit], checkout);
        const links = new Set(
          tree
            .split('\0')
            .filter((row) => row.startsWith('120000 '))
            .map((row) => row.slice(row.indexOf('\t') + 1)),
        );
        for (const skill of skills) {
          const entry = inside(checkout, join(checkout, skill.path));
          const original = await readFile(entry, 'utf8');
          const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(original);
          const metadata: unknown = match ? parse(match[1]!) : undefined;
          const header = z
            .object({ name: z.string().min(1), description: z.string().min(1) })
            .passthrough()
            .parse(metadata);
          if (header.name !== skill.name)
            throw new Error(`SKILL_NAME_MISMATCH:${source}/${skill.name}`);
          const id = roleSkillId(source, skill.name),
            target = join(library, 'skills', id);
          await copyTree(checkout, dirname(entry), target, links);
          const licenses = new Set<string>();
          let directory = dirname(entry);
          for (;;) {
            for (const file of await readdir(directory)) {
              if (
                /^(?:licen[cs]e|notice|copying|third.party.notices)(?:[.-].*)?$/i.test(file) &&
                (await lstat(join(directory, file))).isFile()
              ) {
                const output = join(
                  target,
                  '_licenses',
                  `${relative(checkout, directory).replaceAll(/[\\/]/g, '-') || 'root'}-${file}`,
                );
                await mkdir(dirname(output), { recursive: true });
                await copyFile(join(directory, file), output);
                licenses.add(output);
              }
            }
            if (directory === checkout) break;
            directory = dirname(directory);
          }
          if (!licenses.size && ['MIT', 'Apache-2.0'].includes(String(header.license))) {
            const declaration = join(target, '_licenses', 'UPSTREAM-LICENSE-DECLARATION.md');
            await mkdir(dirname(declaration), { recursive: true });
            await writeFile(
              declaration,
              `# 上游许可声明\n\n上游 SKILL.md 的 frontmatter 声明 license: ${String(header.license)}，本次来源目录没有单独许可附件。原始声明保留在 UPSTREAM_SKILL.md；来源为 https://github.com/${source}/blob/${commit}/${skill.path}。分发者仍应按公司要求核对归属与许可义务，本文件不是新授予或重新许可。\n`,
            );
            licenses.add(declaration);
          }
          if (!licenses.size)
            throw new Error(`SKILL_LICENSE_ATTACHMENT_MISSING:${source}/${skill.name}`);
          const notes = ['仅验证资源结构、来源和官方加载，不代表所有脚本或业务场景已在内网验收。'];
          if (source === 'antfu/skills' && ['nuxt', 'nitro'].includes(skill.name))
            notes.push(
              '此提交包含 Nuxt 5 / Nitro 3 指引；Nuxt 4 项目优先选择 nuxt4-patterns，不擅自升级。',
            );
          if (source === 'vercel/ai') {
            const docs = join(checkout, 'content', 'docs');
            if (
              await lstat(docs).then(
                (stat) => stat.isDirectory(),
                () => false,
              )
            )
              await copyTree(checkout, docs, join(target, '_support', 'ai-sdk-docs'), links);
            notes.push(
              '不依赖公网 AI Gateway；模型 Provider、baseURL 和鉴权使用内网配置。开发项目用到的 npm SDK 仍需镜像，Skill 包不安装这些依赖。',
            );
          }
          const guard =
            '\n\n## Nova 内网执行约束\n\n仅使用内网地址、当前项目已有依赖、已镜像文档和已安装 MCP。不要访问公网、调用公网模型、自动 npm/pip 安装、升级框架或执行远端发布。缺少依赖时明确列出缺项。业务凭据在 MCP/Host 配置中保存，不写进 Skill、代码或聊天。上游 Claude/Codex 的工具名、命令和 hooks 不代表当前 Harness 已提供；按实际官方工具调用。脚本必须在本 Skill 的实际 resourceBase 目录执行，相对路径不能按项目根目录猜测。不要盲目执行示例中的迁移、发版、权限变更或故障注入。\n';
          let body = original
            .slice(match![0].length)
            .replaceAll(
              '"${CLAUDE_PLUGIN_ROOT}/.claude/skills/ui-ux-pro-max/scripts/search.py"',
              '"scripts/search.py"',
            );
          if (source === 'vercel/ai')
            body =
              '\n本包同时提供 `_support/ai-sdk-docs/`，优先从这里和项目已有 node_modules 阅读文档；不得把公网 AI Gateway 作为必需条件。\n' +
              body;
          await writeFile(join(target, 'UPSTREAM_SKILL.md'), original);
          await writeFile(
            join(target, 'SKILL.md'),
            `---\n${stringify(header).trimEnd()}\n---${guard}${body.trimEnd()}\n`,
          );
          const declarations = {
            metadata: {
              id,
              displayName: skill.name,
              description: header.description.slice(0, 2000),
            },
            tags: ['enterprise-skill', source.split('/')[0]],
            categories: ['role-skills'],
            riskLevel: 'medium',
            configuration: [],
            secrets: [],
            dependencies: [],
            conflicts: [],
            runtimeBindings: {
              'deepseek-harness': { type: 'skill', compatibility: '*', configuration: {} },
            },
          };
          sourceManifestSchema.parse(declarations);
          await writeFile(join(target, 'nova.manifest.yaml'), stringify(declarations));
          const sha256 = createHash('sha256')
            .update(await readFile(join(target, 'SKILL.md')))
            .digest('hex');
          const information = {
            id,
            source,
            path: skill.path,
            name: skill.name,
            commit,
            sha256,
            notes,
          };
          await writeFile(
            join(target, 'UPSTREAM.json'),
            JSON.stringify(information, null, 2) + '\n',
          );
          exported.push(information);
        }
      }),
    );
  }
  exported.sort((a, b) => a.id.localeCompare(b.id));
  if (
    new Set(exported.map((item) => item.id)).size !== exported.length ||
    new Set(exported.map((item) => item.name)).size !== exported.length
  )
    throw new Error('SKILL_NAME_COLLISION');
  const outputs: { role: string; file: string; skills: number; bytes: number; sha256: string }[] =
    [];
  await mkdir(join(archives, 'roles'), { recursive: true });
  const pack = async (label: string, directory: string, count: number) => {
    await writeFile(
      join(directory, 'FILES.sha256.json'),
      JSON.stringify(await files(directory), null, 2) + '\n',
    );
    const archive = join(archives, `${label}.zip`);
    await command(archiver, ['a', '-tzip', '-mx=5', archive, '.'], directory);
    await command(archiver, ['t', archive], archives);
    const bytes = await readFile(archive);
    if (bytes.length >= 2_000_000_000) throw new Error('SKILL_ARCHIVE_EXCEEDS_TRANSFER_LIMIT');
    outputs.push({
      role: label,
      file: basename(archive),
      skills: count,
      bytes: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'),
    });
  };
  await writeFile(
    join(library, 'CATALOG.json'),
    JSON.stringify({ checkedOn: catalog.checkedOn, skills: exported, omitted }, null, 2) + '\n',
  );
  await writeFile(
    join(library, 'README.md'),
    '# 企业共享 Skill 库\n\n这是待导入内网 GitLab 的源文件，不是安装器。放入技能组下的一个仓库，提交后创建 `v1.0.0` 标签，再同步 Hub。角色包合并到同一个仓库，不要为相同 Hub ID 建多个来源项目。上游提交和许可在每个 Skill 的 UPSTREAM.json / _licenses 中。\n\n未包含任何第三方可执行 hooks、MCP 自动连接、生产密码或 npm/Python 运行依赖。Skill 脚本、框架版本和业务流程仍需在目标项目验收。\n',
  );
  await pack('00-shared-skill-library', library, exported.length);
  for (const role of catalog.roles) {
    const directory = join(staging, 'roles', role.id);
    await mkdir(directory, { recursive: true });
    const selections = role.skills.flatMap((selection) => {
      const skill = exported.find(
        (item) =>
          item.source.toLowerCase() === selection.source.toLowerCase() &&
          item.path.endsWith(`/${selection.folder}/SKILL.md`),
      );
      return skill ? [{ ...selection, id: skill.id }] : [];
    });
    if (selections.length < 10) throw new Error(`ROLE_SKILL_COUNT_TOO_SMALL:${role.id}`);
    for (const item of selections)
      await copyTree(
        library,
        join(library, 'skills', item.id),
        join(directory, 'skills', item.id),
        new Set(),
      );
    const profile = roleProfileSchema.parse({
      apiVersion: 'harness.nova/v1',
      kind: 'RoleProfile',
      metadata: {
        id: `${role.id}-skill-pack`,
        displayName: `${role.name}（企业技能包）`,
        version: '1.0.0',
        description: role.output,
      },
      extends: [],
      runtime: { default: 'deepseek-harness' },
      capabilities: {
        required: [],
        recommended: [
          ...catalog.defaultMcpIds.map((id) => ({
            id,
            range: '*',
            reason: '企业默认 MCP；实际访问由个人配置、服务端 ACL 和官方权限控制',
          })),
          ...selections
            .filter((item) => item.recommendation === '默认')
            .map((item) => ({ id: item.id, range: '1.0.0', reason: item.use })),
        ],
        optional: selections
          .filter((item) => item.recommendation !== '默认')
          .map((item) => ({ id: item.id, range: '1.0.0', reason: item.use })),
        denied: [],
      },
      permissions: [],
      defaults: {
        instructions: `${role.output}。优先内网事实资料，交付结果包含依据、验证和未解决项。`,
        mcpViewSuggestion: role.mcpViewSuggestion,
      },
    });
    await writeFile(join(directory, 'role.yaml'), stringify(profile));
    await writeFile(join(archives, 'roles', `${role.id}-skill-pack.yaml`), stringify(profile));
    await writeFile(
      join(directory, 'SKILLS.json'),
      JSON.stringify({ role: role.id, selections }, null, 2) + '\n',
    );
    await writeFile(
      join(directory, 'README.md'),
      `# ${role.name}\n\n包含 ${selections.length} 个完整 Skill 目录和 role.yaml。默认技能放 recommended，技术栈/按需技能放 optional；不要求同时加载 Vue/React、Nuxt 4/5 或 Java/Python。\n\n把 skills 目录合并到同一个 GitLab 技能库；使用共享库时不需要重复复制。role.yaml 是独立的新角色，不覆盖现有自定义角色。先完成资源提交、v1.0.0 标签和 Hub 同步，再导入、校验并直接发布角色。账号仍在桌面 MCP 配置中填写。\n\n本包不包含项目的框架依赖、Python wheels 或浏览器。上游脚本/版本适用范围查看各 Skill 的 UPSTREAM.json。\n`,
    );
    await pack(role.id, directory, selections.length);
  }
  await writeFile(
    join(archives, 'SHA256.json'),
    JSON.stringify({ generatedAt: new Date().toISOString(), archives: outputs, omitted }, null, 2) +
      '\n',
  );
  await rename(archives, join(root, 'delivery'));
  console.log(
    JSON.stringify(
      { library: exported.length, output: join(root, 'delivery'), archives: outputs, omitted },
      null,
      2,
    ),
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argument = (name: string) => {
    const index = process.argv.indexOf(name);
    if (index < 0 || !process.argv[index + 1]) throw new Error(`MISSING_${name}`);
    return process.argv[index + 1]!;
  };
  packageRoleSkills(argument('--catalog'), argument('--output'), argument('--7z')).catch(
    (error: unknown) => {
      console.error(error instanceof Error ? error.message : 'ROLE_SKILL_PACKAGING_FAILED');
      process.exitCode = 1;
    },
  );
}
