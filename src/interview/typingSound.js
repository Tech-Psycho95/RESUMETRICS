// The sound Nimbus makes while its words appear: a short soft click per word, so it seems to talk without a voice or
// a language. Made with the Web Audio API, so there is no audio file to load.
const MUTE_KEY = 'refile.nimbus.muted'
let context = null
let noise = null

export const isMuted = () => { try { return localStorage.getItem(MUTE_KEY) === '1' } catch { return false } }
export const setMuted = muted => { try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0') } catch { /* storage is blocked: the choice lasts the visit */ } }

/** Browsers only allow sound after a click or key press: call this from one (the interview's Start button). */
export function unlockSound() {
  const Audio = globalThis.AudioContext ?? globalThis.webkitAudioContext
  if (!Audio) return null
  context ??= new Audio()
  if (context.state === 'suspended') context.resume()
  return context
}

// A few milliseconds of noise that dies away quickly: the body of a key click.
function clickBuffer(audio) {
  const length = Math.floor(audio.sampleRate * 0.018)
  const buffer = audio.createBuffer(1, length, audio.sampleRate)
  const data = buffer.getChannelData(0)
  for (let index = 0; index < length; index += 1) data[index] = (Math.random() * 2 - 1) * Math.exp(-index / (length / 6))
  return buffer
}

/**
 * One click for one word. weight: 0–1, from the word's length, so long words sound a little lower and fuller.
 * Returns true when a click was played.
 */
export function playClick(weight = 0.5) {
  if (!context || context.state !== 'running' || isMuted()) return false
  noise ??= clickBuffer(context)
  const source = context.createBufferSource()
  source.buffer = noise
  // Slightly different each time, so a sentence does not sound like a machine gun.
  source.playbackRate.value = 0.9 + Math.random() * 0.25
  const filter = context.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = 2600 - weight * 1100 + Math.random() * 300
  filter.Q.value = 1.4
  const gain = context.createGain()
  gain.gain.value = 0.28
  source.connect(filter).connect(gain).connect(context.destination)
  source.start()
  return true
}
