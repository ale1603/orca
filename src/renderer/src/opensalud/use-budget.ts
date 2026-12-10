import { useEffect, useState } from 'react'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'
import type { CallBudget } from '../../../shared/opensalud/call-counter'

const POLL_MS = 5_000

/** Calls made to GitLab in the last minute, asked to main every 5 s while the window is visible; null until the first answer or when it cannot be read. */
export function useCallBudget(): CallBudget | null {
  const [budget, setBudget] = useState<CallBudget | null>(null)
  useEffect(() => {
    const run = (): void => {
      void window.api.opensalud.budget
        .get()
        .then(setBudget)
        .catch(() => setBudget(null))
    }
    run()
    return installWindowVisibilityInterval({ run, intervalMs: POLL_MS })
  }, [])
  return budget
}
