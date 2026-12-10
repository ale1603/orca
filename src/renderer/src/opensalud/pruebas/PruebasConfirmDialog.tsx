import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import type { JobConfirm } from '../../../../shared/opensalud/pruebas/pruebas-types'

const MAX_REASON = 500

type Props = {
  confirm: JobConfirm | null
  onCancel: () => void
  onConfirm: (reason: string) => void
}

/** The confirmation each risky job asks for; returning a task also takes an optional reason. */
export function PruebasConfirmDialog({ confirm, onCancel, onConfirm }: Props): React.JSX.Element {
  const t = useTranslate()
  const [reason, setReason] = useState('')
  const title =
    confirm === 'merge'
      ? t('auto.opensalud.pruebas.PruebasConfirmDialog.79170f436b', 'Merge this task?')
      : confirm === 'return'
        ? t('auto.opensalud.pruebas.PruebasConfirmDialog.31f8eb62d6', 'Return this task?')
        : t(
            'auto.opensalud.pruebas.PruebasConfirmDialog.3c978f525a',
            'Validate without going through dev?'
          )
  const body =
    confirm === 'merge'
      ? t(
          'auto.opensalud.pruebas.PruebasConfirmDialog.39618d7f28',
          'Merges the MRs of the epic, back ends first. It needs Maintainer in all projects and is not atomic.'
        )
      : confirm === 'return'
        ? t(
            'auto.opensalud.pruebas.PruebasConfirmDialog.a1a7cfc0d6',
            'The epic goes back for fixes, approvals are revoked and its MRs go to Draft.'
          )
        : t(
            'auto.opensalud.pruebas.PruebasConfirmDialog.acc222acc2',
            'The MR was not tested on dev. Only a Maintainer can do this and it is logged.'
          )

  return (
    <Dialog
      open={confirm !== null}
      onOpenChange={(open) => {
        if (!open) {
          setReason('')
          onCancel()
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{body}</DialogDescription>
        </DialogHeader>
        {confirm === 'return' ? (
          <div className="flex flex-col gap-1">
            <label htmlFor="opensalud-pruebas-reason" className="text-xs font-medium">
              {t('auto.opensalud.pruebas.PruebasConfirmDialog.5c20df065a', 'Reason (optional)')}
            </label>
            <Textarea
              id="opensalud-pruebas-reason"
              value={reason}
              maxLength={MAX_REASON}
              onChange={(event) => setReason(event.target.value)}
              rows={4}
            />
          </div>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            {t('auto.opensalud.pruebas.PruebasConfirmDialog.63c954eaaa', 'Cancel')}
          </Button>
          <Button
            onClick={() => {
              onConfirm(reason)
              setReason('')
            }}
          >
            {t('auto.opensalud.pruebas.PruebasConfirmDialog.5f5d87b54e', 'Confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
