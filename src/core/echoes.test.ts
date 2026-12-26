import { describe, expect, it } from 'vitest'
import { findEchoes } from './echoes'

describe('findEchoes', () => {
  it('finds the expected five echoes for 2004-05-15T12:00:00Z', () => {
    const echoes = findEchoes(new Date('2004-05-15T12:00:00Z'))

    expect(echoes.map((echo) => echo.date)).toEqual([
      '2005-06-01',
      '2002-05-09',
      '2006-04-26',
      '2003-05-15',
      '1999-05-12',
    ])
    expect(echoes.map((echo) => echo.score)).toEqual([
      expect.closeTo(54.4, 0.1),
      expect.closeTo(54.0, 0.1),
      expect.closeTo(53.0, 0.1),
      expect.closeTo(49.0, 0.1),
      expect.closeTo(47.8, 0.1),
    ])
  }, 90_000)
})
