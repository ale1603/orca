import type {
  AssignedTasks,
  IssueDetail,
  ItemLocator,
  Listed,
  MentionRow
} from '../../../../shared/opensalud/tareas/tareas-types'
import { useRemote, type Remote } from '../use-remote'

const NO_TASKS: AssignedTasks = {
  rows: [],
  truncated: false,
  epicsUnavailable: false,
  labelColors: {}
}
const NO_MENTIONS: Listed<MentionRow> = { rows: [], truncated: false }

/** Issues and MRs assigned to me on `host`; a null host (not configured, or another tab is active) reads nothing. */
export function useAssigned(host: string | null): Remote<AssignedTasks> {
  return useRemote(
    host ? `tareas:${host}:assigned` : null,
    NO_TASKS,
    () => window.api.opensalud.tareas.assigned(),
    true
  )
}

/** Pending mentions on `host`; the page loads them, the sidebar badge only shows what was loaded. */
export function useMentions(host: string | null): Remote<Listed<MentionRow>> {
  return useRemote(
    host ? `tareas:${host}:mentions` : null,
    NO_MENTIONS,
    () => window.api.opensalud.tareas.mentions(),
    true
  )
}

/** The issue the dialog shows. Manual: one already in memory is shown as it was until ↻; the dialog asks once for a new one. */
export function useIssueDetail(at: ItemLocator | null): Remote<IssueDetail | null> {
  const key = at ? `tareas:detail|${at.host}|${at.projectPath}|${at.iid}` : null
  return useRemote(
    key,
    null,
    () => (at ? window.api.opensalud.tareas.detail(at) : Promise.resolve(null)),
    true
  )
}
