import { useState } from 'react'
import { BODIES, longitudesAt, signOf } from './core/positions'
import { gap, score } from './core/score'
import { BirthForm } from './components/BirthForm'
import type { ResolvedBirth } from './core/birth'
import { SkyDome } from './components/SkyDome'

const birthSky = longitudesAt(new Date('2004-05-15T12:00:00Z'))
const comparisonSky = longitudesAt(new Date('2002-06-05T12:00:00Z'))

function App() {
  const comparisonScore = score(birthSky, comparisonSky)
  const [resolved, setResolved] = useState<ResolvedBirth | null>(null)
  const resolvedSky = resolved ? longitudesAt(resolved.utc) : null

  if (resolved && resolvedSky) {
    return (
      <main className="min-h-screen bg-slate-950">
        <button
          type="button"
          onClick={() => setResolved(null)}
          className="fixed left-3 top-3 z-10 rounded-lg border border-slate-600 bg-slate-950/80 px-3 py-2 text-sm text-slate-100"
        >
          Back
        </button>
        <SkyDome birthUtc={resolved.utc} latitude={28.6} longitude={77.2} fullPage />
      </main>
    )
  }

  return (
    <main className="mx-auto min-h-screen max-w-5xl px-4 py-10 text-slate-900">
      <header className="mb-8">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-indigo-600">
          Sky Twins
        </p>
        <h1 className="mt-2 text-3xl font-bold">Birth sky check</h1>
      </header>

      <div className="mb-8">
        <BirthForm onResolved={setResolved} />
      </div>

      {resolved && resolvedSky ? (
        <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-xl font-semibold">Resolved birth UTC</h2>
          <p className="mt-2 text-slate-600">{resolved.utc.toISOString()}</p>
          {!resolved.timeKnown ? (
            <p className="mt-2 text-sm text-amber-700">Birth time unknown: the Moon position is approximate.</p>
          ) : null}

          <div className="mb-8">
            <SkyDome
              birthUtc={resolved?.utc ?? new Date('2004-05-15T12:00:00Z')}
              latitude={28.6}
              longitude={77.2}
            />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {BODIES.map((body) => (
              <div key={body} className="rounded-lg bg-slate-50 p-3">
                <div className="text-sm text-slate-500">{body}</div>
                <div className="font-semibold">{resolvedSky[body].toFixed(2)}°</div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-xl font-semibold">Sample comparison</h2>
        <p className="mt-2 text-slate-600">
          2004-05-15 12:00 UTC against 2002-06-05 12:00 UTC
        </p>
        <p className="mt-4 text-5xl font-bold text-indigo-600">
          {comparisonScore.toFixed(1)}%
        </p>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full border-collapse text-left">
          <thead className="bg-slate-50 text-sm text-slate-600">
            <tr>
              <th className="p-3">Planet</th>
              <th className="p-3">2004 longitude</th>
              <th className="p-3">2002 longitude</th>
              <th className="p-3">Gap</th>
              <th className="p-3">Birth sign</th>
            </tr>
          </thead>
          <tbody>
            {BODIES.map((body) => (
              <tr key={body} className="border-t border-slate-100">
                <td className="p-3 font-medium">{body}</td>
                <td className="p-3">{birthSky[body].toFixed(2)}°</td>
                <td className="p-3">{comparisonSky[body].toFixed(2)}°</td>
                <td className="p-3">{gap(birthSky[body], comparisonSky[body]).toFixed(2)}°</td>
                <td className="p-3">{signOf(birthSky[body])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  )
}

export default App
