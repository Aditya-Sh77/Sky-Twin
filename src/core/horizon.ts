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

export function horizonVectorFromAzAlt(
  azimuth: number,
  altitude: number,
): HorizonVector {
  const azimuthRadians = azimuth * Math.PI / 180
  const altitudeRadians = altitude * Math.PI / 180
  const horizontal = Math.cos(altitudeRadians)

  return {
    north: horizontal * Math.cos(azimuthRadians),
    west: -horizontal * Math.sin(azimuthRadians),
    up: Math.sin(altitudeRadians),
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
): (direction: HorizonVector, point?: ScreenPoint) => ScreenPoint {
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
  const minimumForwardDot = Math.cos(halfFieldOfView + 1e-8)
  const radiusX = Math.min(width * 0.52, height * 0.9)
  const aspect = Math.max(1, Math.min(1.92, width / height))
  const rx = Math.min(width * 0.52, radiusX * aspect)
  const ry = radiusX

  return (direction, point = { x: 0, y: 0, visible: false }) => {
    const forwardDot = direction.north * forward.north
      + direction.west * forward.west
      + direction.up * forward.up
    if (camera.zoom < 1 || camera.zoom > 4 || forwardDot < minimumForwardDot) {
      point.x = width / 2
      point.y = height * 0.56
      point.visible = false
      return point
    }

    const angle = Math.acos(Math.max(-1, Math.min(1, forwardDot)))
    const angleScale = angle < 1e-8 ? 1 : angle / Math.sin(angle)
    const scale = angleScale / halfFieldOfView
    const horizontal = direction.north * right.north
      + direction.west * right.west
      + direction.up * right.up
    const vertical = direction.north * screenUp.north
      + direction.west * screenUp.west
      + direction.up * screenUp.up

    point.x = width / 2 + rx * scale * horizontal
    point.y = height * 0.56 - ry * scale * vertical
    point.visible = forwardDot >= -1e-8
      && angle <= halfFieldOfView + 1e-8
    return point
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
