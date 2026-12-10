import { useEffect } from 'react'
import { create } from 'zustand'
import { itemLocator } from '../../../shared/opensalud/tareas/tareas-rules'
import type { ItemLocator } from '../../../shared/opensalud/tareas/tareas-types'
import { openUrl } from './pruebas/open-url'
import { TaskDialog } from './tareas/TaskDialog'
import { useOpenSaludConfig } from './use-config'

type Viewer = { at: ItemLocator; url: string } | null

const useIssueViewer = create<{
  viewer: Viewer
  /** The configured GitLab host; issues of any other host open in the browser. */
  host: string
  show: (viewer: Viewer) => void
  setHost: (host: string) => void
}>((set) => ({
  viewer: null,
  host: '',
  show: (viewer) => set({ viewer }),
  setHost: (host) => set({ host })
}))

/** An issue or epic of the configured GitLab opens inside Orca; anything else still opens in GitLab. */
export function openItemUrl(url: string): void {
  const at = itemLocator(url)
  const { host, show } = useIssueViewer.getState()
  if (at?.kind === 'issue' && host !== '' && at.host === host) {
    show({ at, url })
  } else {
    openUrl(url)
  }
}

/** Rendered once by the OpenSalud page: every section opens issues through `openItemUrl`. */
export function IssueViewerHost(): React.JSX.Element {
  const viewer = useIssueViewer((state) => state.viewer)
  const show = useIssueViewer((state) => state.show)
  const setHost = useIssueViewer((state) => state.setHost)
  const config = useOpenSaludConfig()
  const host = config.data?.gitlabHost ?? ''

  useEffect(() => {
    setHost(host)
  }, [host, setHost])
  // Leaving the OpenSalud page closes whatever was open: it must not reopen on the next visit.
  useEffect(() => () => show(null), [show])

  return <TaskDialog at={viewer?.at ?? null} url={viewer?.url ?? ''} onClose={() => show(null)} />
}
