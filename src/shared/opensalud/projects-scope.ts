import { effectiveEntornos, type OpenSaludConfig } from './opensalud-config'

/** The projects the user works with: Entornos' pick, or its defaults. The one list every project-wide section uses. */
export function scopedProjectIds(config: OpenSaludConfig): number[] {
  const entornos = effectiveEntornos(config)
  return entornos ? (entornos.selectedProjectIds ?? entornos.defaultProjectIds) : []
}
