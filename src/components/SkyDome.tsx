import { useEffect, useMemo, useRef, useState, type FormEvent, type PointerEvent } from 'react'
import {
  Body,
  Equator,
  Observer,
  Rotation_EQJ_HOR,
} from 'astronomy-engine'
import deepSkyData from '../data/dsos.6.json'
import starsData from '../data/stars.6_5.json'
import constellationData from '../data/constellations.lines.json'
import {
  rotateEquatorialToHorizon,
  type HorizonVector,
  type SkyCamera,
} from '../core/horizon'
import { pickSkyTarget, type SkyPickTarget } from '../core/skyPicking'
import {
  createSkyRenderer,
  shouldRenderDeepSkyObject,
  type SkyFrame,
  type SkyRenderOptions,
} from '../core/skyRenderer'
import type {
  SkyWorkerCommand,
  SkyWorkerResponse,
} from '../core/skyRendererProtocol'

interface StarFeature {
  id: number
  properties: { mag: number; bv?: string }
  geometry: { coordinates: [number, number] }
  name?: string
  designation?: string
}

interface CanvasStar extends StarFeature {
  equatorial: { x: number; y: number; z: number }
  radius: number
  color: string
  alpha: number
  name?: string
}

interface ConstellationFeature {
  id: string
  geometry: { coordinates: number[][][] }
}

interface DeepSkyFeature {
  id: string
  type: string
  magnitude: number | null
  dimensions: string | null
  coordinates: [number, number]
}

type SkySelection =
  | { kind: 'planet'; id: string }
  | { kind: 'star'; id: number }
  | { kind: 'dso'; id: string }

interface SelectedSkyObject {
  title: string
  category: string
  direction: HorizonVector
  magnitude?: number
  catalogId?: number
  dimensions?: string
}

const stars = (starsData as unknown as { features: StarFeature[] }).features
  .filter((star) => star.properties.mag <= 6.5)
const deepSkyCatalog = (deepSkyData as unknown as { features: DeepSkyFeature[] }).features

const constellationIds = new Set(['Ori', 'UMa', 'Cas', 'Leo', 'Sco', 'Tau', 'Gem', 'Cyg', 'CMa', 'Cru'])
const constellations = (constellationData as unknown as { features: ConstellationFeature[] }).features
  .filter((entry) => constellationIds.has(entry.id))

const constellationNames: Record<string, string> = {
  Ori: 'Orion',
  UMa: 'Ursa Major',
  Cas: 'Cassiopeia',
  Leo: 'Leo',
  Sco: 'Scorpius',
  Tau: 'Taurus',
  Gem: 'Gemini',
  Cyg: 'Cygnus',
  CMa: 'Canis Major',
  Cru: 'Crux',
}

const planetBodies = [
  Body.Sun,
  Body.Moon,
  Body.Mercury,
  Body.Venus,
  Body.Mars,
  Body.Jupiter,
  Body.Saturn,
  Body.Uranus,
  Body.Neptune,
  Body.Pluto,
]

const initialCamera: SkyCamera = { heading: 180, pitch: 90, zoom: 1 }
const canvasStars: CanvasStar[] = stars.map((star) => {
  const magnitude = star.properties.mag
  const alpha = Math.round(Math.min(1, Math.max(0.42, 1 - magnitude * 0.075)) * 100) / 100

  return {
    ...star,
    equatorial: equatorialVectorFromRaDec(...star.geometry.coordinates),
    radius: Math.max(0.45, Math.min(3.2, 3.15 - magnitude * 0.47)),
    color: starColor(star.properties.bv),
    alpha,
    name: star.name,
  }
})
const canvasDeepSkyObjects = deepSkyCatalog.map((object) => ({
  ...object,
  equatorial: equatorialVectorFromRaDec(...object.coordinates),
}))

const deepSkyTypeLabels: Record<string, string> = {
  bn: 'Bright nebula',
  dn: 'Dark nebula',
  e: 'Elliptical galaxy',
  en: 'Emission nebula',
  gc: 'Globular cluster',
  i: 'Irregular galaxy',
  oc: 'Open cluster',
  pn: 'Planetary nebula',
  rn: 'Reflection nebula',
  s: 'Spiral galaxy',
  sfr: 'Star-forming region',
  snr: 'Supernova remnant',
}
const searchOptions = [...new Set([
  ...planetBodies,
  ...Object.values(constellationNames),
  ...canvasStars.flatMap(({ name, designation }) =>
    [name, designation].filter((value): value is string => Boolean(value)),
  ),
  ...canvasDeepSkyObjects.map(({ id }) => id),
])]

function equatorialVectorFromRaDec(raDegrees: number, decDegrees: number) {
  const ra = raDegrees * Math.PI / 180
  const dec = decDegrees * Math.PI / 180
  const cosDec = Math.cos(dec)
  return {
    x: cosDec * Math.cos(ra),
    y: cosDec * Math.sin(ra),
    z: Math.sin(dec),
  }
}

function galacticPlaneVectors() {
  const pole = equatorialVectorFromRaDec(192.85948, 27.12825)
  const first = {
    x: -pole.y,
    y: pole.x,
    z: 0,
  }
  const firstLength = Math.hypot(first.x, first.y)
  first.x /= firstLength
  first.y /= firstLength
  const second = {
    x: pole.y * first.z - pole.z * first.y,
    y: pole.z * first.x - pole.x * first.z,
    z: pole.x * first.y - pole.y * first.x,
  }

  return Array.from({ length: 181 }, (_, index) => {
    const longitude = index * 2 * Math.PI / 180
    const latitude = Math.sin(longitude * 2.71) * 0.025
    const cosLatitude = Math.cos(latitude)
    return {
      x: cosLatitude * (first.x * Math.cos(longitude) + second.x * Math.sin(longitude)) + pole.x * Math.sin(latitude),
      y: cosLatitude * (first.y * Math.cos(longitude) + second.y * Math.sin(longitude)) + pole.y * Math.sin(latitude),
      z: cosLatitude * (first.z * Math.cos(longitude) + second.z * Math.sin(longitude)) + pole.z * Math.sin(latitude),
    }
  })
}

const milkyWayVectors = galacticPlaneVectors()
const constellationVectors = constellations.map((entry) => {
  const lines = entry.geometry.coordinates.map((line) =>
    line.map(([ra, dec]) => equatorialVectorFromRaDec(ra, dec)),
  )
  const mean = lines.flat().reduce((sum, vector) => ({
    x: sum.x + vector.x,
    y: sum.y + vector.y,
    z: sum.z + vector.z,
  }), { x: 0, y: 0, z: 0 })
  const length = Math.hypot(mean.x, mean.y, mean.z)

  return {
    id: entry.id,
    lines,
    center: { x: mean.x / length, y: mean.y / length, z: mean.z / length },
  }
})

function starColor(colorIndex: string | undefined) {
  const value = Number(colorIndex)
  if (!Number.isFinite(value)) return '#dce8ff'
  if (value < 0) return '#a9c8ff'
  if (value < 0.45) return '#e8efff'
  if (value < 0.8) return '#fff1d2'
  if (value < 1.25) return '#ffd2a1'
  return '#ffb78d'
}

function formatLocalTime(time: Date) {
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(time)
}

export function SkyDome({
  birthUtc,
  latitude = 28.6,
  longitude = 77.2,
  locationName = 'New Delhi',
}: {
  birthUtc: Date
  latitude?: number
  longitude?: number
  locationName?: string
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const dragStart = useRef<{ x: number; y: number; camera: SkyCamera } | null>(null)
  const pinchStart = useRef<{ distance: number; zoom: number } | null>(null)
  const camera = useRef<SkyCamera>(initialCamera)
  const pendingCamera = useRef<SkyCamera | null>(null)
  const cameraFrame = useRef<number | null>(null)
  const renderFrame = useRef<number | null>(null)
  const drawRef = useRef<() => void>(() => {})
  const renderer = useRef<ReturnType<typeof createSkyRenderer> | null>(null)
  if (renderer.current === null) renderer.current = createSkyRenderer()
  const worker = useRef<Worker | null>(null)
  const workerActive = useRef(false)
  const workerVersion = useRef(0)
  const latestWorkerVersion = useRef(0)
  const lastCameraInputAt = useRef<number | null>(null)
  const workerRequestTimes = useRef(new Map<number, { postedAt: number; cameraInputAt: number | null }>())
  const [offsetHours, setOffsetHours] = useState(0)
  const [menuOpen, setMenuOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [searchMessage, setSearchMessage] = useState('')
  const [selection, setSelection] = useState<SkySelection | null>(null)
  const [rendererError, setRendererError] = useState('')
  const [showStars, setShowStars] = useState(true)
  const [showConstellations, setShowConstellations] = useState(true)
  const [showLabels, setShowLabels] = useState(true)
  const [showPlanets, setShowPlanets] = useState(true)
  const [showDeepSkyObjects, setShowDeepSkyObjects] = useState(true)
  const [showGrid, setShowGrid] = useState(false)
  const [showMilkyWay, setShowMilkyWay] = useState(true)
  const [timePlaying, setTimePlaying] = useState(false)
  const renderOptions = useMemo<SkyRenderOptions>(() => ({
    showStars,
    showConstellations,
    showLabels,
    showPlanets,
    showDeepSkyObjects,
    showGrid,
    showMilkyWay,
  }), [showConstellations, showDeepSkyObjects, showGrid, showLabels, showMilkyWay, showPlanets, showStars])
  const time = useMemo(
    () => new Date(birthUtc.getTime() + offsetHours * 60 * 60 * 1000),
    [birthUtc, offsetHours],
  )
  const skyFrame = useMemo<SkyFrame>(() => {
    const observer = new Observer(latitude, longitude, 0)
    const rotation = Rotation_EQJ_HOR(time, observer)
    const toHorizon = (vector: { x: number; y: number; z: number }) =>
      rotateEquatorialToHorizon(rotation, vector)

    return {
      stars: canvasStars.map((star) => ({
        id: star.id,
        properties: { mag: star.properties.mag },
        direction: toHorizon(star.equatorial),
        radius: star.radius,
        color: star.color,
        alpha: star.alpha,
        name: star.name,
        designation: star.designation,
      })),
      milkyWay: milkyWayVectors.map(toHorizon),
      constellations: constellationVectors.map((entry) => ({
        id: entry.id,
        lines: entry.lines.map((line) => line.map(toHorizon)),
        center: toHorizon(entry.center),
      })),
      planets: planetBodies.map((body) => ({
        body,
        direction: toHorizon(Equator(body, time, observer, false, true).vec),
      })),
      deepSkyObjects: canvasDeepSkyObjects.map((object) => ({
        id: object.id,
        type: object.type,
        magnitude: object.magnitude,
        dimensions: object.dimensions,
        direction: toHorizon(object.equatorial),
      })),
    }
  }, [latitude, longitude, time])

  function failWorker(error: unknown) {
    const message = error instanceof Error ? error.message : String(error)
    console.error(`Sky renderer worker failed: ${message}`)
    workerActive.current = false
    worker.current?.terminate()
    worker.current = null
    setRendererError('Background rendering failed; using the local renderer.')
    drawRef.current()
  }

  function clearWorkerTimingsThrough(version: number) {
    for (const requestVersion of workerRequestTimes.current.keys()) {
      if (requestVersion <= version) workerRequestTimes.current.delete(requestVersion)
    }
  }

  function postWorkerMessage(command: SkyWorkerCommand) {
    const activeWorker = worker.current
    if (!workerActive.current || !activeWorker) return

    const version = workerVersion.current + 1
    workerVersion.current = version
    latestWorkerVersion.current = version
    if (import.meta.env.DEV) {
      workerRequestTimes.current.set(version, {
        postedAt: performance.now(),
        cameraInputAt: lastCameraInputAt.current,
      })
      if (workerRequestTimes.current.size > 100) {
        const oldestVersion = workerRequestTimes.current.keys().next().value
        if (oldestVersion !== undefined) workerRequestTimes.current.delete(oldestVersion)
      }
    }
    try {
      activeWorker.postMessage({ ...command, version })
    } catch (error) {
      workerRequestTimes.current.delete(version)
      failWorker(error)
    }
  }

  function scheduleRender() {
    if (renderFrame.current !== null) return
    renderFrame.current = window.requestAnimationFrame(() => {
      renderFrame.current = null
      if (!workerActive.current) {
        drawRef.current()
        return
      }

      const canvas = canvasRef.current
      if (!canvas) return
      const bounds = canvas.getBoundingClientRect()
      postWorkerMessage({
        type: 'resize',
        width: Math.max(1, bounds.width),
        height: Math.max(1, bounds.height),
        dpr: Math.min(window.devicePixelRatio || 1, 2),
      })
    })
  }

  function scheduleCamera(nextCamera: SkyCamera) {
    lastCameraInputAt.current = performance.now()
    pendingCamera.current = nextCamera
    if (cameraFrame.current !== null) return
    cameraFrame.current = window.requestAnimationFrame(() => {
      cameraFrame.current = null
      const next = pendingCamera.current
      pendingCamera.current = null
      if (!next) return
      camera.current = next
      if (workerActive.current) postWorkerMessage({ type: 'camera', camera: next })
      else drawRef.current()
    })
  }

  function flushCamera() {
    if (cameraFrame.current !== null) window.cancelAnimationFrame(cameraFrame.current)
    cameraFrame.current = null
    const next = pendingCamera.current
    pendingCamera.current = null
    if (!next) return
    camera.current = next
    if (workerActive.current) postWorkerMessage({ type: 'camera', camera: next })
    else drawRef.current()
  }

  function setCameraImmediately(nextCamera: SkyCamera) {
    lastCameraInputAt.current = performance.now()
    if (cameraFrame.current !== null) window.cancelAnimationFrame(cameraFrame.current)
    cameraFrame.current = null
    pendingCamera.current = null
    camera.current = nextCamera
    if (workerActive.current) postWorkerMessage({ type: 'camera', camera: nextCamera })
    else drawRef.current()
  }

  useEffect(() => {
    if (!timePlaying) return
    const timer = window.setInterval(() => {
      setOffsetHours((current) => current >= 12 ? -12 : current + 0.03)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [timePlaying])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') return
    const bounds = canvas.getBoundingClientRect()
    const width = Math.max(1, bounds.width)
    const height = Math.max(1, bounds.height)
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    let nextWorker: Worker

    try {
      nextWorker = new Worker(new URL('../workers/skyRenderer.worker.ts', import.meta.url), { type: 'module' })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      console.error(`Could not start sky renderer worker: ${message}`)
      return
    }

    worker.current = nextWorker
    workerActive.current = true
    nextWorker.onmessage = (event: MessageEvent<SkyWorkerResponse>) => {
      const response = event.data
      if (response.type === 'error') {
        failWorker(new Error(response.message))
        return
      }
      const timing = workerRequestTimes.current.get(response.version)
      if (response.version < latestWorkerVersion.current) {
        response.bitmap.close()
        clearWorkerTimingsThrough(response.version)
        return
      }

      const currentCanvas = canvasRef.current
      if (!currentCanvas) {
        response.bitmap.close()
        clearWorkerTimingsThrough(response.version)
        return
      }
      const currentBounds = currentCanvas.getBoundingClientRect()
      const currentWidth = Math.max(1, currentBounds.width)
      const currentHeight = Math.max(1, currentBounds.height)
      const currentDpr = Math.min(window.devicePixelRatio || 1, 2)
      const backingWidth = Math.round(currentWidth * currentDpr)
      const backingHeight = Math.round(currentHeight * currentDpr)
      if (currentCanvas.width !== backingWidth) currentCanvas.width = backingWidth
      if (currentCanvas.height !== backingHeight) currentCanvas.height = backingHeight
      const context = currentCanvas.getContext('2d', { alpha: false })
      if (!context) {
        response.bitmap.close()
        clearWorkerTimingsThrough(response.version)
        failWorker(new Error('Could not create the display canvas context'))
        return
      }

      try {
        context.setTransform(currentDpr, 0, 0, currentDpr, 0, 0)
        const compositeStartedAt = performance.now()
        context.drawImage(response.bitmap, 0, 0, currentWidth, currentHeight)
        if (import.meta.env.DEV) {
          const presentedAt = performance.now()
          const compositeMs = presentedAt - compositeStartedAt
          const roundTripMs = timing ? presentedAt - timing.postedAt : null
          currentCanvas.dataset.workerRenderMs = response.renderMs.toFixed(2)
          currentCanvas.dataset.bitmapCompositeMs = compositeMs.toFixed(2)
          if (roundTripMs !== null) {
            currentCanvas.dataset.workerRoundTripMs = roundTripMs.toFixed(2)
            currentCanvas.dataset.workerQueueMs = Math.max(0, roundTripMs - response.renderMs - compositeMs).toFixed(2)
          }
          if (timing?.cameraInputAt !== null && timing?.cameraInputAt !== undefined) {
            currentCanvas.dataset.cameraInputToPresentMs = (presentedAt - timing.cameraInputAt).toFixed(2)
          }
        }
      } catch (error) {
        failWorker(error)
      } finally {
        response.bitmap.close()
        clearWorkerTimingsThrough(response.version)
      }
    }
    nextWorker.onerror = (event) => {
      event.preventDefault()
      failWorker(new Error(event.message || 'Unknown worker runtime error'))
    }
    postWorkerMessage({
      type: 'init',
      width,
      height,
      dpr,
      camera: camera.current,
    })

    return () => {
      workerActive.current = false
      if (worker.current === nextWorker) worker.current = null
      nextWorker.terminate()
    }
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const render = () => {
      const bounds = canvas.getBoundingClientRect()
      const width = Math.max(1, bounds.width)
      const height = Math.max(1, bounds.height)
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const backingWidth = Math.round(width * dpr)
      const backingHeight = Math.round(height * dpr)
      if (canvas.width !== backingWidth) canvas.width = backingWidth
      if (canvas.height !== backingHeight) canvas.height = backingHeight
      if (workerActive.current) return

      const context = canvas.getContext('2d', { alpha: false })
      if (!context) {
        console.error('Could not create the display canvas context')
        return
      }
      renderer.current?.(context, width, height, dpr, camera.current, skyFrame, renderOptions)
    }

    drawRef.current = render
    if (workerActive.current) postWorkerMessage({ type: 'scene', frame: skyFrame, options: renderOptions })
    else render()
  }, [renderOptions, skyFrame])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const resizeObserver = new ResizeObserver(scheduleRender)
    resizeObserver.observe(canvas)
    return () => {
      resizeObserver.disconnect()
      if (renderFrame.current !== null) window.cancelAnimationFrame(renderFrame.current)
      if (cameraFrame.current !== null) window.cancelAnimationFrame(cameraFrame.current)
    }
  }, [])

  const hiddenPlanets = skyFrame.planets
    .filter(({ direction }) => direction.up < 0)
    .map(({ body }) => body)

  const selectedObject = useMemo<SelectedSkyObject | null>(() => {
    if (!selection) return null

    if (selection.kind === 'planet') {
      const planet = skyFrame.planets.find(({ body }) => body === selection.id)
      return planet
        ? { title: planet.body, category: 'Solar system body', direction: planet.direction }
        : null
    }

    if (selection.kind === 'dso') {
      const object = skyFrame.deepSkyObjects.find(({ id }) => id === selection.id)
      return object
        ? {
          title: object.id,
          category: deepSkyTypeLabels[object.type] ?? 'Deep-sky object',
          direction: object.direction,
          magnitude: object.magnitude ?? undefined,
          dimensions: object.dimensions ?? undefined,
        }
        : null
    }

    const star = skyFrame.stars.find(({ id }) => id === selection.id)
    if (!star) return null
    return {
      title: star.name ?? star.designation ?? `HIP ${star.id}`,
      category: star.name ? 'Named star' : star.designation ? 'Star designation' : 'Catalog star',
      direction: star.direction,
      magnitude: star.properties.mag,
      catalogId: star.id,
    }
  }, [selection, skyFrame])
  const selectedAltitude = selectedObject
    ? Math.asin(Math.max(-1, Math.min(1, selectedObject.direction.up))) * 180 / Math.PI
    : null
  const selectedAzimuth = selectedObject
    ? (Math.atan2(-selectedObject.direction.west, selectedObject.direction.north) * 180 / Math.PI + 360) % 360
    : null

  function centerOnDirection(direction: HorizonVector, label: string) {
    if (direction.up < -1e-8) {
      setSearchMessage(`${label} is below the horizon at this time and location`)
      return
    }

    const altitude = Math.asin(Math.max(-1, Math.min(1, direction.up))) * 180 / Math.PI
    const azimuth = Math.atan2(-direction.west, direction.north) * 180 / Math.PI
    setCameraImmediately({
      ...(pendingCamera.current ?? camera.current),
      heading: (azimuth + 360) % 360,
      pitch: Math.max(-5, Math.min(89.5, altitude)),
      zoom: 1.5,
    })
    setSearchMessage(`Centered on ${label}`)
  }

  function searchSky(event: FormEvent) {
    event.preventDefault()
    const query = search.trim().toLowerCase()
    if (!query) return

    const planet = skyFrame.planets.find(({ body }) => body.toLowerCase() === query)
    if (planet) {
      centerOnDirection(planet.direction, planet.body)
      return
    }

    const namedStar = skyFrame.stars.find((star) =>
      star.name?.toLowerCase() === query
      || star.designation?.toLowerCase() === query
      || `hip ${star.id}` === query,
    )
    if (namedStar) {
      centerOnDirection(namedStar.direction, namedStar.name ?? namedStar.designation ?? `HIP ${namedStar.id}`)
      return
    }

    const deepSkyObject = skyFrame.deepSkyObjects.find(({ id }) => id.toLowerCase() === query)
    if (deepSkyObject) {
      if (!showDeepSkyObjects) setShowDeepSkyObjects(true)
      centerOnDirection(deepSkyObject.direction, deepSkyObject.id)
      return
    }

    const constellation = skyFrame.constellations.find((entry) =>
      (constellationNames[entry.id] ?? entry.id).toLowerCase() === query
      || entry.id.toLowerCase() === query,
    )
    if (constellation) {
      centerOnDirection(
        constellation.center,
        constellationNames[constellation.id] ?? constellation.id,
      )
      return
    }

    setSearchMessage('Not found')
  }

  function setZoom(nextZoom: number) {
    scheduleCamera({
      ...(pendingCamera.current ?? camera.current),
      zoom: Math.min(4, Math.max(1, nextZoom)),
    })
  }

  function resetView() {
    setCameraImmediately(initialCamera)
    setSearchMessage('')
  }

  function selectObjectAt(clientX: number, clientY: number) {
    const canvas = canvasRef.current
    if (!canvas) return
    const bounds = canvas.getBoundingClientRect()
    const targets: SkyPickTarget[] = []

    if (showPlanets) {
      for (const planet of skyFrame.planets) {
        targets.push({
          kind: 'planet',
          id: planet.body,
          direction: planet.direction,
          hitRadius: 18,
        })
      }
    }
    if (showDeepSkyObjects) {
      for (const object of skyFrame.deepSkyObjects) {
        if (!shouldRenderDeepSkyObject(object.magnitude, camera.current.zoom)) continue
        targets.push({
          kind: 'dso',
          id: object.id,
          direction: object.direction,
          hitRadius: 13,
        })
      }
    }
    if (showStars) {
      for (const star of skyFrame.stars) {
        targets.push({
          kind: 'star',
          id: star.id,
          direction: star.direction,
          hitRadius: Math.max(12, star.radius + 8),
        })
      }
    }

    const target = pickSkyTarget(
      targets,
      camera.current,
      bounds.width,
      bounds.height,
      clientX - bounds.left,
      clientY - bounds.top,
    )
    setSelection(target)
    setSearchMessage('')
  }

  function onPointerDown(event: PointerEvent<HTMLCanvasElement>) {
    event.currentTarget.setPointerCapture(event.pointerId)
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })

    if (pointers.current.size === 2) {
      const [first, second] = [...pointers.current.values()]
      pinchStart.current = {
        distance: Math.hypot(first.x - second.x, first.y - second.y),
        zoom: pendingCamera.current?.zoom ?? camera.current.zoom,
      }
      dragStart.current = null
      return
    }

    dragStart.current = {
      x: event.clientX,
      y: event.clientY,
      camera: pendingCamera.current ?? camera.current,
    }
  }

  function onPointerMove(event: PointerEvent<HTMLCanvasElement>) {
    if (!pointers.current.has(event.pointerId)) return
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })

    if (pointers.current.size === 2 && pinchStart.current) {
      const [first, second] = [...pointers.current.values()]
      const distance = Math.hypot(first.x - second.x, first.y - second.y)
      scheduleCamera({
        ...(pendingCamera.current ?? camera.current),
        zoom: Math.min(4, Math.max(1, pinchStart.current.zoom * distance / pinchStart.current.distance)),
      })
      return
    }

    if (!dragStart.current) return
    const bounds = event.currentTarget.getBoundingClientRect()
    const deltaX = event.clientX - dragStart.current.x
    const deltaY = event.clientY - dragStart.current.y
    if (Math.hypot(deltaX, deltaY) <= 6) return
    scheduleCamera({
      ...dragStart.current.camera,
      heading: (dragStart.current.camera.heading - deltaX / bounds.width * 360 + 360) % 360,
      pitch: Math.max(-90, Math.min(90, dragStart.current.camera.pitch + deltaY / bounds.height * 180)),
    })
  }

  function onPointerUp(event: PointerEvent<HTMLCanvasElement>, cancelled = false) {
    const isTap = !cancelled
      && pointers.current.size === 1
      && pinchStart.current === null
      && dragStart.current !== null
      && Math.hypot(
        event.clientX - dragStart.current.x,
        event.clientY - dragStart.current.y,
      ) <= 6
    flushCamera()
    pointers.current.delete(event.pointerId)
    if (pointers.current.size < 2) pinchStart.current = null
    if (pointers.current.size === 0) dragStart.current = null
    if (isTap) selectObjectAt(event.clientX, event.clientY)
  }

  function onWheel(event: React.WheelEvent<HTMLCanvasElement>) {
    event.preventDefault()
    setZoom(camera.current.zoom * (event.deltaY < 0 ? 1.12 : 0.89))
  }

  async function toggleFullscreen() {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen()
    } else {
      await document.exitFullscreen()
    }
  }

  return (
    <main className="fixed inset-0 z-30 overflow-hidden bg-[#02050c] font-sans text-slate-100">
      <canvas
        ref={canvasRef}
        aria-label="Interactive all-sky planetarium"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={(event) => onPointerUp(event, true)}
        onWheel={onWheel}
        className="absolute inset-0 h-full w-full touch-none cursor-grab active:cursor-grabbing"
      />

      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/50 via-transparent to-black/35" />

      {rendererError ? (
        <div role="status" className="absolute left-1/2 top-16 z-20 -translate-x-1/2 rounded-full bg-amber-950/85 px-4 py-2 text-center text-xs text-amber-100 shadow-lg">
          {rendererError}
        </div>
      ) : null}

      <button
        type="button"
        aria-label="Open sky settings"
        onClick={() => setMenuOpen((open) => !open)}
        className="absolute left-2 top-2 z-10 grid size-11 place-items-center rounded-full bg-slate-950/75 text-xl shadow-lg ring-1 ring-white/10 sm:left-4 sm:top-4"
      >
        ☰
      </button>

      <form
        onSubmit={searchSky}
        className="absolute left-16 right-20 top-3 z-10 mx-auto flex max-w-[430px] items-center rounded-full bg-slate-950/70 px-4 shadow-lg ring-1 ring-white/10 sm:left-[34%] sm:right-[34%] sm:top-4"
      >
        <span aria-hidden="true" className="mr-2 text-slate-400">⌕</span>
        <input
          list="sky-search-options"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search the sky"
          aria-label="Search stars, planets, constellations, and deep-sky objects"
          className="h-11 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-slate-400"
        />
        <datalist id="sky-search-options">
          {searchOptions.map((option) => <option key={option} value={option} />)}
        </datalist>
      </form>

      <button
        type="button"
        onClick={() => void toggleFullscreen()}
        className="absolute right-2 top-2 z-10 rounded-full bg-slate-950/70 px-4 py-3 text-xs font-semibold shadow-lg ring-1 ring-white/10 sm:right-4 sm:top-4"
      >
        ⛶ <span className="hidden sm:inline">Full screen</span>
      </button>

      {menuOpen ? (
        <section className="absolute left-2 top-16 z-20 w-64 rounded-2xl border border-white/10 bg-slate-950/90 p-4 shadow-2xl backdrop-blur-md sm:left-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">Sky layers</h2>
            <button type="button" onClick={() => setMenuOpen(false)} aria-label="Close settings">×</button>
          </div>
          {[
            ['Stars', showStars, setShowStars],
            ['Constellation lines', showConstellations, setShowConstellations],
            ['Labels', showLabels, setShowLabels],
            ['Planets', showPlanets, setShowPlanets],
            ['Deep-sky objects', showDeepSkyObjects, setShowDeepSkyObjects],
            ['Sky grid', showGrid, setShowGrid],
            ['Milky Way glow', showMilkyWay, setShowMilkyWay],
          ].map(([label, checked, setter]) => (
            <label key={String(label)} className="flex items-center justify-between border-t border-white/5 py-2 text-sm">
              {String(label)}
              <input
                type="checkbox"
                checked={Boolean(checked)}
                onChange={(event) => (setter as (value: boolean) => void)(event.target.checked)}
              />
            </label>
          ))}
          <p className="mt-3 text-xs text-slate-400">Drag to look around · pinch or scroll to zoom</p>
        </section>
      ) : null}

      <div className="absolute bottom-2 left-2 z-10 rounded-full bg-slate-950/75 px-4 py-2 text-xs shadow-lg ring-1 ring-white/10 sm:bottom-4 sm:left-4">
        {locationName}
      </div>

      <nav aria-label="Sky view controls" className="absolute bottom-2 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-full bg-slate-950/75 p-1.5 shadow-lg ring-1 ring-white/10 sm:bottom-4 sm:gap-2 sm:p-2">
        <button type="button" title="Toggle constellation lines" aria-pressed={showConstellations} onClick={() => setShowConstellations((value) => !value)} className={`grid size-9 place-items-center rounded-full text-sm sm:size-10 ${showConstellations ? 'bg-slate-700' : ''}`}>✣</button>
        <button type="button" title="Toggle constellation labels" aria-pressed={showLabels} onClick={() => setShowLabels((value) => !value)} className={`grid size-9 place-items-center rounded-full text-sm sm:size-10 ${showLabels ? 'bg-slate-700' : ''}`}>A</button>
        <button type="button" title="Toggle planets" aria-pressed={showPlanets} onClick={() => setShowPlanets((value) => !value)} className={`grid size-9 place-items-center rounded-full text-sm sm:size-10 ${showPlanets ? 'bg-slate-700' : ''}`}>●</button>
        <button type="button" title="Zoom out" onClick={() => setZoom(camera.current.zoom / 1.2)} className="grid size-9 place-items-center rounded-full text-lg sm:size-10">−</button>
        <button type="button" title="Zoom in" onClick={() => setZoom(camera.current.zoom * 1.2)} className="grid size-9 place-items-center rounded-full text-lg sm:size-10">+</button>
        <button type="button" title="Reset view" onClick={resetView} className="grid size-9 place-items-center rounded-full text-lg sm:size-10">⟳</button>
      </nav>

      <div className="absolute bottom-2 right-2 z-10 flex items-center gap-2 rounded-full bg-slate-950/75 px-3 py-2 text-right shadow-lg ring-1 ring-white/10 sm:bottom-4 sm:right-4 sm:px-4">
        <button
          type="button"
          aria-label={timePlaying ? 'Pause time' : 'Play time'}
          onClick={() => setTimePlaying((playing) => !playing)}
          className="text-sm"
        >
          {timePlaying ? 'Ⅱ' : '▶'}
        </button>
        <div>
          <div className="text-[10px] text-slate-300">Birth sky</div>
          <div className="text-xs font-semibold">{formatLocalTime(time)}</div>
        </div>
      </div>

      <label className="absolute bottom-[4.35rem] left-1/2 z-10 flex w-[min(88vw,560px)] -translate-x-1/2 items-center gap-3 rounded-full bg-slate-950/65 px-4 py-2 text-xs shadow-lg ring-1 ring-white/10 sm:bottom-[5.1rem]">
        <span className="whitespace-nowrap">−12h</span>
        <input
          type="range"
          min="-12"
          max="12"
          step="0.25"
          value={offsetHours}
          aria-label="Change sky time"
          onChange={(event) => setOffsetHours(Number(event.target.value))}
          className="w-full accent-sky-300"
        />
        <span className="whitespace-nowrap">+12h</span>
      </label>

      {searchMessage ? (
        <p role="status" className="absolute left-1/2 top-16 z-10 -translate-x-1/2 rounded-full bg-slate-950/80 px-4 py-2 text-sm shadow-lg">
          {searchMessage}
        </p>
      ) : null}

      {selectedObject && selectedAltitude !== null && selectedAzimuth !== null ? (
        <section
          aria-label="Selected sky object"
          className="absolute right-2 top-16 z-10 w-64 rounded-2xl border border-white/10 bg-slate-950/85 p-4 shadow-xl backdrop-blur-md sm:right-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[10px] uppercase tracking-[0.16em] text-sky-200/75">{selectedObject.category}</p>
              <h2 className="mt-1 text-base font-semibold">{selectedObject.title}</h2>
            </div>
            <button
              type="button"
              aria-label="Close object details"
              onClick={() => setSelection(null)}
              className="grid size-7 shrink-0 place-items-center rounded-full text-lg text-slate-300 hover:bg-white/10"
            >
              ×
            </button>
          </div>
          {selectedObject.magnitude !== undefined ? (
            <p className="mt-2 text-xs text-slate-300">
              Magnitude {selectedObject.magnitude.toFixed(1)}
              {selectedObject.catalogId !== undefined ? ` · HIP ${selectedObject.catalogId}` : ''}
            </p>
          ) : null}
          {selectedObject.dimensions ? (
            <p className="mt-2 text-xs text-slate-300">Apparent size {selectedObject.dimensions}</p>
          ) : null}
          <p className="mt-2 text-xs text-slate-300">
            Alt {selectedAltitude.toFixed(1)}° · Az {selectedAzimuth.toFixed(1)}°
          </p>
          {selectedAltitude < 0 ? (
            <p className="mt-2 text-xs text-sky-200">Below horizon · shown translucently</p>
          ) : null}
        </section>
      ) : null}

      {hiddenPlanets.length ? (
        <div className="absolute bottom-[7.2rem] left-2 z-10 hidden max-w-[28vw] rounded-full bg-slate-950/55 px-3 py-1 text-[10px] text-slate-300 sm:block">
          Below horizon: {hiddenPlanets.join(' · ')}
        </div>
      ) : null}
    </main>
  )
}
