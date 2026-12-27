import {
  capabilitySchema,
  sourceManifestSchema,
  type Capability,
  type GitLabSourceConfig,
} from '@nova-cbb/harness-contracts';
import { checksumOf } from '@nova-cbb/harness-shared';
import { parse } from 'yaml';
import type { DiscoveredGitLabProject } from './gitlab-source.js';

/** 固定提交的归档、manifest 与依赖声明必须来自同一版本。 */
export function gitLabCapability(
  config: GitLabSourceConfig,
  item: DiscoveredGitLabProject,
): Capability {
  const document: unknown = item.manifestContent ? parse(item.manifestContent) : {};
  const metadata = isRecord(document) && isRecord(document.metadata) ? document.metadata : {};
  const tagged = item.tags
    .map((tag) => ({ tag, version: tag.name.replace(/^v/, '') }))
    .filter(({ version }) => /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version));
  const snapshots = tagged.length
    ? tagged.map(({ tag, version }) => {
        const commitSha = tag.commit?.id ?? tag.target;
        const snapshot = item.tagManifests.find((entry) => entry.commitSha === commitSha);
        return {
          version,
          commitSha,
          manifestContent: snapshot?.manifestContent,
          entryExists: snapshot?.entryExists ?? false,
        };
      })
    : [
        {
          version: `0.0.0-${item.defaultBranchCommitSha.slice(0, 12)}`,
          commitSha: item.defaultBranchCommitSha,
          manifestContent: item.manifestContent,
          entryExists: item.entryExists,
        },
      ];
  const validSnapshots = snapshots.filter((snapshot) => snapshot.entryExists);
  // 新增 Skill 在旧标签中没有入口时，使用已固定的默认分支提交，不发布不可安装的标签。
  if (!validSnapshots.length && item.entryExists)
    validSnapshots.push({
      version: `0.0.0-${item.defaultBranchCommitSha.slice(0, 12)}`,
      commitSha: item.defaultBranchCommitSha,
      manifestContent: item.manifestContent,
      entryExists: true,
    });
  const recommended = validSnapshots[0] ?? snapshots[0]!;
  const declarations = sourceManifestSchema.parse(
    recommended.manifestContent ? parse(recommended.manifestContent) : {},
  );
  const archiveUrl = `${config.baseUrl.replace(/\/$/, '')}${config.apiPath.replace(/\/$/, '')}/projects/${item.project.id}/repository/archive.tar.gz`;
  return capabilitySchema.parse({
    id:
      typeof metadata.id === 'string'
        ? metadata.id
        : item.capabilityType === 'skill' && item.entryPath !== 'SKILL.md'
          ? `${item.project.path}--${item.entryPath.slice(0, -'/SKILL.md'.length).replace(/[^a-zA-Z0-9._-]/g, '-')}`
          : item.project.path,
    type: item.capabilityType,
    name: item.project.path,
    displayName:
      typeof metadata.displayName === 'string' ? metadata.displayName : item.project.name,
    description:
      typeof metadata.description === 'string'
        ? metadata.description
        : (item.project.description ?? item.readmeSummary ?? ''),
    tags: declarations.tags.length ? declarations.tags : (item.project.topics ?? []),
    categories: declarations.categories,
    maintainers: item.maintainers.map((member) => ({ name: member.name })),
    riskLevel: declarations.riskLevel,
    source: {
      sourceId: config.id,
      kind: 'gitlab',
      locator: item.project.path_with_namespace,
      projectId: item.project.id,
    },
    versions: validSnapshots.map((snapshot, index) => {
      const manifest = sourceManifestSchema.parse(
        snapshot.manifestContent ? parse(snapshot.manifestContent) : {},
      );
      return {
        version: snapshot.version,
        recommended: index === 0,
        commitSha: snapshot.commitSha,
        artifact: {
          kind: 'gitlab-archive',
          url: `${archiveUrl}?sha=${encodeURIComponent(snapshot.commitSha)}`,
          entryPath: item.entryPath,
          manifestPath:
            item.manifestPath ??
            (item.capabilityType === 'skill' && item.entryPath !== 'SKILL.md'
              ? `${item.entryPath.slice(0, -'SKILL.md'.length)}${config.manifestPath}`
              : config.manifestPath),
        },
        manifestChecksum: checksumOf(snapshot.manifestContent ?? {}),
        dependencies: manifest.dependencies,
        conflicts: manifest.conflicts,
        runtimeBindings: Object.keys(manifest.runtimeBindings).length
          ? manifest.runtimeBindings
          : item.capabilityType === 'skill' || item.entryPath === 'package.json'
            ? { 'deepseek-harness': { type: item.capabilityType } }
            : { 'claude-code': { type: 'plugin' } },
      };
    }),
    secrets: declarations.secrets,
    configuration: declarations.configuration,
    sourceMetadata: {
      entryPath: item.entryPath,
      entryExists: recommended.entryExists,
      visibility: item.project.visibility,
      webUrl: item.project.web_url,
      lastActivityAt: item.project.last_activity_at,
      maintainers: item.maintainers,
    },
    adminOverrides: {},
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
