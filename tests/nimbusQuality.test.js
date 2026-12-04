import assert from 'node:assert/strict'
import { findFeature } from '../shared/nimbusFeatures.js'
import { checkFeatureTurn } from '../server/nimbus/nimbusEngine.js'

// A tool changes only what it is for.
const turn = target => ({ mode: 'edit', steps: [{ operations: [{ type: 'set_field', target, value: 'x' }] }] })
assert.doesNotThrow(() => checkFeatureTurn(turn('summary'), findFeature('resume', 'summary')))
assert.throws(() => checkFeatureTurn(turn('headline'), findFeature('resume', 'summary')), /only changes the summary/)
assert.throws(() => checkFeatureTurn({ mode: 'edit', steps: [{ operations: [{ type: 'set_bullet' }] }] }, findFeature('resume', 'summary')), /not part of this task/)

console.log('nimbusQuality: ok')

// Stock wording and over-long summaries are sent back once.
{
  const { checkStyle } = await import('../server/nimbus/nimbusEngine.js')
  const summary = value => ({ mode: 'edit', steps: [{ operations: [{ type: 'set_field', target: 'summary', value }] }] })
  assert.throws(() => checkStyle(summary('Developer with a proven track record.')), /plain words/)
  assert.throws(() => checkStyle(summary('word '.repeat(50)), { answers: { length: '2 lines' } }), /too long/)
  assert.doesNotThrow(() => checkStyle(summary('Developer who builds billing tools.'), { answers: { length: '1 line' } }))
  console.log('nimbus style rules: ok')
}
