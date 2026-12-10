import { ChevronRight, CircleDot, Check, ExternalLink, GitPullRequest } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { relativeTime } from '../../../../shared/opensalud/relative-time'
import type {
  EpicRef,
  LabelColor,
  MentionRow,
  TaskRow
} from '../../../../shared/opensalud/tareas/tareas-types'
import { openUrl } from '../pruebas/open-url'

/** The line that opens a group of tasks: its epic, or the tasks that have none. */
export function EpicHeader({
  epic,
  count,
  collapsed,
  onToggle,
  onOpen
}: {
  epic: EpicRef | null
  count: number
  collapsed: boolean
  onToggle: () => void
  onOpen: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="flex items-center gap-2 text-xs">
      <Button
        variant="ghost"
        size="xs"
        className="-ml-2 shrink-0"
        aria-label={t('auto.opensalud.tareas.TaskRows.5ab95dfd26', 'Expand or collapse epic')}
        aria-expanded={!collapsed}
        onClick={onToggle}
      >
        <ChevronRight className={collapsed ? '' : 'rotate-90'} />
      </Button>
      {epic ? (
        <button
          type="button"
          className="min-w-0 flex-1 truncate text-left font-medium hover:underline"
          onClick={onOpen}
        >
          {epic.title}
          <span className="ml-2 font-normal text-muted-foreground">#{epic.iid}</span>
        </button>
      ) : (
        <span className="min-w-0 flex-1 truncate font-medium text-muted-foreground">
          {t('auto.opensalud.tareas.TaskRows.2fae766d4e', 'No epic')}
        </span>
      )}
      <span className="shrink-0 text-muted-foreground">{count}</span>
    </div>
  )
}

/** One assigned issue or MR; a label whose colours the hierarchy gave is painted as GitLab paints it. */
export function AssignedRow({
  row,
  colors,
  now,
  onOpen
}: {
  row: TaskRow
  colors: Record<string, LabelColor>
  now: number
  onOpen: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const locale = useIntlLocale()
  const Icon = row.kind === 'mr' ? GitPullRequest : CircleDot
  return (
    <div className="flex flex-col gap-1 border-l pl-3">
      <div className="flex items-baseline gap-3 text-xs">
        <Icon className="size-3.5 shrink-0 self-center text-muted-foreground" />
        <button
          type="button"
          className="min-w-0 flex-1 truncate text-left hover:underline"
          onClick={onOpen}
        >
          {row.title}
        </button>
        <Button
          variant="ghost"
          size="xs"
          className="-my-1 shrink-0"
          aria-label={t('auto.opensalud.tareas.TaskRows.bc05885b86', 'Open in browser')}
          onClick={() => openUrl(row.url)}
        >
          <ExternalLink />
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        <span>
          {row.project} {row.kind === 'mr' ? '!' : '#'}
          {row.iid}
        </span>
        {row.labels.map((label) => {
          const color = colors[label]
          return (
            <span
              key={label}
              className={color ? 'rounded-sm px-1 leading-4' : undefined}
              style={color ? { backgroundColor: color.background, color: color.text } : undefined}
            >
              {label}
            </span>
          )
        })}
        <span>{relativeTime(row.updatedAt, locale, now)}</span>
      </div>
    </div>
  )
}

/** One pending mention, with the way to clear it. */
export function MentionRowView({
  row,
  now,
  busy,
  onOpen,
  onDone
}: {
  row: MentionRow
  now: number
  busy: boolean
  onOpen: () => void
  onDone: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const locale = useIntlLocale()
  const actionText = (action: string): string =>
    action === 'mentioned'
      ? t('auto.opensalud.tareas.TaskRows.04e25bccd1', 'Mentioned')
      : action === 'directly_addressed'
        ? t('auto.opensalud.tareas.TaskRows.2580285b00', 'Directly addressed')
        : action
  return (
    <div className="flex flex-col gap-1 border-l pl-3">
      <div className="flex items-baseline gap-3 text-xs">
        <button
          type="button"
          className="min-w-0 flex-1 truncate text-left hover:underline"
          onClick={onOpen}
        >
          {row.title || row.url}
        </button>
        <Button
          variant="ghost"
          size="xs"
          className="-my-1 shrink-0"
          aria-label={t('auto.opensalud.tareas.TaskRows.e1e774534b', 'Mark as done')}
          disabled={busy}
          onClick={onDone}
        >
          <Check />
        </Button>
        <Button
          variant="ghost"
          size="xs"
          className="-my-1 shrink-0"
          aria-label={t('auto.opensalud.tareas.TaskRows.bc05885b86', 'Open in browser')}
          onClick={() => openUrl(row.url)}
        >
          <ExternalLink />
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        <span>{row.project}</span>
        {row.author ? <span>@{row.author}</span> : null}
        <span>{actionText(row.action)}</span>
        <span>{relativeTime(row.updatedAt, locale, now)}</span>
      </div>
    </div>
  )
}
