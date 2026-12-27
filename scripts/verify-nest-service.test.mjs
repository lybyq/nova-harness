import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import process from 'node:process';
import test from 'node:test';
import { verifyNestService } from './verify-nest-service.mjs';

const require = createRequire(import.meta.url);
const compiler = readFileSync(require.resolve('typescript'));
const tsVersion = require('typescript/package.json').version;
const nest = '11.0.1';
const policy = {
  node: process.versions.node,
  nest,
  typescript: tsVersion,
  typescriptSha256: createHash('sha256').update(compiler).digest('hex'),
  lockfile: 'package-lock.json',
  requiredFlags: ['noUncheckedIndexedAccess'],
};
const service = {
  scripts: { start: 'node dist/main.js' },
  dependencies: { '@nestjs/common': nest, '@nestjs/core': nest },
};
const packages = { ...service.dependencies, typescript: tsVersion };
const bootstrap = `import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
async function bootstrap() {
 const app=await NestFactory.create(AppModule);
 await app.listen(3000);
}
void bootstrap();`;

function write(file, value) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(
    file,
    typeof value === 'string' || value instanceof Uint8Array ? value : JSON.stringify(value),
  );
}

test('受保护的 NestJS 工程基线', async (t) => {
  const temp = realpathSync(tmpdir());
  const folder = mkdtempSync(join(temp, 'nova-nest-test-'));
  const root = join(folder, 'checkout');
  const config = join(folder, 'policy.json');
  const main = join(root, 'src/main.ts');
  const marker = join(folder, 'executed');
  const trap = `require('node:fs').writeFileSync(${JSON.stringify(marker)},'unsafe')`;
  const verify = () => verifyNestService(root, config);
  function fixture() {
    write(config, policy);
    write(main, bootstrap);
    write(join(root, 'package.json'), service);
    write(join(root, 'base.json'), {
      compilerOptions: { strict: true, noUncheckedIndexedAccess: true },
    });
    write(join(root, 'tsconfig.json'), { extends: './base.json', include: ['src/**/*.ts'] });
    write(join(root, 'package-lock.json'), {
      lockfileVersion: 3,
      packages: Object.fromEntries(
        Object.entries(packages).map(([name, version]) => ['node_modules/' + name, { version }]),
      ),
    });
    for (const [name, version] of Object.entries(packages)) {
      write(join(root, 'node_modules', name, 'package.json'), { name, version, main: 'index.cjs' });
      write(join(root, 'node_modules', name, 'index.cjs'), trap);
    }
    write(join(root, 'node_modules/typescript/lib/typescript.js'), compiler);
  }
  try {
    fixture();
    await t.test('继承严格配置，允许 NestJS 默认适配器、显式 ExpressAdapter 和导入别名', () => {
      assert.equal(verify().ok, true);
      write(
        main,
        `import {ExpressAdapter} from '@nestjs/platform-express';\n` +
          bootstrap
            .replace('NestFactory }', 'NestFactory as Factory }')
            .replace(
              'NestFactory.create(AppModule)',
              'Factory.create(AppModule,new ExpressAdapter())',
            ),
      );
      assert.equal(verify().ok, true);
      assert(!existsSync(marker));
    });
    await t.test('不执行服务入口、启动脚本或篡改的 TypeScript', () => {
      write(main, trap + ';\n' + bootstrap);
      assert.equal(verify().ok, true);
      write(join(root, 'package.json'), {
        ...service,
        scripts: { start: 'node dist/main.js', prestart: trap },
      });
      assert.throws(verify, /启动前后/);
      write(join(root, 'package.json'), service);
      write(join(root, 'node_modules/typescript/lib/typescript.js'), trap);
      assert.throws(verify, /可信基线/);
      assert(!existsSync(marker));
      fixture();
    });
    await t.test('入口、策略与 tsconfig 必须满足路径限制', () => {
      write(join(root, 'policy.json'), policy);
      assert.throws(() => verifyNestService(root, join(root, 'policy.json')), /受保护/);
      write(config, { ...policy, entry: '../policy.json' });
      assert.throws(verify, /越界/);
      write(config, policy);
      write(join(folder, 'outside.json'), {
        compilerOptions: { strict: true, noUncheckedIndexedAccess: true },
      });
      write(join(root, 'tsconfig.json'), { extends: '../outside.json', include: ['src/main.ts'] });
      assert.throws(verify, /tsconfig/);
      fixture();
    });
    await t.test('拒绝严格模式被覆盖、禁用子选项、noCheck 与入口未编入构建', () => {
      for (const compilerOptions of [
        { strict: false },
        { noImplicitAny: false },
        { noCheck: true },
        { noUncheckedIndexedAccess: false },
      ]) {
        write(join(root, 'tsconfig.json'), {
          extends: './base.json',
          compilerOptions,
          include: ['src/main.ts'],
        });
        assert.throws(verify, /strict|noUncheckedIndexedAccess/);
      }
      write(join(root, 'tsconfig.json'), {
        extends: './base.json',
        include: ['src/main.ts'],
        exclude: ['src/main.ts'],
      });
      assert.throws(verify, /tsconfig/);
      fixture();
    });
    await t.test(
      '拒绝独立 Express、注释伪造、无启动调用、局部变量覆盖、混合监听与启动脚本替换',
      () => {
        for (const source of [
          "import express from 'express'; // NestFactory.create(AppModule)\nexpress().listen(3000)",
          bootstrap.replace('await NestFactory.create(AppModule)', 'express()'),
          bootstrap.replace('void bootstrap();', ''),
          bootstrap.replace('const app', 'const NestFactory=mock; const app'),
          bootstrap + '\nexpress().listen(3001);',
          bootstrap.replace('app.listen', 'other.listen'),
        ]) {
          write(main, source);
          assert.throws(verify, /入口|NestFactory|listen/);
        }
        write(main, bootstrap);
        write(join(root, 'package.json'), { ...service, scripts: { start: 'node server.js' } });
        assert.throws(verify, /启动命令/);
        fixture();
      },
    );
    await t.test('按实际安装版本检查 Node、TypeScript 和两个 NestJS 包', () => {
      write(config, { ...policy, node: '0.0.1' });
      assert.throws(verify, /Node.js/);
      write(config, policy);
      for (const name of Object.keys(packages)) {
        write(join(root, 'node_modules', name, 'package.json'), { name, version: '0.0.1' });
        assert.throws(verify, /安装版本/);
        write(join(root, 'node_modules', name, 'package.json'), { name, version: packages[name] });
      }
    });
    await t.test('校验 npm 和 pnpm 锁文件及审批摘要', () => {
      write(config, { ...policy, lockfileSha256: 'a'.repeat(64) });
      assert.throws(verify, /摘要/);
      write(config, policy);
      write(join(root, 'package-lock.json'), { lockfileVersion: 3, packages: {} });
      assert.throws(verify, /锁文件缺少/);
      rmSync(join(root, 'package-lock.json'));
      assert.throws(verify, /锁文件缺失/);
      write(config, { ...policy, lockfile: 'pnpm-lock.yaml' });
      write(
        join(root, 'pnpm-lock.yaml'),
        "lockfileVersion: '9.0'\npackages:\n" +
          Object.entries(packages)
            .map(([name, version]) => "  '" + name + '@' + version + "': {}")
            .join('\n'),
      );
      assert.equal(verify().ok, true);
    });
  } finally {
    const actual = realpathSync(folder);
    assert.equal(dirname(actual), temp);
    assert(basename(actual).startsWith('nova-nest-test-'));
    rmSync(actual, { recursive: true });
  }
});
