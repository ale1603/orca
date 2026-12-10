import { useState } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { mrLocator } from '../../../../shared/opensalud/mrs/mrs-rules'
import type { MrLocator, ReviewerMode } from '../../../../shared/opensalud/mrs/mrs-types'
import { replaceMr, summarizeBatch } from '../../../../shared/opensalud/mrs/review-rules'
import type { ReviewBoard, ReviewMr } from '../../../../shared/opensalud/mrs/review-types'
import type { ActionResult } from '../../../../shared/opensalud/pipelines/pipelines-types'
import { patchRemote } from '../use-remote'
import { REVIEW_BOARD_KEY } from './use-review-board'

export type MrEdit = {
  /** Key of the MR (or batch) being changed; its buttons are disabled meanwhile. */
  busy: string | null
  setDraft: (mr: ReviewMr, draft: boolean) => Promise<void>
  markAllReady: (key: string, mrs: ReviewMr[]) => Promise<void>
  setReviewer: (mr: ReviewMr, mode: ReviewerMode) => Promise<void>
}

export const mrKeyOf = (mr: Pick<ReviewMr, 'projectId' | 'iid'>): string =>
  `${mr.projectId}!${mr.iid}`

const failure = (error: unknown): ActionResult => ({
  ok: false,
  message: error instanceof Error ? error.message : String(error)
})

/** After a change, only that MR is re-read and swapped into the board the page and the badge share; a failed read leaves the row as it was. */
async function refresh(at: MrLocator): Promise<void> {
  const fresh = await window.api.opensalud.mrs.one(at).catch(() => null)
  if (fresh) {
    patchRemote<ReviewBoard>(REVIEW_BOARD_KEY, (board) => replaceMr(board, fresh))
  }
}

/** Draft and reviewer changes with a toast; one change at a time per MR; a refused change leaves the board untouched. */
export function useMrEdit(): MrEdit {
  const t = useTranslate()
  const [busy, setBusy] = useState<string | null>(null)

  const send = async (
    mr: ReviewMr,
    change: (at: MrLocator) => Promise<ActionResult>
  ): Promise<ActionResult> => {
    const at = mrLocator(mr.url)
    if (!at) {
      return {
        ok: false,
        message: t('auto.opensalud.mrs.use.mr.edit.001d7ca53b', 'Not a merge request url')
      }
    }
    const result = await change(at).catch(failure)
    if (result.ok) {
      await refresh(at)
    }
    return result
  }

  const run = async (key: string, work: () => Promise<void>): Promise<void> => {
    setBusy(key)
    try {
      await work()
    } finally {
      setBusy((current) => (current === key ? null : current))
    }
  }

  const report = (result: ActionResult, success: string): void => {
    if (result.ok) {
      toast.success(success)
    } else {
      toast.error(result.message)
    }
  }

  return {
    busy,
    setDraft: (mr, draft) =>
      run(mrKeyOf(mr), async () => {
        const result = await send(mr, (at) => window.api.opensalud.mrs.setDraft({ ...at, draft }))
        report(
          result,
          draft
            ? t('auto.opensalud.mrs.use.mr.edit.d6b2275429', 'Converted to draft')
            : t('auto.opensalud.mrs.use.mr.edit.0caebe9008', 'Marked as ready for review')
        )
      }),
    markAllReady: (key, mrs) =>
      run(key, async () => {
        // One after another: a batch of PUTs in parallel would race on the same epic.
        const results: ActionResult[] = []
        for (const mr of mrs) {
          results.push(
            await send(mr, (at) => window.api.opensalud.mrs.setDraft({ ...at, draft: false }))
          )
        }
        const { done, failed, message } = summarizeBatch(results)
        if (failed === 0) {
          toast.success(
            t('auto.opensalud.mrs.use.mr.edit.683f1caf1d', 'Marked as ready for review: {{done}}', {
              done
            })
          )
        } else {
          toast.error(
            t(
              'auto.opensalud.mrs.use.mr.edit.2da6b9540d',
              '{{done}} done, {{failed}} failed: {{message}}',
              {
                done,
                failed,
                message: message ?? ''
              }
            )
          )
        }
      }),
    setReviewer: (mr, mode) =>
      run(mrKeyOf(mr), async () => {
        const result = await send(mr, (at) => window.api.opensalud.mrs.setReviewer({ ...at, mode }))
        report(
          result,
          mode === 'release'
            ? t('auto.opensalud.mrs.use.mr.edit.2b64fa6ed7', 'You stopped reviewing')
            : t('auto.opensalud.mrs.use.mr.edit.c98d6c7c16', 'You are the reviewer')
        )
      })
  }
}
