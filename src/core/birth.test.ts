import { describe, expect, it } from 'vitest'
import { resolveBirth } from './birth'

describe('resolveBirth', () => {
  it('converts 2004-05-15 17:30 in Asia/Kolkata to UTC', () => {
    const result = resolveBirth({
      date: '2004-05-15',
      time: '17:30',
      timeZone: 'Asia/Kolkata',
      latitude: 28.6139,
      longitude: 77.209,
      timeKnown: true,
    })

    expect(result.utc.toISOString()).toBe('2004-05-15T12:00:00.000Z')
  })

  it('uses noon and marks an unknown birth time', () => {
    const result = resolveBirth({
      date: '2004-05-15',
      timeZone: 'Asia/Kolkata',
      timeKnown: false,
    })

    expect(result.utc.toISOString()).toBe('2004-05-15T06:30:00.000Z')
    expect(result.timeKnown).toBe(false)
  })
})
