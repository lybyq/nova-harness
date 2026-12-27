import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apiBase, seed } from './seed-practice-demo.mjs';
import { tsImport } from 'tsx/esm/api';
const { candidateRole, practiceRole } = await tsImport(
  '../src/components/design/practice-demo.ts',
  import.meta.url,
);
const { roleProfileSchema, workDesignSchema } = await tsImport(
  '../../../packages/contracts/src/index.ts',
  import.meta.url,
);
function server() {
  const roles = [],
    designs = [],
    writes = [];
  const request = async (path, method = 'GET', body) => {
    if (method !== 'GET' && !path.endsWith('/validate') && !path.endsWith('/preview'))
      writes.push(path);
    if (path.startsWith('/capabilities/')) {
      const id = path.split('/')[2];
      return {
        id,
        type: 'skill',
        versions: [{ version: '1.0.0', runtimeBindings: { 'deepseek-harness': {} } }],
      };
    }
    if (path === '/roles') return roles;
    if (path === '/designs') return designs;
    if (path === '/roles/nova-practice-team/validate') {
      assert.deepEqual(roleProfileSchema.parse(body), body);
      return { valid: true };
    }
    if (path === '/roles/nova-practice-team') {
      assert.equal(method, 'PUT');
      assert.equal(body.expectedRowVersion, 0);
      assert.equal(roles.length, 0);
      const document = roleProfileSchema.parse(body);
      roles.push({
        id: document.metadata.id,
        rowVersion: 1,
        versions: [{ document, version: '1.0.0', checksum: 'checksum', published: false }],
      });
      return document;
    }
    if (path === '/roles/nova-practice-team/publish') {
      assert.deepEqual(body, {
        expectedRowVersion: 1,
        expectedChecksum: 'checksum',
        expectedVersion: '1.0.0',
      });
      roles[0].versions[0].published = true;
      return roles[0].versions[0].document;
    }
    if (path === '/designs/roles/nova-practice-team') return candidateRole();
    if (path === '/designs/catalog')
      return { plans: designs.filter((r) => r.publishedVersion).map((r) => r.document) };
    if (path === '/designs/preview') {
      const doc = workDesignSchema.parse(body.document);
      if (doc.kind === 'team')
        assert.ok(
          doc.nodes.every((n) =>
            designs.some((d) => d.publishedVersion && d.document.id === n.scenarioId),
          ),
        );
      return { valid: true, plan: { id: doc.id, version: doc.version, checksum: 'sum' } };
    }
    if (method === 'PUT' && path.startsWith('/designs/')) {
      assert.equal(body.expectedRevision, 0);
      const document = workDesignSchema.parse(body.document);
      assert.equal(path, '/designs/' + document.id);
      assert.ok(!designs.some((r) => r.document.id === document.id));
      const row = { document, revision: 1, publishedVersion: null };
      designs.push(row);
      return row;
    }
    if (path.startsWith('/designs/') && path.endsWith('/publish')) {
      assert.deepEqual(body, { expectedRevision: 1, expectedChecksum: 'sum' });
      const row = designs.find((r) => r.document.id === path.split('/')[2]);
      row.publishedVersion = row.document.version;
      return row;
    }
    throw Error('unexpected ' + path);
  };
  return { request, roles, designs, writes, log: () => {} };
}
test('only explicit loopback HTTP or HTTPS origins are accepted', () => {
  for (const target of [
    'http://intranet.example',
    'https://member:password@hub.local',
    'https://example.org#fake',
    'http://127.0.0.1@public.example',
    'file:///folder',
    'https://example.org?token=bad',
    undefined,
  ])
    assert.throws(() => apiBase(target));
  assert.equal(apiBase('https://example.org/hub/'), 'https://example.org/hub/api/v1');
  assert.equal(apiBase('http://127.0.0.1:3269/api/v1'), 'http://127.0.0.1:3269/api/v1');
});
test('creates stable six drafts, explicitly publishes the same documents once in dependency order', async () => {
  const hub = server();
  await seed(hub);
  assert.equal(hub.writes.length, 6);
  assert.equal(hub.designs.length, 5);
  assert.deepEqual(hub.roles[0].versions[0].document, practiceRole());
  assert.deepEqual(
    hub.designs[4].document.nodes.map((n) => n.dependsOn),
    [[], ['product'], ['product'], ['frontend', 'backend']],
  );
  assert.deepEqual(
    hub.designs.map((r) => r.publishedVersion),
    [null, null, null, null, null],
  );
  assert.ok(hub.designs.slice(0, 4).every((r) => r.document.steps.every((s) => !s.workspaceWrite)));
  await seed(hub);
  assert.equal(hub.writes.length, 6);
  await seed({ ...hub, publish: true });
  await seed({ ...hub, publish: true });
  assert.equal(hub.writes.length, 12);
  assert.ok(hub.designs.every((r) => r.publishedVersion === '1.0.0'));
});
test('does not change an unrelated or edited same-ID document', async () => {
  const hub = server();
  hub.designs.push({ document: { id: 'nova-practice-test', name: 'custom' } });
  await assert.rejects(() => seed({ ...hub, publish: true }), /内容不同/);
  assert.deepEqual(hub.writes, []);
});
test('stops if a catalog entry, runtime binding, or role preview is invalid', async () => {
  for (const [badPath, response] of [
    ['/capabilities/nova-qa', {}],
    ['/capabilities/nova-qa', { id: 'nova-qa', type: 'skill', versions: [{ version: '1.0.0' }] }],
    ['/roles/nova-practice-team/validate', { valid: false, issues: ['example'] }],
  ]) {
    const hub = server();
    await assert.rejects(() =>
      seed({
        ...hub,
        publish: true,
        request: (path, ...args) => (path === badPath ? response : hub.request(path, ...args)),
      }),
    );
    assert.deepEqual(hub.writes, []);
  }
});
test('a rejected preview never publishes its scenario or dependants', async () => {
  const hub = server();
  await assert.rejects(
    () =>
      seed({
        ...hub,
        publish: true,
        request: (path, ...args) =>
          path === '/designs/preview'
            ? { valid: false, issues: ['reject'] }
            : hub.request(path, ...args),
      }),
    /reject/,
  );
  assert.equal(hub.writes.length, 2);
  assert.equal(hub.designs.length, 0);
});
