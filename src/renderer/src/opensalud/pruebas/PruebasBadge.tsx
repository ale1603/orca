import { useEffect } from 'react'
import { TONE_CLASSES } from '../tone-classes'
import { selectActionCount, usePruebasStore } from './pruebas-store'
import { usePendingAnnounce } from './use-pending-announce'

/** Sidebar counter of cards that need action, as of the last time the Pruebas page was loaded. */
export function PruebasBadge(): React.JSX.Element | null {
  usePendingAnnounce()
  const count = usePruebasStore(selectActionCount)
  const readConfig = usePruebasStore((state) => state.readConfig)

  useEffect(() => {
    void readConfig()
  }, [readConfig])

  return count > 0 ? (
    <span
      className={`min-w-4 rounded-full border px-1 text-center text-[10px] font-semibold leading-4 ${TONE_CLASSES.attention.pill}`}
    >
      {count}
    </span>
  ) : null
}
