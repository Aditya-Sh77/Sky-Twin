import { describe, expect, it } from 'vitest'
import { longitudesAt } from './positions'
import { gap, score } from './score'

describe('gap', () => {
  it('returns the shortest angle', () => {
    expect(gap(359, 1)).toBe(2)
    expect(gap(1, 359)).toBe(2)
  })
})

describe('score', () => {
  it('gives an identical sky 100', () => {
    const sky = longitudesAt(new Date('2004-05-15T12:00:00Z'))
    expect(score(sky, sky)).toBeCloseTo(100, 8)
  })

  it('matches the sample strict comparison', () => {
    const birth = longitudesAt(new Date('2004-05-15T12:00:00Z'))
    const other = longitudesAt(new Date('2002-06-05T12:00:00Z'))
    expect(score(birth, other)).toBeCloseTo(51.9, 1)
  })
})
