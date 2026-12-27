import { describe, expect, it } from 'vitest'
import { sunPosition } from './horizon'

describe('sunPosition', () => {
  it('matches New Delhi at 2004-05-15T12:00Z', () => {
    const position = sunPosition(
      new Date('2004-05-15T12:00:00Z'),
      28.6,
      77.2,
    )

    expect(position.azimuth).toBeCloseTo(281.8, 1)
    expect(position.altitude).toBeCloseTo(19.1, 1)
  })
})
