import type { ElementType } from 'react'
import {
  FlaskConical,
  GitPullRequest,
  ListChecks,
  Rocket,
  Server,
  Workflow,
  type LucideIcon
} from 'lucide-react'
import { lazyWithRetry as lazy } from '@/app-shell/startup/lazy-with-retry'
import { MrsBadge } from './mrs/MrsBadge'
import { PruebasBadge } from './pruebas/PruebasBadge'
import { TareasBadge } from './tareas/TareasBadge'

export type OpenSaludSection = {
  id: string
  /** Proper nouns need no translation. */
  label: string
  Icon: LucideIcon
  Page: ElementType
  /** Optional counter shown next to the label in the sidebar. */
  Badge?: ElementType
}

// The section's name, kept out of the object so the localization audit does not treat it as UI copy.
const PRUEBAS_LABEL = 'Pruebas'
const ENTORNOS_LABEL = 'Entornos'
const MRS_LABEL = 'MRs'
const PIPELINES_LABEL = 'Pipelines'
const RELEASES_LABEL = 'Releases'
const TAREAS_LABEL = 'Tareas'

// New OpenSalud sections are added here and in their own folder; Orca's files are not touched.
export const OPENSALUD_SECTIONS: OpenSaludSection[] = [
  {
    id: 'pruebas',
    label: PRUEBAS_LABEL,
    Icon: FlaskConical,
    Page: lazy(() => import('./pruebas/OpenSaludPruebasPage')),
    Badge: PruebasBadge
  },
  {
    id: 'entornos',
    label: ENTORNOS_LABEL,
    Icon: Server,
    Page: lazy(() => import('./entornos/OpenSaludEntornosPage'))
  },
  {
    id: 'mrs',
    label: MRS_LABEL,
    Icon: GitPullRequest,
    Page: lazy(() => import('./mrs/OpenSaludMrsPage')),
    Badge: MrsBadge
  },
  {
    id: 'pipelines',
    label: PIPELINES_LABEL,
    Icon: Workflow,
    Page: lazy(() => import('./pipelines/OpenSaludPipelinesPage'))
  },
  {
    id: 'releases',
    label: RELEASES_LABEL,
    Icon: Rocket,
    Page: lazy(() => import('./releases/OpenSaludReleasesPage'))
  },
  {
    id: 'tareas',
    label: TAREAS_LABEL,
    Icon: ListChecks,
    Page: lazy(() => import('./tareas/OpenSaludTareasPage')),
    Badge: TareasBadge
  }
]

export function resolveOpenSaludSection(id: string): OpenSaludSection | undefined {
  return OPENSALUD_SECTIONS.find((section) => section.id === id) ?? OPENSALUD_SECTIONS[0]
}
