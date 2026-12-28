// The app against the equipment. Runs on the simulator and, with BREW_FIRMWARE (path of the program built by
// ENSATestBench), also on the real firmware: both must behave the same for the app.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Equipment } from '../src/core/equipment.js'
import { describe as describeBrew } from '../src/core/brew.js'
import { Receiver } from '../src/core/protocol.js'
import { Simulator } from '../src/core/simulator.js'
import { FirmwareProcess } from './firmware.js'

const PORTS = [['simulator', () => new Simulator()]]
if (process.env.BREW_FIRMWARE) PORTS.push(['firmware', () => new FirmwareProcess(process.env.BREW_FIRMWARE)])

const recipe = (name = 'Pilsen') => ({
  name,
  steps: [{ temperature: 45, minutes: 2 }, { temperature: 60, minutes: 2 }],
  boil: { temperature: 97, minutes: 5 },
  additions: [{ name: 'Saaz', grams: 20, minutes: 1 }, { name: 'Magnum', grams: 15, minutes: 3 }, { name: 'Irish', grams: 2, minutes: 1 }],
  whirlpools: [1],
  rest: 1,
})

/** What the firmware before 28/12/2026 would have sent, during a brew with the malt in. */
const olderFirmware = (text) => new Receiver().push(text)
  .filter(({ typeCmd, cmd, tela }) => !(typeCmd === 'EE' && cmd === '05') && (typeCmd !== undefined || tela !== 'Iniciar Descanso?'))
  .map((message) => (message.typeCmd === 'FF' && message.cmd === '03' ? { ...message, tela: undefined, opcao: undefined, bloqueio: undefined, code: ['E14'] } : message))
  .map((message) => JSON.stringify(message)).join('')

/** Phone and equipment, both in simulated time. `damage` changes or drops what the phone sends. */
class Bench {
  constructor(port) {
    this.port = port
    this.time = 0
    this.sent = []
    this.keepAlives = 0
    this.damage = (text) => text
    this.open()
  }

  open(state) {
    this.phone = new Equipment({
      send: (text) => {
        this.sent.push(JSON.parse(text))
        const arriving = this.damage(text)
        return arriving ? this.port.send(arriving) : undefined
      },
      wait: (ms) => this.run(ms),
      now: () => this.time,
    }, state)
    this.port.onData = (text) => {
      this.keepAlives += /"typeCmd": *"EE", *"cmd": *"00"/.test(text.replace(/\s+/g, ' '))
      this.phone.receive(this.older ? olderFirmware(text) : text)
    }
  }

  close() { this.port.onData = () => {} }

  async run(ms) {
    while (ms > 0) {
      const step = Math.min(ms, 250)
      this.time += step
      await this.port.run(step)
      ms -= step
    }
  }

  async until(condition, seconds, what) {
    for (let i = 0; i < seconds * 2; i++) {
      if (condition()) return
      await this.run(500)
    }
    assert.fail(`never happened: ${what}. ${JSON.stringify(this.phone.state.brew)}`)
  }
  async question(kind, seconds) {
    await this.until(() => this.phone.state.brew.question?.kind === kind, seconds, `question ${kind}`)
  }
}

for (const [name, create] of PORTS) {
  const scenario = (title, body) => test(`${name}: ${title}`, async () => {
    const bench = new Bench(create())
    try {
      await bench.run(3000)
      await body(bench, bench.phone.state)
    } finally { bench.port.close?.() }
  })
  const rejects = (promise, code) => assert.rejects(promise, (error) => { assert.equal(error.code, code); return true })

  scenario('connects by itself, without typing the serial number', async (bench, state) => {
    await bench.phone.connect()
    assert.equal(state.id, '1020ABC01')
    assert.equal(state.connected, true)
    assert.deepEqual(state.recipes, [])
    assert.equal(state.settings.power, 95)
    assert.equal(state.brew.active, false)
    await bench.until(() => state.brew.temperature === 25, 40, 'temperature on standby')
  })

  scenario('nobody there: says so instead of waiting forever', async (bench) => {
    bench.damage = () => null
    await rejects(bench.phone.connect(), 'SILENT')
  })

  scenario('sends, edits and deletes recipes', async (bench, state) => {
    await bench.phone.connect()
    assert.equal(await bench.phone.sendRecipe(recipe()), 1)
    assert.equal(await bench.phone.sendRecipe(recipe('Weiss')), 2)
    assert.deepEqual(state.recipes.map((r) => r.name), ['Pilsen', 'Weiss'])
    assert.deepEqual(state.recipes[0].additions.map((a) => a.name), ['Magnum', 'Saaz', 'Irish'])
    const edited = { ...recipe('Weiss 2'), rest: 7, additions: [] }
    assert.equal(await bench.phone.sendRecipe(edited, 2), 2)
    assert.equal(state.recipes[1].name, 'Weiss 2')
    assert.equal(state.recipes[1].rest, 7)
    assert.equal(state.recipes[1].additions.length, 0)
    await rejects(bench.phone.sendRecipe(recipe('Pilsen')), 'E13')
    await rejects(bench.phone.sendRecipe(recipe('Pilsen'), 2), 'E13')
    await bench.phone.deleteRecipe(1)
    assert.deepEqual(state.recipes.map((r) => r.name), ['Weiss 2'])
  })

  scenario('the sixth recipe is refused and the five stay as they were', async (bench, state) => {
    await bench.phone.connect()
    for (let i = 1; i <= 5; i++) await bench.phone.sendRecipe(recipe('R' + i))
    await rejects(bench.phone.sendRecipe(recipe('R6')), 'E10')
    await bench.phone.loadRecipes()
    assert.deepEqual(state.recipes.map((r) => r.name), ['R1', 'R2', 'R3', 'R4', 'R5'])
  })

  scenario('a wrong recipe does not even leave the phone', async (bench) => {
    await bench.phone.connect()
    const before = bench.sent.length
    await rejects(bench.phone.sendRecipe({ ...recipe(), rest: 99 }), 'INVALID')
    assert.equal(bench.sent.length, before)
  })

  for (const lost of [1, 2, 3]) {
    scenario(`part ${lost} of the recipe lost on the way: the right recipe is stored, only once`, async (bench, state) => {
      await bench.phone.connect()
      let part = 0
      bench.damage = (text) => (text.includes('"cmd":"01"') && text.includes('"CC"') && ++part === lost ? null : text)
      await bench.phone.sendRecipe(recipe())
      assert.equal(state.recipes.length, 1)
      assert.equal(state.recipes[0].whirlpools[0], 1)
      assert.equal(state.recipes[0].additions.length, 3)
    })
    scenario(`part ${lost} of the recipe cut in the middle: the right recipe is stored, only once`, async (bench, state) => {
      await bench.phone.connect()
      let part = 0
      bench.damage = (text) => (text.includes('"cmd":"01"') && text.includes('"CC"') && ++part === lost ? text.slice(0, 64) : text)
      await bench.phone.sendRecipe(recipe())
      assert.equal(state.recipes.length, 1)
      assert.equal(state.recipes[0].rest, 1)
      assert.equal(state.recipes[0].additions.length, 3)
    })
  }

  scenario('whole brew: each question comes with what to do, and the end is noticed', async (bench, state) => {
    await bench.phone.connect()
    await bench.phone.sendRecipe(recipe())
    await bench.phone.startBrew(1)
    assert.equal(state.brew.active, true)
    assert.equal(describeBrew(state.brew).target, 45)
    await bench.until(() => state.brew.temperature > 30, 120, 'heating followed')
    assert.equal(state.brew.counting, false)
    await bench.question('malt', 400)
    await bench.run(20000)
    assert.equal(state.brew.question.kind, 'malt')
    await bench.phone.confirm()
    await bench.until(() => state.brew.counting && !state.brew.question, 10, 'step 1 counting')
    assert.equal(state.brew.step, 1)
    assert.ok(state.brew.remaining > 60 && state.brew.remaining <= 120)
    await bench.until(() => state.brew.step === 2 && !state.brew.counting, 200, 'heating to step 2')
    assert.equal(state.brew.paused, false)
    assert.equal(describeBrew(state.brew).target, 60)
    await bench.question('boil', 600)
    await bench.phone.confirm()
    await bench.until(() => state.brew.phase === 'boil' && !state.brew.question, 10, 'heating to the boil')
    assert.equal(state.brew.counting, false)
    await bench.until(() => state.brew.counting, 900, 'boil counting')
    assert.equal(state.brew.paused, false)
    assert.ok(Math.abs(describeBrew(state.brew).phaseRemaining - 300) < 8)
    assert.match(describeBrew(state.brew).next, /Magnum/)
    await bench.question('addition', 200)
    assert.match(state.brew.question.text, /15 g de Magnum/)
    await bench.phone.confirm()
    await bench.until(() => !state.brew.question, 10, 'back to the boil')
    assert.match(describeBrew(state.brew).next, /Saaz/)
    // Two additions at the same minute: the equipment asks the second without telling the app.
    await bench.question('addition', 200)
    assert.match(state.brew.question.text, /20 g de Saaz/)
    await bench.phone.confirm()
    await bench.run(3000)
    assert.match(state.brew.question.text, /2 g de Irish/)
    await bench.phone.confirm()
    await bench.until(() => !state.brew.question, 10, 'boil after the last addition')
    await bench.question('whirlpool', 200)
    await bench.phone.confirm()
    await bench.until(() => state.brew.phase === 'whirlpool' && state.brew.counting, 10, 'whirlpool')
    await bench.until(() => {
      assert.equal(describeBrew(state.brew).title, state.brew.phase === 'rest' ? 'Descanso' : 'Whirlpool 1')
      return state.brew.phase === 'rest' && state.brew.counting
    }, 90, 'rest')
    await bench.until(() => !state.brew.active, 90, 'end')
    assert.equal(state.brew.result, 'done')
  })

  scenario('the brew goes on without the phone, and the phone finds it again', async (bench, state) => {
    await bench.phone.connect()
    await bench.phone.sendRecipe(recipe())
    await bench.phone.startBrew(1)
    await bench.question('malt', 400)
    await bench.phone.confirm()
    await bench.until(() => state.brew.counting, 10, 'step 1 counting')
    const known = state.brew.recipe
    bench.phone.disconnected()
    bench.close()
    assert.equal(state.connected, false)
    // More than the keep alive takes to give up on the app.
    await bench.run(150000)
    bench.open()
    bench.phone.restore(known)
    await bench.phone.connect()
    const now = bench.phone.state
    assert.equal(now.id, '1020ABC01')
    assert.equal(now.brew.active, true)
    // Heating to step 2: the equipment tells only the temperature, and the step when its time starts.
    await bench.until(() => now.brew.temperature > 45, 5, 'temperature after reconnecting')
    assert.equal(now.brew.paused, false)
    await bench.until(() => now.brew.step === 2 && now.brew.counting, 200, 'step 2 followed after reconnecting')
    assert.equal(describeBrew(now.brew).target, 60)
    await rejects(bench.phone.sendRecipe(recipe('Outra')), 'E14')
    await rejects(bench.phone.loadSettings(), 'E14')
    assert.equal(now.brew.active, true)
  })

  // Leaves the brew at `kind`, which came after `confirm` answers, with the phone gone; returns the recipe the phone keeps.
  const leaveAt = async (bench, state, kind, answers) => {
    await bench.phone.connect()
    await bench.phone.sendRecipe(recipe())
    await bench.phone.startBrew(1)
    for (const answer of answers) {
      await bench.question(answer, 1200)
      await bench.phone.confirm()
      await bench.run(3000)
    }
    await bench.question(kind, 1200)
    const known = state.brew.recipe
    bench.phone.disconnected()
    bench.close()
    await bench.run(100000)
    return known
  }

  scenario('found again at a question after the malt: the phone tells which one, and confirms it', async (bench, state) => {
    const known = await leaveAt(bench, state, 'boil', ['malt'])
    bench.open()
    bench.phone.restore(known)
    await bench.phone.connect()
    const now = bench.phone.state
    assert.equal(now.brew.question.kind, 'boil')
    assert.equal(now.brew.recipe.name, 'Pilsen')
    await bench.phone.confirm()
    await bench.until(() => now.brew.phase === 'boil' && !now.brew.question, 10, 'heating to the boil')
    assert.equal(now.brew.active, true)
  })

  scenario('found again at the second addition of the same minute: names it and keeps the recipe', async (bench, state) => {
    // The second one of the same minute is asked without a message: only who asks knows it.
    const known = await leaveAt(bench, state, 'addition', ['malt', 'boil', 'addition'])
    await bench.port.press('ENTER')
    bench.open()
    bench.phone.restore(known)
    await bench.phone.connect()
    const now = bench.phone.state
    assert.match(now.brew.question.text, /2 g de Irish/)
    assert.equal(now.brew.addition, 2)
    assert.equal(now.brew.recipe.name, 'Pilsen')
    await bench.phone.confirm()
    await bench.question('whirlpool', 200)
    assert.equal(now.brew.recipe.name, 'Pilsen')
  })

  scenario('older firmware, which does not tell the question after the malt: follows the brew as before', async (bench, state) => {
    const known = await leaveAt(bench, state, 'boil', ['malt'])
    bench.older = true
    bench.open()
    bench.phone.restore(known)
    await bench.phone.connect()
    const now = bench.phone.state
    assert.equal(now.connected, true)
    assert.equal(now.brew.active, true)
    assert.equal(now.brew.question, null)
    await bench.port.press('ENTER')
    await bench.until(() => now.brew.temperature > 50, 20, 'temperature of the boil')
  })

  scenario('the link drops for a moment with the app open: no false alarm', async (bench, state) => {
    await bench.phone.connect()
    await bench.phone.sendRecipe(recipe())
    await bench.phone.startBrew(1)
    await bench.question('malt', 400)
    await bench.phone.confirm()
    await bench.until(() => state.brew.counting, 10, 'step 1 counting')
    const receive = bench.port.onData
    bench.phone.disconnected()
    bench.close()
    await bench.run(130000)
    bench.port.onData = receive
    await bench.phone.connect()
    await bench.run(5000)
    assert.equal(state.brew.active, true)
    assert.equal(state.brew.paused, false)
    assert.equal(state.brew.recipe.name, 'Pilsen')
  })

  scenario('heating blocked: tells why, also to a phone that connects then, and clears', async (bench, state) => {
    await bench.phone.connect()
    assert.equal(state.brew.blocked, null)
    await bench.phone.sendRecipe(recipe())
    await bench.phone.startBrew(1)
    await bench.run(20000)
    // Still heating, when no time is counted and the time alone would not show anything.
    await bench.port.set('level1', false)
    await bench.until(() => state.brew.blocked === 'level', 10, 'empty kettle told')
    await bench.run(5000)
    assert.equal(state.brew.blocked, 'level')
    await bench.port.set('level1', true)
    await bench.run(3000)
    await bench.port.press('ENTER')
    await bench.until(() => state.brew.blocked === null, 5, 'free after ENTER')
    await bench.question('malt', 400)
    await bench.phone.confirm()
    await bench.until(() => state.brew.counting, 10, 'step 1 counting')
    const known = state.brew.recipe
    bench.phone.disconnected()
    assert.equal(state.brew.blocked, null)
    bench.close()
    await bench.port.set('sensorLoose', true)
    await bench.run(100000)
    bench.open()
    bench.phone.restore(known)
    await bench.phone.connect()
    const now = bench.phone.state
    assert.equal(now.brew.active, true)
    assert.equal(now.brew.blocked, 'sensor')
    await bench.port.set('sensorLoose', false)
    await bench.run(3000)
    await bench.port.press('ENTER')
    await bench.until(() => now.brew.blocked === null && now.brew.counting, 10, 'counting again')
    assert.equal(now.brew.step, 1)
  })

  scenario('blocked at the end of a step: the step does not change in the phone', async (bench, state) => {
    await bench.phone.connect()
    await bench.phone.sendRecipe(recipe())
    await bench.phone.startBrew(1)
    await bench.question('malt', 400)
    await bench.phone.confirm()
    await bench.until(() => state.brew.counting && state.brew.remaining <= 5, 130, 'end of step 1')
    await bench.port.set('level1', false)
    await bench.until(() => state.brew.blocked === 'level', 10, 'empty kettle told')
    await bench.run(5000)
    // The step may have ended in the 2 s that the level takes.
    const { step } = state.brew
    await bench.port.set('level1', true)
    await bench.run(3000)
    await bench.port.press('ENTER')
    await bench.run(2000)
    assert.equal(state.brew.blocked, null)
    await bench.until(() => state.brew.step === 2 && state.brew.counting, 300, 'step 2 counting')
    assert.ok(step <= 2)
  })

  scenario('blocked while an addition is asked: the phone does not answer in the place of the ENTER that continues', async (bench, state) => {
    await bench.phone.connect()
    await bench.phone.sendRecipe(recipe())
    await bench.phone.startBrew(1)
    for (const kind of ['malt', 'boil']) {
      await bench.question(kind, 1200)
      await bench.phone.confirm()
    }
    await bench.question('addition', 1200)
    await bench.port.set('sensorLoose', true)
    await bench.until(() => state.brew.blocked === 'sensor', 10, 'loose sensor told')
    await bench.port.set('sensorLoose', false)
    await bench.run(3000)
    const before = bench.sent.length
    await bench.phone.confirm()
    assert.equal(bench.sent.length, before)
    assert.equal(state.brew.blocked, 'sensor')
    await bench.port.press('ENTER')
    await bench.until(() => state.brew.blocked === null, 5, 'free after ENTER')
    assert.match(state.brew.question.text, /15 g de Magnum/)
    await bench.phone.confirm()
    await bench.until(() => !state.brew.question, 10, 'back to the boil')
    assert.equal(state.brew.addition, 1)
  })

  scenario('recipe without whirlpool: the phone asks before the rest, and confirms it', async (bench, state) => {
    await bench.phone.connect()
    await bench.phone.sendRecipe({ ...recipe(), additions: [], whirlpools: [] })
    await bench.phone.startBrew(1)
    for (const kind of ['malt', 'boil']) {
      await bench.question(kind, 1200)
      await bench.phone.confirm()
    }
    await bench.question('rest', 1500)
    await bench.run(20000)
    assert.equal(state.brew.question.kind, 'rest')
    await bench.phone.confirm()
    await bench.until(() => state.brew.phase === 'rest' && state.brew.counting && !state.brew.question, 10, 'rest')
    await bench.until(() => !state.brew.active, 90, 'end')
    assert.equal(state.brew.result, 'done')
  })

  if (name === 'firmware') scenario('temperature that does not rise: tells why', async (bench, state) => {
    await bench.phone.connect()
    await bench.phone.sendRecipe(recipe())
    await bench.phone.startBrew(1)
    await bench.port.set('heating', 0)
    await bench.until(() => state.brew.blocked, 700, 'blocked')
    assert.equal(state.brew.blocked, 'rise')
  })

  scenario('older firmware: heating blocked appears as time stopped, and clears', async (bench, state) => {
    await bench.phone.connect()
    await bench.phone.sendRecipe(recipe())
    await bench.phone.startBrew(1)
    await bench.question('malt', 400)
    await bench.phone.confirm()
    await bench.until(() => state.brew.counting, 10, 'step 1 counting')
    bench.older = true
    await bench.port.set('level1', false)
    await bench.until(() => state.brew.paused, 10, 'stopped without liquid')
    assert.equal(state.brew.blocked, null)
    assert.equal(state.levels.minimum, false)
    await bench.port.set('level1', true)
    await bench.run(2000)
    assert.equal(state.brew.paused, true)
    await bench.port.press('ENTER')
    await bench.until(() => !state.brew.paused, 5, 'continues after ENTER on the equipment')
    await bench.port.set('sensorLoose', true)
    await bench.until(() => state.brew.sensorFault, 10, 'loose sensor')
    assert.equal(state.brew.temperature, null)
  })

  scenario('stopping the brew needs no trip to the equipment', async (bench, state) => {
    await bench.phone.connect()
    await bench.phone.sendRecipe(recipe())
    await bench.phone.startBrew(1)
    await bench.run(20000)
    await bench.phone.stopBrew()
    assert.equal(state.brew.active, false)
    assert.equal(state.brew.result, 'stopped')
    await bench.phone.startBrew(1)
    await bench.question('malt', 400)
    await bench.phone.confirm()
    await bench.until(() => state.brew.counting, 10, 'step 1 counting')
    let first = true
    bench.damage = (text) => (text.includes('ESC') && first ? (first = false, null) : text)
    await bench.phone.stopBrew()
    assert.equal(state.brew.active, false)
  })

  scenario('settings are saved, and read back from the equipment', async (bench, state) => {
    await bench.phone.connect()
    const change = { power: 80, maxSteps: 9, brewInterval: 2, temperatureInterval: 5, powerFailure: 10, meterFactor: 4.8, pid: { on: true, kp: 1.5, ki: 2.5, kd: 3.5 } }
    await bench.phone.saveSettings({ ...state.settings, ...change })
    assert.deepEqual(state.settings, change)
    const before = bench.sent.length
    await rejects(bench.phone.saveSettings({ ...state.settings, power: 5 }), 'INVALID')
    await rejects(bench.phone.saveSettings({ ...state.settings, brewInterval: 0 }), 'INVALID')
    assert.equal(bench.sent.length, before)
  })

  if (name === 'firmware') scenario('a brew started on the panel is followed from the beginning, with its recipe', async (bench, state) => {
    await bench.phone.connect()
    await bench.phone.sendRecipe(recipe())
    for (const key of ['ENTER', 'ENTER', 'DOWN', 'ENTER', 'DOWN', 'DOWN', 'ENTER']) await bench.port.press(key)
    await bench.until(() => state.brew.active, 30, 'brew noticed')
    assert.equal(state.brew.phase, 'mash')
    assert.equal(describeBrew(state.brew).target, 45)
    await bench.question('malt', 400)
    assert.equal(state.brew.recipe.name, 'Pilsen')
  })

  if (name === 'firmware') scenario('connected while the kettle is being filled: shows the water, not a brew', async (bench, state) => {
    for (const key of ['ENTER', 'DOWN', 'DOWN', 'ENTER', 'UP', 'ENTER']) await bench.port.press(key)
    await bench.phone.connect()
    await bench.until(() => state.water, 5, 'water')
    assert.equal(state.brew.active, false)
  })

  scenario('answers the keep alive for as long as the phone is there', async (bench) => {
    await bench.phone.connect()
    bench.keepAlives = 0
    await bench.run(250000)
    assert.ok(bench.keepAlives >= 3, `${bench.keepAlives} in 250 s`)
  })

  scenario('someone using the panel is not interrupted by the reading of the recipes', async (bench, state) => {
    await bench.phone.connect()
    await bench.phone.sendRecipe(recipe())
    await bench.port.press('ENTER')
    await bench.port.press('ENTER')
    await bench.run(500)
    assert.equal(state.screen, 'Menu Receitas')
    bench.sent.length = 0
    await bench.phone.connect()
    assert.equal(state.panelInUse, true)
    assert.ok(!bench.sent.some((m) => m.typeCmd === 'FF' && m.cmd === '01'))
    assert.equal(state.screen, 'Menu Receitas')
  })
}
