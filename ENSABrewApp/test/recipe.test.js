import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cleanName, emptyRecipe, fromEquipment, problems, sameRecipe, toParts, totalMinutes } from '../src/core/recipe.js'

const pilsen = () => ({
  name: 'Pilsen',
  steps: [{ temperature: 52, minutes: 15 }, { temperature: 66, minutes: 60 }],
  boil: { temperature: 100, minutes: 60 },
  additions: [{ name: 'Saaz', grams: 20, minutes: 5 }, { name: 'Magnum', grams: 15, minutes: 60 }],
  whirlpools: [10],
  rest: 15,
})

test('a new recipe opens with the default values of the equipment and only lacks a name', () => {
  assert.deepEqual(problems(emptyRecipe()), ['Dê um nome à receita.'])
})

test('names are kept to what the display and the packet accept', () => {
  assert.equal(cleanName('Trigo "É bom" {1}'), 'Trigo E bom ')
  assert.equal(cleanName('Çerveja'), 'Cerveja')
  assert.equal(cleanName('abcdefghijklmnop').length, 12)
})

test('the recipe goes in the three parts of the protocol, additions from the first to the last of the boil', () => {
  const [one, two, three] = toParts(pilsen(), 0)
  assert.deepEqual(one, { receita: [0, 'Pilsen'], tempPatamar: [52, 66], minPatamar: [15, 60], tempFervura: 100, minFervura: 60 })
  assert.deepEqual(two, { receita: [0, 'Pilsen'], nomeAdicao: ['Magnum', 'Saaz'], gramasAdicao: [15, 20], minAdicao: [60, 5] })
  assert.deepEqual(three, { receita: [0, 'Pilsen'], minWhirlpool: [10], minDescanso: 15 })
})

test('what comes back from the equipment is the recipe that was sent', () => {
  const answer = Object.assign({}, ...toParts(pilsen(), 2))
  assert.ok(sameRecipe(fromEquipment(answer), pilsen()))
  assert.ok(!sameRecipe(fromEquipment({ ...answer, minDescanso: 16 }), pilsen()))
})

test('limits of the firmware are checked before sending', () => {
  const wrong = (change) => { const recipe = pilsen(); change(recipe); return problems(recipe).length }
  assert.equal(problems(pilsen()).length, 0)
  assert.equal(wrong((r) => { r.steps[0].temperature = 101 }), 1)
  assert.equal(wrong((r) => { r.steps[0].temperature = 0 }), 1)
  assert.equal(wrong((r) => { r.steps[0].minutes = 301 }), 1)
  assert.equal(wrong((r) => { r.steps[0].minutes = 1.5 }), 1)
  assert.equal(wrong((r) => { r.steps[0].minutes = '' }), 1)
  assert.equal(wrong((r) => { r.steps = [] }), 1)
  assert.equal(wrong((r) => { r.steps = Array(11).fill({ temperature: 50, minutes: 5 }) }), 1)
  assert.equal(wrong((r) => { r.boil.minutes = 4; r.additions = [] }), 1)
  assert.equal(wrong((r) => { r.boil.temperature = 24 }), 1)
  assert.equal(wrong((r) => { r.additions[0].minutes = 61 }), 1)
  assert.equal(wrong((r) => { r.boil.minutes = 300; r.additions[0].minutes = 256 }), 1)
  assert.equal(wrong((r) => { r.additions[0].grams = 501 }), 1)
  assert.equal(wrong((r) => { r.additions[0].name = ' ' }), 1)
  assert.equal(wrong((r) => { r.whirlpools = [1, 1, 1] }), 1)
  assert.equal(wrong((r) => { r.whirlpools = [61] }), 1)
  assert.equal(wrong((r) => { r.rest = 61 }), 1)
})

test('programmed time, without the heating', () => {
  assert.equal(totalMinutes(pilsen()), 15 + 60 + 60 + 10 + 15)
})
