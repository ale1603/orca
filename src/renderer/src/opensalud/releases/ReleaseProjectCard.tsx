import { useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import type { EnvProject } from '../../../../shared/opensalud/entornos/entornos-types'
import { relativeTime } from '../../../../shared/opensalud/relative-time'
import type { Publishable } from '../../../../shared/opensalud/releases/releases-types'
import { LoadPrompt } from '../LoadPrompt'
import { TONE_CLASSES } from '../tone-classes'
import { useConfirmedAction } from '../use-confirmed-action'
import { useNow } from '../use-now'
import { ProductionJobs } from './ProductionJobs'
import { useProjectRelease } from './use-releases'

/** One project: what is waiting in the branch, which commits can be published, and the ▶ of the last tag. */
export function ReleaseProjectCard({
  project,
  loadSignal
}: {
  project: EnvProject
  /** Counts the page's load presses: each one reads this project again. */
  loadSignal: number
}): React.JSX.Element {
  const t = useTranslate()
  const locale = useIntlLocale()
  const now = useNow(30_000)
  const { data: release, error, loading, idle, reload } = useProjectRelease(project.id)
  useEffect(() => {
    if (loadSignal > 0) {
      reload()
    }
  }, [loadSignal, reload])
  // The commit whose publish job was pressed: «publishing…» until a later read shows its tag.
  const [publishingSha, setPublishingSha] = useState<string | null>(null)
  const { ask, dialog } = useConfirmedAction()
  const lastTag = release?.lastTag ?? null
  const publishing = publishingSha !== null && lastTag?.sha !== publishingSha
  const head = release?.pending[0]?.sha
  const offered = release?.publishable.filter((item) => item.sha !== publishingSha) ?? []

  const publish = (item: Publishable): void => {
    const notHead =
      head !== undefined && head !== item.sha
        ? ` ${t(
            'auto.opensalud.releases.ReleaseProjectCard.3a469e8d20',
            'This commit is not the newest: publishing it carries the older ones and leaves the newer ones pending.'
          )}`
        : ''
    ask({
      title: t('auto.opensalud.releases.ReleaseProjectCard.bcc10f6fbf', 'Publish a new tag?'),
      description: `${project.name} · ${item.sha.slice(0, 8)} ${item.title}${release?.nextTag ? ` · ≈ ${release.nextTag}` : ''}. ${t(
        'auto.opensalud.releases.ReleaseProjectCard.06b2287ada',
        'It creates the tag on this commit. Deploying to production is a separate step.'
      )}${notHead}`,
      success: t('auto.opensalud.releases.ReleaseProjectCard.85d35d0e4a', 'Publish job started'),
      run: () =>
        window.api.opensalud.pipelines.act({
          projectId: project.id,
          jobId: item.jobId,
          kind: 'play'
        }),
      // No read here: the tag takes a minute to exist; the badge says so until the next ↻.
      onDone: () => setPublishingSha(item.sha)
    })
  }

  return (
    <section className="flex flex-col gap-3 rounded-md border p-3">
      <header className="flex flex-wrap items-baseline gap-3 text-xs">
        <h2 className="text-sm font-medium">{project.name}</h2>
        <span className="text-muted-foreground">
          {!release
            ? ''
            : lastTag
              ? `${lastTag.name} · ${relativeTime(lastTag.createdAt, locale, now)}`
              : t('auto.opensalud.releases.ReleaseProjectCard.60ef0e8ec8', 'No tags')}
        </span>
        {release?.pendingTotal ? (
          <span className={`rounded-full border px-2 py-0.5 ${TONE_CLASSES.attention.pill}`}>
            {t('auto.opensalud.releases.ReleaseProjectCard.3f26d91b05', 'Pending')}:{' '}
            {release.pendingTotal}
            {release.pendingTruncated ? '+' : ''}
          </span>
        ) : null}
        {release?.pendingTotal === 0 ? (
          <span className={`rounded-full border px-2 py-0.5 ${TONE_CLASSES.success.pill}`}>
            {t('auto.opensalud.releases.ReleaseProjectCard.7f55fdff7c', 'Up to date')}
          </span>
        ) : null}
        {publishing ? (
          <span className={`rounded-full border px-2 py-0.5 ${TONE_CLASSES.progress.pill}`}>
            {t('auto.opensalud.releases.ReleaseProjectCard.adf9b8297f', 'Publishing…')}
          </span>
        ) : null}
        <Button
          variant="ghost"
          size="xs"
          className="ml-auto"
          aria-label={t('auto.opensalud.releases.ReleaseProjectCard.b0f2c43085', 'Refresh')}
          disabled={loading}
          onClick={reload}
        >
          <RefreshCw className={loading ? 'animate-spin' : ''} />
        </Button>
      </header>
      {idle ? <LoadPrompt onLoad={reload} /> : null}
      {error ? (
        <p role="alert" className="whitespace-pre-wrap break-words text-xs text-destructive">
          {t(
            'auto.opensalud.releases.ReleaseProjectCard.b4ca9454d0',
            'Could not read the release state'
          )}
          : {error}
        </p>
      ) : null}
      {release?.manualJobsTruncated ? (
        <p className="text-xs text-muted-foreground">
          {t(
            'auto.opensalud.releases.ReleaseProjectCard.12d28bfdf0',
            'Older manual jobs were not read: some buttons may be missing'
          )}
        </p>
      ) : null}
      {release && release.pending.length > 0 ? (
        <div className="flex flex-col gap-1">
          <h3 className="text-[11px] font-medium uppercase text-muted-foreground">
            {t(
              'auto.opensalud.releases.ReleaseProjectCard.bc207e4728',
              'Pending since the last tag'
            )}
          </h3>
          {release.pending.map((commit) => (
            <p key={commit.sha} className="truncate text-xs text-muted-foreground">
              <span className="font-mono">{commit.sha.slice(0, 8)}</span> {commit.title}
            </p>
          ))}
        </div>
      ) : null}
      {offered.length > 0 ? (
        <div className="flex flex-col gap-1">
          <h3 className="text-[11px] font-medium uppercase text-muted-foreground">
            {t('auto.opensalud.releases.ReleaseProjectCard.c22c45d476', 'Ready to publish')}
          </h3>
          {offered.map((item) => (
            <div key={item.pipelineId} className="flex items-center gap-2 text-xs">
              <span className="shrink-0 font-mono">{item.sha.slice(0, 8)}</span>
              <span className="min-w-0 flex-1 truncate">{item.title}</span>
              <Button size="xs" disabled={loading} onClick={() => publish(item)}>
                {t('auto.opensalud.releases.ReleaseProjectCard.fc6c1ab8bd', 'Publish')}
              </Button>
            </div>
          ))}
        </div>
      ) : null}
      {release && lastTag ? (
        <ProductionJobs
          projectId={project.id}
          projectName={project.name}
          tag={lastTag.name}
          production={release.production}
        />
      ) : null}
      {dialog}
    </section>
  )
}
