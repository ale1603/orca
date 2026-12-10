import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'

export type ActionOutcome = { ok: true } | { ok: false; message: string }

export type ConfirmedAction = {
  title: string
  description: string
  run: () => Promise<ActionOutcome>
  /** Toast shown when the action worked. */
  success: string
  onDone: () => void
  /** A production deploy or anything else hard to undo: the confirm button goes red. */
  destructive?: boolean
}

const errorText = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

/** Every OpenSalud action that changes GitLab goes through here: it names what will happen and waits for a yes. */
export function useConfirmedAction(): {
  ask: (action: ConfirmedAction) => void
  dialog: React.JSX.Element
} {
  const t = useTranslate()
  const [action, setAction] = useState<ConfirmedAction | null>(null)
  const [busy, setBusy] = useState(false)

  const confirm = async (): Promise<void> => {
    if (!action || busy) {
      return
    }
    setBusy(true)
    try {
      const result = await action.run().catch((error: unknown) => ({
        ok: false as const,
        message: errorText(error)
      }))
      if (result.ok) {
        toast.success(action.success)
        action.onDone()
      } else {
        toast.error(result.message)
      }
    } finally {
      setBusy(false)
      setAction(null)
    }
  }

  const dialog = (
    <Dialog open={action !== null} onOpenChange={(open) => !open && !busy && setAction(null)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{action?.title}</DialogTitle>
          <DialogDescription>{action?.description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={() => setAction(null)}>
            {t('auto.opensalud.use.confirmed.action.8296568855', 'Cancel')}
          </Button>
          <Button
            variant={action?.destructive ? 'destructive' : 'default'}
            disabled={busy}
            onClick={() => void confirm()}
          >
            {t('auto.opensalud.use.confirmed.action.79d5ed55ab', 'Confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
  return { ask: setAction, dialog }
}
