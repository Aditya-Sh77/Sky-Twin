import { useMemo, useRef, useState } from 'react'
import { Body } from 'astronomy-engine'
import starsData from '../data/stars.6.json'
import constellationData from '../data/constellations.lines.json'
import { horizontalVector } from '../core/horizon'
import { Equator, Observer } from 'astronomy-engine'

interface StarFeature {
  properties: { mag: number }
  geometry: { coordinates: [number, number] }
}

interface ConstellationFeature {
  id: string
  geometry: {
    coordinates: number[][][]
  }
}

const stars = (starsData as unknown as { features: StarFeature[] }).features
  .filter((star) => star.properties.mag <= 4.5)

const constellationIds = new Set(['Ori', 'UMa', 'Cas', 'Leo', 'Sco', 'Tau', 'Gem', 'Cyg', 'CMa', 'Cru'])
const constellations = (constellationData as unknown as { features: ConstellationFeature[] }).features
  .filter((constellation) => constellationIds.has(constellation.id))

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

function domePoint(
  azimuth: number,
  altitude: number,
  centerAzimuth: number,
  pitch: number,
  zoom: number,
) {
  let relativeAzimuth = azimuth - centerAzimuth
  if (relativeAzimuth > 180) relativeAzimuth -= 360
  if (relativeAzimuth < -180) relativeAzimuth += 360

  const apparentAltitude = altitude - pitch
  const radius = 410 * (90 - apparentAltitude) / 90 * zoom
  const azimuthRadians = relativeAzimuth * Math.PI / 180
  const x = 450 - radius * Math.sin(azimuthRadians)
  const y = 450 - radius * Math.cos(azimuthRadians)
  return {
    x,
    y,
    visible: apparentAltitude >= 0 && radius <= 410 * zoom && x >= 40 && x <= 860 && y >= 40 && y <= 860,
  }
}

export function SkyDome({
  birthUtc,
  latitude = 28.6,
  longitude = 77.2,
  fullPage = false,
}: {
  birthUtc: Date
  latitude?: number
  longitude?: number
  fullPage?: boolean
}) {
  const [offsetHours, setOffsetHours] = useState(0)
  const [centerAzimuth, setCenterAzimuth] = useState(180)
  const [pitch, setPitch] = useState(0)
  const [zoom, setZoom] = useState(1)
  const dragStart = useRef<{ x: number; y: number; azimuth: number; pitch: number } | null>(null)
  const time = useMemo(
    () => new Date(birthUtc.getTime() + offsetHours * 60 * 60 * 1000),
    [birthUtc, offsetHours],
  )
  const observer = new Observer(latitude, longitude, 0)

  const projectedStars = useMemo(() => stars.flatMap((star) => {
    const [ra, dec] = star.geometry.coordinates
    const vector = equatorialVectorFromRaDec(ra, dec)
    const position = horizontalVector(time, latitude, longitude, vector)
    if (!position.aboveHorizon) return []
    const point = domePoint(position.azimuth, position.altitude, centerAzimuth, pitch, zoom)
    if (!point.visible) return []
    const size = Math.max(0.8, 3.2 - star.properties.mag * 0.42)
    return [{ point, size }]
  }), [time, latitude, longitude, centerAzimuth, pitch, zoom])

  const constellationPaths = useMemo(() => constellations.flatMap((constellation) =>
    constellation.geometry.coordinates.map((line) => {
      const points = line.flatMap(([ra, dec]) => {
        const position = horizontalVector(
          time,
          latitude,
          longitude,
          equatorialVectorFromRaDec(ra, dec),
        )
        if (!position.aboveHorizon) return []
        const point = domePoint(position.azimuth, position.altitude, centerAzimuth, pitch, zoom)
        if (!point.visible) return []
        return [`${point.x.toFixed(1)},${point.y.toFixed(1)}`]
      })
      return points.length > 1 ? points.join(' ') : ''
    }).filter(Boolean),
  ), [time, latitude, longitude, centerAzimuth, pitch, zoom])

  const planets = planetBodies.map((body) => {
    const equatorial = Equator(body, time, observer, false, true)
    const position = horizontalVector(time, latitude, longitude, equatorial.vec)
    if (!position.aboveHorizon) return null
    const point = domePoint(position.azimuth, position.altitude, centerAzimuth, pitch, zoom)
    if (!point.visible) return null
    return { body: body as string, point }
  }).filter((planet): planet is { body: string; point: { x: number; y: number; visible: boolean } } => planet !== null)

  const hiddenPlanets = planetBodies
    .filter((body) => {
      const equatorial = Equator(body, time, observer, false, true)
      return !horizontalVector(time, latitude, longitude, equatorial.vec).aboveHorizon
    })
    .map((body) => body as string)

  function startDrag(event: React.PointerEvent<SVGSVGElement>) {
    dragStart.current = {
      x: event.clientX,
      y: event.clientY,
      azimuth: centerAzimuth,
      pitch,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function moveDrag(event: React.PointerEvent<SVGSVGElement>) {
    if (!dragStart.current) return
    const delta = event.clientX - dragStart.current.x
    let next = dragStart.current.azimuth - delta / 900 * 360
    next = ((next % 360) + 360) % 360
    setCenterAzimuth(next)
    const verticalDelta = event.clientY - dragStart.current.y
    const nextPitch = Math.max(-90, Math.min(90, dragStart.current.pitch + verticalDelta / 500 * 90))
    setPitch(nextPitch)
  }

  function stopDrag(event: React.PointerEvent<SVGSVGElement>) {
    dragStart.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  function changeZoom(delta: number) {
    setZoom((current) => Math.max(1, Math.min(3, current + delta)))
  }

  function wheelZoom(event: React.WheelEvent<SVGSVGElement>) {
    event.preventDefault()
    changeZoom(event.deltaY < 0 ? 0.25 : -0.25)
  }

  return (
    <section className={fullPage
      ? 'flex min-h-screen flex-col bg-slate-950 p-3 text-slate-100 sm:p-5'
      : 'rounded-2xl border border-slate-200 bg-white p-4 shadow-sm'}>
      <div className="mb-3 flex items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold">Sky dome</h2>
          <p className="text-sm text-slate-500">{time.toISOString()}</p>
        </div>
        <div className="text-right text-sm text-slate-600">
          <div>Heading {centerAzimuth.toFixed(0)}°</div>
          <div>Pitch {pitch.toFixed(0)}°</div>
          <div>{offsetHours >= 0 ? '+' : ''}{offsetHours} h</div>
        </div>
      </div>
      <div className="mb-2 flex items-center gap-2">
        <button type="button" onClick={() => changeZoom(-0.25)} className="rounded border border-slate-600 px-3 py-1" aria-label="Zoom out">-</button>
        <span className="min-w-14 text-center text-sm">Zoom {zoom.toFixed(2)}x</span>
        <button type="button" onClick={() => changeZoom(0.25)} className="rounded border border-slate-600 px-3 py-1" aria-label="Zoom in">+</button>
      </div>
      <svg
        viewBox="0 0 900 900"
        role="img"
        aria-label="Fisheye 360-degree sky view"
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={stopDrag}
        onPointerCancel={stopDrag}
        onWheel={wheelZoom}
        className={fullPage
          ? 'mx-auto block min-h-0 w-full max-w-[900px] flex-1 cursor-grab touch-none active:cursor-grabbing'
          : 'mx-auto block max-h-[70vh] w-full max-w-[360px] cursor-grab touch-none active:cursor-grabbing'}
      >
        <defs>
          <clipPath id="sky-dome-circle">
            <circle cx="450" cy="450" r="410" />
          </clipPath>
        </defs>
        <rect x="0" y="0" width="900" height="900" fill="#07111f" />
        <g clipPath="url(#sky-dome-circle)">
          <rect x="40" y="40" width="820" height="820" fill="#07172d" />
          {[30, 60, 90].map((altitude) => (
            <circle
              key={altitude}
              cx="450"
              cy="450"
              r={410 * (90 - altitude) / 90 * zoom}
              fill="none"
              stroke="#294063"
              strokeWidth="1"
              opacity="0.8"
            />
          ))}
          {[0, 45, 90, 135, 180, 225, 270, 315].map((azimuth) => {
            let relative = azimuth - centerAzimuth
            if (relative > 180) relative -= 360
            if (relative < -180) relative += 360
            const radians = relative * Math.PI / 180
            return (
              <line
                key={azimuth}
                x1="450"
                y1="450"
                x2={450 - 410 * zoom * Math.sin(radians)}
                y2={450 - 410 * zoom * Math.cos(radians)}
                stroke="#294063"
                strokeWidth="1"
                opacity="0.8"
              />
            )
          })}
          {projectedStars.map((star, index) => (
            <circle key={index} cx={star.point.x} cy={star.point.y} r={star.size} fill="#f8fafc" />
          ))}
          {constellationPaths.map((points, index) => (
            <polyline key={index} points={points} fill="none" stroke="#6f829e" strokeWidth="1" opacity="0.72" />
          ))}
          {planets.map((planet) => (
            <g key={planet.body}>
              <circle cx={planet.point.x} cy={planet.point.y} r="5" fill="#fbbf24" stroke="#fff7d6" />
              <text x={planet.point.x + 8} y={planet.point.y - 8} fill="#fef3c7" fontSize="12" paintOrder="stroke" stroke="#07172d" strokeWidth="3">{planet.body}</text>
            </g>
          ))}
        </g>
        <circle cx="450" cy="450" r="410" fill="none" stroke="#94a3b8" strokeWidth="2" />
        <text x="450" y="34" textAnchor="middle" fill="#cbd5e1" fontSize="14">N</text>
        <text x="866" y="456" textAnchor="middle" fill="#cbd5e1" fontSize="14">E</text>
        <text x="450" y="876" textAnchor="middle" fill="#cbd5e1" fontSize="14">S</text>
        <text x="34" y="456" textAnchor="middle" fill="#cbd5e1" fontSize="14">W</text>
      </svg>
      <label className="mt-3 grid gap-2 text-sm">
        Time offset
        <input
          type="range"
          min="-12"
          max="12"
          step="0.25"
          value={offsetHours}
          onChange={(event) => setOffsetHours(Number(event.target.value))}
        />
      </label>
      {hiddenPlanets.length ? (
        <p className="mt-3 text-sm text-slate-600">
          Below horizon: {hiddenPlanets.join(', ')}
        </p>
      ) : null}
    </section>
  )
}
