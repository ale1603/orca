import { HeartPulse } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { useAppStore } from '@/store/index'
import { OPENSALUD_SECTIONS } from './registry'

// The product name, kept out of the JSX so the localization audit does not treat it as UI copy.
const ENTRY_LABEL = 'OpenSalud'

/** One sidebar entry for every OpenSalud section; the sections are tabs inside its page. */
export function OpenSaludSidebarEntries(): React.JSX.Element | null {
  const active = useAppStore((s) => s.activeView === 'opensalud')
  const setActiveView = useAppStore((s) => s.setActiveView)

  // The web client has no OpenSalud bridge.
  if (!window.api.opensalud) {
    return null
  }
  return (
    <button
      type="button"
      onClick={() => setActiveView('opensalud')}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] font-medium tracking-tight transition-colors',
        active
          ? 'bg-worktree-sidebar-accent text-worktree-sidebar-accent-foreground'
          : 'text-worktree-sidebar-foreground/60 hover:bg-worktree-sidebar-foreground/8'
      )}
    >
      <HeartPulse
        className={cn('size-4 shrink-0', !active && 'text-worktree-sidebar-foreground/30')}
        strokeWidth={active ? 2.25 : 1.75}
      />
      <span className="flex-1">{ENTRY_LABEL}</span>
      {OPENSALUD_SECTIONS.map(({ id, Badge }) => (Badge ? <Badge key={id} /> : null))}
    </button>
  )
}
