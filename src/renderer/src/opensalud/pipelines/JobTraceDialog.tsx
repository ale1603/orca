import { useEffect, useRef, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import type { PipelineJob } from '../../../../shared/opensalud/pipelines/pipelines-types'

type Trace = { jobId: number; text: string | null; error: string | null }

/** The job's log as plain text, scrolled to its end, which is where a failure shows. */
export function JobTraceDialog({
  projectId,
  job,
  onClose
}: {
  projectId: number
  job: PipelineJob | null
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [trace, setTrace] = useState<Trace | null>(null)
  const end = useRef<HTMLDivElement>(null)
  const jobId = job?.id ?? null

  useEffect(() => {
    if (jobId === null) {
      setTrace(null)
      return undefined
    }
    let stale = false
    window.api.opensalud.pipelines
      .trace({ projectId, jobId })
      .then((text) => !stale && setTrace({ jobId, text, error: null }))
      .catch(
        (error: unknown) =>
          !stale &&
          setTrace({
            jobId,
            text: null,
            error: error instanceof Error ? error.message : String(error)
          })
      )
    return () => {
      stale = true
    }
  }, [projectId, jobId])

  const current = trace?.jobId === jobId ? trace : null
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [current])

  return (
    <Dialog open={job !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>{job?.name}</DialogTitle>
          <DialogDescription>
            {t('auto.opensalud.pipelines.JobTraceDialog.e55912d50b', 'Job trace')}
          </DialogDescription>
        </DialogHeader>
        <div className="scrollbar-sleek max-h-[60vh] overflow-auto rounded-md bg-muted/40 p-3">
          {current === null ? (
            <p className="text-xs text-muted-foreground">
              {t('auto.opensalud.pipelines.JobTraceDialog.4ded3199a9', 'Loading…')}
            </p>
          ) : current.error ? (
            <p role="alert" className="whitespace-pre-wrap break-words text-xs text-destructive">
              {current.error}
            </p>
          ) : (
            <pre className="whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed">
              {current.text ||
                t('auto.opensalud.pipelines.JobTraceDialog.8c80fc3d4e', 'Empty trace')}
            </pre>
          )}
          <div ref={end} />
        </div>
      </DialogContent>
    </Dialog>
  )
}
