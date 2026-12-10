import { describe, expect, it } from 'vitest'
import {
  assignmentOutcome,
  isDraftTitle,
  nextAssigneeIds,
  parseAssignInput,
  parseDraftInput,
  parseReviewerInput,
  reviewerApplied,
  withDraft
} from './mrs-edit'

describe('isDraftTitle', () => {
  it.each(['Draft: x', 'draft: x', '[Draft] x', '(Draft) x', '  Draft: x'])('knows %j', (title) => {
    expect(isDraftTitle(title)).toBe(true)
  })
  it.each(['x', 'Drafting a plan', 'Fix draft: handling', '', 'Redraft: x', 'WIP: x', '[WIP] x'])(
    'does not mistake %j',
    (title) => {
      expect(isDraftTitle(title)).toBe(false)
    }
  )
})

describe('withDraft', () => {
  it('adds the prefix once', () => {
    expect(withDraft('Fix login', true)).toBe('Draft: Fix login')
    expect(withDraft('Draft: Fix login', true)).toBe('Draft: Fix login')
  })
  it('removes whichever prefix is there', () => {
    expect(withDraft('Draft: Fix login', false)).toBe('Fix login')
    expect(withDraft('[Draft]   Fix login', false)).toBe('Fix login')
    expect(withDraft('(draft) Fix login', false)).toBe('Fix login')
  })
  it('leaves a title without prefix alone when marking it ready', () => {
    expect(withDraft('Fix login', false)).toBe('Fix login')
  })
  it('only strips the leading prefix', () => {
    expect(withDraft('Draft: Revert "Draft: x"', false)).toBe('Revert "Draft: x"')
  })
  it('does not leave an empty title behind', () => {
    expect(withDraft('Draft:', false)).toBe('Draft:')
    expect(withDraft('', true)).toBe('Draft:')
  })
})

describe('nextAssigneeIds', () => {
  it('adds me without replacing the others', () => {
    expect(nextAssigneeIds([3, 4], 9, true)).toEqual([3, 4, 9])
  })
  it('is idempotent when I am already there', () => {
    expect(nextAssigneeIds([3, 9], 9, true)).toEqual([3, 9])
  })
  it('removes only me', () => {
    expect(nextAssigneeIds([3, 9, 4], 9, false)).toEqual([3, 4])
    expect(nextAssigneeIds([9], 9, false)).toEqual([])
    expect(nextAssigneeIds([3], 9, false)).toEqual([3])
  })
})

const ref = { host: 'h', projectPath: 'g/p', iid: 4 }

describe('parseDraftInput and parseAssignInput', () => {
  it('read a strict boolean next to the MR ref', () => {
    expect(parseDraftInput({ ...ref, draft: true }, 'h')).toEqual({
      projectPath: 'g/p',
      iid: 4,
      draft: true
    })
    expect(parseAssignInput({ ...ref, assigned: false }, 'h')).toEqual({
      projectPath: 'g/p',
      iid: 4,
      assigned: false
    })
  })
  it.each(['true', 1, null, undefined])('reject %j as a flag', (flag) => {
    expect(() => parseDraftInput({ ...ref, draft: flag }, 'h')).toThrow('Invalid flag')
    expect(() => parseAssignInput({ ...ref, assigned: flag }, 'h')).toThrow('Invalid flag')
  })
  it('keep the host and ref checks', () => {
    expect(() => parseDraftInput({ ...ref, host: 'x', draft: true }, 'h')).toThrow('Invalid host')
    expect(() => parseAssignInput({ ...ref, iid: 0, assigned: true }, 'h')).toThrow('Invalid iid')
  })
})

describe('review findings', () => {
  it('strips every Draft prefix, as GitLab does', () => {
    expect(withDraft('Draft: [Draft] Fix login', false)).toBe('Fix login')
  })
  it('puts me last, so a single-assignee GitLab keeps the person who was already there', () => {
    expect(nextAssigneeIds([12], 9, true)).toEqual([12, 9])
  })
  describe('assignmentOutcome', () => {
    it('is ok when the others stay and I am (or am not) there as asked', () => {
      expect(assignmentOutcome([3], 9, true, [3, 9])).toBe('ok')
      expect(assignmentOutcome([3, 9], 9, false, [3])).toBe('ok')
      expect(assignmentOutcome([], 9, true, [9])).toBe('ok')
    })
    it('notices that GitLab dropped someone else', () => {
      expect(assignmentOutcome([3], 9, true, [9])).toBe('lost-others')
    })
    it('notices that GitLab kept only the previous assignee', () => {
      expect(assignmentOutcome([3], 9, true, [3])).toBe('not-applied')
      expect(assignmentOutcome([9], 9, false, [9])).toBe('not-applied')
    })
  })
})

describe('parseReviewerInput', () => {
  const ref = { host: 'gl.test', projectPath: 'grp/api', iid: 5 }
  it.each(['assign', 'take', 'release'])('accepts the %s mode', (mode) => {
    expect(parseReviewerInput({ ...ref, mode }, 'gl.test')).toEqual({
      projectPath: 'grp/api',
      iid: 5,
      mode
    })
  })
  it('rejects an unknown mode, a missing mode and another host', () => {
    expect(() => parseReviewerInput({ ...ref, mode: 'steal' }, 'gl.test')).toThrow(
      'Invalid reviewer action'
    )
    expect(() => parseReviewerInput(ref, 'gl.test')).toThrow('Invalid reviewer action')
    expect(() => parseReviewerInput({ ...ref, mode: 'assign' }, 'other.test')).toThrow(
      'Invalid host'
    )
  })
})

describe('reviewerApplied', () => {
  it('is true when GitLab answers with exactly the reviewers asked for', () => {
    expect(reviewerApplied([9], [9])).toBe(true)
  })
  it('is true for a release only when GitLab answers with no reviewers', () => {
    expect(reviewerApplied([], [])).toBe(true)
    expect(reviewerApplied([], [9])).toBe(false)
  })
  it('is false when the previous reviewer stayed or another one was added', () => {
    expect(reviewerApplied([9], [3])).toBe(false)
    expect(reviewerApplied([9], [3, 9])).toBe(false)
    expect(reviewerApplied([9], [])).toBe(false)
  })
})
