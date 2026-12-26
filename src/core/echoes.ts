import { Body, Ecliptic, GeoVector } from 'astronomy-engine'
import { BODIES, type Longitudes } from './positions'
import { score } from './score'

export interface Echo {
  date: string
  score: number
}

function astronomyLongitudes(date: Date): Longitudes {
  const result = {} as Longitudes

  for (const bodyName of BODIES) {
    const vector = GeoVector(Body[bodyName], date, true)
    result[bodyName] = Ecliptic(vector).elon
  }

  return result
}

export function findEchoes(
  birthUtc: Date,
  onProgress?: (fraction: number) => void,
): Echo[] {
  const birthSky = astronomyLongitudes(birthUtc)
  const start = Date.UTC(1900, 0, 1, 12)
  const end = Date.UTC(2100, 11, 31, 12)
  const dayMs = 24 * 60 * 60 * 1000
  const candidates: Echo[] & { dateMs?: number }[] = []
  let dayIndex = 0
  const totalDays = Math.floor((end - start) / dayMs) + 1

  for (let time = start; time <= end; time += dayMs) {
    const date = new Date(time)
    const distanceFromBirth = Math.abs(time - birthUtc.getTime())

    if (distanceFromBirth >= 366 * dayMs) {
      const sky = astronomyLongitudes(date)
      candidates.push({
        date: date.toISOString().slice(0, 10),
        score: score(birthSky, sky),
        dateMs: time,
      } as Echo & { dateMs: number })
    }

    dayIndex += 1
    if (dayIndex % 500 === 0 || dayIndex === totalDays) {
      onProgress?.(dayIndex / totalDays)
    }
  }

  candidates.sort((a, b) => b.score - a.score)

  const selected: Echo[] = []
  for (const candidate of candidates as (Echo & { dateMs: number })[]) {
    if (selected.every((echo) => {
      const echoTime = Date.parse(`${echo.date}T12:00:00Z`)
      return Math.abs(echoTime - candidate.dateMs) > 180 * dayMs
    })) {
      selected.push({ date: candidate.date, score: candidate.score })
      if (selected.length === 5) break
    }
  }

  return selected
}
