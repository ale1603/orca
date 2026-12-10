import { useEffect } from 'react'
import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { newlyPending, pendingKeys } from '../../../../shared/opensalud/pruebas/pruebas-rules'
import { usePruebasStore } from './pruebas-store'

// Shared by every mounted badge (sidebar entry and page tabs can both be on screen): one baseline, one toast per task.
let seen: string[] | null = null

/**
 * A toast when a task enters `pending check` while the app is open. The first load only sets the baseline.
 * shortcut: in-app toast, not an OS notification (Orca's notification dispatch is closed to our own source); upgrade
 * to `new Notification(...)` if it must show while the window is in the background.
 */
export function usePendingAnnounce(): void {
  const tasks = usePruebasStore((state) => state.tasks)
  const status = usePruebasStore((state) => state.status)
  const cfg = usePruebasStore((state) => state.config?.pruebas ?? null)

  useEffect(() => {
    if (!cfg || status !== 'ready') {
      return
    }
    const now = pendingKeys(tasks, cfg)
    if (seen !== null) {
      for (const key of newlyPending(seen, now)) {
        const task = tasks.find((candidate) => candidate.key === key)
        toast.message(
          translate(
            'auto.opensalud.pruebas.use.pending.announce.c063bc138c',
            'A task is ready to test'
          ),
          { description: task?.title }
        )
      }
    }
    seen = now
  }, [tasks, status, cfg])
}
