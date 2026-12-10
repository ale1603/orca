import { useState } from 'react'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useTranslate } from '@/i18n/use-translate'
import type { PruebasConfig } from '../../../../shared/opensalud/opensalud-config'
import type { PruebasTask } from '../../../../shared/opensalud/pruebas/pruebas-types'
import { usePruebasStore } from './pruebas-store'

/** Filter by label: one searchable list instead of a wall of chips; the active labels stay visible as chips. */
export function LabelFilter({
  cfg,
  tasks
}: {
  cfg: PruebasConfig
  tasks: PruebasTask[]
}): React.JSX.Element | null {
  const t = useTranslate()
  const selected = usePruebasStore((state) => state.selectedLabels)
  const setSelected = usePruebasStore((state) => state.setSelectedLabels)
  const [query, setQuery] = useState('')
  const counts = new Map<string, number>()
  for (const task of tasks) {
    for (const label of task.labels) {
      counts.set(label, (counts.get(label) ?? 0) + 1)
    }
  }
  // Labels that have tasks, plus any selected one that no longer does (so it can still be removed).
  const options = [...new Set([...counts.keys(), ...selected])].sort((a, b) => {
    const qa = Number(b.startsWith(cfg.qaLabelPrefix)) - Number(a.startsWith(cfg.qaLabelPrefix))
    return qa !== 0 ? qa : a.localeCompare(b)
  })
  if (options.length === 0) {
    return null
  }
  const needle = query.trim().toLowerCase()
  const shown = options.filter((label) => needle === '' || label.toLowerCase().includes(needle))
  const toggle = (label: string): void =>
    setSelected(
      selected.includes(label) ? selected.filter((item) => item !== label) : [...selected, label]
    )

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" size="xs">
            {t('auto.opensalud.pruebas.LabelFilter.35c2599b4f', 'Labels')}
            {selected.length > 0 ? ` (${selected.length})` : ''}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start">
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('auto.opensalud.pruebas.LabelFilter.61433305cf', 'Search labels')}
            aria-label={t('auto.opensalud.pruebas.LabelFilter.61433305cf', 'Search labels')}
          />
          <div className="scrollbar-sleek mt-2 max-h-72 overflow-y-auto">
            {shown.map((label) => (
              <label
                key={label}
                className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm hover:bg-accent"
              >
                <Checkbox
                  checked={selected.includes(label)}
                  onCheckedChange={() => toggle(label)}
                />
                <span className="truncate">{label}</span>
                <span className="ml-auto text-xs text-muted-foreground">
                  {counts.get(label) ?? 0}
                </span>
              </label>
            ))}
          </div>
        </PopoverContent>
      </Popover>
      {selected.map((label) => (
        <Button
          key={label}
          variant="secondary"
          size="xs"
          onClick={() => toggle(label)}
          aria-label={`${t('auto.opensalud.pruebas.LabelFilter.100e36aa28', 'Clear filter')}: ${label}`}
        >
          {label}
          <X className="size-3" />
        </Button>
      ))}
    </div>
  )
}
