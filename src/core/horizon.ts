import {
  Body,
  Equator,
  Observer,
  type RotationMatrix,
  Rotation_EQJ_HOR,
} from 'astronomy-engine'

export interface HorizontalPosition {
  azimuth: number
  altitude: number
  aboveHorizon: boolean
}

export interface HorizonVector {
  north: number
  west: number
  up: number
}

export interface SkyCamera {
  heading: number
  pitch: number
  zoom: number
}

export interface ScreenPoint {
  x: number
  y: number
  visible: boolean
}

export function rotateEquatorialToHorizon(
  rotation: RotationMatrix,
  vector: { x: number; y: number; z: number },
): HorizonVector {
  const north = rotation.rot[0][0] * vector.x + rotation.rot[1][0] * vector.y + rotation.rot[2][0] * vector.z
  const west = rotation.rot[0][1] * vector.x + rotation.rot[1][1] * vector.y + rotation.rot[2][1] * vector.z
  const up = rotation.rot[0][2] * vector.x + rotation.rot[1][2] * vector.y + rotation.rot[2][2] * vector.z
  const length = Math.hypot(north, west, up)

  return {
    north: north / length,
    west: west / length,
    up: up / length,
  }
}

export function projectHorizonVector(
  direction: HorizonVector,
  camera: SkyCamera,
  width: number,
  height: number,
): ScreenPoint {
  return createHorizonProjector(camera, width, height)(direction)
}

export function createHorizonProjector(
  camera: SkyCamera,
  width: number,
  height: number,
): (direction: HorizonVector) => ScreenPoint {
  const heading = camera.heading * Math.PI / 180
  const pitch = camera.pitch * Math.PI / 180
  const forward = {
    north: Math.cos(pitch) * Math.cos(heading),
    west: -Math.cos(pitch) * Math.sin(heading),
    up: Math.sin(pitch),
  }
  const right = {
    north: -Math.sin(heading),
    west: -Math.cos(heading),
    up: 0,
  }
  const screenUp = {
    north: -Math.sin(pitch) * Math.cos(heading),
    west: Math.sin(pitch) * Math.sin(heading),
    up: Math.cos(pitch),
  }

  const halfFieldOfView = Math.PI / (2 * camera.zoom)
  const radiusX = Math.min(width * 0.52, height * 0.9)
  const aspect = Math.max(1, Math.min(1.92, width / height))
  const rx = Math.min(width * 0.52, radiusX * aspect)
  const ry = radiusX

  return (direction) => {
    const forwardDot = direction.north * forward.north
      + direction.west * forward.west
      + direction.up * forward.up
    const angle = Math.acos(Math.max(-1, Math.min(1, forwardDot)))
    const angleScale = angle < 1e-8 ? 1 : angle / Math.sin(angle)
    const scale = angleScale / halfFieldOfView
    const horizontal = direction.north * right.north
      + direction.west * right.west
      + direction.up * right.up
    const vertical = direction.north * screenUp.north
      + direction.west * screenUp.west
      + direction.up * screenUp.up

    return {
      x: width / 2 + rx * scale * horizontal,
      y: height * 0.56 - ry * scale * vertical,
      visible: direction.up >= -1e-8
        && forwardDot >= -1e-8
        && angle <= halfFieldOfView + 1e-8
        && camera.zoom >= 1
        && camera.zoom <= 4,
    }
  }
}

export function horizontalVector(
  time: Date,
  latitude: number,
  longitude: number,
  vector: { x: number; y: number; z: number },
): HorizontalPosition {
  const observer = new Observer(latitude, longitude, 0)
  const rotation = Rotation_EQJ_HOR(time, observer)
  const horizontal = rotateEquatorialToHorizon(rotation, vector)
  const altitude = Math.asin(Math.max(-1, Math.min(1, horizontal.up))) * 180 / Math.PI
  let azimuth = Math.atan2(-horizontal.west, horizontal.north) * 180 / Math.PI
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
