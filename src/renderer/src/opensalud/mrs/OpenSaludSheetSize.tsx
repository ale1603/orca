import { useState } from 'react'
import { Maximize2, Minimize2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import './opensalud-sheet-size.css'

// Why: reviewing an MR (diff + comments) needs the whole screen, so MRs open as a large centered modal instead of
// Orca's right-hand drawer. The same Sheet is restyled (opensalud-sheet-size.css, via data-opensalud-expanded)
// rather than swapped for a Dialog: remounting would lose the open tab and the comment drafts when toggled.
export type OpenSaludSheetSize = {
  isMr: boolean
  expanded: boolean
  toggle: () => void
}

/** Touch point in gitlab-item-dialog-view.tsx: the MR dialog starts expanded; other work items keep the drawer. */
export function useOpenSaludSheetSize(isMr: boolean): OpenSaludSheetSize {
  const [collapsed, setCollapsed] = useState(false)
  const expanded = isMr && !collapsed
  return {
    isMr,
    expanded,
    toggle: () => setCollapsed((value) => !value)
  }
}

export function OpenSaludSheetToggle({
  size
}: {
  size: OpenSaludSheetSize
}): React.JSX.Element | null {
  const t = useTranslate()
  if (!size.isMr) {
    return null
  }
  const label = size.expanded
    ? t('auto.opensalud.mrs.OpenSaludSheetSize.5f0c1e7a21', 'Show as side panel')
    : t('auto.opensalud.mrs.OpenSaludSheetSize.c2d94b8e03', 'Expand to center')
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      className="size-7"
      aria-label={label}
      title={label}
      onClick={size.toggle}
    >
      {size.expanded ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
    </Button>
  )
}
