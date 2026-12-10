/** One page of `group.mergeRequests` as GitLab 18.6 answered on 2026-12-03, trimmed to three MRs and anonymized. */
export const GROUP_MRS_PAGE = {
  data: {
    group: {
      mergeRequests: {
        pageInfo: { hasNextPage: true, endCursor: 'eyJpZCI6IjE1NzcifQ' },
        nodes: [
          {
            iid: '1077',
            draft: false,
            title: 'MR 0 epics#300',
            description: 'Tarea: #40 (epic grp/epics#300). Closes #40',
            sourceBranch: 'features/40-x',
            targetBranch: 'development',
            diffHeadSha: 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678',
            webUrl: 'https://gitlab.example.com/grp/launcher/-/merge_requests/1077',
            createdAt: '2026-11-30T12:06:29Z',
            updatedAt: '2026-12-03T11:49:46Z',
            detailedMergeStatus: 'UNCHECKED',
            conflicts: false,
            labels: { nodes: [{ title: 'QA: tester' }] },
            project: { id: 'gid://gitlab/Project/11', fullPath: 'grp/launcher' },
            author: { username: 'dev0' },
            reviewers: { nodes: [{ id: 'gid://gitlab/User/53', username: 'rev0' }] },
            approvedBy: { nodes: [{ username: 'appr0' }] },
            assignees: { nodes: [{ username: 'dev0' }] },
            headPipeline: {
              id: 'gid://gitlab/Ci::Pipeline/29939',
              status: 'MANUAL',
              jobs: {
                nodes: [
                  {
                    id: 'gid://gitlab/Ci::Build/67079',
                    name: 'validar-tarea-para-mergear',
                    status: 'MANUAL',
                    allowFailure: false,
                    manualJob: true
                  },
                  {
                    id: 'gid://gitlab/Ci::Build/67078',
                    name: 'desplegar-en-dev',
                    status: 'FAILED',
                    allowFailure: false,
                    manualJob: false
                  },
                  {
                    id: 'gid://gitlab/Ci::Build/67076',
                    name: 'probar-tarea-en-desarrollo',
                    status: 'SUCCESS',
                    allowFailure: true,
                    manualJob: true
                  }
                ]
              }
            }
          },
          {
            iid: '269',
            draft: true,
            title: 'Draft: MR 1 epics#301',
            description: 'Tarea: #41 (epic grp/epics#301). Closes #41',
            sourceBranch: 'features/41-x',
            targetBranch: 'development',
            diffHeadSha: 'b2c3d4e5f60718293a4b5c6d7e8f9012345678a1',
            webUrl: 'https://gitlab.example.com/grp/dashboard/-/merge_requests/269',
            createdAt: '2026-12-03T19:20:50Z',
            updatedAt: '2026-12-03T19:37:12Z',
            detailedMergeStatus: 'DRAFT_STATUS',
            conflicts: false,
            labels: { nodes: [] },
            project: { id: 'gid://gitlab/Project/19', fullPath: 'grp/dashboard' },
            author: { username: 'dev1' },
            reviewers: { nodes: [] },
            approvedBy: { nodes: [] },
            assignees: { nodes: [{ username: 'dev1' }] },
            headPipeline: {
              id: 'gid://gitlab/Ci::Pipeline/30109',
              status: 'MANUAL',
              jobs: {
                nodes: [
                  {
                    id: 'gid://gitlab/Ci::Build/67683',
                    name: 'validar-tarea-para-mergear',
                    status: 'MANUAL',
                    allowFailure: false,
                    manualJob: true
                  },
                  {
                    id: 'gid://gitlab/Ci::Build/67681',
                    name: 'desplegar-en-dev',
                    status: 'SKIPPED',
                    allowFailure: false,
                    manualJob: false
                  },
                  {
                    id: 'gid://gitlab/Ci::Build/67680',
                    name: 'probar-tarea-en-desarrollo',
                    status: 'MANUAL',
                    allowFailure: true,
                    manualJob: true
                  }
                ]
              }
            }
          },
          {
            iid: '453',
            draft: false,
            title: 'MR 2 epics#302',
            description: 'Tarea: #42 (epic grp/epics#302). Closes #42',
            sourceBranch: 'features/42-x',
            targetBranch: 'development',
            diffHeadSha: 'c3d4e5f60718293a4b5c6d7e8f9012345678a1b2',
            webUrl: 'https://gitlab.example.com/grp/legacy/-/merge_requests/453',
            createdAt: '2026-12-03T09:54:50Z',
            updatedAt: '2026-12-03T09:54:53Z',
            detailedMergeStatus: 'MERGEABLE',
            conflicts: false,
            labels: { nodes: [] },
            project: { id: 'gid://gitlab/Project/4', fullPath: 'grp/legacy' },
            author: { username: 'dev2' },
            reviewers: { nodes: [] },
            approvedBy: { nodes: [] },
            assignees: { nodes: [{ username: 'dev2' }] },
            headPipeline: null
          }
        ]
      }
    }
  }
}
