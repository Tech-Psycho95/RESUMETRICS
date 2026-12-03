import assert from 'node:assert/strict'
import { findFeature } from '../shared/nimbusFeatures.js'
import { checkFeatureTurn } from '../server/nimbus/nimbusEngine.js'

// A tool changes only what it is for.
const turn = target => ({ mode: 'edit', steps: [{ operations: [{ type: 'set_field', target, value: 'x' }] }] })
assert.doesNotThrow(() => checkFeatureTurn(turn('summary'), findFeature('resume', 'summary')))
assert.throws(() => checkFeatureTurn(turn('headline'), findFeature('resume', 'summary')), /only changes the summary/)
assert.throws(() => checkFeatureTurn({ mode: 'edit', steps: [{ operations: [{ type: 'set_bullet' }] }] }, findFeature('resume', 'summary')), /not part of this task/)

console.log('nimbusQuality: ok')
