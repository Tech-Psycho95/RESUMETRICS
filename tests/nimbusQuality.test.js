import assert from 'node:assert/strict'
import { RESUME_FEATURES } from '../shared/nimbusFeatures.js'
import { checkFeatureTurn } from '../server/nimbus/nimbusEngine.js'

assert.equal(RESUME_FEATURES.some(feature => feature.id === 'review'), false)
assert.equal(RESUME_FEATURES.some(feature => feature.id === 'tone'), false)

const headlineFeature = RESUME_FEATURES.find(feature => feature.id === 'headline-write')
const turn = value => ({ mode: 'edit', steps: [{ operations: [{ type: 'set_field', target: 'headline', value }] }] })
const resume = { headline: 'Frontend Developer & React Specialist' }

assert.throws(() => checkFeatureTurn(turn('Frontend Developer and React Specialist'), headlineFeature, resume), /only punctuation or a one-word contraction/)
assert.throws(() => checkFeatureTurn(turn('Frontend Developer React TypeScript Node.js Accessibility Platform Engineer Specialist'), headlineFeature, resume), /10 words and about 80 characters/)
assert.doesNotThrow(() => checkFeatureTurn(turn('Frontend Developer · React Accessibility'), headlineFeature, resume))

console.log('nimbusQuality: ok')
