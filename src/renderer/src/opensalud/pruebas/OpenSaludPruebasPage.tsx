import { useEffect, useMemo, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { PruebasConfig } from '../../../../shared/opensalud/opensalud-config'
import { toneOfSection } from '../../../../shared/opensalud/opensalud-tone'
import { myTests } from '../../../../shared/opensalud/pruebas/pruebas-rules'
import { TONE_CLASSES } from '../tone-classes'
import { LoadPrompt } from '../LoadPrompt'
import { EmptyText, SECTION_GUTTER, SectionShell, Skeleton } from '../SectionShell'
import { useRemote } from '../use-remote'
import { LabelFilter } from './LabelFilter'
import { PruebasSetup } from './PruebasSetup'
import { PruebasTaskCard } from './PruebasTaskCard'
import { cardSection, flowOf, usePruebasStore, type CardSection } from './pruebas-store'

const SECTIONS: CardSection[] = [
  'action',
  'mergeable',
  'running',
  'waiting',
  'error',
  'in-pruebas',
  'loading'
]
const BODY = cn(
  'scrollbar-sleek flex min-h-0 flex-1 flex-col gap-3 overflow-auto py-3',
  SECTION_GUTTER
)

/** Loads the board and, the first time, who I am; the page reads nothing from GitLab until this runs. */
function useLoadBoard(host: string): { username: string | null; loadAll: () => void } {
  const load = usePruebasStore((state) => state.load)
  const me = useRemote<string | null>(
    `opensalud:me:${host}`,
    null,
    () => window.api.opensalud.mrs.me(host),
    true
  )
  const loadAll = (): void => {
    void load()
    if (me.data === null) {
      me.reload()
    }
  }
  return { username: me.data, loadAll }
}

function MineToggle({ username }: { username: string | null }): React.JSX.Element {
  const t = useTranslate()
  const mineOnly = usePruebasStore((state) => state.mineOnly)
  const setMineOnly = usePruebasStore((state) => state.setMineOnly)
  return (
    <Button
      variant={mineOnly ? 'secondary' : 'outline'}
      size="xs"
      aria-pressed={mineOnly}
      disabled={username === null}
      onClick={() => setMineOnly(!mineOnly)}
    >
      {t('auto.opensalud.pruebas.OpenSaludPruebasPage.e225db6e3a', 'My tests')}
    </Button>
  )
}

function Header({
  cfg,
  host,
  children
}: {
  cfg: PruebasConfig
  host: string
  children: ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const status = usePruebasStore((state) => state.status)
  const updatedAt = usePruebasStore((state) => state.updatedAt)
  const refreshFailed = usePruebasStore((state) => state.refreshFailed)
  const truncated = usePruebasStore((state) => state.truncated)
  const errors = usePruebasStore((state) => state.errors)
  const tasks = usePruebasStore((state) => state.tasks)
  const { username, loadAll } = useLoadBoard(host)
  return (
    <SectionShell
      sectionId="pruebas"
      title="Pruebas"
      count={tasks.length}
      updatedAt={updatedAt}
      loading={status === 'loading'}
      onReload={loadAll}
      toolbar={
        <div className="flex items-center gap-3">
          <LabelFilter cfg={cfg} tasks={tasks} />
          <MineToggle username={username} />
        </div>
      }
      notice={
        refreshFailed || truncated || errors.length > 0 ? (
          <>
            {refreshFailed ? (
              <p role="alert" className="text-xs text-destructive">
                {t(
                  'auto.opensalud.pruebas.OpenSaludPruebasPage.23797eeaf9',
                  'The last refresh failed; showing older data'
                )}
              </p>
            ) : null}
            {truncated ? (
              <p className="text-xs text-muted-foreground">
                {t(
                  'auto.opensalud.pruebas.OpenSaludPruebasPage.f50efc80d3',
                  'The list may be incomplete: a query hit its page limit'
                )}
              </p>
            ) : null}
            {errors.map((item) => (
              <p key={item.task} role="alert" className="text-xs text-destructive">
                {item.task}: {item.error}
              </p>
            ))}
          </>
        ) : null
      }
    >
      {children}
    </SectionShell>
  )
}

function Board({ cfg, host }: { cfg: PruebasConfig; host: string }): React.JSX.Element {
  const t = useTranslate()
  const tasks = usePruebasStore((state) => state.tasks)
  const status = usePruebasStore((state) => state.status)
  const lastError = usePruebasStore((state) => state.lastError)
  const refreshFailed = usePruebasStore((state) => state.refreshFailed)
  const selected = usePruebasStore((state) => state.selectedLabels)
  const mineOnly = usePruebasStore((state) => state.mineOnly)
  const { username, loadAll } = useLoadBoard(host)
  const base = useMemo(
    () => (mineOnly && username ? myTests(tasks, username, cfg.qaLabelPrefix) : tasks),
    [tasks, mineOnly, username, cfg.qaLabelPrefix]
  )
  const filtered = useMemo(
    () => base.filter((task) => selected.every((label) => task.labels.includes(label))),
    [base, selected]
  )
  const titles: Record<CardSection, string> = {
    action: t('auto.opensalud.pruebas.OpenSaludPruebasPage.e6588974fc', 'Needs your action'),
    mergeable: t('auto.opensalud.pruebas.OpenSaludPruebasPage.be0cea1a0f', 'Ready to merge'),
    running: t('auto.opensalud.pruebas.OpenSaludPruebasPage.137b302a8b', 'In progress'),
    waiting: t('auto.opensalud.pruebas.OpenSaludPruebasPage.ad62d62f17', 'Waiting'),
    error: t('auto.opensalud.pruebas.OpenSaludPruebasPage.6c47a0bcae', 'With errors'),
    'in-pruebas': t('auto.opensalud.pruebas.OpenSaludPruebasPage.2e21867769', 'In pruebas'),
    loading: t('auto.opensalud.pruebas.OpenSaludPruebasPage.1d32581f61', 'Loading')
  }

  if (status === 'error') {
    return (
      <div className={BODY}>
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-md border border-destructive/40 p-3 text-sm"
        >
          <div>
            <p className="font-medium">
              {t('auto.opensalud.pruebas.OpenSaludPruebasPage.ddedac1dbb', 'Could not load tasks')}
            </p>
            <p className="whitespace-pre-wrap text-xs text-muted-foreground">{lastError}</p>
          </div>
          <Button variant="outline" size="xs" onClick={loadAll}>
            {t('auto.opensalud.pruebas.OpenSaludPruebasPage.9e0142b90a', 'Retry')}
          </Button>
        </div>
      </div>
    )
  }
  return (
    <div className={BODY}>
      {refreshFailed && lastError ? (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-md border border-destructive/40 p-3 text-sm"
        >
          <div>
            <p className="font-medium">
              {t('auto.opensalud.pruebas.OpenSaludPruebasPage.8274b41c19', 'Could not refresh')}
            </p>
            <p className="whitespace-pre-wrap break-words text-xs text-muted-foreground">
              {lastError}
            </p>
          </div>
          <Button variant="outline" size="xs" onClick={loadAll}>
            {t('auto.opensalud.pruebas.OpenSaludPruebasPage.9e0142b90a', 'Retry')}
          </Button>
        </div>
      ) : null}
      {status === 'idle' ? <LoadPrompt onLoad={loadAll} /> : null}
      {status === 'loading' && tasks.length === 0 ? <Skeleton /> : null}
      {status === 'ready' && tasks.length === 0 ? (
        <EmptyText>
          {t('auto.opensalud.pruebas.OpenSaludPruebasPage.d337948921', 'No tasks to test')}
        </EmptyText>
      ) : null}
      {tasks.length > 0 && filtered.length === 0 ? (
        <EmptyText>
          {t(
            'auto.opensalud.pruebas.OpenSaludPruebasPage.37f01d2248',
            'No tasks match the selected labels'
          )}
        </EmptyText>
      ) : null}
      <div className="flex flex-col gap-2">
        {SECTIONS.flatMap((section) => {
          const cards = filtered.filter((task) => cardSection(task, cfg) === section)
          if (cards.length === 0) {
            return []
          }
          // One flat keyed list: a card that changes section keeps its state (an open dialog, a pending click).
          return [
            <h2
              key={`heading-${section}`}
              className="mt-2 flex items-center gap-2 text-sm font-medium first:mt-0"
            >
              <span className={`size-2 rounded-full ${TONE_CLASSES[toneOfSection(section)].dot}`} />
              <span className="text-muted-foreground">{titles[section]}</span>
              <span
                className={`rounded-full border px-1.5 text-[11px] leading-4 ${TONE_CLASSES[toneOfSection(section)].pill}`}
              >
                {cards.length}
              </span>
            </h2>,
            ...cards.map((task) => <PruebasTaskCard key={task.key} task={task} cfg={cfg} />)
          ]
        })}
      </div>
    </div>
  )
}

export default function OpenSaludPruebasPage(): React.JSX.Element {
  const config = usePruebasStore((state) => state.config)
  const readConfig = usePruebasStore((state) => state.readConfig)
  const flow = useMemo(() => flowOf(config), [config])

  useEffect(() => {
    void readConfig()
  }, [readConfig])

  if (flow) {
    return (
      <Header cfg={flow.cfg} host={flow.host}>
        <Board cfg={flow.cfg} host={flow.host} />
      </Header>
    )
  }
  return (
    <div className="scrollbar-sleek flex h-full flex-col gap-3 overflow-y-auto p-4">
      {config ? (
        <PruebasSetup hasHost={config.gitlabHost !== ''} onSaved={() => void readConfig()} />
      ) : null}
    </div>
  )
}
