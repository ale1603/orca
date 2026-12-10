import { useState } from 'react'
import { toast } from 'sonner'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { openItemUrl } from '../issue-viewer'
import { LoadPrompt } from '../LoadPrompt'
import { PruebasSetup } from '../pruebas/PruebasSetup'
import { EmptyText, SECTION_GUTTER, SectionShell, Skeleton } from '../SectionShell'
import { useOpenSaludConfig } from '../use-config'
import { useNow } from '../use-now'
import {
  epicsProjectPath,
  filterTasks,
  groupByEpic,
  taskLabels,
  type TaskFilter
} from '../../../../shared/opensalud/tareas/tareas-rules'
import { TaskFilters } from './TaskFilters'
import { AssignedRow, EpicHeader, MentionRowView } from './TaskRows'
import { useAssigned, useMentions } from './use-tareas'

type Mode = 'assigned' | 'mentions'

export default function OpenSaludTareasPage(): React.JSX.Element {
  const t = useTranslate()
  const config = useOpenSaludConfig()
  const [mode, setMode] = useState<Mode>('assigned')
  const now = useNow(30_000)
  // The epics project is `<group>/epics` of the testing flow, so the view needs that block as well as the host.
  const flow = config.data?.pruebas ?? null
  const host = config.data?.gitlabHost && flow ? config.data.gitlabHost : null
  const assigned = useAssigned(mode === 'assigned' ? host : null)
  const mentions = useMentions(mode === 'mentions' ? host : null)
  const [doneBusy, setDoneBusy] = useState<number[]>([])
  const [filter, setFilter] = useState<TaskFilter>({ labels: [], text: '' })
  const [collapsed, setCollapsed] = useState<number[]>([])
  const current = mode === 'assigned' ? assigned : mentions
  const visible = filterTasks(assigned.data.rows, filter)
  const groups = groupByEpic(visible, flow ? epicsProjectPath(flow) : '')
  const rowCount = mode === 'assigned' ? visible.length : mentions.data.rows.length
  // One group without an epic is just the flat list: a header over it would say nothing.
  const flat = groups.length === 1 && groups[0].epic === null
  const toggleGroup = (key: number): void =>
    setCollapsed((keys) => (keys.includes(key) ? keys.filter((k) => k !== key) : [...keys, key]))

  const markDone = async (todoId: number): Promise<void> => {
    if (doneBusy.includes(todoId)) {
      return
    }
    setDoneBusy((ids) => [...ids, todoId])
    try {
      const result = await window.api.opensalud.tareas.done(todoId)
      if (result.ok) {
        toast.success(t('auto.opensalud.tareas.OpenSaludTareasPage.c6fe45c308', 'Marked as done'))
        // GitLab already dropped it: drop the row here too instead of re-reading the list.
        mentions.patch((data) => ({
          ...data,
          rows: data.rows.filter((row) => row.todoId !== todoId)
        }))
      } else {
        toast.error(result.message)
      }
    } catch (failure) {
      toast.error(failure instanceof Error ? failure.message : String(failure))
    } finally {
      setDoneBusy((ids) => ids.filter((id) => id !== todoId))
    }
  }

  return (
    <SectionShell
      sectionId="tareas"
      title="Tareas"
      count={rowCount}
      updatedAt={current.updatedAt}
      loading={current.loading}
      onReload={current.reload}
      toolbar={
        <Tabs
          value={mode}
          onValueChange={(value) => setMode(value === 'mentions' ? 'mentions' : 'assigned')}
        >
          <TabsList>
            <TabsTrigger value="assigned">
              {t('auto.opensalud.tareas.OpenSaludTareasPage.412d90e8f1', 'Assigned')}
            </TabsTrigger>
            <TabsTrigger value="mentions">
              {t('auto.opensalud.tareas.OpenSaludTareasPage.f100851896', 'Mentions')}
            </TabsTrigger>
          </TabsList>
        </Tabs>
      }
      notice={
        <>
          {mode === 'assigned' && assigned.data.epicsUnavailable ? (
            <p className="text-xs text-muted-foreground">
              {t(
                'auto.opensalud.tareas.OpenSaludTareasPage.5473d2ca7d',
                'Epics could not be read, so the list is not grouped'
              )}
            </p>
          ) : null}
          {current.error ? (
            <div role="alert" className="rounded-md border border-destructive/40 p-3 text-xs">
              <p className="font-medium">
                {t(
                  'auto.opensalud.tareas.OpenSaludTareasPage.591e73a4cf',
                  'Could not read your tasks'
                )}
              </p>
              <p className="whitespace-pre-wrap break-words text-muted-foreground">
                {current.error}
              </p>
            </div>
          ) : null}
          {current.data.truncated ? (
            <p className="text-xs text-muted-foreground">
              {t(
                'auto.opensalud.tareas.OpenSaludTareasPage.17f1e6895b',
                'The list may be incomplete: a query hit its page limit'
              )}
            </p>
          ) : null}
        </>
      }
    >
      {mode === 'assigned' && host !== null ? (
        <div className={cn('pt-3', SECTION_GUTTER)}>
          <TaskFilters
            labels={taskLabels(assigned.data.rows)}
            filter={filter}
            onChange={setFilter}
          />
        </div>
      ) : null}
      <div
        className={cn(
          'scrollbar-sleek flex min-h-0 flex-1 flex-col gap-3 overflow-auto py-3',
          SECTION_GUTTER
        )}
      >
        {config.pending ? (
          <Skeleton />
        ) : host === null ? (
          <PruebasSetup hasHost={Boolean(config.data?.gitlabHost)} onSaved={config.reload} />
        ) : current.idle ? (
          <LoadPrompt onLoad={current.reload} />
        ) : current.loading && current.data.rows.length === 0 ? (
          <Skeleton />
        ) : current.data.rows.length === 0 && !current.error ? (
          <EmptyText>
            {mode === 'assigned'
              ? t(
                  'auto.opensalud.tareas.OpenSaludTareasPage.ddffcf8619',
                  'Nothing is assigned to you'
                )
              : t('auto.opensalud.tareas.OpenSaludTareasPage.b4e956dad3', 'No pending mentions')}
          </EmptyText>
        ) : mode === 'assigned' ? (
          visible.length === 0 ? (
            <EmptyText>
              {t(
                'auto.opensalud.tareas.OpenSaludTareasPage.2b5f7241d0',
                'No tasks match the filters'
              )}
            </EmptyText>
          ) : (
            groups.map((group) => {
              const key = group.epic?.iid ?? 0
              const open = flat || !collapsed.includes(key)
              return (
                <div key={key} className="flex flex-col gap-2">
                  {flat ? null : (
                    <EpicHeader
                      epic={group.epic}
                      count={group.rows.length}
                      collapsed={!open}
                      onToggle={() => toggleGroup(key)}
                      onOpen={() => group.epic && openItemUrl(group.epic.url)}
                    />
                  )}
                  {open ? (
                    <div className={flat ? 'flex flex-col gap-3' : 'flex flex-col gap-3 pl-6'}>
                      {group.rows.map((row) => (
                        <AssignedRow
                          key={row.id}
                          row={row}
                          colors={assigned.data.labelColors}
                          now={now}
                          onOpen={() => openItemUrl(row.url)}
                        />
                      ))}
                    </div>
                  ) : null}
                </div>
              )
            })
          )
        ) : (
          mentions.data.rows.map((row) => (
            <MentionRowView
              key={row.todoId}
              row={row}
              now={now}
              busy={doneBusy.includes(row.todoId)}
              onOpen={() => openItemUrl(row.url)}
              onDone={() => void markDone(row.todoId)}
            />
          ))
        )}
      </div>
    </SectionShell>
  )
}
