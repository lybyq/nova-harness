import { describe, expect, it } from 'vitest';
import { checksumOf } from '@nova-cbb/harness-shared';
import { gitLabSourceSchema } from '@nova-cbb/harness-contracts';
import { gitLabCapability } from './capability.js';
import type { DiscoveredGitLabProject } from './gitlab-source.js';

describe('GitLab capability mapping', () => {
  it('uses tag-specific manifests, configured API base and custom manifest path', () => {
    const config = gitLabSourceSchema.parse({
      id: 'corp',
      displayName: 'Corp',
      type: 'gitlab',
      baseUrl: 'http://gitlab.intra/gitlab',
      apiPath: '/api/v4',
      rootGroup: 'ai',
      manifestPath: 'config/nova.yaml',
    });
    const old =
      'dependencies:\n  - id: helper\n    range: ^1\nruntimeBindings:\n  claude-code:\n    type: skill\n';
    const item: DiscoveredGitLabProject = {
      capabilityType: 'skill',
      project: {
        id: 1,
        name: 'Skill',
        path: 'skill',
        path_with_namespace: 'ai/skills/skill',
        description: null,
        default_branch: 'main',
        archived: false,
        visibility: 'private',
        last_activity_at: new Date(0).toISOString(),
        web_url: 'http://wrong-host/ai/skill',
      },
      manifestContent: 'metadata:\n  id: skill\ndependencies:\n  - id: helper\n    range: ^2\n',
      manifestPath: config.manifestPath,
      entryPath: 'SKILL.md',
      entryExists: true,
      defaultBranchCommitSha: 'a'.repeat(40),
      tags: [{ name: 'v1.0.0', target: 'b'.repeat(40) }],
      tagManifests: [{ commitSha: 'b'.repeat(40), manifestContent: old, entryExists: true }],
      maintainers: [],
    };
    const capability = gitLabCapability(config, item);
    expect(capability.versions[0]).toMatchObject({
      manifestChecksum: checksumOf(old),
      dependencies: [{ id: 'helper', range: '^1' }],
      runtimeBindings: { 'claude-code': { type: 'skill' } },
      artifact: {
        manifestPath: 'config/nova.yaml',
        url: `http://gitlab.intra/gitlab/api/v4/projects/1/repository/archive.tar.gz?sha=${'b'.repeat(40)}`,
      },
    });
  });
});
