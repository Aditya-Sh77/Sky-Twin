import { useState, type FormEvent } from 'react'
import cities from '../data/cities.json'
import { resolveBirth, type ResolvedBirth } from '../core/birth'

interface BirthFormProps {
  onResolved: (result: ResolvedBirth) => void
}

export function BirthForm({ onResolved }: BirthFormProps) {
  const [date, setDate] = useState('')
  const [time, setTime] = useState('12:00')
  const [timeKnown, setTimeKnown] = useState(true)
  const [cityName, setCityName] = useState(cities[0].name)
  const [manual, setManual] = useState(false)
  const [latitude, setLatitude] = useState(String(cities[0].latitude))
  const [longitude, setLongitude] = useState(String(cities[0].longitude))
  const [timeZone, setTimeZone] = useState(cities[0].timeZone)
  const [error, setError] = useState('')

  function chooseCity(name: string) {
    const city = cities.find((entry) => entry.name === name)
    if (!city) return
    setCityName(name)
    setLatitude(String(city.latitude))
    setLongitude(String(city.longitude))
    setTimeZone(city.timeZone)
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    setError('')

    try {
      const locationName = manual
        ? `${Number(latitude).toFixed(2)}, ${Number(longitude).toFixed(2)}`
        : cityName
      const result = resolveBirth({
        date,
        time: timeKnown ? time : undefined,
        timeZone,
        latitude: Number(latitude),
        longitude: Number(longitude),
        timeKnown,
      }, locationName)
      onResolved(result)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not resolve the birth details')
    }
  }

  return (
    <form onSubmit={submit} className="rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-sm">
      <h2 className="text-xl font-semibold">Birth details</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-medium">
          Date
          <input
            type="date"
            min="1900-01-01"
            required
            value={date}
            onChange={(event) => setDate(event.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2"
          />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Local time
          <input
            type="time"
            disabled={!timeKnown}
            value={time}
            onChange={(event) => setTime(event.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 disabled:bg-slate-100"
          />
        </label>
      </div>

      <label className="mt-4 flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={!timeKnown}
          onChange={(event) => setTimeKnown(!event.target.checked)}
        />
        I do not know the birth time
      </label>
      {timeKnown ? null : (
        <p className="mt-2 text-sm text-amber-700">The Moon position will be approximate (noon is used).</p>
      )}

      <label className="mt-4 flex items-center gap-2 text-sm">
        <input type="checkbox" checked={manual} onChange={(event) => setManual(event.target.checked)} />
        Enter location manually
      </label>

      {manual ? (
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <label className="grid gap-1 text-sm font-medium">
            Latitude
            <input type="number" step="0.0001" required value={latitude} onChange={(event) => setLatitude(event.target.value)} className="rounded-lg border border-slate-300 px-3 py-2" />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Longitude
            <input type="number" step="0.0001" required value={longitude} onChange={(event) => setLongitude(event.target.value)} className="rounded-lg border border-slate-300 px-3 py-2" />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            IANA timezone
            <input type="text" required value={timeZone} onChange={(event) => setTimeZone(event.target.value)} className="rounded-lg border border-slate-300 px-3 py-2" />
          </label>
        </div>
      ) : (
        <label className="mt-4 grid gap-1 text-sm font-medium">
          City
          <select value={cityName} onChange={(event) => chooseCity(event.target.value)} className="rounded-lg border border-slate-300 px-3 py-2">
            {cities.map((city) => (
              <option key={city.name} value={city.name}>{city.name}</option>
            ))}
          </select>
        </label>
      )}

      {error ? <p className="mt-4 text-sm text-red-700" role="alert">{error}</p> : null}
      <button type="submit" className="mt-5 rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white">
        Resolve birth
      </button>
    </form>
  )
}
