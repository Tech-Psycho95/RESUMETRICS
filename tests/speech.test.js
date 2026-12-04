import assert from 'node:assert/strict'
import { speechSteps } from '../src/interview/speech.js'

const line = 'You said 18%. How did you check that, exactly?'
const steps = speechSteps(line)
assert.equal(steps.length, 9, 'one step, so one click, per word')
assert.equal(line.slice(0, steps.at(-1).end), line)
assert.equal(line.slice(0, steps[0].end), 'You')
assert.ok(steps[3].wait > steps[2].wait + 200, 'a breath after a full stop')
assert.ok(steps[8].wait > 200 && steps[8].wait < 500, 'a shorter one after a comma')
assert.deepEqual(speechSteps(''), [])
console.log('speech: all checks passed')
