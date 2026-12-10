import { useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { LoadPrompt } from '../LoadPrompt'
import { useScopedProjects } from '../pipelines/use-pipelines'
import { EmptyText, SECTION_GUTTER, SectionShell, Skeleton } from '../SectionShell'
import { ReleaseProjectCard } from './ReleaseProjectCard'
import { useOpenSaludConfig } from '../use-config'

// The JSON the user adds to opensalud.json; keys and the placeholder are not UI copy.
const EXAMPLE = '{ "releases": { "publishJob": "<name of the manual publish job>" } }'

export default function OpenSaludReleasesPage(): React.JSX.Element {
  const t = useTranslate()
  const projects = useScopedProjects()
  const config = useOpenSaludConfig()
  const configured = config.data?.releases ?? null
  const [loadSignal, setLoadSignal] = useState(0)
  // The cards read their own project when the signal changes, also the ones that mount once the projects arrive.
  const load = (): void => {
    if (projects.data.length === 0) {
      projects.reload()
    }
    setLoadSignal((value) => value + 1)
  }

  return (
    <SectionShell
      sectionId="releases"
      title="Releases"
      count={projects.data.length}
      updatedAt={projects.updatedAt}
      loading={projects.loading}
      onReload={load}
      notice={
        projects.error ? (
          <p role="alert" className="whitespace-pre-wrap break-words text-xs text-destructive">
            {projects.error}
          </p>
        ) : null
      }
    >
      <div
        className={cn(
          'scrollbar-sleek flex min-h-0 flex-1 flex-col gap-3 overflow-auto py-3',
          SECTION_GUTTER
        )}
      >
        {/* The local config is checked before anything is asked of GitLab. */}
        {config.pending ? (
          <Skeleton />
        ) : !configured ? (
          <div className="flex flex-col gap-2 p-3 text-sm text-muted-foreground">
            <p>
              {t(
                'auto.opensalud.releases.OpenSaludReleasesPage.d527c1ef34',
                'Add a valid releases block to opensalud.json first (publishJob is required)'
              )}
            </p>
            <code className="rounded-md bg-muted px-2 py-1 text-xs">{EXAMPLE}</code>
          </div>
        ) : projects.idle ? (
          <LoadPrompt onLoad={load} />
        ) : projects.pending ? (
          <Skeleton />
        ) : projects.data.length === 0 ? (
          <EmptyText>
            {t(
              'auto.opensalud.releases.OpenSaludReleasesPage.39b597e1ea',
              'Set the GitLab host and the Environments projects first'
            )}
          </EmptyText>
        ) : (
          projects.data.map((project) => (
            <ReleaseProjectCard key={project.id} project={project} loadSignal={loadSignal} />
          ))
        )}
      </div>
    </SectionShell>
  )
}
