import { TONE_CLASSES } from '../tone-classes'
import { useOpenSaludConfig } from '../use-config'
import { useMentions } from './use-tareas'

/** Sidebar counter: pending mentions from the last time the Mentions tab was loaded; it never reads GitLab on its own. */
export function TareasBadge(): React.JSX.Element | null {
  const config = useOpenSaludConfig()
  const { data } = useMentions(config.data?.gitlabHost || null)
  const count = data.rows.length
  return count > 0 ? (
    <span
      className={`min-w-4 rounded-full border px-1 text-center text-[10px] font-semibold leading-4 ${TONE_CLASSES.attention.pill}`}
    >
      {count}
    </span>
  ) : null
}
