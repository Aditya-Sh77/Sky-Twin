import { natalChart } from '@zodiacs/engine'

export const BODIES = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto'] as const

export type Body = (typeof BODIES)[number]
export type Longitudes = Record<Body, number>

const SIGNS = [
  'Aries',
  'Taurus',
  'Gemini',
  'Cancer',
  'Leo',
  'Virgo',
  'Libra',
  'Scorpio',
  'Sagittarius',
  'Capricorn',
  'Aquarius',
  'Pisces',
] as const

export function longitudesAt(utc: Date): Longitudes {
  const chart = natalChart({ utc })
  const result = {} as Longitudes

  for (const body of BODIES) {
    const position = chart.bodies.find((candidate) => candidate.body === body)
    if (!position) {
      throw new Error(`Missing ${body} position from natalChart`)
    }
    result[body] = position.lon
  }

  return result
}

export function signOf(longitude: number): string {
  const normalized = ((longitude % 360) + 360) % 360
  return SIGNS[Math.floor(normalized / 30)]
}
