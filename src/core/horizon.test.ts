import { describe, expect, it } from 'vitest'
import {
  createHorizonProjector,
  horizonVectorFromAzAlt,
  projectHorizonVector,
  sunPosition,
} from './horizon'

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

  it('converts azimuth and altitude to a unit horizon vector', () => {
    const north = horizonVectorFromAzAlt(0, 0)
    const east = horizonVectorFromAzAlt(90, 0)
    const elevated = horizonVectorFromAzAlt(0, 30)

    expect(north.north).toBeCloseTo(1, 8)
    expect(north.west).toBeCloseTo(0, 8)
    expect(north.up).toBeCloseTo(0, 8)
    expect(east.north).toBeCloseTo(0, 8)
    expect(east.west).toBeCloseTo(-1, 8)
    expect(elevated.up).toBeCloseTo(0.5, 8)
  })

  describe('projectHorizonVector', () => {
    const camera = { heading: 180, pitch: 90, zoom: 1 }
    const width = 900
    const height = 900
    const centerX = width / 2
    const centerY = height * 0.56

    it('places zenith at the center and cardinal horizon points around the rim', () => {
      const zenith = projectHorizonVector({ north: 0, west: 0, up: 1 }, camera, width, height)
      const north = projectHorizonVector({ north: 1, west: 0, up: 0 }, camera, width, height)
      const east = projectHorizonVector({ north: 0, west: -1, up: 0 }, camera, width, height)
      const south = projectHorizonVector({ north: -1, west: 0, up: 0 }, camera, width, height)
      const west = projectHorizonVector({ north: 0, west: 1, up: 0 }, camera, width, height)

      expect(zenith.x).toBeCloseTo(centerX, 5)
      expect(zenith.y).toBeCloseTo(centerY, 5)
      expect(north.y).toBeLessThan(centerY)
      expect(east.x).toBeLessThan(centerX)
      expect(south.y).toBeGreaterThan(centerY)
      expect(west.x).toBeGreaterThan(centerX)
      expect(north.visible).toBe(true)
      expect(east.visible).toBe(true)
      expect(south.visible).toBe(true)
      expect(west.visible).toBe(true)
    })

    it('projects below-horizon objects in view and excludes directions outside the field of view', () => {
      const belowHorizon = projectHorizonVector(
        horizonVectorFromAzAlt(0, -25),
        { heading: 0, pitch: 0, zoom: 1 },
        width,
        height,
      )
      const outsideField = projectHorizonVector(
        horizonVectorFromAzAlt(180, -10),
        { heading: 0, pitch: 0, zoom: 1 },
        width,
        height,
      )
      const zoomedCamera = { ...camera, zoom: 2 }
      const horizon = projectHorizonVector({ north: 1, west: 0, up: 0 }, zoomedCamera, width, height)

      expect(belowHorizon.visible).toBe(true)
      expect(belowHorizon.y).toBeGreaterThan(centerY)
      expect(outsideField.visible).toBe(false)
      expect(horizon.visible).toBe(false)
    })

    it('short-circuits directions outside the field of view and resets reused points', () => {
      const project = createHorizonProjector(
        { heading: 0, pitch: 0, zoom: 1 },
        width,
        height,
      )
      const point = { x: 12, y: 34, visible: true }

      expect(project(horizonVectorFromAzAlt(89, 0), point).visible).toBe(true)
      expect(project(horizonVectorFromAzAlt(120, 0), point)).toEqual({
        x: centerX,
        y: centerY,
        visible: false,
      })
    })

    it('centers a looked-at object and narrows the view when zooming', () => {
      const direction = { north: 0.5, west: -0.5, up: Math.sqrt(0.5) }
      const altitude = Math.asin(direction.up) * 180 / Math.PI
      const azimuth = Math.atan2(-direction.west, direction.north) * 180 / Math.PI
      const aimed = projectHorizonVector(
        direction,
        { heading: azimuth, pitch: altitude, zoom: 1 },
        width,
        height,
      )
      const nearbyAltitude = 50 * Math.PI / 180
      const nearbyAzimuth = (azimuth + 10) * Math.PI / 180
      const nearby = projectHorizonVector(
        {
          north: Math.cos(nearbyAltitude) * Math.cos(nearbyAzimuth),
          west: -Math.cos(nearbyAltitude) * Math.sin(nearbyAzimuth),
          up: Math.sin(nearbyAltitude),
        },
        { heading: azimuth, pitch: altitude, zoom: 2 },
        width,
        height,
      )

      expect(aimed.x).toBeCloseTo(centerX, 5)
      expect(aimed.y).toBeCloseTo(centerY, 5)
      expect(aimed.visible).toBe(true)
      expect(nearby.visible).toBe(true)
    })

    it('reuses one camera projector without changing projected points', () => {
      const project = createHorizonProjector(camera, width, height)
      const directions = [
        { north: 0, west: 0, up: 1 },
        { north: 0.6, west: 0.2, up: Math.sqrt(0.6) },
        { north: -0.5, west: 0.5, up: Math.sqrt(0.5) },
      ]

      for (const direction of directions) {
        expect(project(direction)).toEqual(projectHorizonVector(direction, camera, width, height))
      }
    })

    it('reuses a caller-provided screen point for repeated projections', () => {
      const project = createHorizonProjector(camera, width, height)
      const direction = horizonVectorFromAzAlt(45, 35)
      const output = { x: 0, y: 0, visible: false }

      expect(project(direction, output)).toBe(output)
      expect(output).toEqual(projectHorizonVector(direction, camera, width, height))
    })
  })
})
