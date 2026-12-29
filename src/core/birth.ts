import {
  resolveBirth as engineResolveBirth,
  type LocalBirthInput,
} from '@zodiacs/engine/geo'

export interface ResolvedBirth {
  utc: Date
  timeKnown: boolean
  latitude: number
  longitude: number
  locationName: string
}

export function resolveBirth(input: LocalBirthInput, locationName = 'Birth location'): ResolvedBirth {
  const date = new Date(`${input.date}T00:00:00Z`)
  const today = new Date()
  const todayUtc = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()))

  if (Number.isNaN(date.getTime())) {
    throw new RangeError('Enter a valid birth date')
  }
  if (date < new Date('1900-01-01T00:00:00Z') || date > todayUtc) {
    throw new RangeError('Birth date must be between 1900 and today')
  }

  const timeKnown = input.timeKnown !== false
  const birth = engineResolveBirth({
    ...input,
    timeKnown,
  })
  const utc = typeof birth.utc === 'number'
    ? new Date(birth.utc)
    : birth.utc instanceof Date
      ? birth.utc
      : new Date(birth.utc)

  return {
    utc,
    timeKnown,
    latitude: input.latitude ?? 0,
    longitude: input.longitude ?? 0,
    locationName,
  }
}
