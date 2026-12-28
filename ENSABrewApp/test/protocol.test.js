import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MAX_PACKET, Receiver, codeOf, encode, errorText } from '../src/core/protocol.js'
import { toParts } from '../src/core/recipe.js'

const pretty = (message) => JSON.stringify(message, null, 2).replaceAll('\n', '\r\n')
const message = (extra) => ({ header: '4E', product: '0002', type: 'D002', id: '1020ABC01', ...extra })

test('messages of the equipment arrive in pieces and stuck together', () => {
  const receiver = new Receiver()
  const text = pretty(message({ typeCmd: 'EE', cmd: '02', temp: '25.00' })) + pretty(message({ typeCmd: 'EE', cmd: '00' }))
  const received = []
  for (let i = 0; i < text.length; i += 7) received.push(...receiver.push(text.slice(i, i + 7)))
  assert.deepEqual(received.map((m) => m.cmd), ['02', '00'])
})

test('a message cut in the middle does not take the next one with it', () => {
  const receiver = new Receiver()
  const good = pretty(message({ typeCmd: 'EE', cmd: '02', temp: '30.00' }))
  assert.deepEqual(receiver.push(good.slice(40)), [])
  assert.equal(receiver.push(good.slice(0, 60)).length, 0)
  assert.equal(receiver.push(good)[0].temp, '30.00')
})

test('messages of other equipment and noise are ignored', () => {
  const receiver = new Receiver()
  assert.deepEqual(receiver.push('xx{"a":1}{not json}' + JSON.stringify({ header: '4E', product: '0001' })), [])
  assert.ok(receiver.push('{' + 'x'.repeat(20000)).length === 0 && receiver.text.length < 5000)
})

test('every message fits the memory of the equipment, also the largest recipe', () => {
  const twelve = 'ABCDEFGHIJKL'
  const parts = toParts({
    name: twelve,
    steps: Array.from({ length: 10 }, () => ({ temperature: 100, minutes: 300 })),
    boil: { temperature: 100, minutes: 500 },
    additions: Array.from({ length: 5 }, () => ({ name: twelve, grams: 500, minutes: 255 })),
    whirlpools: [60, 60],
    rest: 60,
  }, 5)
  for (const part of parts) assert.ok(encode('1020ABC01', 'CC', '01', part).length <= MAX_PACKET)
  assert.throws(() => encode('1', 'CC', '01', { receita: 'x'.repeat(600) }))
  assert.throws(() => encode('1', 'CC', '01', { receita: [0, 'a}b'] }), /one "}"/)
})

test('codes', () => {
  assert.equal(codeOf(message({ code: ['E14'] })), 'E14')
  assert.equal(codeOf(message({})), null)
  assert.match(errorText('E10'), /5 receitas/)
  assert.match(errorText('E99'), /E99/)
})
