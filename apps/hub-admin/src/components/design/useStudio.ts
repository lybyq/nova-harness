import { computed, ref, shallowRef, watch, onMounted, onBeforeUnmount } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { onBeforeRouteLeave, useRoute } from 'vue-router';
import type {
  WorkDesign,
  WorkDesignRow,
  WorkDesignRole,
  WorkDesignPreview,
  WorkDesignRelease,
} from '@nova-cbb/harness-contracts';
import { useHubApi } from '../../composables/useHubApi';
import type { Capability, CatalogPage } from '../../types';
import {
  asEntry,
  asRole,
  copy,
  freshRole,
  freshDesign,
  nextVersion,
  problems,
  scenarioTemplate,
  uid,
  type Draft,
  type Catalog,
  type Entry,
  type RoleRow,
  type Tab,
} from './model';

import { enterpriseScene } from './enterprise-scenes';
import { composeTeam, adaptiveScene, type StartMode } from './scene-flow';
interface RoleCheck {
  valid: boolean;
  missingCapabilities: string[];
  conflicts: { message: string }[];
  warnings: string[];
  installationOrder: string[];
}
type Report = WorkDesignPreview & { order?: string[] };
const json = (body: object, method = 'POST') => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});
const message = (e: unknown) => (e instanceof Error ? e.message : '服务暂不可用，请重试。');
const encode = encodeURIComponent;

/** 仅在当前草稿与服务器预检快照一致时允许发布。 */
export function useStudio() {
  const { request } = useHubApi();
  const route = useRoute();
  const tab = shallowRef<Tab>(
    route.query.tab === 'role' ? 'role' : route.query.tab === 'team' ? 'team' : 'scenario',
  );
  const draft = ref<Draft>();
  const selected = shallowRef<Entry>();
  const roles = shallowRef<RoleRow[]>([]);
  const published = shallowRef<RoleRow[]>([]);
  const docs = shallowRef<WorkDesignRow[]>([]);
  const catalog = shallowRef<Catalog>({ revision: '', plans: [] });
  const capabilities = shallowRef<Capability[]>([]);
  const roleRefresh = shallowRef(0);
  async function readCapabilities() {
    const caps: Capability[] = [];
    for (let page = 1; ; page++) {
      const res = await request<CatalogPage>('/catalog?pageSize=100&page=' + page);
      caps.push(...res.data);
      if (caps.length >= res.total || !res.data.length) break;
    }
    capabilities.value = caps;
  }
  async function reloadSkills() {
    await guard(async () => {
      const current = await request<RoleRow[]>('/roles?view=published');
      await readCapabilities();
      published.value = current.filter((r) => r.versions[0]?.published);
      verified.value = '';
      roleRefresh.value++;
    });
  }
  const allowed = shallowRef<WorkDesignRole>();
  const roleError = shallowRef('');
  const busy = shallowRef(false),
    error = shallowRef(''),
    ready = shallowRef(false),
    query = shallowRef('');
  const aiEnabled = shallowRef(false),
    creating = shallowRef(false),
    report = shallowRef<Report>(),
    confirming = shallowRef(false);
  const histories = shallowRef<WorkDesignRelease[]>([]),
    showHistory = shallowRef(false);
  const snapshot = shallowRef(''),
    verified = shallowRef('');
  const dirty = computed(() => !!draft.value && JSON.stringify(draft.value) !== snapshot.value);
  const all = computed(() => [
    ...roles.value.filter((r) => r.versions[0]).map(asRole),
    ...docs.value.map(asEntry),
  ]);
  const entries = computed(() =>
    all.value.filter((e) =>
      tab.value === 'role' ? e.draft.kind === 'RoleProfile' : e.draft.kind === tab.value,
    ),
  );
  const visible = computed(() =>
    entries.value.filter((e) =>
      (e.name + ' ' + e.id + ' ' + e.description)
        .toLowerCase()
        .includes(query.value.trim().toLowerCase()),
    ),
  );
  const scenarios = computed(() => catalog.value.plans.filter((p) => p.kind === 'scenario'));
  const issues = computed(() => (draft.value ? problems(draft.value) : []));
  const blocked = computed(() =>
    selected.value && tab.value !== 'role'
      ? catalog.value.blocked?.find((b) => b.id === selected.value?.id)?.reason
      : undefined,
  );
  const targetRole = computed(() => (draft.value?.kind === 'scenario' ? draft.value.roleId : ''));
  const valid = computed(
    () => report.value?.valid === true && verified.value === JSON.stringify(draft.value),
  );
  watch(
    [targetRole, () => catalog.value.revision, roleRefresh],
    async ([id], _prev, cleanup) => {
      roleError.value = '';
      allowed.value = undefined;
      if (!id) return;
      const ctrl = new AbortController();
      cleanup(() => ctrl.abort());
      try {
        const result = await request<WorkDesignRole>('/designs/roles/' + encode(id), {
          signal: ctrl.signal,
        });
        if (!ctrl.signal.aborted) allowed.value = result;
      } catch (e) {
        if (!ctrl.signal.aborted) roleError.value = message(e);
      }
    },
    { immediate: true },
  );
  async function guard(fn: () => Promise<void>) {
    if (busy.value) return;
    busy.value = true;
    error.value = '';
    try {
      await fn();
    } catch (e) {
      error.value = message(e);
      ElMessage.error(error.value);
    } finally {
      busy.value = false;
    }
  }
  function replace(entry?: Entry, custom?: Draft) {
    selected.value = entry;
    draft.value = custom ?? (entry && copy(entry.draft));
    snapshot.value = entry ? JSON.stringify(entry.draft) : '';
    report.value = undefined;
    verified.value = '';
    error.value = '';
    confirming.value = false;
  }
  async function discard() {
    if (!dirty.value) return true;
    return ElMessageBox.confirm('未保存的更改会丢失。是否继续？', '切换设计', {
      confirmButtonText: '放弃更改',
      cancelButtonText: '继续编辑',
      type: 'warning',
    }).then(
      () => true,
      () => false,
    );
  }
  async function select(entry?: Entry) {
    if (!busy.value && (await discard())) replace(entry);
  }
  async function change(t: Tab) {
    if (busy.value || t === tab.value || !(await discard())) return;
    tab.value = t;
    query.value = '';
    replace(entries.value[0]);
  }
  function leave(e: BeforeUnloadEvent) {
    if (dirty.value) {
      e.preventDefault();
      e.returnValue = true;
    }
  }
  onBeforeRouteLeave(() => !busy.value && discard());
  onBeforeUnmount(() => {
    window.removeEventListener('beforeunload', leave);
    window.removeEventListener('nova-hub-reconnect', reconnect);
  });
  async function read() {
    const [rs, pub, rows, cat] = await Promise.all([
      request<RoleRow[]>('/roles'),
      request<RoleRow[]>('/roles?view=published'),
      request<WorkDesignRow[]>('/designs'),
      request<Catalog>('/designs/catalog'),
    ]);
    roles.value = rs;
    published.value = pub.filter((r) => r.versions[0]?.published);
    docs.value = rows;
    catalog.value = cat;
  }
  const reconnect = () => {
    void refresh();
  };
  async function refresh() {
    if (!(await discard())) return;
    await guard(async () => {
      const last =
        selected.value?.id ??
        (!ready.value && typeof route.query.id === 'string' ? route.query.id : undefined);
      await read();
      await readCapabilities();
      aiEnabled.value = (await request<{ enabled: boolean }>('/design-assistant')).enabled;
      ready.value = true;
      const requested = entries.value.find((e) => e.id === last);
      replace(requested ?? (last ? undefined : entries.value[0]));
      if (last && !requested) error.value = '未找到指定配置，请从左侧目录重新选择。';
    });
  }
  onMounted(() => {
    window.addEventListener('beforeunload', leave);
    window.addEventListener('nova-hub-reconnect', reconnect);
    void refresh();
  });
  async function begin() {
    if (!(await discard())) return;
    if (tab.value === 'role') replace(undefined, freshRole());
    else creating.value = true;
  }
  async function create(mode: StartMode, roleId: string, goal: string, selection: string[] = []) {
    await guard(async () => {
      const kind = tab.value;
      if (kind === 'role') return;
      const value =
        mode === 'series' || mode === 'parallel' || mode === 'fork'
          ? composeTeam(selection, scenarios.value, mode)
          : mode === 'adaptive'
            ? adaptiveScene(roleId)
            : mode === 'ai'
              ? await request<WorkDesign>(
                  '/design-assistant',
                  json({
                    kind,
                    goal,
                    ...(kind === 'scenario'
                      ? { roleId }
                      : selection.length
                        ? { scenarioIds: selection }
                        : {}),
                  }),
                )
              : mode === 'blank'
                ? freshDesign(kind, roleId)
                : mode === 'analysis' || mode === 'nest'
                  ? scenarioTemplate(mode, roleId)
                  : enterpriseScene(mode, roleId);
      replace(undefined, value);
      creating.value = false;
      query.value = '';
    });
  }
  function duplicate() {
    if (!draft.value) return;
    const value = copy(draft.value);
    if (value.kind === 'RoleProfile') {
      value.metadata.id = uid('role');
      value.metadata.displayName += ' 副本';
      value.metadata.version = '1.0.0';
    } else {
      value.id = uid(value.kind);
      value.name += ' 副本';
      value.version = '1.0.0';
    }
    replace(undefined, value);
  }
  function revise() {
    const doc = draft.value;
    if (!doc) return;
    const meta = doc.kind === 'RoleProfile' ? doc.metadata : doc;
    meta.version = nextVersion(meta.version);
  }
  async function store(value: Draft) {
    const role = value.kind === 'RoleProfile',
      id = role ? value.metadata.id : value.id;
    const rev = selected.value?.revision ?? 0;
    if (!rev && all.value.some((e) => e.id === id && (e.draft.kind === 'RoleProfile') === role))
      throw Error('标识已被占用，请更换标识。');
    if (role) {
      await request('/roles/' + encode(id), json({ ...value, expectedRowVersion: rev }, 'PUT'));
      const next = await request<RoleRow[]>('/roles');
      const saved = next.find((r) => r.id === id);
      if (
        !saved?.versions[0] ||
        JSON.stringify(normalize(saved.versions[0].document)) !== JSON.stringify(normalize(value))
      )
        throw Error('服务端版本已变化，请刷新后对照自己的草稿。');
      roles.value = next;
      replace(asRole(saved));
    } else {
      const row = await request<WorkDesignRow>(
        '/designs/' + encode(id),
        json({ document: value, expectedRevision: rev }, 'PUT'),
      );
      docs.value = [row, ...docs.value.filter((d) => d.document.id !== id)];
      replace(asEntry(row));
    }
  }
  async function check(value: Draft): Promise<Report> {
    if (value.kind !== 'RoleProfile')
      return request<WorkDesignPreview>('/designs/preview', json({ document: value }));
    const result = await request<RoleCheck>(
      '/roles/' + encode(value.metadata.id) + '/validate',
      json(value),
    );
    return {
      valid: result.valid,
      warnings: result.warnings,
      order: result.installationOrder,
      issues: [
        ...result.conflicts.map((c) => c.message),
        ...result.missingCapabilities.map((id) => '能力不存在 · ' + id),
      ],
    };
  }
  async function save(prepare = false) {
    await guard(async () => {
      if (!draft.value) return;
      if (issues.value.length) throw Error(issues.value.join(' '));
      if (dirty.value) {
        await store(copy(draft.value));
        ElMessage.success('已将草稿保存到 Hub');
      }
      if (prepare) {
        const input = copy(draft.value);
        report.value = await check(input);
        verified.value = JSON.stringify(input);
        confirming.value = true;
      }
    });
  }
  async function publish() {
    if (!selected.value || !valid.value || dirty.value) return;
    await guard(async () => {
      const { id, version, revision } = selected.value!;
      if (tab.value === 'role') {
        const v = roles.value.find((r) => r.id === id)?.versions[0];
        if (!v?.checksum) throw Error('角色校验信息缺失，请刷新后重试。');
        await request(
          '/roles/' + encode(id) + '/publish',
          json({
            expectedVersion: version,
            expectedChecksum: v.checksum,
            expectedRowVersion: revision,
          }),
        );
      } else {
        await request(
          '/designs/' + encode(id) + '/publish',
          json({ expectedRevision: revision, expectedChecksum: report.value?.plan?.checksum }),
        );
      }
      confirming.value = false;
      ElMessage.success('发布成功，Nova 将在下次同步时获取新版本。');
      await read();
      replace(entries.value.find((e) => e.id === id));
    });
  }
  async function history() {
    if (!selected.value) return;
    await guard(async () => {
      histories.value = await request<WorkDesignRelease[]>(
        '/designs/' + encode(selected.value!.id) + '/history',
      );
      showHistory.value = true;
    });
  }
  async function restore(row: WorkDesignRelease) {
    if (!selected.value || !(await discard())) return;
    const value = copy(row.document);
    value.version = nextVersion(selected.value.version);
    replace(selected.value, value);
    showHistory.value = false;
  }
  return {
    tab,
    entries,
    visible,
    roles,
    published,
    docs,
    catalog,
    scenarios,
    capabilities,
    allowed,
    reloadSkills,
    roleError,
    draft,
    selected,
    ready,
    busy,
    dirty,
    error,
    query,
    creating,
    aiEnabled,
    confirming,
    report,
    valid,
    issues,
    blocked,
    showHistory,
    histories,
    select,
    change,
    refresh,
    begin,
    create,
    duplicate,
    revise,
    save,
    publish,
    history,
    restore,
  };
}
function normalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalize);
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => [k, normalize(v)]),
    );
  return value;
}
