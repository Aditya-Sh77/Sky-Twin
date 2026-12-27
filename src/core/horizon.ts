import {
  Body,
  Equator,
  Observer,
  RotateVector,
  Rotation_EQJ_HOR,
} from 'astronomy-engine'

export interface HorizontalPosition {
  azimuth: number
  altitude: number
  aboveHorizon: boolean
}

export function horizontalVector(
  time: Date,
  latitude: number,
  longitude: number,
  vector: { x: number; y: number; z: number },
): HorizontalPosition {
  const observer = new Observer(latitude, longitude, 0)
  const rotation = Rotation_EQJ_HOR(time, observer)
  const horizontal = RotateVector(rotation, vector)
  const length = Math.sqrt(
    horizontal.x * horizontal.x
    + horizontal.y * horizontal.y
    + horizontal.z * horizontal.z,
  )
  const x = horizontal.x / length
  const y = horizontal.y / length
  const z = horizontal.z / length
  const altitude = Math.asin(Math.max(-1, Math.min(1, z))) * 180 / Math.PI
  let azimuth = Math.atan2(-y, x) * 180 / Math.PI
  if (azimuth < 0) azimuth += 360

  return {
    azimuth,
    altitude,
    aboveHorizon: altitude >= 0,
  }
}

export function sunPosition(
  time: Date,
  latitude: number,
  longitude: number,
): HorizontalPosition {
  const observer = new Observer(latitude, longitude, 0)
  const equatorial = Equator(Body.Sun, time, observer, false, true)
  return horizontalVector(time, latitude, longitude, equatorial.vec)
}
