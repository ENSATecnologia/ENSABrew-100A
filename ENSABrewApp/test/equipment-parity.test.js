// The simulator must send the same messages as the real firmware, in the same order and at the same time.
// Needs BREW_FIRMWARE (ENSATestBench, projects/ENSABrew-100A/run_app.py).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { encode, Receiver } from '../src/core/protocol.js'
import { toParts } from '../src/core/recipe.js'
import { Simulator } from '../src/core/simulator.js'
import { FirmwareProcess } from './firmware.js'

const ID = '1020ABC01'
const recipe = {
  name: 'Pilsen', steps: [{ temperature: 45, minutes: 2 }, { temperature: 60, minutes: 2 }], boil: { temperature: 97, minutes: 5 },
  additions: [{ name: 'Lupulo', grams: 15, minutes: 3 }, { name: 'B', grams: 2, minutes: 3 }], whirlpools: [1, 1], rest: 1,
}
const [one, two, three] = toParts(recipe, 0)
const send = (type, cmd, fields, seconds = 1) => ['send', encode(ID, type, cmd, fields), seconds]
const enter = (seconds) => send('CC', '05', { vKey: 'ENTER' }, seconds)
const first = { receita: [1, ''] }

const SCRIPT = [
  send('CC', '0F', { time: 15 }, 0.5),
  send('FF', '01', first), send('CC', '00'), send('CC', '03', first), send('CC', '04', first), send('CC', '02', { ...one, receita: [1, 'X'] }),
  send('CC', '01', one), send('CC', '01', two), send('CC', '01', three, 4),
  send('CC', '01', one), send('CC', '01', { ...one, receita: [0, 'Y'], minFervura: 4 }), send('CC', '01', two), send('CC', '02', { ...one, receita: [2, 'Y'] }),
  send('FF', '01', first), send('FF', '01', { receita: [2, ''] }),
  send('FF', '02'), send('FF', '0D'), send('FF', '0E'), send('FF', '0F'), send('FF', '10'), send('FF', '77'), send('99', '00'),
  send('CC', '08', { setPWM: 75 }), send('CC', '08', { setPWM: 5 }), send('CC', '06', { maxPatamar: 11 }), send('CC', '0B', { setTime: 1 }),
  send('CC', '0D', { calFactor: 0.5, realLiters: 0 }), send('CC', '0E', { time: 0 }), send('FF', '03'),
  ['send', '{"header":"4E","product":"0002","id":"OUTRO","typeCmd":"CC","cmd":"00"}', 1],
  ['send', '{"header":"4E","product":"0002","id":}', 1],
  send('CC', '04', first, 10), send('FF', '03'), send('FF', '01', first), send('FF', '02', {}, 200),
  enter(5), ['level1', false, 9], ['level1', true, 4], enter(5), ['sensorLoose', true, 9], ['sensorLoose', false, 4], enter(5),
  send('FF', 'FF'), send('CC', '00'), send('FF', '03', {}, 440), enter(500),
  enter(1), enter(300), enter(260),
  send('CC', '04', first, 9), send('CC', '05', { vKey: 'ESC' }, 9), send('CC', '03', first, 80),
]

/** One line for each different message, with its time, and how many temperatures came after each action. */
async function transcript(port) {
  const receiver = new Receiver()
  const lines = []
  const temperatures = []
  let time = 0
  port.onData = (text) => {
    for (const { header, product, type, id, ...rest } of receiver.push(text)) {
      const { temp, pwm, tempo, restante, proximo, speed, time: _, ...fixed } = rest
      // They come between the others, a second earlier or later: counted apart.
      if (rest.typeCmd === 'EE' && rest.cmd === '02' && temp !== 'nan') {
        temperatures.push(temperatures.pop() + 1)
        continue
      }
      const line = JSON.stringify({ fields: Object.keys(rest).join(), pwm, ...fixed })
      if (lines.at(-1).line !== line) lines.push({ time, line })
    }
  }
  const run = async (seconds) => { for (let i = 0; i < seconds * 4; i++, time += 0.25) await port.run(250) }
  for (const [action, value, seconds] of SCRIPT) {
    lines.push({ time, line: `>> ${action} ${value}` })
    temperatures.push(0)
    await (action === 'send' ? port.send(value) : port.set(action, value))
    await run(seconds)
  }
  port.close?.()
  return { lines, temperatures }
}

test('the simulator sends what the firmware sends', { skip: !process.env.BREW_FIRMWARE && 'BREW_FIRMWARE not set' }, async () => {
  const real = await transcript(new FirmwareProcess(process.env.BREW_FIRMWARE))
  const simulated = await transcript(new Simulator())
  assert.deepEqual(simulated.lines.map((item) => item.line), real.lines.map((item) => item.line))
  assert.ok(real.lines.length > 100, `${real.lines.length} messages`)
  const late = Math.max(...real.lines.map((item, i) => Math.abs(item.time - simulated.lines[i].time)))
  // Each 2 s message on the display runs whole inside one step of the firmware program, so its clock gets ahead of this one.
  assert.ok(late <= 10, `largest difference in time: ${late} s`)
  real.temperatures.forEach((count, i) => assert.ok(Math.abs(count - simulated.temperatures[i]) <= 5, `${SCRIPT[i]}: ${count} and ${simulated.temperatures[i]} temperatures`))
})
