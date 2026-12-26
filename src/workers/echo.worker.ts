import { findEchoes } from '../core/echoes'

self.onmessage = (event: MessageEvent<{ birthUtc: string }>) => {
  const birthUtc = new Date(event.data.birthUtc)
  const echoes = findEchoes(birthUtc, (fraction) => {
    self.postMessage({ type: 'progress', fraction })
  })

  self.postMessage({ type: 'complete', echoes })
}
