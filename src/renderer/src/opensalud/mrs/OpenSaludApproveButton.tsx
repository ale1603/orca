import { useEffect, useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { GitLabWorkItem, GitLabWorkItemDetails } from '../../../../shared/gitlab/gitlab-types'
import { approvedByMe, isClosedState, mrLocator } from '../../../../shared/opensalud/mrs/mrs-rules'

/** Rendered by Orca's MR dialog next to Merge (touch point in gitlab-item-dialog-view.tsx). */
export function OpenSaludApproveButton({
  item,
  details,
  onDone
}: {
  item: GitLabWorkItem
  details: GitLabWorkItemDetails | null
  onDone: () => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const at = mrLocator(item.url)
  // undefined = still loading; null = unknown (the request failed).
  const [me, setMe] = useState<string | null | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const host = at?.host ?? null

  useEffect(() => {
    let stale = false
    if (host) {
      void window.api.opensalud.mrs
        .me(host)
        .catch(() => null)
        .then((user) => {
          if (!stale) {
            setMe(user)
          }
        })
    }
    return () => {
      stale = true
    }
  }, [host])

  // Drafts are open MRs in GitLab and this team reviews them, so only truly closed states hide the button.
  const state = details?.item.state ?? item.state
  if (!at || item.type !== 'mr' || isClosedState(state)) {
    return null
  }
  const approvalState = details?.approvalState
  const revoke = approvedByMe(approvalState?.approvedBy ?? [], me ?? null)

  const run = async (): Promise<void> => {
    setBusy(true)
    try {
      const result = await window.api.opensalud.mrs.approve({ ...at, revoke })
      if (!result.ok) {
        toast.error(result.message)
        return
      }
      toast.success(
        revoke
          ? t('auto.opensalud.mrs.OpenSaludApproveButton.5bc4de6b35', 'Approval revoked')
          : t('auto.opensalud.mrs.OpenSaludApproveButton.024bd54254', 'Approved')
      )
      onDone()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Button
      size="sm"
      {...(revoke ? { variant: 'outline' as const } : {})}
      disabled={busy || !approvalState || me === undefined}
      onClick={() => void run()}
    >
      {busy ? <LoaderCircle className="size-3.5 animate-spin" /> : null}
      {revoke
        ? t('auto.opensalud.mrs.OpenSaludApproveButton.ac5c67cc15', 'Revoke approval')
        : t('auto.opensalud.mrs.OpenSaludApproveButton.84295e28cf', 'Approve')}
    </Button>
  )
}
