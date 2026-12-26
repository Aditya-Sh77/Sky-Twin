import { BODIES, type Body, type Longitudes } from './positions'

export function gap(a: number, b: number): number {
  const difference = Math.abs(((a - b) % 360))
  return Math.min(difference, 360 - difference)
}

export function score(
  a: Longitudes,
  b: Longitudes,
  weights?: Partial<Record<Body, number>>,
): number {
  let weightedTotal = 0
  let weightTotal = 0

  for (const body of BODIES) {
    const weight = weights?.[body] ?? 1
    const bodyScore = Math.max(0, 1 - gap(a[body], b[body]) / 30)
    weightedTotal += bodyScore * weight
    weightTotal += weight
  }

  return weightTotal === 0 ? 0 : (weightedTotal / weightTotal) * 100
}
