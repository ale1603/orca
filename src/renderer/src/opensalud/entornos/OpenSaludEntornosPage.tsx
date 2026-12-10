import { Minus, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import {
  COLUMN_TIER,
  columnOf,
  visibleColumns
} from '../../../../shared/opensalud/entornos/entornos-rules'
import { toneOfTier } from '../../../../shared/opensalud/opensalud-tone'
import { PruebasSetup } from '../pruebas/PruebasSetup'
import { EmptyText, SECTION_GUTTER, SectionShell } from '../SectionShell'
import { TONE_CLASSES } from '../tone-classes'
import { useOpenSaludConfig } from '../use-config'
import { useNow } from '../use-now'
import { useGroupProjects } from '../use-projects'
import { EnvCell } from './EnvCell'
import { ProjectPicker } from './ProjectPicker'
import { LoadPrompt } from '../LoadPrompt'
import { probeKey, selectedIds, useEntornosStore } from './entornos-store'
import { useEntornosText } from './use-entornos-text'

// A cell-sized bar: the shared Skeleton carries the page gutter as margin, which does not fit inside a <td>.
function Skeleton(): React.JSX.Element {
  return <div className="h-9 animate-pulse rounded-md bg-muted" />
}

export default function OpenSaludEntornosPage(): React.JSX.Element | null {
  const t = useTranslate()
  const text = useEntornosText()
  const config = useOpenSaludConfig()
  const projects = useGroupProjects()
  const rows = useEntornosStore((state) => state.rows)
  const probes = useEntornosStore((state) => state.probes)
  const loading = useEntornosStore((state) => state.loading)
  const updatedAt = useEntornosStore((state) => state.updatedAt)
  const loadAll = useEntornosStore((state) => state.loadAll)
  const loadProject = useEntornosStore((state) => state.loadProject)
  const setSelection = useEntornosStore((state) => state.setSelection)
  const now = useNow(30_000)
  const settings = config.data

  if (!settings) {
    return null
  }
  const cfg = settings.entornos
  if (!cfg || !settings.gitlabHost) {
    return (
      <div className="p-4">
        <PruebasSetup
          hasHost={settings.gitlabHost !== ''}
          section="entornos"
          onSaved={config.reload}
        />
      </div>
    )
  }
  const ids = selectedIds(cfg)
  // Nothing was read yet: the matrix would be all skeletons, so the page waits for the load button.
  const idle = !loading && ids.every((id) => !rows[id])
  const columns = visibleColumns(ids.flatMap((id) => rows[id]?.data ?? []))
  const nameOf = (id: number): string =>
    projects.data.find((project) => project.id === id)?.name ?? `#${id}`
  // The group list names the rows and feeds the picker: it is read together with the rows.
  const reloadAll = (): void => {
    projects.reload()
    void loadAll(ids)
  }
  // The pick lives in the config: re-reading it is what Pipelines and Releases see, with no GitLab read.
  const pick = (next: number[]): void => {
    void setSelection(next).then(() => config.reload())
  }

  return (
    <SectionShell
      sectionId="entornos"
      title="Entornos"
      count={ids.length}
      updatedAt={updatedAt}
      loading={loading || projects.loading}
      onReload={reloadAll}
      toolbar={
        <div className="flex items-center">
          <ProjectPicker projects={projects.data} selected={ids} onChange={pick} />
        </div>
      }
      notice={
        projects.error ? (
          <div
            role="alert"
            className="flex items-start justify-between gap-3 rounded-md border border-destructive/40 p-3 text-sm"
          >
            <div>
              <p className="font-medium">
                {t(
                  'auto.opensalud.entornos.OpenSaludEntornosPage.a34c6001d6',
                  'Could not load projects'
                )}
              </p>
              <p className="whitespace-pre-wrap break-words text-xs text-muted-foreground">
                {projects.error}
              </p>
            </div>
            <Button variant="outline" size="xs" onClick={reloadAll}>
              {t('auto.opensalud.entornos.OpenSaludEntornosPage.1627c0f0ae', 'Retry')}
            </Button>
          </div>
        ) : null
      }
    >
      {ids.length === 0 ? (
        <EmptyText>
          {t(
            'auto.opensalud.entornos.OpenSaludEntornosPage.200f527115',
            'Select at least one project'
          )}
        </EmptyText>
      ) : (
        <div className={cn('flex min-h-0 flex-1 flex-col py-3', SECTION_GUTTER)}>
          {idle ? (
            <LoadPrompt onLoad={reloadAll} />
          ) : (
            <div className="scrollbar-sleek min-h-0 flex-1 overflow-auto rounded-lg border">
              <table className="w-full border-separate border-spacing-0 text-sm">
                <thead>
                  <tr>
                    <th className="sticky left-0 top-0 z-20 border-b bg-background" />
                    {columns.map((column) => (
                      <th
                        key={column}
                        className={cn(
                          'sticky top-0 z-10 min-w-44 border-t-2 border-b bg-background px-3 py-2 text-left text-xs font-medium text-muted-foreground',
                          TONE_CLASSES[toneOfTier(COLUMN_TIER[column])].top
                        )}
                      >
                        {text.column(column)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {ids.map((id) => {
                    const row = rows[id]
                    const data = row?.data
                    const empty = Boolean(data && data.envs.length === 0 && !data.error)
                    return (
                      <tr key={id}>
                        <th className="sticky left-0 z-10 min-w-48 border-b bg-background px-3 py-2 text-left align-top text-sm font-medium">
                          <div className="flex items-center gap-1">
                            <span className="truncate">{nameOf(id)}</span>
                            <Button
                              variant="ghost"
                              size="xs"
                              aria-label={t(
                                'auto.opensalud.entornos.OpenSaludEntornosPage.776b50f373',
                                'Reload project'
                              )}
                              disabled={row?.loading}
                              onClick={() => void loadProject(id)}
                            >
                              <RefreshCw
                                className={row?.loading ? 'size-3 animate-spin' : 'size-3'}
                              />
                            </Button>
                          </div>
                          {data?.error ? (
                            <p
                              role="alert"
                              className="whitespace-pre-wrap text-xs font-normal text-destructive"
                            >
                              {data.error}
                            </p>
                          ) : null}
                        </th>
                        {empty ? (
                          <td
                            colSpan={columns.length}
                            className="border-b px-3 py-2 text-xs text-muted-foreground"
                          >
                            {t(
                              'auto.opensalud.entornos.OpenSaludEntornosPage.8828d5e957',
                              'No environments'
                            )}
                          </td>
                        ) : (
                          columns.map((column) => {
                            const envs = data?.envs.filter((env) => columnOf(env) === column) ?? []
                            return (
                              <td key={column} className="border-b px-1 py-1 align-top">
                                {!data ? (
                                  <Skeleton />
                                ) : envs.length === 0 ? (
                                  <Minus className="m-2 size-3 text-muted-foreground" />
                                ) : (
                                  <div className="flex flex-col gap-1">
                                    {envs.map((env) => (
                                      <EnvCell
                                        key={env.name}
                                        env={env}
                                        staleDays={cfg.staleDays}
                                        probe={probes[probeKey(id, env.name)]}
                                        text={text}
                                        now={now}
                                      />
                                    ))}
                                  </div>
                                )}
                              </td>
                            )
                          })
                        )}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </SectionShell>
  )
}
