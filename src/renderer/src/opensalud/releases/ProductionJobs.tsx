import { useState } from 'react'
import { Play } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { productionOf } from '../../../../shared/opensalud/releases/releases-rules'
import type {
  Production,
  ProductionJob
} from '../../../../shared/opensalud/releases/releases-types'
import { useConfirmedAction } from '../use-confirmed-action'

// Region codes, not UI copy.
const REGIONS: ('es' | 'mx')[] = ['es', 'mx']
const REGION_LABEL = { es: 'ES', mx: 'MX' }

const errorText = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

/** The ▶ still waiting in the last tag's pipeline, Spain and Mexico apart; a press reads only those jobs again. */
export function ProductionJobs({
  projectId,
  projectName,
  tag,
  production
}: {
  projectId: number
  projectName: string
  tag: string
  production: Production
}): React.JSX.Element {
  const t = useTranslate()
  // What the tag's pipeline answered after a ▶, kept until the card reads the project again (a new `production`).
  const [reread, setReread] = useState<{ of: Production; now: Production } | null>(null)
  const shown = reread?.of === production ? reread.now : production
  const { ask, dialog } = useConfirmedAction()

  const readTagJobs = (): void => {
    const { pipelineId } = production
    if (pipelineId === null) {
      return
    }
    void window.api.opensalud.pipelines
      .jobs({ projectId, pipelineId })
      .then((jobs) =>
        setReread({
          of: production,
          now: productionOf(
            jobs.filter((job) => job.status === 'manual'),
            pipelineId
          )
        })
      )
      .catch((error: unknown) =>
        toast.error(
          `${t('auto.opensalud.releases.ProductionJobs.9ef1e46b8e', 'Could not read the tag jobs')}: ${errorText(error)}`
        )
      )
  }

  const play = (job: ProductionJob): void =>
    ask({
      title: `${t('auto.opensalud.releases.ProductionJobs.a6d3cf20eb', 'Production')} · ${projectName} · ${tag}`,
      description: `${job.name}. ${t(
        'auto.opensalud.releases.ProductionJobs.e25353d1aa',
        'It runs with your GitLab permissions.'
      )}`,
      success: t('auto.opensalud.releases.ProductionJobs.235854a9aa', 'Job started'),
      destructive: true,
      run: () => window.api.opensalud.pipelines.act({ projectId, jobId: job.jobId, kind: 'play' }),
      onDone: readTagJobs
    })

  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-[11px] font-medium uppercase text-muted-foreground">
        {t('auto.opensalud.releases.ProductionJobs.a6d3cf20eb', 'Production')} · {tag}
      </h3>
      {shown.es.length + shown.mx.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          {t('auto.opensalud.releases.ProductionJobs.08518cefdf', 'Nothing waiting in production')}
        </p>
      ) : null}
      {REGIONS.map((region) =>
        shown[region].length > 0 ? (
          <div key={region} className="flex flex-wrap items-center gap-2 text-xs">
            <span className="w-6 shrink-0 font-medium">{REGION_LABEL[region]}</span>
            {shown[region].map((job) => (
              <Button key={job.jobId} size="xs" variant="outline" onClick={() => play(job)}>
                <Play />
                {job.name}
              </Button>
            ))}
          </div>
        ) : null
      )}
      {dialog}
    </div>
  )
}
