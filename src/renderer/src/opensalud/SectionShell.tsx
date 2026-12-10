import { useEffect, type ReactNode } from 'react'
import {
  RailPage,
  RailPageBody,
  RailPageNotice,
  RAIL_PAGE_GUTTER_X
} from '@/components/rail-page/RailPage'
import { RailPageHeader, RailPageRefreshButton } from '@/components/rail-page/RailPageHeader'
import { RailPageToolbar } from '@/components/rail-page/RailPageToolbar'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { AUTO_READ_CEILING, type CallBudget } from '../../../shared/opensalud/call-counter'
import { relativeTimeMs } from '../../../shared/opensalud/relative-time'
import { useOpenSaludStore } from './opensalud-store'
import { TONE_CLASSES } from './tone-classes'
import { useCallBudget } from './use-budget'
import { useNow } from './use-now'

/** Rows and texts inside a section line up with the header's side edge. */
export const SECTION_GUTTER = RAIL_PAGE_GUTTER_X

// The active section is re-read when the window gets the focus back after this long without a read.
const FOCUS_REFRESH_AFTER_MS = 5 * 60_000

/** The only automatic read OpenSalud allows: stale, visible, already loaded once, and with budget to spare. */
function useFocusRefresh(
  enabled: boolean,
  updatedAt: number | null,
  budget: CallBudget | null,
  reload: () => void
): void {
  useEffect(() => {
    if (!enabled || updatedAt === null) {
      return undefined
    }
    const onFocus = (): void => {
      const stale = Date.now() - updatedAt > FOCUS_REFRESH_AFTER_MS
      const room = budget !== null && budget.lastMinute < AUTO_READ_CEILING
      if (stale && room) {
        reload()
      }
    }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [enabled, updatedAt, budget, reload])
}

function BudgetText({ budget }: { budget: CallBudget }): React.JSX.Element {
  const t = useTranslate()
  const tone =
    budget.lastMinute >= budget.limit
      ? 'danger'
      : budget.lastMinute >= AUTO_READ_CEILING
        ? 'attention'
        : 'neutral'
  return (
    <span className={cn('tabular-nums', TONE_CLASSES[tone].text)}>
      {t('auto.opensalud.SectionShell.5503182670', '{{used}}/{{limit}} calls in the last minute', {
        used: budget.lastMinute,
        limit: budget.limit
      })}
    </span>
  )
}

/**
 * One frame for every OpenSalud section: Orca's rail-page header (title, count, «updated …», budget, actions, ↻),
 * an optional toolbar (views and filters), an optional notice band and the section's own body.
 */
export function SectionShell({
  sectionId,
  title,
  count,
  updatedAt,
  loading,
  onReload,
  actions,
  toolbar,
  toolbarEnd,
  notice,
  children
}: {
  sectionId: string
  title: string
  count?: number | null
  updatedAt: number | null
  loading: boolean
  onReload: () => void
  actions?: ReactNode
  toolbar?: ReactNode
  toolbarEnd?: ReactNode
  notice?: ReactNode
  children: ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const locale = useIntlLocale()
  const now = useNow(5_000)
  const budget = useCallBudget()
  const active = useOpenSaludStore((s) => s.activeSectionId) === sectionId
  useFocusRefresh(active, updatedAt, budget, onReload)
  const since =
    updatedAt === null
      ? null
      : t('auto.opensalud.SectionShell.a51411d59f', 'Updated {{when}}', {
          when: relativeTimeMs(updatedAt, locale, now)
        })
  return (
    <RailPage>
      <RailPageHeader
        title={title}
        count={count ?? null}
        meta={
          since || budget ? (
            <>
              {since}
              {since && budget ? ' · ' : null}
              {budget ? <BudgetText budget={budget} /> : null}
            </>
          ) : undefined
        }
        actions={
          <>
            {actions}
            <RailPageRefreshButton
              label={t('auto.opensalud.SectionShell.dd0b8cdb0d', 'Refresh')}
              busy={loading}
              onRefresh={onReload}
            />
          </>
        }
      />
      {toolbar || toolbarEnd ? <RailPageToolbar start={toolbar} end={toolbarEnd} /> : null}
      <RailPageNotice>{notice}</RailPageNotice>
      <RailPageBody>{children}</RailPageBody>
    </RailPage>
  )
}

/** The one skeleton every section shows while a key has nothing to show yet. */
export function Skeleton(): React.JSX.Element {
  const t = useTranslate()
  return (
    <div
      aria-label={t('auto.opensalud.SectionShell.6a9ed8d1f4', 'Loading…')}
      className="my-3 h-9 animate-pulse rounded-md bg-muted"
    />
  )
}

/** The one empty state: a muted line inside the section's scroller, which already carries the gutter. */
export function EmptyText({ children }: { children?: ReactNode }): React.JSX.Element {
  const t = useTranslate()
  return (
    <p className="py-3 text-sm text-muted-foreground">
      {children ?? t('auto.opensalud.SectionShell.789f14fe14', 'Nothing to show')}
    </p>
  )
}
