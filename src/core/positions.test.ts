import { describe, expect, it } from 'vitest'
import { BODIES, longitudesAt, signOf } from './positions'

describe('longitudesAt', () => {
  it('returns BODIES in order for 2004-05-15T12:00:00Z', () => {
    const actual = longitudesAt(new Date('2004-05-15T12:00:00Z'))
    const expected = [54.98, 13.60, 29.20, 86.02, 95.15, 159.08, 100.26, 336.52, 315.40, 261.59]

    expect(Object.keys(actual)).toEqual([...BODIES])
    BODIES.forEach((body, index) => {
      expect(actual[body]).toBeCloseTo(expected[index], 2)
    })
  })
})

describe('signOf', () => {
  it('maps 0-30 degrees to Aries and wraps longitude', () => {
    expect(signOf(0)).toBe('Aries')
    expect(signOf(29.99)).toBe('Aries')
    expect(signOf(30)).toBe('Taurus')
    expect(signOf(359)).toBe('Pisces')
  })
})
