export type DiffLineKind = 'hunk' | 'add' | 'del' | 'context' | 'meta'
export type DiffLine = {
  kind: DiffLineKind
  text: string
  oldLine: number | null
  newLine: number | null
}

/** The side(s) of a diff line a comment is attached to. */
export type LinePosition = { oldLine: number | null; newLine: number | null }

/** The three SHAs GitLab needs to place a comment on a version of the MR. */
export type DiffRefs = { baseSha: string; startSha: string; headSha: string }

/** Where a new draft goes, as it is sent to GitLab. */
export type NewDraftPosition = DiffRefs &
  LinePosition & {
    oldPath: string
    newPath: string
  }

/** Where an existing draft sits, as GitLab reports it. */
export type DraftPosition = LinePosition & {
  oldPath: string | null
  newPath: string
  headSha: string
}

/** A draft note of the signed-in user: invisible to everyone else until the review is published. */
export type DraftNote = { id: number; note: string; position: DraftPosition | null }
