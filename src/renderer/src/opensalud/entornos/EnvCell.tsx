import {
  ArrowLeftRight,
  CircleCheck,
  CircleHelp,
  CirclePlay,
  CircleX,
  Clock,
  Loader,
  Lock,
  LockOpen,
  Minus,
  TriangleAlert
} from 'lucide-react'
import { useIntlLocale } from '@/i18n/use-translate'
import {
  attemptOf,
  awaitingPlay,
  deployVerdict,
  devSlotVerdict
} from '../../../../shared/opensalud/entornos/entornos-rules'
import type { EnvDeployment, EnvInfo } from '../../../../shared/opensalud/entornos/entornos-types'
import { toneOfCell, type CellState } from '../../../../shared/opensalud/opensalud-tone'
import { relativeTime } from '../../../../shared/opensalud/relative-time'
import { openItemUrl } from '../issue-viewer'
import { TONE_CLASSES } from '../tone-classes'
import type { ProbeState } from './entornos-store'
import type { EntornosText } from './use-entornos-text'

const MR_REF = /^refs[/]merge-requests[/](\d+)[/]head$/

const openUrl = (url: string | null): void => {
  if (url) {
    void window.api.shell.openUrl(url)
  }
}

function StateIcon({ verdict }: { verdict: CellState }): React.JSX.Element {
  const className = `size-3.5 shrink-0 ${TONE_CLASSES[toneOfCell(verdict)].text}`
  if (verdict === 'failed') {
    return <TriangleAlert className={className} />
  }
  if (verdict === 'running') {
    return <Loader className={`${className} animate-spin`} />
  }
  if (verdict === 'awaiting') {
    return <CirclePlay className={className} />
  }
  if (verdict === 'busy') {
    return <Lock className={className} />
  }
  if (verdict === 'free') {
    return <LockOpen className={className} />
  }
  if (verdict === 'stale') {
    return <Clock className={className} />
  }
  if (verdict === 'none') {
    return <Minus className={className} />
  }
  return <CircleCheck className={className} />
}

function cellState(env: EnvInfo, staleDays: number, now: number): CellState {
  // A failing or running deploy is more urgent than anything else; then a tag waiting for its ▶.
  const attempt = attemptOf(env)
  if (attempt) {
    return attempt
  }
  if (awaitingPlay(env)) {
    return 'awaiting'
  }
  // In dev the lock matters more than age: dev changes hands every few days.
  if (env.devSlot) {
    return devSlotVerdict(env.devSlot).busy ? 'busy' : 'free'
  }
  return deployVerdict(env.deployment, staleDays, now)
}

function labelOf(
  state: CellState,
  env: EnvInfo,
  shown: EnvDeployment | null,
  text: EntornosText
): string {
  switch (state) {
    case 'busy':
    case 'free':
      return env.devSlot ? text.dev(state === 'busy', devSlotVerdict(env.devSlot).reason) : ''
    case 'failed':
    case 'running':
      return text.attempt(state)
    case 'awaiting':
      return text.awaiting(shown?.ref ?? '')
    case 'none':
    case 'ok':
    case 'stale':
      return text.deploy(state)
  }
}

function HealthIcon({ probe }: { probe: ProbeState | undefined }): React.JSX.Element | null {
  if (!probe) {
    return null
  }
  const className = 'size-3 shrink-0'
  if (probe.probing && !probe.result) {
    return <Loader className={`${className} animate-spin text-muted-foreground`} />
  }
  const status = probe.result?.status
  if (status === 'up') {
    return <CircleCheck className={`${className} text-status-success`} />
  }
  if (status === 'down') {
    return <CircleX className={`${className} text-destructive`} />
  }
  if (status === 'unknown') {
    return <CircleHelp className={`${className} text-muted-foreground`} />
  }
  return null
}

type Props = {
  env: EnvInfo
  staleDays: number
  probe: ProbeState | undefined
  text: EntornosText
  /** The current time, from the page's ticker: reading the clock during render is impure. */
  now: number
}

/** One environment of one project: its name, what runs there (or what fails, runs or waits), how long ago, and whether it answers. */
export function EnvCell({ env, staleDays, probe, text, now }: Props): React.JSX.Element {
  const locale = useIntlLocale()
  const state = cellState(env, staleDays, now)
  const slot = env.devSlot
  // What the cell speaks about: a failed or running attempt, a tag nobody deployed yet, else what runs.
  const shown =
    state === 'failed' || state === 'running'
      ? env.latest
      : state === 'awaiting'
        ? env.pending
        : env.deployment
  // With an attempt or a waiting tag on screen, links and the ref speak about it, not about the holder.
  const holder = shown === env.deployment ? slot : null
  const label = labelOf(state, env, shown, text)
  const ref = holder?.branch || shown?.ref?.replace(MR_REF, '!$1')
  const when = shown?.deployedAt ? new Date(shown.deployedAt).toLocaleString(locale) : ''
  const tooltip = [
    label,
    slot?.mr
      ? `!${slot.mr.iid} ${slot.mr.title}${slot.mr.author ? ` (${slot.mr.author})` : ''}`
      : '',
    env.mirrorOf ? `${text.sameAs} ${env.mirrorOf}` : '',
    shown?.user ? `${text.by} ${shown.user} · ${when}` : when,
    shown !== env.deployment && env.deployment
      ? `${text.lastGood}: ${env.deployment.ref ?? ''}`
      : '',
    probe?.result
      ? `${text.health(probe.result.status)}${probe.result.note ? `: ${text.healthNote(probe.result.note)}` : ''} (${probe.result.ms} ms)`
      : ''
  ]
    .filter(Boolean)
    .join('\n')
  const links = [
    holder?.mr && { url: holder.mr.url, text: `!${holder.mr.iid}` },
    holder?.task && { url: holder.task.url, text: `#${holder.task.iid}` },
    holder?.epic && { url: holder.epic.url, text: `Epic #${holder.epic.iid}` }
  ].filter((link): link is { url: string; text: string } => Boolean(link))

  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <button
        type="button"
        title={tooltip}
        disabled={!(shown?.pipelineUrl || env.webUrl)}
        onClick={() => openUrl(shown?.pipelineUrl ?? env.webUrl)}
        className="flex min-w-0 flex-col gap-0.5 rounded-md px-2 py-1 text-left transition-colors hover:bg-accent disabled:cursor-default disabled:hover:bg-transparent"
      >
        <span className="truncate text-[11px] text-muted-foreground">{env.name}</span>
        <span className="flex min-w-0 items-center gap-1.5 text-xs">
          <StateIcon verdict={state} />
          <span className={ref ? 'truncate font-medium' : 'truncate text-muted-foreground'}>
            {ref ?? text.deploy('none')}
          </span>
          <span className="shrink-0 text-[11px] text-muted-foreground">
            {relativeTime(shown?.deployedAt ?? null, locale, now)}
          </span>
          {env.mirrorOf ? (
            <ArrowLeftRight className="size-3 shrink-0 text-muted-foreground" />
          ) : null}
          <HealthIcon probe={probe} />
        </span>
      </button>
      {links.length > 0 ? (
        <div className="flex flex-wrap gap-x-2 px-2 text-[11px] text-muted-foreground">
          {links.map((link) => (
            <button
              key={link.text}
              type="button"
              className="hover:text-foreground hover:underline"
              onClick={() => openItemUrl(link.url)}
            >
              {link.text}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
