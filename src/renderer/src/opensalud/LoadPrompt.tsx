import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'

/** What a tab shows until it is loaded: OpenSalud reads nothing from GitLab on its own. */
export function LoadPrompt({ onLoad }: { onLoad: () => void }): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="flex flex-col items-start gap-2 p-3 text-sm text-muted-foreground">
      <p>{t('auto.opensalud.LoadPrompt.8d45148444', 'Not loaded yet')}</p>
      <Button size="xs" onClick={onLoad}>
        {t('auto.opensalud.LoadPrompt.4b80ea2758', 'Load')}
      </Button>
    </div>
  )
}
