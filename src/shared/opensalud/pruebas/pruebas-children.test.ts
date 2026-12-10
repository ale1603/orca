import { describe, expect, it } from 'vitest'
import { toEpicChildren } from './pruebas-children'

const hierarchy = (children: unknown[]): unknown => ({
  type: 'HIERARCHY',
  children: { nodes: children }
})

describe('toEpicChildren', () => {
  it('reads the iids GraphQL sends as text', () => {
    const nodes = [
      {
        iid: '369',
        widgets: [
          hierarchy([
            { iid: '11', namespace: { fullPath: 'g/api' } },
            { iid: '12', namespace: { fullPath: 'g/launcher' } }
          ])
        ]
      },
      { iid: '303', widgets: [hierarchy([{ iid: '7', namespace: { fullPath: 'g/api' } }])] }
    ]
    expect(toEpicChildren(nodes)).toEqual({
      369: [
        { projectPath: 'g/api', iid: 11 },
        { projectPath: 'g/launcher', iid: 12 }
      ],
      303: [{ projectPath: 'g/api', iid: 7 }]
    })
  })

  it('gives an epic without a hierarchy widget no children', () => {
    expect(toEpicChildren([{ iid: '369', widgets: [{ type: 'LABELS' }] }])).toEqual({ 369: [] })
    expect(toEpicChildren([{ iid: '369' }])).toEqual({ 369: [] })
  })

  it('drops a child without namespace or iid', () => {
    const nodes = [
      {
        iid: '369',
        widgets: [
          hierarchy([
            { iid: '11' },
            { iid: 'x', namespace: { fullPath: 'g/api' } },
            { iid: '12', namespace: { fullPath: 'g/api' } }
          ])
        ]
      }
    ]
    expect(toEpicChildren(nodes)).toEqual({ 369: [{ projectPath: 'g/api', iid: 12 }] })
  })

  it('skips a node whose iid is not a number', () => {
    expect(toEpicChildren([{ iid: 'x', widgets: [hierarchy([])] }, { widgets: [] }])).toEqual({})
  })

  it('reads nothing from an empty or wrong input', () => {
    expect(toEpicChildren([])).toEqual({})
    expect(toEpicChildren(undefined)).toEqual({})
    expect(toEpicChildren('nodes')).toEqual({})
  })
})
