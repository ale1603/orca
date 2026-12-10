import { useTranslate } from '@/i18n/use-translate'
import type { EnvColumn } from '../../../../shared/opensalud/entornos/entornos-rules'
import type {
  Attempt,
  DeployVerdict,
  DevReason,
  HealthNote,
  HealthStatus
} from '../../../../shared/opensalud/entornos/entornos-types'

export type EntornosText = {
  deploy: (verdict: DeployVerdict) => string
  attempt: (attempt: Attempt) => string
  dev: (busy: boolean, reason: DevReason) => string
  awaiting: (ref: string) => string
  health: (status: HealthStatus) => string
  healthNote: (note: HealthNote) => string
  column: (column: EnvColumn) => string
  by: string
  lastGood: string
  sameAs: string
}

/** Every user-facing word of the matrix cells that depends on a verdict, in one place. */
export function useEntornosText(): EntornosText {
  const t = useTranslate()
  const devReason = (reason: DevReason): string => {
    switch (reason.code) {
      case 'no-mr':
        return t('auto.opensalud.entornos.use.entornos.text.669061e470', 'no open MR')
      case 'draft':
        return t('auto.opensalud.entornos.use.entornos.text.96646e40e3', 'MR in Draft')
      case 'no-pipeline':
        return t('auto.opensalud.entornos.use.entornos.text.5efaf69649', 'MR without pipeline')
      case 'new-pipeline':
        return t('auto.opensalud.entornos.use.entornos.text.8478f392b9', 'MR has a newer pipeline')
      case 'new-commit':
        return t('auto.opensalud.entornos.use.entornos.text.6af19f78f0', 'MR has a newer commit')
      case 'validated':
        return t('auto.opensalud.entornos.use.entornos.text.baa3dceb3a', 'validated by QA')
      case 'pending':
        return `${t('auto.opensalud.entornos.use.entornos.text.d5afe06741', 'waiting for QA')} (${reason.pipeline})`
    }
  }
  return {
    deploy: (verdict) =>
      verdict === 'none'
        ? t('auto.opensalud.entornos.use.entornos.text.64c965e235', 'No deployments')
        : verdict === 'stale'
          ? t('auto.opensalud.entornos.use.entornos.text.f3a98003c1', 'Deployed long ago')
          : t('auto.opensalud.entornos.use.entornos.text.3d3b05fb3d', 'Deployed'),
    attempt: (attempt) =>
      attempt === 'failed'
        ? t('auto.opensalud.entornos.use.entornos.text.6acb2e181b', 'Last attempt failed')
        : t('auto.opensalud.entornos.use.entornos.text.bcfed63487', 'Deploying now'),
    dev: (busy, reason) =>
      `${busy ? t('auto.opensalud.entornos.use.entornos.text.8c2ee9135d', 'Dev busy') : t('auto.opensalud.entornos.use.entornos.text.e2fb8ca2b4', 'Dev free')}: ${devReason(reason)}`,
    awaiting: (ref) =>
      t(
        'auto.opensalud.entornos.use.entornos.text.370a549cc5',
        'Tag {{ref}} published, waiting for ▶',
        {
          ref
        }
      ),
    health: (status) =>
      status === 'up'
        ? t('auto.opensalud.entornos.use.entornos.text.95d30ccc95', 'Responds')
        : status === 'unknown'
          ? t('auto.opensalud.entornos.use.entornos.text.412a57eb30', 'Not verified')
          : t('auto.opensalud.entornos.use.entornos.text.b361544f95', 'Down'),
    healthNote: (note) => {
      switch (note.code) {
        case 'http':
          return `${t('auto.opensalud.entornos.use.entornos.text.aec78e4e16', 'HTTP status')} ${note.httpStatus}`
        case 'expect-missing':
          return t(
            'auto.opensalud.entornos.use.entornos.text.603a28ae0a',
            'Expected text not found'
          )
        case 'no-script':
          return t(
            'auto.opensalud.entornos.use.entornos.text.de781b9911',
            'Answers HTML with no script to check; set a probe path'
          )
        case 'bundle-ok':
          return `${t('auto.opensalud.entornos.use.entornos.text.4b50109ff8', 'Bundle loads')}: ${note.path}`
        case 'bundle-failed':
          return `${t('auto.opensalud.entornos.use.entornos.text.a65d797bdb', 'Bundle does not load')}: ${note.path} (${note.httpStatus})`
        case 'timeout':
          return t(
            'auto.opensalud.entornos.use.entornos.text.b70c020366',
            'No response (8 s timeout)'
          )
        case 'error':
          return note.message
      }
    },
    column: (column) =>
      column === 'development'
        ? t('auto.opensalud.entornos.use.entornos.text.84b0ae6a3c', 'Development')
        : column === 'testing'
          ? t('auto.opensalud.entornos.use.entornos.text.f7db9056f5', 'Testing / staging')
          : column === 'production'
            ? t('auto.opensalud.entornos.use.entornos.text.e28000993d', 'Production ES')
            : column === 'production-mx'
              ? t('auto.opensalud.entornos.use.entornos.text.be40a5be8d', 'Production MX')
              : t('auto.opensalud.entornos.use.entornos.text.1ac76846de', 'Other'),
    by: t('auto.opensalud.entornos.use.entornos.text.bdad03d100', 'by'),
    sameAs: t('auto.opensalud.entornos.use.entornos.text.79ccccabb9', 'same deployment as'),
    lastGood: t('auto.opensalud.entornos.use.entornos.text.a6ee79b109', 'Last good deployment')
  }
}
