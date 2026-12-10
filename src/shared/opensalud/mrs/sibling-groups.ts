// MRs that cite each other are ONE task spread over several projects. Shared by the MR views and by Pruebas.
type Citable = { repo: string; iid: number; url: string; description: string }

const escapeRegExp = (text: string): string =>
  text.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)

/** True when `text` names `other` as `repo!iid` (with or without a path in front) or by its url. */
function cites(text: string, other: Citable): boolean {
  const byUrl = new RegExp(`${escapeRegExp(other.url)}(?![0-9])`)
  const short = new RegExp(
    `(?:^|[^A-Za-z0-9_.-])(?:[A-Za-z0-9_.-]+/)*${escapeRegExp(other.repo)}!${other.iid}(?![0-9])`
  )
  return byUrl.test(text) || short.test(text)
}

/** Groups of MRs that cite each other (either direction, transitively); groups and members keep the input order. */
export function siblingGroups<T extends Citable>(mrs: T[]): T[][] {
  const parent = mrs.map((_, index) => index)
  const find = (index: number): number => {
    let root = index
    while (parent[root] !== root) {
      root = parent[root]
    }
    return root
  }
  mrs.forEach((a, i) =>
    mrs.forEach((b, j) => {
      if (i < j && (cites(a.description, b) || cites(b.description, a))) {
        parent[find(i)] = find(j)
      }
    })
  )
  const groups = new Map<number, T[]>()
  mrs.forEach((item, index) => {
    const root = find(index)
    groups.set(root, [...(groups.get(root) ?? []), item])
  })
  return [...groups.values()]
}
