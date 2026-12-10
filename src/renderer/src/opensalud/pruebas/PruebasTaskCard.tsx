import { useState } from 'react'
import { Loader, MoreHorizontal, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import type { PruebasConfig } from '../../../../shared/opensalud/opensalud-config'
import {
  actionableJobs,
  effectiveState,
  primaryAction,
  type PrimaryAction
} from '../../../../shared/opensalud/pruebas/pruebas-sections'
import type {
  DecoratedJob,
  JobConfirm,
  PruebasTask
} from '../../../../shared/opensalud/pruebas/pruebas-types'
import { openItemUrl } from '../issue-viewer'
import { openUrl } from './open-url'
import { PruebasConfirmDialog } from './PruebasConfirmDialog'
import { toneOfSection, toneOfState } from '../../../../shared/opensalud/opensalud-tone'
import { TONE_CLASSES } from '../tone-classes'
import { PruebasMrRow, type MrMenuItem } from './PruebasMrRow'
import { cardSection, usePruebasStore } from './pruebas-store'
import { usePruebasText } from './use-pruebas-text'

type JobTarget = {
  projectId: number
  jobId: number
  kind: 'play' | 'retry'
  confirm: JobConfirm | null
}

const toTarget = (job: DecoratedJob): JobTarget | null =>
  job.action
    ? { projectId: job.projectId, jobId: job.id, kind: job.action, confirm: job.confirm }
    : null

export function PruebasTaskCard({
  task,
  cfg
}: {
  task: PruebasTask
  cfg: PruebasConfig
}): React.JSX.Element {
  const t = useTranslate()
  const text = usePruebasText()
  const reloadTask = usePruebasStore((state) => state.reloadTask)
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState<JobTarget | null>(null)
  const detail = task.detail
  const action = primaryAction(task, cfg)
  const section = cardSection(task, cfg)
  const state = effectiveState(task, cfg)
  const jobs: DecoratedJob[] = [
    ...(detail?.epic?.jobs ?? []),
    ...(detail?.mrs.flatMap((mr) => mr.jobs) ?? [])
  ]
  const primaryJobId = action?.type === 'job' ? action.jobId : null
  // The card's menu is the epic's: each MR keeps its own actions in its own row.
  const epicJobs = detail?.epic?.jobs ?? []
  const extraJobs = actionableJobs(epicJobs, primaryJobId)
  const failures = jobs.filter(
    (job) => job.status === 'failed' && job.reason && job.reason.length > 0
  )

  // One request at a time per card. Only the card the write touched is re-read; a refused action leaves it as it was.
  const settle = async (work: () => Promise<void>): Promise<void> => {
    if (busy) {
      return
    }
    setBusy(true)
    try {
      await work()
      // Free the button only once the card shows the new state, or a second click repeats the request.
      await reloadTask(task.key)
    } catch (error) {
      toast.error(t('auto.opensalud.pruebas.PruebasTaskCard.7a9bb269e7', 'Action failed'), {
        description: error instanceof Error ? error.message : String(error)
      })
    } finally {
      setBusy(false)
    }
  }

  const playJob = (target: JobTarget, motivo: string): Promise<void> =>
    settle(async () => {
      await window.api.opensalud.pruebas.act({
        project: target.projectId,
        jobId: target.jobId,
        kind: target.kind,
        motivo
      })
      toast.success(t('auto.opensalud.pruebas.PruebasTaskCard.22b487ca16', 'Done'))
    })

  const startJob = (target: JobTarget): void => {
    if (target.confirm) {
      setPending(target)
    } else {
      void playJob(target, '')
    }
  }

  const createPipeline = (epicIid: number): Promise<void> =>
    settle(async () => {
      const result = await window.api.opensalud.pruebas.newPipeline(epicIid)
      toast.success(
        result.created
          ? t('auto.opensalud.pruebas.PruebasTaskCard.f11e1fadf9', 'New pipeline created')
          : t('auto.opensalud.pruebas.PruebasTaskCard.a89ed9b455', 'A round is already open'),
        {
          action: {
            label: t('auto.opensalud.pruebas.PruebasTaskCard.037c173a41', 'View'),
            onClick: () => openUrl(result.url)
          }
        }
      )
    })

  const run = (next: NonNullable<PrimaryAction>): void => {
    if (next.type === 'job') {
      startJob(next)
    } else if (next.type === 'newPipeline') {
      void createPipeline(next.epicIid)
    } else if (next.type === 'runMrPipeline') {
      void settle(async () => {
        const result = await window.api.opensalud.pruebas.runMrPipeline({
          projectId: next.projectId,
          iid: next.iid
        })
        toast.success(t('auto.opensalud.pruebas.PruebasTaskCard.22b487ca16', 'Done'), {
          action: {
            label: t('auto.opensalud.pruebas.PruebasTaskCard.037c173a41', 'View'),
            onClick: () => openUrl(result.url)
          }
        })
      })
    } else {
      openUrl(next.url)
    }
  }

  const links = [
    ...(detail?.epic?.pipeline?.url
      ? [
          {
            key: 'epic-pipeline',
            label: t('auto.opensalud.pruebas.PruebasTaskCard.a6ca7b20fd', 'View pipeline'),
            url: detail.epic.pipeline.url
          }
        ]
      : []),
    ...epicJobs
      .filter((job) => job.status === 'failed' && job.url)
      .map((job) => ({
        key: `log-${job.id}`,
        label: `${t('auto.opensalud.pruebas.PruebasTaskCard.6fd3bfcb54', 'View log of')} ${job.name}`,
        url: job.url ?? ''
      })),
    {
      key: 'gitlab',
      label: t('auto.opensalud.pruebas.PruebasTaskCard.64490ee93a', 'Open in GitLab'),
      url: task.url
    }
  ]

  const jobLabel = (job: DecoratedJob): string =>
    `${
      job.action === 'retry'
        ? t('auto.opensalud.pruebas.PruebasTaskCard.0b27175db5', 'Retry')
        : t('auto.opensalud.pruebas.PruebasTaskCard.bf25a56565', 'Run')
    } ${job.name}`

  const mrMenu = (projectId: number, iid: number): MrMenuItem[] => {
    const mrDetail = detail?.mrs.find((d) => d.projectId === projectId && d.iid === iid)
    if (!mrDetail) {
      return []
    }
    const pipelineUrl = mrDetail.pipeline?.url
    return [
      ...actionableJobs(mrDetail.jobs, primaryJobId).map((job) => ({
        key: `job-${job.id}`,
        label: jobLabel(job),
        disabled: busy,
        onSelect: () => {
          const target = toTarget(job)
          if (target) {
            startJob(target)
          }
        }
      })),
      ...(pipelineUrl
        ? [
            {
              key: 'pipeline',
              label: t('auto.opensalud.pruebas.PruebasTaskCard.a6ca7b20fd', 'View pipeline'),
              disabled: false,
              onSelect: () => openUrl(pipelineUrl)
            }
          ]
        : []),
      ...mrDetail.jobs
        .filter((job) => job.status === 'failed' && job.url)
        .map((job) => ({
          key: `log-${job.id}`,
          label: `${t('auto.opensalud.pruebas.PruebasTaskCard.6fd3bfcb54', 'View log of')} ${job.name}`,
          disabled: false,
          onSelect: () => openUrl(job.url ?? '')
        }))
    ]
  }

  return (
    <article
      className={`flex flex-col gap-2 rounded-lg border border-l-[3px] border-border/60 p-4 ${TONE_CLASSES[toneOfSection(section)].rail}`}
    >
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <button
            type="button"
            className="line-clamp-2 text-left text-sm font-medium hover:underline"
            onClick={() => openItemUrl(task.url)}
          >
            {task.title}
          </button>
          <p className="text-xs text-muted-foreground">
            {text.kind(task.kind, task.hotfix)} {task.ref}
            {task.label ? ` · ${task.label}` : ''}
            {task.labels
              .filter((label) => label.startsWith(cfg.qaLabelPrefix))
              .map((label) => ` · ${label}`)}
          </p>
        </div>
        {detail ? (
          <span
            className={`flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium ${TONE_CLASSES[toneOfState(state ?? detail.state)].pill}`}
          >
            {section === 'error' ? (
              <TriangleAlert className="size-3.5" />
            ) : detail.live ? (
              <Loader className="size-3.5 animate-spin" />
            ) : null}
            {text.state(state ?? detail.state)}
          </span>
        ) : null}
        {action ? (
          <Button size="xs" disabled={busy} onClick={() => run(action)}>
            {text.primary(action)}
          </Button>
        ) : null}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="xs"
              aria-label={t('auto.opensalud.pruebas.PruebasTaskCard.a46a01dee1', 'More actions')}
            >
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {extraJobs.map((job) => (
              <DropdownMenuItem
                key={job.id}
                disabled={busy}
                onSelect={() => {
                  const target = toTarget(job)
                  if (target) {
                    startJob(target)
                  }
                }}
              >
                {jobLabel(job)}
              </DropdownMenuItem>
            ))}
            {task.epicIid !== null && action?.type !== 'newPipeline' ? (
              <DropdownMenuItem
                disabled={busy}
                onSelect={() => void createPipeline(task.epicIid ?? 0)}
              >
                {t('auto.opensalud.pruebas.PruebasTaskCard.41b058fdd7', 'New pipeline')}
              </DropdownMenuItem>
            ) : null}
            {extraJobs.length > 0 || (task.epicIid !== null && action?.type !== 'newPipeline') ? (
              <DropdownMenuSeparator />
            ) : null}
            {links.map((link) => (
              <DropdownMenuItem key={link.key} onSelect={() => openItemUrl(link.url)}>
                {link.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {task.error ? (
        <p role="alert" className="text-xs text-destructive">
          {task.error}
        </p>
      ) : null}
      {failures.map((job) => (
        <div key={job.id} className="rounded bg-destructive/10 p-2 text-xs">
          <p className="font-medium">
            {t('auto.opensalud.pruebas.PruebasTaskCard.91a580643f', 'Why it failed')}: {job.name}
          </p>
          {job.reason?.map((line) => (
            <p key={`${job.id}:${line}`} className="break-words">
              {line}
            </p>
          ))}
        </div>
      ))}

      {task.kind === 'epic' && task.mrs.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          {t('auto.opensalud.pruebas.PruebasTaskCard.66537718ee', 'No MR cites this epic yet')}
        </p>
      ) : null}
      {task.mrs.length > 0 ? (
        <Collapsible defaultOpen={task.mrs.length <= 2}>
          <CollapsibleTrigger variant="row">
            {t('auto.opensalud.pruebas.PruebasTaskCard.d2e64b4bfb', 'Merge requests')} (
            {task.mrs.length})
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="flex flex-col gap-3 pb-1 pt-1">
              {task.mrs.map((mr) => (
                <PruebasMrRow
                  key={`${mr.projectId}!${mr.iid}`}
                  mr={mr}
                  detail={detail?.mrs.find((d) => d.projectId === mr.projectId && d.iid === mr.iid)}
                  text={text}
                  cfg={cfg}
                  menu={mrMenu(mr.projectId, mr.iid)}
                />
              ))}
            </div>
          </CollapsibleContent>
        </Collapsible>
      ) : null}

      <PruebasConfirmDialog
        confirm={pending?.confirm ?? null}
        onCancel={() => setPending(null)}
        onConfirm={(reason) => {
          const target = pending
          setPending(null)
          if (target) {
            void playJob(target, reason)
          }
        }}
      />
    </article>
  )
}
