import { useState } from 'react'
import { ChevronDown, ChevronRight, Folder } from 'lucide-react'
import type { FolderNode } from '../../../../shared/opensalud/review/review-diff'

type Props<T> = {
  nodes: FolderNode<T>[]
  renderFile: (entry: T) => React.JSX.Element
}

/** The files of the MR grouped in collapsible folders, like GitLab's file tree. */
export function ReviewFolders<T>({ nodes, renderFile }: Props<T>): React.JSX.Element {
  return (
    <div className="space-y-2">
      {nodes.map((node) =>
        node.kind === 'file' ? (
          <div key={`file:${node.name}`}>{renderFile(node.entry)}</div>
        ) : (
          <ReviewFolder key={`folder:${node.name}`} node={node} renderFile={renderFile} />
        )
      )}
    </div>
  )
}

function ReviewFolder<T>({
  node,
  renderFile
}: {
  node: Extract<FolderNode<T>, { kind: 'folder' }>
  renderFile: (entry: T) => React.JSX.Element
}): React.JSX.Element {
  const [open, setOpen] = useState(true)
  const Chevron = open ? ChevronDown : ChevronRight
  return (
    <div>
      <button
        type="button"
        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-accent"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Chevron className="size-3.5 shrink-0" />
        <Folder className="size-3.5 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 break-all font-mono text-xs">{node.name}</span>
        <span className="shrink-0 text-[11px] text-muted-foreground">{node.fileCount}</span>
      </button>
      {/* Hidden, not unmounted: what was opened or typed inside the files survives folding the folder. */}
      <div className={open ? 'ml-3 mt-2 border-l border-border/40 pl-2' : 'hidden'}>
        <ReviewFolders nodes={node.children} renderFile={renderFile} />
      </div>
    </div>
  )
}
