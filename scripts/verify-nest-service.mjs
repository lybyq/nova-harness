import { createHash } from 'node:crypto';
import console from 'node:console';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmdirSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import process from 'node:process';

function check(condition, message) {
  if (!condition) throw new Error(message);
}

function inside(root, location) {
  const part = relative(root, location);
  return !isAbsolute(part) && part !== '..' && !part.startsWith('..' + sep);
}

function local(root, path) {
  check(
    typeof path === 'string' && path && !isAbsolute(path) && !/[:\\]/.test(path),
    '策略路径须使用相对路径与正斜杠',
  );
  const file = resolve(root, path);
  check(
    inside(root, file) && existsSync(file) && inside(root, realpathSync(file)),
    `路径缺失或越界 ${path}`,
  );
  return file;
}

function bytes(file, max = 2 * 1024 * 1024) {
  const stat = statSync(file);
  check(
    stat.isFile() && stat.size > 0 && stat.size <= max,
    `文件为空、不是普通文件或过大 ${basename(file)}`,
  );
  return readFileSync(file);
}

function json(file) {
  try {
    return JSON.parse(bytes(file).toString('utf8'));
  } catch {
    throw new Error(`无法解析 ${basename(file)}`);
  }
}

function digest(data) {
  return createHash('sha256').update(data).digest('hex');
}

function policyAt(root, file) {
  check(!inside(root, realpathSync(file)), '基线必须由受保护的 CI 在待检仓库外提供');
  const input = json(file);
  const allowed = [
    'node',
    'typescript',
    'typescriptSha256',
    'nest',
    'lockfile',
    'lockfileSha256',
    'serviceDir',
    'entry',
    'tsconfig',
    'startScript',
    'startCommand',
    'requiredFlags',
  ];
  check(
    Object.keys(input).every((key) => allowed.includes(key)),
    '基线包含未知配置项',
  );
  const policy = {
    serviceDir: '.',
    entry: 'src/main.ts',
    tsconfig: 'tsconfig.json',
    startScript: 'start',
    startCommand: 'node dist/main.js',
    requiredFlags: [],
    ...input,
  };
  for (const key of ['node', 'nest', 'typescript']) {
    check(
      typeof policy[key] === 'string' && /^\d+\.\d+\.\d+(?:-[0-9a-zA-Z.-]+)?$/.test(policy[key]),
      `${key} 必须指定精确版本`,
    );
  }
  check(
    typeof policy.typescriptSha256 === 'string' && /^[a-f0-9]{64}$/.test(policy.typescriptSha256),
    '基线缺少可信 typescriptSha256',
  );
  check(
    Array.isArray(policy.requiredFlags) &&
      policy.requiredFlags.every((name) => typeof name === 'string'),
    'requiredFlags 必须是编译选项名数组',
  );
  check(
    typeof policy.startScript === 'string' &&
      policy.startScript &&
      typeof policy.startCommand === 'string' &&
      policy.startCommand.trim(),
    '启动脚本与命令不能为空',
  );
  return policy;
}

function packageAt(root, service, name, expected) {
  let dir = service;
  while (inside(root, dir)) {
    const candidate = resolve(dir, 'node_modules', name);
    if (existsSync(candidate)) {
      const installed = realpathSync(candidate);
      check(inside(root, installed), `依赖 ${name} 指向仓库外部`);
      const manifest = json(local(installed, 'package.json'));
      check(
        manifest.name === name && manifest.version === expected,
        `${name} 安装版本必须为 ${expected}`,
      );
      return installed;
    }
    if (dir === root) break;
    dir = dirname(dir);
  }
  throw new Error(`未在项目内安装 ${name}`);
}

function verifyLock(root, policy, versions) {
  const allowed = ['package-lock.json', 'pnpm-lock.yaml'];
  check(allowed.includes(policy.lockfile), '基线须明确指定 package-lock.json 或 pnpm-lock.yaml');
  const files = [...allowed, 'npm-shrinkwrap.json', 'yarn.lock', 'bun.lock', 'bun.lockb'].filter(
    (name) => existsSync(join(root, name)),
  );
  check(files.length === 1 && files[0] === policy.lockfile, '锁文件缺失或存在多个竞争的锁文件');
  const data = bytes(local(root, policy.lockfile), 64 * 1024 * 1024);
  const sha = digest(data);
  if (policy.lockfileSha256 !== undefined)
    check(sha === policy.lockfileSha256, '依赖锁文件摘要与批准值不符');
  const text = data.toString('utf8');
  if (policy.lockfile === 'package-lock.json') {
    const lock = JSON.parse(text);
    check(lock.lockfileVersion >= 2 && lock.packages, '需要 npm v2/v3 锁文件及包索引');
    for (const [name, version] of Object.entries(versions)) {
      const found = Object.entries(lock.packages).some(
        ([path, meta]) =>
          (path === 'node_modules/' + name || path.endsWith('/node_modules/' + name)) &&
          meta.version === version,
      );
      check(found, `锁文件缺少 ${name}@${version}`);
    }
  } else {
    check(
      /^lockfileVersion:\s*['"]?\d/m.test(text) && /^packages:\s*$/m.test(text),
      '缺少 pnpm 锁版本或包索引',
    );
    const keys = new Set(
      [...text.matchAll(/^ {2}['"]?\/?([^'"(\s:]+)(?:\([^\n]*)?['"]?:/gm)].map((match) => match[1]),
    );
    for (const [name, version] of Object.entries(versions))
      check(keys.has(name + '@' + version), `锁文件缺少 ${name}@${version}`);
  }
  return sha;
}

// 编译器仅使用与受信任基线字节一致的单文件 CJS 副本，避免执行目标包的 main、exports 和插件。
function trustedCompiler(root, folder, policy) {
  const source = bytes(local(folder, 'lib/typescript.js'), 32 * 1024 * 1024);
  check(digest(source) === policy.typescriptSha256, 'TypeScript 编译器内容与可信基线不符');
  const parent = realpathSync(tmpdir());
  check(!inside(root, parent), 'CI 临时目录必须在待检仓库外');
  const dir = mkdtempSync(join(parent, 'nova-compiler-'));
  const copy = join(dir, 'typescript.cjs');
  try {
    writeFileSync(copy, source, { flag: 'wx', mode: 0o600 });
    const require = createRequire(import.meta.url);
    const ts = require(copy);
    delete require.cache[copy];
    check(ts.version === policy.typescript, '编译器报告的版本不符');
    return ts;
  } finally {
    if (existsSync(copy)) unlinkSync(copy);
    rmdirSync(dir);
  }
}

function effectiveOptions(ts, root, config, entry, requiredFlags) {
  const available = (file) =>
    inside(root, resolve(file)) && existsSync(file) && inside(root, realpathSync(file));
  const errors = [];
  const host = {
    useCaseSensitiveFileNames: ts.sys.useCaseSensitiveFileNames,
    getCurrentDirectory: () => root,
    onUnRecoverableConfigFileDiagnostic: (diagnostic) => errors.push(diagnostic),
    fileExists: (file) => available(file) && statSync(file).isFile(),
    directoryExists: (dir) => available(dir) && statSync(dir).isDirectory(),
    readFile: (file) => (available(file) ? bytes(file).toString('utf8') : undefined),
    realpath: (file) => (available(file) ? realpathSync(file) : file),
    // 只需确认入口被 tsconfig 纳入，不递归扫描整个 checkout 或外部软链接。
    readDirectory: (dir, extensions, excludes, includes, depth) =>
      ts.matchFiles(
        dir,
        extensions,
        excludes,
        includes,
        ts.sys.useCaseSensitiveFileNames,
        root,
        depth,
        (folder) => {
          if (!inside(resolve(folder), entry)) return { files: [], directories: [] };
          const parts = relative(resolve(folder), entry).split(sep);
          return parts.length === 1
            ? { files: [parts[0]], directories: [] }
            : { files: [], directories: [parts[0]] };
        },
        (path) => path,
      ),
  };
  const parsed = ts.getParsedCommandLineOfConfigFile(config, {}, host);
  check(
    parsed && errors.length === 0 && !parsed.errors.length,
    'tsconfig 无法解析或没有匹配的入口文件，请检查 extends 和 include',
  );
  check(
    parsed.fileNames.some((file) => relative(resolve(file), entry) === ''),
    '构建的 tsconfig 未包含指定入口',
  );
  const options = parsed.options;
  check(options.strict === true && !options.noCheck, '必须启用 TypeScript strict，禁止 noCheck');
  const disabled = ts.optionDeclarations
    .filter((flag) => flag.strictFlag && options[flag.name] === false)
    .map((flag) => flag.name);
  check(!disabled.length, '禁用了 strict 子选项 ' + disabled.join(', '));
  for (const flag of requiredFlags) check(options[flag] === true, `必须启用编译选项 ${flag}`);
  check(
    !options.paths ||
      !Object.keys(options.paths).some(
        (key) => key === '*' || key === '@nestjs/*' || key === '@nestjs/core',
      ),
    '禁止对 Nest 核心导入使用路径替换',
  );
}

function verifyEntry(ts, entry) {
  const unit = ts.createSourceFile(
    entry,
    bytes(entry).toString('utf8'),
    ts.ScriptTarget.Latest,
    true,
  );
  check(unit.parseDiagnostics.length === 0, '启动入口包含语法错误');
  check(!/@ts-nocheck\b/.test(unit.text), '入口禁止 @ts-nocheck');
  const factories = new Set();
  for (const statement of unit.statements) {
    if (
      !ts.isImportDeclaration(statement) ||
      statement.moduleSpecifier.text !== '@nestjs/core' ||
      statement.importClause?.isTypeOnly
    )
      continue;
    const names = statement.importClause?.namedBindings;
    if (names && ts.isNamedImports(names)) {
      for (const binding of names.elements) {
        if (!binding.isTypeOnly && (binding.propertyName ?? binding.name).text === 'NestFactory')
          factories.add(binding.name.text);
      }
    }
  }
  check(factories.size === 1, '入口必须显式从 @nestjs/core 导入 NestFactory');
  function callOf(node, method) {
    if (!node || !ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression))
      return;
    const receiver = node.expression.expression;
    return node.expression.name.text === method && ts.isIdentifier(receiver)
      ? receiver.text
      : undefined;
  }
  function directCall(statement) {
    if (!ts.isExpressionStatement(statement)) return;
    let expr = statement.expression;
    while (ts.isAwaitExpression(expr) || ts.isVoidExpression(expr)) expr = expr.expression;
    return expr;
  }
  const starts = [];
  function inspect(node) {
    if (
      (ts.isVariableDeclaration(node) ||
        ts.isBindingElement(node) ||
        ts.isParameter(node) ||
        ts.isFunctionDeclaration(node)) &&
      node.name &&
      ts.isIdentifier(node.name)
    ) {
      check(!factories.has(node.name.text), '入口不允许覆盖 NestFactory 导入');
    }
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.name.text === 'listen'
    )
      starts.push(node);
    ts.forEachChild(node, inspect);
  }
  inspect(unit);
  check(starts.length === 1, '入口必须且只能包含一次应用 listen 调用');
  function boots(statements) {
    let app;
    for (const statement of statements) {
      if (
        ts.isVariableStatement(statement) &&
        statement.declarationList.flags & ts.NodeFlags.Const
      ) {
        for (const decl of statement.declarationList.declarations) {
          if (
            !ts.isIdentifier(decl.name) ||
            !decl.initializer ||
            !ts.isAwaitExpression(decl.initializer)
          )
            continue;
          const init = decl.initializer.expression;
          if (factories.has(callOf(init, 'create')) && init.arguments.length) app = decl.name.text;
        }
      }
      const call = directCall(statement);
      if (app && call === starts[0] && callOf(call, 'listen') === app) return true;
      if (ts.isReturnStatement(statement) || ts.isThrowStatement(statement)) return false;
    }
    return false;
  }
  const found =
    boots(unit.statements) ||
    unit.statements.some((statement) => {
      if (
        !ts.isFunctionDeclaration(statement) ||
        statement.parameters.length !== 0 ||
        !statement.body ||
        !statement.name ||
        !statement.modifiers?.some((m) => m.kind === ts.SyntaxKind.AsyncKeyword)
      )
        return false;
      const name = statement.name.text;
      const invoked = unit.statements.some((top) => {
        const call = directCall(top);
        return (
          call &&
          ts.isCallExpression(call) &&
          ts.isIdentifier(call.expression) &&
          call.expression.text === name
        );
      });
      return invoked && boots(statement.body.statements);
    });
  check(
    found,
    '需要在实际调用的启动函数或顶层 await NestFactory.create(...)，并对同一实例调用 listen',
  );
}

/** 只分析配置、依赖清单和 TypeScript 语法树。CI 须将基线及脚本保存在独立受控目录。 */
export function verifyNestService(rootPath, policyPath) {
  const root = realpathSync(rootPath);
  const policy = policyAt(root, policyPath);
  check(process.versions.node === policy.node, `Node.js 必须为 ${policy.node}`);
  const service = local(root, policy.serviceDir);
  const manifest = json(local(service, 'package.json'));
  check(
    manifest.scripts?.[policy.startScript] === policy.startCommand,
    '启动命令与受保护基线不一致',
  );
  check(
    !manifest.scripts['pre' + policy.startScript] && !manifest.scripts['post' + policy.startScript],
    '不允许启动前后附加脚本',
  );
  const versions = {
    '@nestjs/common': policy.nest,
    '@nestjs/core': policy.nest,
    typescript: policy.typescript,
  };
  for (const name of ['@nestjs/common', '@nestjs/core'])
    check(typeof manifest.dependencies?.[name] === 'string', `缺少直接运行依赖 ${name}`);
  const lockfileSha256 = verifyLock(root, policy, versions);
  for (const name of ['@nestjs/common', '@nestjs/core'])
    packageAt(root, service, name, policy.nest);
  const ts = trustedCompiler(
    root,
    packageAt(root, service, 'typescript', policy.typescript),
    policy,
  );
  const entry = local(service, policy.entry);
  const config = local(service, policy.tsconfig);
  check(/\.[cm]?ts$/.test(entry), '入口必须是 TypeScript 源文件');
  effectiveOptions(ts, root, config, entry, policy.requiredFlags);
  verifyEntry(ts, entry);
  return {
    ok: true,
    entry: policy.entry,
    node: process.versions.node,
    nest: policy.nest,
    typescript: ts.version,
    lockfileSha256,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const args = process.argv.slice(2);
    check(
      args.length === 4 && args[0] === '--root' && args[2] === '--policy',
      '用法 node verify-nest-service.mjs --root <仓库目录> --policy <受保护的基线 JSON>',
    );
    console.log(JSON.stringify(verifyNestService(args[1], args[3])));
  } catch (error) {
    console.error(
      JSON.stringify({ ok: false, error: error instanceof Error ? error.message : '工程检查失败' }),
    );
    process.exitCode = 1;
  }
}
