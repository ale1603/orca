import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import { SETUP_EXAMPLES } from './setup-examples'

const HOST_PLACEHOLDER = 'gitlab.example.com'

type Props = {
  /** The GitLab host is already saved: ask for the section's JSON instead. */
  hasHost: boolean
  section?: 'pruebas' | 'entornos'
  onSaved: () => void
}

/** First-run panel: asks for the GitLab host, then for the section's JSON. Nothing is written into the repo. */
export function PruebasSetup({ hasHost, section = 'pruebas', onSaved }: Props): React.JSX.Element {
  const t = useTranslate()
  const [value, setValue] = useState('')
  const [error, setError] = useState<string | null>(null)

  const save = (): void => {
    setError(null)
    const { config } = window.api.opensalud
    const request = !hasHost
      ? config.setGitLabHost(value)
      : section === 'entornos'
        ? config.setEntornos(value)
        : config.setPruebas(value)
    request.then(
      () => {
        setValue('')
        onSaved()
      },
      (reason: unknown) => {
        // The main process says exactly what it rejected; keep that sentence next to the generic one.
        const detail = reason instanceof Error ? reason.message.split('Error:').at(-1)?.trim() : ''
        const base = hasHost
          ? t('auto.opensalud.pruebas.PruebasSetup.f103f30e1e', 'Invalid configuration')
          : t('auto.opensalud.pruebas.PruebasSetup.fcb2f375be', 'Could not save the host')
        setError(detail ? `${base}: ${detail}` : base)
      }
    )
  }

  return (
    <form
      className="flex max-w-xl flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        save()
      }}
    >
      <label htmlFor="opensalud-pruebas-setup" className="text-sm font-medium">
        {!hasHost
          ? t('auto.opensalud.pruebas.PruebasSetup.67b3b5a8c2', 'GitLab host')
          : section === 'entornos'
            ? t('auto.opensalud.pruebas.PruebasSetup.c5a3da7c4a', 'Environments configuration')
            : t('auto.opensalud.pruebas.PruebasSetup.58eb6f98a1', 'Testing flow configuration')}
      </label>
      <p className="text-xs text-muted-foreground">
        {!hasHost
          ? t(
              'auto.opensalud.pruebas.PruebasSetup.d7875d6e39',
              'Enter the hostname of your GitLab, for example gitlab.example.com'
            )
          : section === 'entornos'
            ? t(
                'auto.opensalud.pruebas.PruebasSetup.09fa5dc34d',
                'Paste the JSON of your environments: group, projects and probe paths.'
              )
            : t(
                'auto.opensalud.pruebas.PruebasSetup.bc3508499c',
                'Paste the JSON of your testing flow: projects, labels and job names.'
              )}
      </p>
      {hasHost ? (
        <Textarea
          id="opensalud-pruebas-setup"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          rows={10}
          variant="code"
        />
      ) : (
        <Input
          id="opensalud-pruebas-setup"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder={HOST_PLACEHOLDER}
        />
      )}
      <div>
        <Button type="submit" disabled={!value.trim()}>
          {t('auto.opensalud.pruebas.PruebasSetup.10434daba7', 'Save')}
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
      {hasHost ? (
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer">
            {t('auto.opensalud.pruebas.PruebasSetup.973fc4d2c0', 'Example')}
          </summary>
          <pre className="scrollbar-sleek mt-1 overflow-x-auto rounded-md bg-muted p-2">
            {SETUP_EXAMPLES[section]}
          </pre>
        </details>
      ) : null}
    </form>
  )
}
