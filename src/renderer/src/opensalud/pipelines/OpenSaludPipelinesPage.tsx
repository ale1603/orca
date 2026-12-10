import { useState } from 'react'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { gateNamesOf } from '../../../../shared/opensalud/pipelines/pipelines-rules'
import type { PipelineScope } from '../../../../shared/opensalud/pipelines/pipelines-types'
import { LoadPrompt } from '../LoadPrompt'
import { EmptyText, SECTION_GUTTER, SectionShell, Skeleton } from '../SectionShell'
import { useOpenSaludConfig } from '../use-config'
import { PipelineRowCard } from './PipelineRowCard'
import { usePipelineList, useScopedProjects } from './use-pipelines'

const SCOPES: PipelineScope[] = ['all', 'branches', 'tags', 'merge_requests']

export default function OpenSaludPipelinesPage(): React.JSX.Element {
  const t = useTranslate()
  const projects = useScopedProjects()
  const config = useOpenSaludConfig()
  const gateNames = gateNamesOf(config.data)
  const [picked, setPicked] = useState<number | null>(null)
  const [scope, setScope] = useState<PipelineScope>('all')
  const [draft, setDraft] = useState('')
  const [ref, setRef] = useState('')
  const [version, setVersion] = useState(0)
  // The pick wins while it is still in the selection; otherwise the first project.
  const projectId =
    projects.data.find((project) => project.id === picked)?.id ?? projects.data[0]?.id ?? null
  const list = usePipelineList(projectId, scope, ref)
  const labels: Record<PipelineScope, string> = {
    all: t('auto.opensalud.pipelines.OpenSaludPipelinesPage.e9c23254e5', 'All'),
    branches: t('auto.opensalud.pipelines.OpenSaludPipelinesPage.45ad5ac4ee', 'Branches'),
    tags: t('auto.opensalud.pipelines.OpenSaludPipelinesPage.baaf2780f0', 'Tags'),
    merge_requests: t('auto.opensalud.pipelines.OpenSaludPipelinesPage.5bb73c0352', 'MRs')
  }
  const error = projects.error ?? list.error
  // Without projects there is no list yet: `list` reads as soon as the projects arrive.
  const refresh = (): void => {
    if (projects.data.length === 0) {
      projects.reload()
    }
    list.reload()
    setVersion((value) => value + 1)
  }

  return (
    <SectionShell
      sectionId="pipelines"
      title="Pipelines"
      count={list.data.length}
      updatedAt={list.updatedAt}
      loading={list.loading || projects.loading}
      onReload={refresh}
      toolbar={
        <div className="flex items-center gap-2">
          <Select
            value={projectId === null ? '' : String(projectId)}
            onValueChange={(value) => setPicked(Number(value))}
          >
            <SelectTrigger
              density="compact"
              aria-label={t(
                'auto.opensalud.pipelines.OpenSaludPipelinesPage.42bd439873',
                'Project'
              )}
              className="w-56"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {projects.data.map((project) => (
                <SelectItem key={project.id} value={String(project.id)}>
                  {project.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Tabs
            value={scope}
            onValueChange={(value) => setScope(SCOPES.find((item) => item === value) ?? 'all')}
          >
            <TabsList>
              {SCOPES.map((item) => (
                <TabsTrigger key={item} value={item}>
                  {labels[item]}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>
      }
      toolbarEnd={
        <Input
          className="w-56"
          value={draft}
          placeholder={t(
            'auto.opensalud.pipelines.OpenSaludPipelinesPage.81fea3d8d0',
            'Filter by branch or tag'
          )}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => event.key === 'Enter' && setRef(draft.trim())}
        />
      }
      notice={
        error ? (
          <div role="alert" className="rounded-md border border-destructive/40 p-3 text-xs">
            <p className="font-medium">
              {t(
                'auto.opensalud.pipelines.OpenSaludPipelinesPage.60954d79fd',
                'Could not read the pipelines'
              )}
            </p>
            <p className="whitespace-pre-wrap break-words text-muted-foreground">{error}</p>
          </div>
        ) : null
      }
    >
      <div
        className={cn(
          'scrollbar-sleek flex min-h-0 flex-1 flex-col gap-3 overflow-auto py-3',
          SECTION_GUTTER
        )}
      >
        {projects.idle || list.idle ? (
          <LoadPrompt onLoad={refresh} />
        ) : projectId === null ? (
          projects.pending ? (
            <Skeleton />
          ) : projects.error ? null : (
            <EmptyText>
              {t(
                'auto.opensalud.pipelines.OpenSaludPipelinesPage.3decd32445',
                'Set the GitLab host and the Environments projects first'
              )}
            </EmptyText>
          )
        ) : list.loading && list.data.length === 0 ? (
          <Skeleton />
        ) : list.data.length === 0 && !error ? (
          <EmptyText>
            {t('auto.opensalud.pipelines.OpenSaludPipelinesPage.75b058bc7a', 'No pipelines')}
          </EmptyText>
        ) : (
          list.data.map((pipeline) => (
            <PipelineRowCard
              key={pipeline.id}
              projectId={projectId}
              pipeline={pipeline}
              gateNames={gateNames}
              version={version}
              onChanged={list.reload}
            />
          ))
        )}
      </div>
    </SectionShell>
  )
}
