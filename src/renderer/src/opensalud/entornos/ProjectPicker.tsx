import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useTranslate } from '@/i18n/use-translate'
import type { EnvProject } from '../../../../shared/opensalud/entornos/entornos-types'

type Props = { projects: EnvProject[]; selected: number[]; onChange: (ids: number[]) => void }

/** Pick which projects of the group show up: a searchable list with checkboxes. */
export function ProjectPicker({ projects, selected, onChange }: Props): React.JSX.Element {
  const t = useTranslate()
  const [query, setQuery] = useState('')
  const needle = query.trim().toLowerCase()
  const shown = projects.filter(
    (project) => needle === '' || `${project.name} ${project.path}`.toLowerCase().includes(needle)
  )
  const toggle = (id: number): void =>
    onChange(selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id])

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="xs">
          {t('auto.opensalud.entornos.ProjectPicker.253c2ff7b4', 'Projects')} ({selected.length})
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start">
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('auto.opensalud.entornos.ProjectPicker.1e5ded4058', 'Search projects')}
          aria-label={t('auto.opensalud.entornos.ProjectPicker.1e5ded4058', 'Search projects')}
        />
        <div className="scrollbar-sleek mt-2 max-h-72 overflow-y-auto">
          {shown.map((project) => (
            <label
              key={project.id}
              className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm hover:bg-accent"
            >
              <Checkbox
                checked={selected.includes(project.id)}
                onCheckedChange={() => toggle(project.id)}
              />
              <span className="truncate">{project.name}</span>
            </label>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}
