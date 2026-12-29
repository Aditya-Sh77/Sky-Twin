import { useEffect, useMemo, useRef, useState, type FormEvent, type PointerEvent } from 'react'
import {
  Body,
  Equator,
  Observer,
  Rotation_EQJ_HOR,
} from 'astronomy-engine'
import starsData from '../data/stars.6.json'
import constellationData from '../data/constellations.lines.json'
import {
  createHorizonProjector,
  rotateEquatorialToHorizon,
  type HorizonVector,
  type SkyCamera,
} from '../core/horizon'

type HorizonProjector = ReturnType<typeof createHorizonProjector>

interface StarFeature {
  id: number
  properties: { mag: number; bv?: string }
  geometry: { coordinates: [number, number] }
}

interface ConstellationFeature {
  id: string
  geometry: { coordinates: number[][][] }
}

interface LabelBounds {
  left: number
  right: number
  top: number
  bottom: number
}

const stars = (starsData as unknown as { features: StarFeature[] }).features
  .filter((star) => star.properties.mag <= 6)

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

const namedStars: Record<number, string> = {
  7588: 'Achernar',
  21421: 'Aldebaran',
  24436: 'Rigel',
  24608: 'Capella',
  27989: 'Betelgeuse',
  30438: 'Canopus',
  32349: 'Sirius',
  37279: 'Procyon',
  49669: 'Regulus',
  60718: 'Mimosa',
  61084: 'Gacrux',
  65474: 'Spica',
  68702: 'Hadar',
  69673: 'Arcturus',
  80763: 'Antares',
  91262: 'Vega',
  97649: 'Altair',
  102098: 'Deneb',
  113368: 'Fomalhaut',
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
const canvasStars = stars.map((star) => ({
  ...star,
  equatorial: equatorialVectorFromRaDec(...star.geometry.coordinates),
}))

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

function drawPolyline(
  context: CanvasRenderingContext2D,
  points: HorizonVector[],
  project: HorizonProjector,
) {
  context.beginPath()
  let drawing = false
  for (const point of points) {
    const projected = project(point)
    if (!projected.visible) {
      drawing = false
      continue
    }
    if (drawing) context.lineTo(projected.x, projected.y)
    else {
      context.moveTo(projected.x, projected.y)
      drawing = true
    }
  }
  context.stroke()
}

function drawSkyLabel(
  context: CanvasRenderingContext2D,
  occupied: LabelBounds[],
  text: string,
  x: number,
  y: number,
  color: string,
  font = '12px system-ui, sans-serif',
) {
  context.font = font
  context.textAlign = 'center'
  const width = context.measureText(text).width
  const bounds = { left: x - width / 2 - 3, right: x + width / 2 + 3, top: y - 14, bottom: y + 3 }
  if (occupied.some((label) =>
    bounds.left < label.right && bounds.right > label.left
    && bounds.top < label.bottom && bounds.bottom > label.top,
  )) return

  occupied.push(bounds)
  context.lineWidth = 3
  context.strokeStyle = 'rgba(3, 7, 15, 0.9)'
  context.strokeText(text, x, y)
  context.fillStyle = color
  context.fillText(text, x, y)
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
  const pendingCamera = useRef<SkyCamera | null>(null)
  const cameraFrame = useRef<number | null>(null)
  const renderFrame = useRef<number | null>(null)
  const drawRef = useRef<() => void>(() => {})
  const [offsetHours, setOffsetHours] = useState(0)
  const [camera, setCamera] = useState<SkyCamera>(initialCamera)
  const [menuOpen, setMenuOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [searchMessage, setSearchMessage] = useState('')
  const [showStars, setShowStars] = useState(true)
  const [showConstellations, setShowConstellations] = useState(true)
  const [showLabels, setShowLabels] = useState(true)
  const [showPlanets, setShowPlanets] = useState(true)
  const [showGrid, setShowGrid] = useState(false)
  const [showMilkyWay, setShowMilkyWay] = useState(true)
  const [timePlaying, setTimePlaying] = useState(false)
  const time = useMemo(
    () => new Date(birthUtc.getTime() + offsetHours * 60 * 60 * 1000),
    [birthUtc, offsetHours],
  )
  const skyFrame = useMemo(() => {
    const observer = new Observer(latitude, longitude, 0)
    const rotation = Rotation_EQJ_HOR(time, observer)
    const toHorizon = (vector: { x: number; y: number; z: number }) =>
      rotateEquatorialToHorizon(rotation, vector)

    return {
      stars: canvasStars.map((star) => ({
        ...star,
        direction: toHorizon(star.equatorial),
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
    }
  }, [latitude, longitude, time])

  function scheduleRender() {
    if (renderFrame.current !== null) return
    renderFrame.current = window.requestAnimationFrame(() => {
      renderFrame.current = null
      drawRef.current()
    })
  }

  function scheduleCamera(nextCamera: SkyCamera) {
    pendingCamera.current = nextCamera
    if (cameraFrame.current !== null) return
    cameraFrame.current = window.requestAnimationFrame(() => {
      cameraFrame.current = null
      const next = pendingCamera.current
      pendingCamera.current = null
      if (next) setCamera(next)
    })
  }

  function flushCamera() {
    if (cameraFrame.current !== null) window.cancelAnimationFrame(cameraFrame.current)
    cameraFrame.current = null
    const next = pendingCamera.current
    pendingCamera.current = null
    if (next) setCamera(next)
  }

  function setCameraImmediately(nextCamera: SkyCamera) {
    if (cameraFrame.current !== null) window.cancelAnimationFrame(cameraFrame.current)
    cameraFrame.current = null
    pendingCamera.current = null
    setCamera(nextCamera)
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
      const context = canvas.getContext('2d', { alpha: false })
      if (!context) return
      context.setTransform(dpr, 0, 0, dpr, 0, 0)
      context.fillStyle = '#02050c'
      context.fillRect(0, 0, width, height)

      const skyGlow = context.createRadialGradient(width * 0.5, height * 0.52, height * 0.02, width * 0.5, height * 0.52, Math.max(width, height) * 0.72)
      skyGlow.addColorStop(0, '#101b31')
      skyGlow.addColorStop(0.58, '#0b1528')
      skyGlow.addColorStop(0.9, '#1b293b')
      skyGlow.addColorStop(1, '#02050c')
      context.fillStyle = skyGlow
      context.fillRect(0, 0, width, height)

      const project = createHorizonProjector(camera, width, height)
      const occupiedLabels: LabelBounds[] = []

      context.save()
      const skyClip = new Path2D()
      skyClip.ellipse(width * 0.5, height * 0.56, width * 0.56, height * 0.96, 0, 0, Math.PI * 2)
      context.clip(skyClip)

      if (showMilkyWay) {
        context.save()
        context.globalCompositeOperation = 'screen'
        context.lineCap = 'round'
        context.filter = 'blur(30px)'
        context.strokeStyle = 'rgba(107, 141, 190, 0.11)'
        context.lineWidth = Math.max(50, Math.min(width, height) * 0.15)
        drawPolyline(context, skyFrame.milkyWay, project)
        context.filter = 'blur(12px)'
        context.strokeStyle = 'rgba(151, 174, 211, 0.08)'
        context.lineWidth = Math.max(24, Math.min(width, height) * 0.065)
        drawPolyline(context, skyFrame.milkyWay, project)
        context.restore()
      }

      if (showGrid) {
        context.strokeStyle = 'rgba(154, 179, 216, 0.16)'
        context.lineWidth = 1
        for (let altitude = 0; altitude <= 75; altitude += 15) {
          const points = Array.from({ length: 73 }, (_, index) => {
            const azimuth = index * 5 * Math.PI / 180
            const altitudeRadians = altitude * Math.PI / 180
            return {
              north: Math.cos(altitudeRadians) * Math.cos(azimuth),
              west: -Math.cos(altitudeRadians) * Math.sin(azimuth),
              up: Math.sin(altitudeRadians),
            }
          })
          drawPolyline(context, points, project)
        }
        for (let azimuth = 0; azimuth < 360; azimuth += 30) {
          const radians = azimuth * Math.PI / 180
          const points = Array.from({ length: 37 }, (_, index) => {
            const altitude = index * 2.5 * Math.PI / 180
            return {
              north: Math.cos(altitude) * Math.cos(radians),
              west: -Math.cos(altitude) * Math.sin(radians),
              up: Math.sin(altitude),
            }
          })
          drawPolyline(context, points, project)
        }
      }

      if (showConstellations) {
        context.strokeStyle = 'rgba(147, 179, 226, 0.5)'
        context.lineWidth = 1
        for (const constellation of skyFrame.constellations) {
          for (const line of constellation.lines) {
            drawPolyline(context, line, project)
          }
        }
      }

      if (showStars) {
        const starBatches = new Map<string, {
          color: string
          alpha: number
          points: Array<{ x: number; y: number; radius: number }>
        }>()
        const starLabels: Array<{ name: string; x: number; y: number }> = []

        for (const star of skyFrame.stars) {
          const point = project(star.direction)
          if (!point.visible) continue
          const magnitude = star.properties.mag
          const radius = Math.max(0.45, Math.min(3.2, 3.15 - magnitude * 0.47))
          const color = starColor(star.properties.bv)
          if (magnitude < 1.6) {
            const glow = context.createRadialGradient(point.x, point.y, 0, point.x, point.y, radius * 4.5)
            glow.addColorStop(0, `${color}aa`)
            glow.addColorStop(1, `${color}00`)
            context.fillStyle = glow
            context.beginPath()
            context.arc(point.x, point.y, radius * 4.5, 0, Math.PI * 2)
            context.fill()
          }

          const alpha = Math.min(1, Math.max(0.42, 1 - magnitude * 0.075))
          const alphaBucket = Math.round(alpha * 100) / 100
          const key = `${color}:${alphaBucket}`
          let batch = starBatches.get(key)
          if (!batch) {
            batch = { color, alpha: alphaBucket, points: [] }
            starBatches.set(key, batch)
          }
          batch.points.push({ x: point.x, y: point.y, radius })

          const name = namedStars[star.id]
          if (showLabels && name && magnitude < 1.4) {
            starLabels.push({ name, x: point.x, y: point.y - radius - 7 })
          }
        }

        for (const batch of starBatches.values()) {
          context.fillStyle = batch.color
          context.globalAlpha = batch.alpha
          context.beginPath()
          for (const point of batch.points) {
            context.moveTo(point.x + point.radius, point.y)
            context.arc(point.x, point.y, point.radius, 0, Math.PI * 2)
          }
          context.fill()
        }
        context.globalAlpha = 1
        for (const label of starLabels) {
          drawSkyLabel(context, occupiedLabels, label.name, label.x, label.y, '#d6c38d')
        }
      }

      const planetPositions = skyFrame.planets.map((planet) => ({
        ...planet,
        point: project(planet.direction),
      }))

      if (showPlanets) {
        for (const planet of planetPositions) {
          if (!planet.point.visible) continue
          const color = planet.body === Body.Sun ? '#ffe19a' : planet.body === Body.Moon ? '#e5e9f2' : '#f5cb91'
          context.save()
          context.shadowColor = color
          context.shadowBlur = 12
          context.fillStyle = color
          context.beginPath()
          context.arc(planet.point.x, planet.point.y, planet.body === Body.Sun ? 5 : 3.5, 0, Math.PI * 2)
          context.fill()
          context.restore()
          if (showLabels) {
            drawSkyLabel(context, occupiedLabels, planet.body, planet.point.x + 22, planet.point.y - 7, '#e0e5f3', '600 12px system-ui, sans-serif')
          }
        }
      }

      if (showLabels && showConstellations) {
        for (const constellation of skyFrame.constellations) {
          const point = project(constellation.center)
          if (!point.visible) continue
          drawSkyLabel(
            context,
            occupiedLabels,
            constellationNames[constellation.id] ?? constellation.id,
            point.x,
            point.y,
            'rgba(179, 198, 229, 0.8)',
            '600 11px system-ui, sans-serif',
          )
        }
      }

      context.restore()

      context.save()
      context.strokeStyle = 'rgba(190, 207, 232, 0.14)'
      context.lineWidth = 1
      context.beginPath()
      context.ellipse(width * 0.5, height * 0.56, width * 0.56, height * 0.96, 0, 0, Math.PI * 2)
      context.stroke()
      context.restore()

    }

    drawRef.current = render
    render()
  }, [camera, showConstellations, showGrid, showLabels, showMilkyWay, showPlanets, showStars, skyFrame])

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

  const searchOptions = [
    ...planetBodies.map((body) => body),
    ...Object.values(constellationNames),
    ...Object.values(namedStars),
  ]

  function centerOnDirection(direction: HorizonVector, label: string) {
    if (direction.up < -1e-8) {
      setSearchMessage(`${label} is below the horizon at this time and location`)
      return
    }

    const altitude = Math.asin(Math.max(-1, Math.min(1, direction.up))) * 180 / Math.PI
    const azimuth = Math.atan2(-direction.west, direction.north) * 180 / Math.PI
    setCameraImmediately({
      ...(pendingCamera.current ?? camera),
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

    const namedStar = skyFrame.stars.find((star) => namedStars[star.id]?.toLowerCase() === query)
    if (namedStar) {
      centerOnDirection(namedStar.direction, namedStars[namedStar.id])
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
      ...(pendingCamera.current ?? camera),
      zoom: Math.min(4, Math.max(1, nextZoom)),
    })
  }

  function resetView() {
    setCameraImmediately(initialCamera)
    setSearchMessage('')
  }

  function onPointerDown(event: PointerEvent<HTMLCanvasElement>) {
    event.currentTarget.setPointerCapture(event.pointerId)
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })

    if (pointers.current.size === 2) {
      const [first, second] = [...pointers.current.values()]
      pinchStart.current = {
        distance: Math.hypot(first.x - second.x, first.y - second.y),
        zoom: pendingCamera.current?.zoom ?? camera.zoom,
      }
      dragStart.current = null
      return
    }

    dragStart.current = {
      x: event.clientX,
      y: event.clientY,
      camera: pendingCamera.current ?? camera,
    }
  }

  function onPointerMove(event: PointerEvent<HTMLCanvasElement>) {
    if (!pointers.current.has(event.pointerId)) return
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })

    if (pointers.current.size === 2 && pinchStart.current) {
      const [first, second] = [...pointers.current.values()]
      const distance = Math.hypot(first.x - second.x, first.y - second.y)
      scheduleCamera({
        ...(pendingCamera.current ?? camera),
        zoom: Math.min(4, Math.max(1, pinchStart.current.zoom * distance / pinchStart.current.distance)),
      })
      return
    }

    if (!dragStart.current) return
    const bounds = event.currentTarget.getBoundingClientRect()
    const deltaX = event.clientX - dragStart.current.x
    const deltaY = event.clientY - dragStart.current.y
    scheduleCamera({
      ...dragStart.current.camera,
      heading: (dragStart.current.camera.heading - deltaX / bounds.width * 360 + 360) % 360,
      pitch: Math.max(-5, Math.min(90, dragStart.current.camera.pitch + deltaY / bounds.height * 150)),
    })
  }

  function onPointerUp(event: PointerEvent<HTMLCanvasElement>) {
    flushCamera()
    pointers.current.delete(event.pointerId)
    if (pointers.current.size < 2) pinchStart.current = null
    if (pointers.current.size === 0) dragStart.current = null
  }

  function onWheel(event: React.WheelEvent<HTMLCanvasElement>) {
    event.preventDefault()
    setZoom(camera.zoom * (event.deltaY < 0 ? 1.12 : 0.89))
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
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
        className="absolute inset-0 h-full w-full touch-none cursor-grab active:cursor-grabbing"
      />

      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/50 via-transparent to-black/35" />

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
          aria-label="Search stars, planets, and constellations"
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
        <button type="button" title="Zoom out" onClick={() => setZoom(camera.zoom / 1.2)} className="grid size-9 place-items-center rounded-full text-lg sm:size-10">−</button>
        <button type="button" title="Zoom in" onClick={() => setZoom(camera.zoom * 1.2)} className="grid size-9 place-items-center rounded-full text-lg sm:size-10">+</button>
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

      {hiddenPlanets.length ? (
        <div className="absolute bottom-[7.2rem] left-2 z-10 hidden max-w-[28vw] rounded-full bg-slate-950/55 px-3 py-1 text-[10px] text-slate-300 sm:block">
          Below horizon: {hiddenPlanets.join(' · ')}
        </div>
      ) : null}
    </main>
  )
}
