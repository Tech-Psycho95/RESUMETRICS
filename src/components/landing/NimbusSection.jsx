import { forwardRef, useEffect, useId, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { BotEngine } from '../../vendor/bloub/bot/engine.ts'
import { DEMI_VIEWBOX, RAYON } from '../../vendor/bloub/bot/repere.ts'
import { SHAPE_BY_ID } from '../../vendor/bloub/bot/skins.ts'
import { prefersReducedMotion } from './useLenis.js'
import { nimbusClouds } from './landingContent.js'
import { CLOUD_RATIO, cloudImage } from './skyClouds.js'

// "Meet NIMBUS": a sky that pans as you scroll, with NIMBUS (the editor's own cloud, same body and blinking eyes)
// gliding from one feature cloud to the next. Each feature cloud carries a few words and lights up while NIMBUS sits on
// it. Far, middle and near clouds move at different speeds for depth. With reduced motion nothing pins or moves: the
// six clouds sit in a grid with NIMBUS beside the first.

const CLOUD_SHAPE = SHAPE_BY_ID.get('nuage')?.radii ?? null
const STOPS = nimbusClouds.length
const FEATURE_SEEDS = [3, 1, 7, 4, 9, 6]
const HOLD = 0.26   // share of each stretch of scroll, at either end, where NIMBUS rests on a cloud

const clamp01 = value => Math.min(1, Math.max(0, value))
const smooth = t => t * t * (3 - 2 * t)
const lerp = (from, to, amount) => from + (to - from) * amount

/** Scroll progress (0..1) → place along the row of clouds (0..STOPS-1), resting at every whole number. */
function placeAt(progress) {
  const u = clamp01(progress) * (STOPS - 1)
  const index = Math.min(STOPS - 2, Math.floor(u))
  const f = u - index
  return index + (f < HOLD ? 0 : f > 1 - HOLD ? 1 : smooth((f - HOLD) / (1 - 2 * HOLD)))
}

function random(seed) {
  let state = seed
  return () => { state = (state * 16807) % 2147483647; return (state - 1) / 2147483646 }
}

/** Where everything sits for a stage of this size. Moving mode lays the feature clouds in a row the camera pans along. */
function skyLayout(width, height, still) {
  const narrow = width < 720
  const cloudWidth = narrow ? Math.min(width * 0.9, 420) : Math.min(580, Math.max(360, width * 0.4))
  const cloudHeight = cloudWidth / CLOUD_RATIO
  const bot = narrow ? 104 : Math.min(170, Math.max(124, width * 0.11))
  const rest = { x: -cloudWidth * 0.22, y: -cloudHeight * 0.22 - bot * 0.28 }   // NIMBUS on a cloud's upper-left shoulder
  const rand = random(Math.round(width) * 7 + 11)
  const pick = (min, max) => lerp(min, max, rand())

  if (still) {
    const columns = narrow ? 1 : width < 1100 ? 2 : 3
    const cell = width / columns
    const size = Math.min(cloudWidth, cell * 0.94)
    const sizeHeight = size / CLOUD_RATIO
    const top = narrow ? 200 : 230
    const features = nimbusClouds.map((_, index) => ({ x: cell * (index % columns + 0.5), y: top + sizeHeight * 0.9 * (Math.floor(index / columns) + 0.5) }))
    const stageHeight = top + sizeHeight * 0.9 * Math.ceil(STOPS / columns) + 60
    return { still, narrow, width, height: stageHeight, cloudWidth: size, cloudHeight: sizeHeight, bot, rest: { x: -size * 0.22, y: -sizeHeight * 0.22 - bot * 0.28 }, spacing: 0, features, layers: [] }
  }

  const spacing = narrow ? width * 0.96 : Math.min(800, Math.max(480, width * 0.55))
  const rowY = height * (narrow ? 0.62 : 0.65)
  const swing = height * (narrow ? 0.045 : 0.065)
  const features = nimbusClouds.map((_, index) => ({ x: width / 2 + index * spacing, y: rowY + (index % 2 ? swing : -swing) }))
  const travel = (STOPS - 1) * spacing
  // Decorative clouds: [speed, count, width range (share of stage width), centre height range (share of stage height), opacity range, class].
  const plan = [
    [0.18, narrow ? 7 : 13, narrow ? [0.24, 0.4] : [0.09, 0.17], [0.2, 0.52], [0.45, 0.7], 'is-far'],
    [0.5, narrow ? 6 : 9, narrow ? [0.4, 0.6] : [0.16, 0.26], [0.26, 0.86], [0.6, 0.85], 'is-mid'],
    [1.45, narrow ? 3 : 5, narrow ? [0.7, 0.95] : [0.3, 0.42], [0.97, 1.05], [0.9, 1], 'is-near']
  ]
  let seed = 20
  const layers = plan.map(([speed, count, [w0, w1], [y0, y1], [o0, o1], kind]) => {
    const span = width * 1.5 + travel * speed
    return {
      speed, kind,
      clouds: Array.from({ length: count }, (_, index) => {
        const w = width * pick(w0, w1)
        return { seed: seed++, w, x: -width * 0.25 + span * (index + 0.2 + rand() * 0.6) / count, y: height * pick(y0, y1), opacity: pick(o0, o1), flip: rand() < 0.5 }
      })
    }
  })
  return { still, narrow, width, height, cloudWidth, cloudHeight, bot, rest, spacing, features, layers }
}

/** The editor's NIMBUS (body and eyes from the same engine), drawn in violet with white eyes. */
const NimbusBot = forwardRef(function NimbusBot(_, ref) {
  const engineRef = useRef(null)
  if (!engineRef.current) engineRef.current = new BotEngine(RAYON, 'idle', CLOUD_SHAPE)
  const [frame, setFrame] = useState(() => engineRef.current.sample(0))
  const gradient = `lp-bot-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  useImperativeHandle(ref, () => ({
    look: (look, clock) => engineRef.current.setLook(look, clock),
    draw: clock => setFrame(engineRef.current.sample(clock))
  }), [])
  return <svg viewBox={`${-DEMI_VIEWBOX} ${-DEMI_VIEWBOX} ${DEMI_VIEWBOX * 2} ${DEMI_VIEWBOX * 2}`} aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7a66f5" /><stop offset="1" stopColor="#3d2bb8" /></linearGradient>
    </defs>
    <path d={frame.bodyPath} fill={`url(#${gradient})`} opacity={frame.bodyAlpha} />
    {frame.eyes.map((eye, index) => <path key={index} d={eye.d} transform={eye.matrix} opacity={eye.alpha} fill="#fff" />)}
  </svg>
})

export default function NimbusSection() {
  const sceneRef = useRef(null)
  const stageRef = useRef(null)
  const botRef = useRef(null)
  const botBoxRef = useRef(null)
  const layerRefs = useRef([])
  const featureLayerRef = useRef(null)
  const labelRefs = useRef([])
  const [still] = useState(prefersReducedMotion)
  const [size, setSize] = useState(null)   // { width, height } of the stage

  useEffect(() => {
    const stage = stageRef.current
    const observer = new ResizeObserver(() => setSize(current => (current?.width === stage.clientWidth && current?.height === stage.clientHeight ? current : { width: stage.clientWidth, height: stage.clientHeight })))
    observer.observe(stage)
    return () => observer.disconnect()
  }, [])

  const layout = useMemo(() => (size ? skyLayout(size.width, size.height, still) : null), [size, still])

  // One loop: read the scroll, ease towards it, place the camera, NIMBUS and the lit label. Runs only while on screen.
  useEffect(() => {
    if (!layout) return undefined
    const scene = sceneRef.current
    let place = null
    let clock = 0
    let previous = 0
    let raf = 0
    let visible = false
    let mode = ''

    const position = (at, bob) => {
      const index = Math.min(STOPS - 2, Math.max(0, Math.floor(at)))
      const e = clamp01(at - index)
      const arc = Math.sin(Math.PI * e)
      const from = layout.features[index]
      const to = layout.features[index + 1] ?? from
      const x = layout.width / 2 + layout.rest.x + arc * layout.spacing * 0.05
      const y = lerp(from.y, to.y, smooth(e)) + layout.rest.y - arc * layout.height * 0.09 + bob
      return { x, y, arc, tilt: arc * 9 + (to.y - from.y) / layout.height * 40 * arc }
    }

    const tick = now => {
      raf = 0
      if (!visible) { previous = 0; return }
      const dt = previous ? Math.min((now - previous) / 1000, 0.064) : 0
      previous = now
      clock += dt
      const rect = scene.getBoundingClientRect()
      const target = layout.still ? 0 : placeAt(-rect.top / Math.max(1, rect.height - window.innerHeight))
      place = place == null ? target : lerp(place, target, 1 - Math.exp(-dt * 6))
      const pan = place * layout.spacing
      layout.layers.forEach((layer, index) => { const node = layerRefs.current[index]; if (node) node.style.transform = `translate3d(${(-pan * layer.speed).toFixed(1)}px, 0, 0)` })
      if (featureLayerRef.current) featureLayerRef.current.style.transform = `translate3d(${(-pan).toFixed(1)}px, 0, 0)`
      // Still sky: every cloud reads at full strength. Moving: only the cloud NIMBUS is on.
      labelRefs.current.forEach((label, index) => label?.style.setProperty('--lit', layout.still ? '1' : clamp01(1 - Math.abs(place - index) / 0.45).toFixed(3)))

      const { x, y, arc, tilt } = layout.still
        ? { x: layout.features[0].x + layout.rest.x, y: layout.features[0].y + layout.rest.y, arc: 0, tilt: 0 }
        : position(place, Math.sin(clock * 1.7) * 6)
      if (botBoxRef.current) botBoxRef.current.style.transform = `translate3d(${(x - layout.bot / 2).toFixed(1)}px, ${(y - layout.bot / 2).toFixed(1)}px, 0) rotate(${tilt.toFixed(2)}deg)`
      // Looks ahead while flying, down at the words while resting.
      const nextMode = arc > 0.12 ? 'fly' : 'rest'
      if (nextMode !== mode) {
        mode = nextMode
        botRef.current?.look(mode === 'fly' ? { yaw: 20, pitch: 5, mix: 1, spin: 0, wander: 0 } : { yaw: 10, pitch: -9, mix: 1, spin: 0, wander: 0.4 }, clock)
      }
      botRef.current?.draw(layout.still ? 0 : clock)
      if (!layout.still) raf = requestAnimationFrame(tick)
    }

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      if (visible && !raf) raf = requestAnimationFrame(tick)
    })
    observer.observe(scene)
    return () => { cancelAnimationFrame(raf); observer.disconnect() }
  }, [layout])

  return <section className={`lp-nimbus${still ? ' is-still' : ''}`} id="nimbus" ref={sceneRef} aria-labelledby="lp-nimbus-title" style={layout?.still ? { '--sky-h': `${layout.height}px` } : undefined}>
    <div className="lp-sky-stage" ref={stageRef}>
      <h2 className="lp-title lp-nimbus-title" id="lp-nimbus-title">Meet <span className="lp-nimbus-word">NIMBUS</span>.</h2>
      <ul className="lp-sr-only">{nimbusClouds.map(label => <li key={label}>{label}</li>)}</ul>
      {layout && <div className="lp-sky" aria-hidden="true">
        {layout.layers.slice(0, 2).map((layer, index) => <div key={layer.kind} className={`lp-sky-layer ${layer.kind}`} ref={node => { layerRefs.current[index] = node }}>
          {layer.clouds.map(cloud => <img key={cloud.seed} src={cloudImage(cloud.seed)} alt="" draggable="false" style={{ left: cloud.x - cloud.w / 2, top: cloud.y - cloud.w / CLOUD_RATIO / 2, width: cloud.w, opacity: cloud.opacity, transform: cloud.flip ? 'scaleX(-1)' : undefined }} />)}
        </div>)}
        <div className="lp-sky-layer is-features" ref={featureLayerRef}>
          {nimbusClouds.map((label, index) => <div key={label} className="lp-sky-feature" style={{ left: layout.features[index].x - layout.cloudWidth / 2, top: layout.features[index].y - layout.cloudHeight / 2, width: layout.cloudWidth, height: layout.cloudHeight }}>
            <img src={cloudImage(FEATURE_SEEDS[index], true)} alt="" draggable="false" />
            <span className="lp-sky-label" ref={node => { labelRefs.current[index] = node }}>{label}</span>
          </div>)}
        </div>
        <div className="lp-sky-bot" ref={botBoxRef} style={{ width: layout.bot, height: layout.bot }}><NimbusBot ref={botRef} /></div>
        {layout.layers.slice(2).map((layer, offset) => <div key={layer.kind} className={`lp-sky-layer ${layer.kind}`} ref={node => { layerRefs.current[2 + offset] = node }}>
          {layer.clouds.map(cloud => <img key={cloud.seed} src={cloudImage(cloud.seed)} alt="" draggable="false" style={{ left: cloud.x - cloud.w / 2, top: cloud.y - cloud.w / CLOUD_RATIO / 2, width: cloud.w, opacity: cloud.opacity, transform: cloud.flip ? 'scaleX(-1)' : undefined }} />)}
        </div>)}
      </div>}
    </div>
  </section>
}
