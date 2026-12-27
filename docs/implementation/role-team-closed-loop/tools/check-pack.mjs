/** 检查实施文档的本地链接、代码围栏及示例引用；不执行示例，不代表业务实现通过测试。 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const directory = fileURLToPath(new URL('../', import.meta.url));
const requireFromWorkspace = createRequire(pathToFileURL(resolve(process.cwd(), 'package.json')));
const { parseAllDocuments } = requireFromWorkspace('yaml');
const errors = [];
const definitions = [];
const files = readdirSync(directory).filter(name => name.endsWith('.md'));

/** @param value 待判断的键集合。 @returns 是否不存在重复值。 */
function unique(value) {
  return new Set(value).size === value.length;
}

for (const name of files) {
  const absolute = resolve(directory, name);
  const content = readFileSync(absolute, 'utf8');
  let fence;
  let lines = [];
  for (const line of content.split(/\r?\n/)) {
    const match = /^```([\w-]*)\s*$/.exec(line);
    if (match) {
      if (fence === undefined) {
        fence = match[1];
        lines = [];
      } else {
        if (fence === 'yaml') {
          for (const document of parseAllDocuments(lines.join('\n'), { uniqueKeys: true })) {
            if (document.errors.length) errors.push(`${name}: ${document.errors.map(item => item.message).join('; ')}`);
            else definitions.push(document.toJS());
          }
        }
        if (fence === 'json') {
          try {
            JSON.parse(lines.join('\n'));
          } catch (error) {
            errors.push(`${name}: JSON 示例语法错误 ${error.message}`);
          }
        }
        fence = undefined;
      }
    } else if (fence !== undefined) lines.push(line);
  }
  if (fence !== undefined) errors.push(`${name}: 代码围栏未闭合`);
  for (const match of content.matchAll(/\]\(([^)]+)\)/g)) {
    const target = match[1].replace(/^<|>$/g, '').split('#')[0];
    if (!target || /^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('/')) continue;
    if (!existsSync(resolve(dirname(absolute), decodeURIComponent(target)))) errors.push(`${name}: 本地链接不存在 ${target}`);
  }
}

const works = definitions.filter(item => item?.kind === 'RoleWorkContract');
const teams = definitions.filter(item => item?.kind === 'TeamWorkflow');
if (works.length !== 4 || teams.length !== 1) errors.push('应有四份完整作业定义和一份对应团队定义');
const workByRef = new Map(works.map(item => [`${item.metadata.id}@${item.metadata.version}`, item]));

for (const work of works) {
  if (work.apiVersion !== 'harness.nova/v2') errors.push(`${work.metadata.id}: 协议版本不符`);
  const inputs = work.inputs.map(item => item.key);
  const outputs = work.outputs.map(item => item.id);
  if (!unique(inputs) || !unique(outputs)) errors.push(`${work.metadata.id}: 输入或产物 ID 重复`);
  for (const validator of work.validators) {
    if (validator.outputRefs.some(id => !outputs.includes(id))) errors.push(`${work.metadata.id}: 检查器引用了不存在产物`);
  }
}

for (const team of teams) {
  const members = new Map(team.members.map(item => [item.instanceId, item]));
  const tasks = new Map(team.tasks.map(item => [item.id, item]));
  if (members.size !== team.members.length || tasks.size !== team.tasks.length) errors.push(`${team.metadata.id}: 成员或任务 ID 重复`);
  const visiting = new Set();
  const done = new Set();
  const visit = (id) => {
    if (visiting.has(id)) { errors.push(`${team.metadata.id}: 任务依赖成环 ${id}`); return; }
    if (done.has(id)) return;
    const task = tasks.get(id);
    if (!task) { errors.push(`${team.metadata.id}: 依赖不存在 ${id}`); return; }
    visiting.add(id);
    for (const dependency of task.dependsOn) visit(dependency);
    visiting.delete(id);
    done.add(id);
  };
  for (const task of team.tasks) {
    visit(task.id);
    const work = workByRef.get(`${task.workRef.id}@${task.workRef.version}`);
    const member = members.get(task.assignee);
    if (!work || !member) { errors.push(`${task.id}: 作业或成员不存在`); continue; }
    if (member.roleRef.id !== work.roleRef.id || member.roleRef.version !== work.roleRef.version) errors.push(`${task.id}: 作业与成员岗位版本不一致`);
    for (const input of work.inputs.filter(item => item.required)) {
      const binding = task.inputBindings[input.key];
      if (!binding || binding.from !== 'workflow-input' || !team.inputs.some(item => item.key === binding.key && item.type === input.type)) errors.push(`${task.id}: 缺少正确的必需输入绑定 ${input.key}`);
    }
    for (const input of task.artifactInputs) {
      const upstream = tasks.get(input.fromTask);
      const upstreamWork = upstream && workByRef.get(`${upstream.workRef.id}@${upstream.workRef.version}`);
      if (!task.dependsOn.includes(input.fromTask) || !upstreamWork?.outputs.some(item => item.id === input.outputId)) errors.push(`${task.id}: 交接产物引用错误`);
      if (!work.contextRefs.includes(input.as)) errors.push(`${task.id}: 交接别名未声明 ${input.as}`);
    }
  }
}

if (errors.length) {
  for (const message of errors) process.stderr.write(`${message}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(JSON.stringify({ documents: files.length, workExamples: works.length, teamExamples: teams.length, result: '文档静态检查通过；未执行任何业务测试' }, null, 2) + '\n');
}
