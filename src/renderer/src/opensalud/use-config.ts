import type { OpenSaludConfig } from '../../../shared/opensalud/opensalud-config'
import { useRemote, type Remote } from './use-remote'

/** The OpenSalud settings file as main reads it; null until loaded. */
export function useOpenSaludConfig(): Remote<OpenSaludConfig | null> {
  return useRemote('opensalud:config', null, () => window.api.opensalud.config.get())
}
