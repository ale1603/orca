import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { GitLabWorkItem, GitLabWorkItemDetails } from '../../../../shared/gitlab/gitlab-types'
import { isClosedState, mrLocator } from '../../../../shared/opensalud/mrs/mrs-rules'
import type { MrEditState } from '../../../../shared/opensalud/mrs/mrs-types'
import type { ActionResult } from '../../../../shared/opensalud/pipelines/pipelines-types'
import { useRemote } from '../use-remote'
import { OpenSaludApproveButton } from './OpenSaludApproveButton'

/** Rendered by Orca's MR dialog next to Merge (touch point in gitlab-item-dialog-view.tsx): approve, draft and assignment. */
export function OpenSaludMrActions({
  item,
  details,
  onDone
}: {
  item: GitLabWorkItem
  details: GitLabWorkItemDetails | null
  onDone: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const at = mrLocator(item.url)
  const state = details?.item.state ?? item.state
  const editable = item.type === 'mr' && at !== null && !isClosedState(state)
  // The key names the MR: the state (and the busy flag) of another MR is never shown.
  const key = editable && at ? `${at.host}|${at.projectPath}|${at.iid}` : null
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const busy = busyKey !== null && busyKey === key
  const edit = useRemote<MrEditState | null>(key, null, () =>
    at ? window.api.opensalud.mrs.state(at) : Promise.resolve(null)
  )

  const run = async (change: () => Promise<ActionResult>, success: string): Promise<void> => {
    if (key === null) {
      return
    }
    setBusyKey(key)
    try {
      const result = await change()
      if (result.ok) {
        toast.success(success)
        edit.reload()
        onDone()
      } else {
        toast.error(result.message)
      }
    } catch (failure) {
      toast.error(failure instanceof Error ? failure.message : String(failure))
    } finally {
      setBusyKey((current) => (current === key ? null : current))
    }
  }

  const current = edit.data
  return (
    <>
      <OpenSaludApproveButton item={item} details={details} onDone={onDone} />
      {editable && at && current ? (
        <>
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() =>
              void run(
                () => window.api.opensalud.mrs.setDraft({ ...at, draft: !current.draft }),
                current.draft
                  ? t('auto.opensalud.mrs.OpenSaludMrActions.3e02dd565c', 'Marked as ready')
                  : t('auto.opensalud.mrs.OpenSaludMrActions.b65209743f', 'Converted to draft')
              )
            }
          >
            {current.draft
              ? t('auto.opensalud.mrs.OpenSaludMrActions.82ad61589a', 'Mark as ready')
              : t('auto.opensalud.mrs.OpenSaludMrActions.a17e827601', 'Convert to draft')}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() =>
              void run(
                () =>
                  window.api.opensalud.mrs.setAssigned({ ...at, assigned: !current.assignedToMe }),
                current.assignedToMe
                  ? t('auto.opensalud.mrs.OpenSaludMrActions.d41fff77b3', 'Unassigned')
                  : t('auto.opensalud.mrs.OpenSaludMrActions.c28eef64d5', 'Assigned to you')
              )
            }
          >
            {current.assignedToMe
              ? t('auto.opensalud.mrs.OpenSaludMrActions.c0155a5790', 'Unassign me')
              : t('auto.opensalud.mrs.OpenSaludMrActions.fc534b97fe', 'Assign to me')}
          </Button>
        </>
      ) : null}
      {editable && edit.error ? (
        <Button variant="ghost" size="sm" title={edit.error} onClick={edit.reload}>
          {t('auto.opensalud.mrs.OpenSaludMrActions.3023e62da1', 'Retry reading the MR state')}
        </Button>
      ) : null}
    </>
  )
}
