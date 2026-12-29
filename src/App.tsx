import { useState } from 'react'
import { BirthForm } from './components/BirthForm'
import type { ResolvedBirth } from './core/birth'
import { SkyDome } from './components/SkyDome'

function App() {
  const [resolved, setResolved] = useState<ResolvedBirth | null>(null)

  if (resolved) {
    return (
      <SkyDome
        birthUtc={resolved.utc}
        latitude={resolved.latitude}
        longitude={resolved.longitude}
        locationName={resolved.locationName}
      />
    )
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#080d18] px-4 py-10 text-slate-100">
      <div className="w-full max-w-xl">
        <header className="mb-8 text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.24em] text-sky-300">Sky Twins</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight">Visit your birth sky</h1>
          <p className="mt-3 text-slate-400">Enter a date, time, and place to open the planetarium view.</p>
        </header>
        <div className="rounded-3xl border border-white/10 bg-slate-950/70 p-2 shadow-2xl">
          <BirthForm onResolved={setResolved} />
        </div>
      </div>
    </main>
  )
}

export default App
