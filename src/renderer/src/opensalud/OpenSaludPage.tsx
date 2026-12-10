import { useEffect, useState } from 'react'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { IssueViewerHost } from './issue-viewer'
import { useOpenSaludStore } from './opensalud-store'
import { OPENSALUD_SECTIONS, resolveOpenSaludSection } from './registry'

/** The OpenSalud page: one tab per section; sections already visited stay mounted (hidden) so they keep their filters and their reads. */
export default function OpenSaludPage(): React.JSX.Element | null {
  const activeId = useOpenSaludStore((s) => s.activeSectionId)
  const setActiveId = useOpenSaludStore((s) => s.setActiveSectionId)
  const section = resolveOpenSaludSection(activeId)
  const [visited, setVisited] = useState<string[]>([])
  const sectionId = section?.id ?? null

  useEffect(() => {
    if (sectionId === null) {
      return
    }
    // '' means "the first section": store the real id so every section's shell can tell whether it is the active one.
    if (activeId !== sectionId) {
      setActiveId(sectionId)
    }
    setVisited((ids) => (ids.includes(sectionId) ? ids : [...ids, sectionId]))
  }, [activeId, sectionId, setActiveId])

  if (!section) {
    return null
  }
  return (
    <div className="flex h-full flex-col">
      <div className="px-4 pt-3 pb-2">
        <Tabs value={section.id} onValueChange={setActiveId}>
          <TabsList>
            {OPENSALUD_SECTIONS.map(({ id, label, Icon, Badge }) => (
              <TabsTrigger key={id} value={id}>
                <Icon className="mr-1.5 size-3.5" />
                {label}
                {Badge ? <Badge /> : null}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>
      <div className="flex min-h-0 flex-1 flex-col">
        {OPENSALUD_SECTIONS.filter(({ id }) => visited.includes(id)).map(({ id, Page }) => (
          <div key={id} className={id === section.id ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}>
            <Page />
          </div>
        ))}
      </div>
      <IssueViewerHost />
    </div>
  )
}
