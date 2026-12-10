import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import type { TaskFilter } from '../../../../shared/opensalud/tareas/tareas-rules'

/** Free text plus one chip per label in use; a task must carry every chosen label. */
export function TaskFilters({
  labels,
  filter,
  onChange
}: {
  labels: string[]
  filter: TaskFilter
  onChange: (filter: TaskFilter) => void
}): React.JSX.Element {
  const t = useTranslate()
  const active = filter.labels.length > 0 || filter.text !== ''
  const toggle = (label: string): void =>
    onChange({
      ...filter,
      labels: filter.labels.includes(label)
        ? filter.labels.filter((chosen) => chosen !== label)
        : [...filter.labels, label]
    })
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <Input
          type="search"
          value={filter.text}
          placeholder={t('auto.opensalud.tareas.TaskFilters.0bf45d9b7b', 'Search tasks')}
          aria-label={t('auto.opensalud.tareas.TaskFilters.0bf45d9b7b', 'Search tasks')}
          onChange={(event) => onChange({ ...filter, text: event.target.value })}
        />
        {active ? (
          <Button
            variant="ghost"
            size="xs"
            className="shrink-0"
            onClick={() => onChange({ labels: [], text: '' })}
          >
            <X />
            {t('auto.opensalud.tareas.TaskFilters.497fe75f1a', 'Clear filters')}
          </Button>
        ) : null}
      </div>
      {labels.length > 0 ? (
        <div
          role="group"
          aria-label={t('auto.opensalud.tareas.TaskFilters.b97eac5348', 'Filter by label')}
          className="scrollbar-sleek flex max-h-20 flex-wrap gap-1 overflow-auto"
        >
          {labels.map((label) => (
            <Button
              key={label}
              variant={filter.labels.includes(label) ? 'default' : 'outline'}
              size="xs"
              aria-pressed={filter.labels.includes(label)}
              onClick={() => toggle(label)}
            >
              {label}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
