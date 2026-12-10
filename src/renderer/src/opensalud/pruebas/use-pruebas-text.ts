import { useTranslate } from '@/i18n/use-translate'
import type { PrimaryAction } from '../../../../shared/opensalud/pruebas/pruebas-sections'
import type { TaskKind, TaskState } from '../../../../shared/opensalud/pruebas/pruebas-types'

export type PruebasText = {
  state: (state: TaskState) => string
  /** The label of a card's main button. */
  primary: (action: NonNullable<PrimaryAction>) => string
  kind: (kind: TaskKind, hotfix: boolean) => string
}

/** Every user-facing word of the cards that depends on a state or an action, in one place. */
export function usePruebasText(): PruebasText {
  const t = useTranslate()
  return {
    state: (state) => {
      switch (state) {
        case 'probar-ready':
          return t('auto.opensalud.pruebas.use.pruebas.text.ac2f2c3fd0', 'Ready to test')
        case 'validar-ready':
          return t('auto.opensalud.pruebas.use.pruebas.text.c9fd651cfa', 'Ready to validate')
        case 'mergeable':
        case 'mergear-ready':
        case 'merge-ready':
          return t('auto.opensalud.pruebas.use.pruebas.text.d42204b64c', 'Ready to merge')
        case 'no-pipeline':
          return t('auto.opensalud.pruebas.use.pruebas.text.e9664ccc75', 'No pipeline')
        case 'in-dev':
          return t('auto.opensalud.pruebas.use.pruebas.text.f86ebb34cb', 'On dev')
        case 'probando':
          return t('auto.opensalud.pruebas.use.pruebas.text.064c7c785a', 'Testing')
        case 'validando':
          return t('auto.opensalud.pruebas.use.pruebas.text.c7eccfe788', 'Validating')
        case 'mergeando':
          return t('auto.opensalud.pruebas.use.pruebas.text.dd130c87b8', 'Merging')
        case 'deploying':
          return t('auto.opensalud.pruebas.use.pruebas.text.354c70cfef', 'Deploying')
        case 'merged':
          return t('auto.opensalud.pruebas.use.pruebas.text.cd243b0651', 'Merged')
        case 'no-mrs':
          return t('auto.opensalud.pruebas.use.pruebas.text.6bfcdc733b', 'No open MRs')
        case 'unknown':
          return t('auto.opensalud.pruebas.use.pruebas.text.abf0b804b0', 'No status')
        case 'probar-failed':
          return t('auto.opensalud.pruebas.use.pruebas.text.c7b1d062bd', 'Testing failed')
        case 'validar-failed':
        case 'validate-failed':
          return t('auto.opensalud.pruebas.use.pruebas.text.9dbb29d3a4', 'Validation failed')
        case 'mergear-failed':
          return t('auto.opensalud.pruebas.use.pruebas.text.850ffe7f3c', 'Merge failed')
        case 'deploy-failed':
          return t('auto.opensalud.pruebas.use.pruebas.text.7f65a3d408', 'Deploy failed')
        case 'canceled':
          return t('auto.opensalud.pruebas.use.pruebas.text.d813bec071', 'Canceled')
        case 'returned':
          return t('auto.opensalud.pruebas.use.pruebas.text.acaf338389', 'Returned')
        case 'draft':
          return t('auto.opensalud.pruebas.use.pruebas.text.24afc6ed16', 'Draft')
        case 'waiting-draft':
          return t('auto.opensalud.pruebas.use.pruebas.text.d46c209854', 'Waiting: MR in draft')
        case 'in-pruebas':
          return t('auto.opensalud.pruebas.use.pruebas.text.b8e55f8511', 'In pruebas')
      }
    },
    primary: (action) => {
      switch (action.type) {
        case 'job':
          switch (action.label) {
            case 'probar':
              return t('auto.opensalud.pruebas.use.pruebas.text.5f4a4488ab', 'Test')
            case 'validar':
              return t('auto.opensalud.pruebas.use.pruebas.text.f5b6781194', 'Validate')
            case 'mergear':
              return t('auto.opensalud.pruebas.use.pruebas.text.8f6d1a9b1d', 'Merge')
            case 'reintentar':
              return t('auto.opensalud.pruebas.use.pruebas.text.0bc66c598b', 'Retry')
          }
          return ''
        case 'newPipeline':
          return t('auto.opensalud.pruebas.use.pruebas.text.bb6fc933f8', 'New pipeline')
        case 'runMrPipeline':
          return t('auto.opensalud.pruebas.use.pruebas.text.f7065b253d', 'Run pipeline')
        case 'openMr':
          return t('auto.opensalud.pruebas.use.pruebas.text.bcbca4f45b', 'Open MR')
      }
    },
    kind: (kind, hotfix) => {
      if (hotfix) {
        return t('auto.opensalud.pruebas.use.pruebas.text.4942f50f68', 'Hotfix')
      }
      return kind === 'epic'
        ? t('auto.opensalud.pruebas.use.pruebas.text.9a19e146a5', 'Epic')
        : kind === 'issue'
          ? t('auto.opensalud.pruebas.use.pruebas.text.b23c171c8e', 'Issue')
          : t('auto.opensalud.pruebas.use.pruebas.text.1ffc6f5d5a', 'MR')
    }
  }
}
