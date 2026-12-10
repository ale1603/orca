import { ipcRenderer } from 'electron'
import type { CallBudget } from '../../../shared/opensalud/call-counter'
import type { OpenSaludConfig } from '../../../shared/opensalud/opensalud-config'
import type {
  EnvProject,
  HealthResult,
  ProjectEnvs
} from '../../../shared/opensalud/entornos/entornos-types'
import type {
  ApproveResult,
  MrEditState,
  ReviewerMode
} from '../../../shared/opensalud/mrs/mrs-types'
import type { ReviewBoard, ReviewMr } from '../../../shared/opensalud/mrs/review-types'
import type {
  ActionResult,
  JobActionInput,
  JobRef,
  ListQuery,
  PipelineActionInput,
  PipelineJob,
  PipelineRef,
  PipelineRow
} from '../../../shared/opensalud/pipelines/pipelines-types'
import type { ProjectRelease } from '../../../shared/opensalud/releases/releases-types'
import type { DraftNote, NewDraftPosition } from '../../../shared/opensalud/review/review-types'
import type {
  AssignedTasks,
  CommentResult,
  Listed,
  MentionRow,
  IssueDetail
} from '../../../shared/opensalud/tareas/tareas-types'
import type {
  JobActionResult,
  MrPipelineResult,
  MrRef,
  NewPipelineResult,
  PruebasList,
  TaskDetail
} from '../../../shared/opensalud/pruebas/pruebas-types'

export type OpenSaludApi = {
  config: {
    get: () => Promise<OpenSaludConfig>
    setGitLabHost: (host: string) => Promise<OpenSaludConfig>
    setPruebas: (json: string) => Promise<OpenSaludConfig>
    setEntornos: (json: string) => Promise<OpenSaludConfig>
  }
  budget: {
    get: () => Promise<CallBudget>
  }
  entornos: {
    projects: () => Promise<EnvProject[]>
    load: (ref: { projectId: number }) => Promise<ProjectEnvs>
    health: (ref: { projectId: number; envName: string }) => Promise<HealthResult>
    setSelection: (ids: number[]) => Promise<OpenSaludConfig>
  }
  pruebas: {
    list: () => Promise<PruebasList>
    task: (ref: { epicIid: number | null; mrs: MrRef[] }) => Promise<TaskDetail>
    act: (input: {
      project: number
      jobId: number
      kind: 'play' | 'retry'
      motivo?: string
    }) => Promise<JobActionResult>
    newPipeline: (epicIid: number) => Promise<NewPipelineResult>
    runMrPipeline: (mr: MrRef) => Promise<MrPipelineResult>
  }
  pipelines: {
    list: (query: ListQuery) => Promise<PipelineRow[]>
    jobs: (ref: PipelineRef) => Promise<PipelineJob[]>
    trace: (ref: JobRef) => Promise<string>
    act: (input: JobActionInput) => Promise<ActionResult>
    actPipeline: (input: PipelineActionInput) => Promise<ActionResult>
  }
  releases: {
    project: (ref: { projectId: number }) => Promise<ProjectRelease>
  }
  review: {
    drafts: (ref: { host: string; projectPath: string; iid: number }) => Promise<DraftNote[]>
    create: (input: {
      host: string
      projectPath: string
      iid: number
      note: string
      position: NewDraftPosition | null
    }) => Promise<ActionResult>
    update: (input: {
      host: string
      projectPath: string
      iid: number
      draftId: number
      note: string
    }) => Promise<ActionResult>
    remove: (input: {
      host: string
      projectPath: string
      iid: number
      draftId: number
    }) => Promise<ActionResult>
    publish: (ref: { host: string; projectPath: string; iid: number }) => Promise<ActionResult>
  }
  tareas: {
    assigned: () => Promise<AssignedTasks>
    mentions: () => Promise<Listed<MentionRow>>
    done: (todoId: number) => Promise<ActionResult>
    detail: (ref: { host: string; projectPath: string; iid: number }) => Promise<IssueDetail>
    comment: (input: {
      host: string
      projectPath: string
      iid: number
      body: string
    }) => Promise<CommentResult>
  }
  mrs: {
    me: (host: string) => Promise<string | null>
    approve: (input: {
      host: string
      projectPath: string
      iid: number
      revoke: boolean
    }) => Promise<ApproveResult>
    board: () => Promise<ReviewBoard>
    one: (ref: { host: string; projectPath: string; iid: number }) => Promise<ReviewMr | null>
    state: (ref: { host: string; projectPath: string; iid: number }) => Promise<MrEditState>
    setDraft: (input: {
      host: string
      projectPath: string
      iid: number
      draft: boolean
    }) => Promise<ActionResult>
    setAssigned: (input: {
      host: string
      projectPath: string
      iid: number
      assigned: boolean
    }) => Promise<ActionResult>
    setReviewer: (input: {
      host: string
      projectPath: string
      iid: number
      mode: ReviewerMode
    }) => Promise<ActionResult>
  }
}

export const openSaludApi: OpenSaludApi = {
  config: {
    get: () => ipcRenderer.invoke('opensalud:config:get'),
    setGitLabHost: (host) => ipcRenderer.invoke('opensalud:config:setGitLabHost', host),
    setPruebas: (json) => ipcRenderer.invoke('opensalud:config:setPruebas', json),
    setEntornos: (json) => ipcRenderer.invoke('opensalud:config:setEntornos', json)
  },
  budget: {
    get: () => ipcRenderer.invoke('opensalud:budget:get')
  },
  entornos: {
    projects: () => ipcRenderer.invoke('opensalud:entornos:projects'),
    load: (ref) => ipcRenderer.invoke('opensalud:entornos:load', ref),
    health: (ref) => ipcRenderer.invoke('opensalud:entornos:health', ref),
    setSelection: (ids) => ipcRenderer.invoke('opensalud:entornos:setSelection', ids)
  },
  pruebas: {
    list: () => ipcRenderer.invoke('opensalud:pruebas:list'),
    task: (ref) => ipcRenderer.invoke('opensalud:pruebas:task', ref),
    act: (input) => ipcRenderer.invoke('opensalud:pruebas:act', input),
    newPipeline: (epicIid) => ipcRenderer.invoke('opensalud:pruebas:newPipeline', epicIid),
    runMrPipeline: (mr) => ipcRenderer.invoke('opensalud:pruebas:runMrPipeline', mr)
  },
  pipelines: {
    list: (query) => ipcRenderer.invoke('opensalud:pipelines:list', query),
    jobs: (ref) => ipcRenderer.invoke('opensalud:pipelines:jobs', ref),
    trace: (ref) => ipcRenderer.invoke('opensalud:pipelines:trace', ref),
    act: (input) => ipcRenderer.invoke('opensalud:pipelines:act', input),
    actPipeline: (input) => ipcRenderer.invoke('opensalud:pipelines:actPipeline', input)
  },
  releases: {
    project: (ref) => ipcRenderer.invoke('opensalud:releases:project', ref)
  },
  review: {
    drafts: (ref) => ipcRenderer.invoke('opensalud:review:drafts', ref),
    create: (input) => ipcRenderer.invoke('opensalud:review:create', input),
    update: (input) => ipcRenderer.invoke('opensalud:review:update', input),
    remove: (input) => ipcRenderer.invoke('opensalud:review:delete', input),
    publish: (ref) => ipcRenderer.invoke('opensalud:review:publish', ref)
  },
  tareas: {
    assigned: () => ipcRenderer.invoke('opensalud:tareas:assigned'),
    mentions: () => ipcRenderer.invoke('opensalud:tareas:mentions'),
    done: (todoId) => ipcRenderer.invoke('opensalud:tareas:done', todoId),
    detail: (ref) => ipcRenderer.invoke('opensalud:tareas:detail', ref),
    comment: (input) => ipcRenderer.invoke('opensalud:tareas:comment', input)
  },
  mrs: {
    me: (host) => ipcRenderer.invoke('opensalud:mrs:me', host),
    approve: (input) => ipcRenderer.invoke('opensalud:mrs:approve', input),
    board: () => ipcRenderer.invoke('opensalud:mrs:board'),
    one: (ref) => ipcRenderer.invoke('opensalud:mrs:one', ref),
    state: (ref) => ipcRenderer.invoke('opensalud:mrs:state', ref),
    setDraft: (input) => ipcRenderer.invoke('opensalud:mrs:setDraft', input),
    setAssigned: (input) => ipcRenderer.invoke('opensalud:mrs:setAssigned', input),
    setReviewer: (input) => ipcRenderer.invoke('opensalud:mrs:setReviewer', input)
  }
}
