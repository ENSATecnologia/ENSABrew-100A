// The equipment as the app sees it: requests with their answers, and the state kept up to date by what it sends.
// The brew belongs to the equipment. Losing the connection only stops the news.
import { applyBlock, applyBrewData, applyScreen, applyTemperature, confirmed, idleBrew, lostBrew, startBrew } from './brew.js'
import { Receiver, codeOf, encode, errorText, isError } from './protocol.js'
import { fromEquipment, LIMITS, normalize, problems, sameRecipe, toParts } from './recipe.js'
import { settingProblems } from './settings.js'

// The equipment does not listen for up to 2 s while it shows a message on the display.
const ANSWER_TIME = 4000
const TRIES = 3

export class EquipmentError extends Error {
  constructor(code, text = errorText(code)) {
    super(text)
    this.code = code
  }
}

export const initialState = () => ({
  connected: false,
  id: null,
  screen: null,
  panelInUse: false,
  recipes: [],
  settings: null,
  brew: idleBrew(),
  water: null, // { flow, liters } while the kettle is being filled
  levels: { minimum: null, maximum: null }, // null = not told yet
  powerFailAt: null,
  lastNews: 0, // last message that was not an answer
})

const FREE_SCREENS = ['Stand-By', 'Menu Principal']
const notHeard = (message) => message.typeCmd === '00' && isError(codeOf(message) ?? '')

export class Equipment {
  #link
  #receiver = new Receiver()
  #pending = null
  #turn = Promise.resolve()

  /** link: send(text), wait(ms) and now(), so that the tests run in simulated time. */
  constructor(link, state = initialState()) {
    this.#link = link
    this.state = state
  }

  receive(text) {
    for (const message of this.#receiver.push(text)) this.#message(message)
  }

  disconnected() {
    this.state.connected = false
    this.#receiver = new Receiver()
    // The equipment goes on without the phone: what was known of the step is no longer true.
    if (this.state.brew.active) lostBrew(this.state.brew)
  }

  /** Recipe of the brew in progress, kept by the phone: the equipment does not tell it during the brew. */
  restore(recipe) {
    if (!this.state.brew.active) this.state.brew.recipe = recipe
  }

  #message(message) {
    const { state } = this
    const { typeCmd, cmd } = message
    const now = this.#link.now()
    if (typeCmd !== 'CC' && !(typeCmd === 'FF' && cmd !== '2') && cmd !== '00') state.lastNews = now
    if (typeCmd === 'EE') {
      if (cmd === '00') this.#link.send(encode(message.id, 'EE', '00'))
      else if (cmd === '01') state.levels[message.port === '01' ? 'minimum' : 'maximum'] = message.state === 'HIGH'
      else if (cmd === '02') {
        applyTemperature(state.brew, message.temp)
        if (!state.brew.active && state.screen?.startsWith('Menu da Receita')) this.#startedOnPanel()
      }
      else if (cmd === '03') {
        state.water = { flow: Number(message.flow), liters: Number(message.liters) }
        if (state.brew.phase === 'unknown') state.brew.active = false
      }
      else if (cmd === '04' && message.ac === '0') state.powerFailAt = now
      else if (cmd === '05') applyBlock(state.brew, message.bloqueio)
    } else if (typeCmd === undefined && message.tela !== undefined) {
      state.screen = message.tela
      state.water = null
      applyScreen(state.brew, message.tela, message.opcao, state.recipes, now)
    } else if (typeCmd === 'FF' && cmd === '2') {
      applyBrewData(state.brew, message, now)
    } else if (this.#pending?.matches(message)) {
      this.#pending.answer = message
    }
  }

  /** One request at a time. `again` only for what can be repeated without doing it twice. */
  #request(typeCmd, cmd, fields, { again = true, accept = [], id = this.state.id } = {}) {
    const result = this.#turn.then(async () => {
      const text = encode(id ?? '', typeCmd, cmd, fields)
      const matches = (message) =>
        (message.typeCmd === typeCmd && parseInt(message.cmd, 16) === parseInt(cmd, 16)) || notHeard(message) || codeOf(message) === 'E15'
      for (let attempt = 1; ; attempt++) {
        const pending = (this.#pending = { matches, answer: null })
        await this.#link.send(text)
        for (let time = 0; time < ANSWER_TIME && !pending.answer; time += 50) await this.#link.wait(50)
        this.#pending = null
        const { answer } = pending
        if (answer && !notHeard(answer)) {
          const code = codeOf(answer)
          if (isError(code ?? '') && !accept.includes(code)) throw new EquipmentError(code)
          return answer
        }
        if (!again || attempt === TRIES) {
          if (answer) throw new EquipmentError(codeOf(answer))
          throw new EquipmentError('SILENT', 'O equipamento não respondeu. Veja se ele está ligado e perto do celular.')
        }
      }
    })
    this.#turn = result.catch(() => {})
    return result
  }

  async #waitFor(condition, ms) {
    for (let time = 0; time < ms && !condition(); time += 50) await this.#link.wait(50)
    return condition()
  }

  /** Finds the serial number, what the equipment is doing and, if it is free, the recipes and settings. */
  async connect() {
    const { state } = this
    // This request is answered whatever the "id", and with E14 while the brew does not allow it.
    const { id } = await this.#request('FF', 'FF', {}, { accept: ['E14'], id: '' })
    state.id = id
    await this.#request('CC', '00', {}, { accept: ['E14'] })
    const screen = await this.#request('FF', '03', {}, { accept: ['E14'] })
    state.lastNews = this.#link.now()
    if (codeOf(screen) === 'E14' || screen.tela === 'Void') {
      // Brewing, or filling the kettle: the data that comes next tells which one. E14 is the firmware from before
      // 28/12/2026, which after the malt does not tell the screen, not even if it is waiting for a confirmation.
      if (!state.water) state.brew.active = true
      applyBlock(state.brew, screen.bloqueio)
    } else {
      state.screen = screen.tela
      applyScreen(state.brew, screen.tela, screen.opcao, state.recipes, this.#link.now())
      applyBlock(state.brew, screen.bloqueio)
      // Reading the recipes takes the display back to the first screen: not while someone uses the panel.
      state.panelInUse = !FREE_SCREENS.includes(screen.tela)
      if (!state.brew.active && !state.panelInUse) {
        try { await this.refresh() } catch (error) { if (error.code !== 'E14') throw error }
      }
    }
    state.connected = true
  }

  async refresh() {
    await this.loadRecipes()
    await this.loadSettings()
    this.state.panelInUse = false
  }

  async loadRecipes() {
    const list = []
    for (let number = 1; number <= LIMITS.recipes; number++) {
      const answer = await this.#request('FF', '01', { receita: [number, ''] }, { accept: ['E11', 'E12'] })
      if (isError(codeOf(answer))) break
      list.push(fromEquipment(answer))
    }
    this.state.recipes = list
    return list
  }

  /** Creates a recipe (number 0) or changes the one with that number; returns its number, already read back. */
  async sendRecipe(recipe, number = 0) {
    const wrong = problems(recipe)
    if (wrong.length) throw new EquipmentError('INVALID', wrong.join(' '))
    const { name } = normalize(recipe)
    const stored = () => (number ? number : this.state.recipes.findIndex((other) => other.name === name) + 1)
    const isThere = () => stored() > 0 && this.state.recipes[stored() - 1] !== undefined && sameRecipe(this.state.recipes[stored() - 1], recipe)
    let last
    for (let attempt = 1; attempt <= TRIES; attempt++) {
      try {
        // The equipment knows the parts only by their order: a part repeated would be taken as the next one.
        // Whatever goes wrong, start again from part 1, which always begins a new recipe.
        for (const part of toParts(recipe, number)) await this.#request('CC', number ? '02' : '01', part, { again: false })
        await this.#waitFor(() => this.state.screen?.startsWith('Fim da '), 1500)
      } catch (error) {
        if (!['SILENT', 'E1', 'E2', 'E4', 'E5', 'E6'].includes(error.code)) throw error
        last = error
      }
      // Also after an error: the recipe may be there and only the answer was lost.
      await this.loadRecipes()
      if (isThere()) return stored()
    }
    throw last ?? new EquipmentError('NOT_STORED', 'A receita não ficou gravada como foi enviada. Tente de novo.')
  }

  /** The recipes change on the panel too: confirms that the number is still the recipe the user is seeing. */
  async #sameNumber(number) {
    const answer = await this.#request('FF', '01', { receita: [number, ''] })
    const expected = this.state.recipes[number - 1]
    if (expected && sameRecipe(fromEquipment(answer), expected)) return
    await this.loadRecipes()
    throw new EquipmentError('CHANGED', 'As receitas do equipamento mudaram. Confira a lista e tente de novo.')
  }

  async deleteRecipe(number) {
    await this.#sameNumber(number)
    const { name } = this.state.recipes[number - 1]
    try {
      await this.#request('CC', '03', { receita: [number, ''] }, { again: false })
    } catch (error) {
      if (error.code !== 'SILENT') throw error
    }
    await this.#link.wait(1500)
    const list = await this.loadRecipes()
    if (list.some((recipe) => recipe.name === name)) throw new EquipmentError('SILENT', 'A receita não foi apagada. Tente de novo.')
  }

  async startBrew(number) {
    await this.#sameNumber(number)
    const recipe = this.state.recipes[number - 1]
    try {
      await this.#request('CC', '04', { receita: [number, ''] }, { again: false })
    } catch (error) {
      // Without an answer it may have started: repeating is refused with E14 if so.
      if (error.code !== 'SILENT' && error.code !== 'E2') throw error
      await this.#request('CC', '04', { receita: [number, ''] }, { again: false, accept: ['E14'] })
    }
    startBrew(this.state.brew, recipe, this.#link.now())
  }

  /** The equipment does not tell when the brew starts on the panel: asks, if the last screen was the one of a recipe. */
  async #startedOnPanel() {
    const { state } = this
    const { recipe } = state.brew
    state.screen = null
    try {
      const screen = await this.#request('FF', '03', {})
      if (screen.tela === 'Void' && !state.brew.active && !state.water) startBrew(state.brew, recipe, this.#link.now())
      else if (screen.tela !== 'Void') state.screen = screen.tela
    } catch { /* the data of the step tells it later */ }
  }

  /**
   * ENTER, only while the equipment is asking. Never repeated: a second ENTER would answer the next question. With the
   * heating blocked, ENTER would turn it on again: that is only done at the equipment, by who solved the problem.
   */
  async confirm() {
    if (!this.state.brew.question || this.state.brew.blocked) return
    const { question } = this.state.brew
    await this.#request('CC', '05', { vKey: 'ENTER' }, { again: false })
    await this.#link.wait(400)
    if (this.state.brew.question === question) confirmed(this.state.brew)
  }

  async stopBrew() {
    for (let attempt = 1; attempt <= TRIES && this.state.brew.active; attempt++) {
      // ESC can be repeated: on the first screen it does nothing.
      await this.#request('CC', '05', { vKey: 'ESC' })
      await this.#waitFor(() => !this.state.brew.active, 6000)
    }
    if (this.state.brew.active) throw new EquipmentError('NOT_STOPPED', 'A brassagem não parou. Aperte ESC no equipamento.')
  }

  async loadSettings() {
    const general = await this.#request('FF', '02', {})
    const meter = await this.#request('FF', '0D', {})
    const power = await this.#request('FF', '0E', {})
    const temperature = await this.#request('FF', '0F', {})
    const pid = await this.#request('FF', '10', {})
    this.state.settings = {
      power: Number(general.pwmSetpoint),
      maxSteps: Number(general.qtdeMaxPatamar),
      brewInterval: Number(general.tempoEnvioBrassagem),
      temperatureInterval: Number(temperature.time),
      powerFailure: Number(power.time),
      meterFactor: Number(meter.calFactor),
      pid: { on: pid.status === '1', kp: Number(pid.kp), ki: Number(pid.ki), kd: Number(pid.kd) },
    }
    return this.state.settings
  }

  /** Sends only what changed, and shows what the equipment really stored. */
  async saveSettings(settings) {
    const wrong = settingProblems(settings)
    if (wrong.length) throw new EquipmentError('INVALID', wrong.join(' '))
    const now = this.state.settings
    const commands = {
      maxSteps: () => ['06', { maxPatamar: settings.maxSteps }],
      power: () => ['08', { setPWM: settings.power }],
      brewInterval: () => ['0B', { setTime: settings.brewInterval }],
      meterFactor: () => ['0D', { calFactor: settings.meterFactor, realLiters: 0 }],
      powerFailure: () => ['0E', { time: settings.powerFailure }],
      temperatureInterval: () => ['0F', { time: settings.temperatureInterval }],
      pid: () => ['10', { status: settings.pid.on ? 1 : 0, kp: settings.pid.kp, ki: settings.pid.ki, kd: settings.pid.kd }],
    }
    for (const [key, command] of Object.entries(commands)) {
      if (JSON.stringify(settings[key]) !== JSON.stringify(now[key])) await this.#request('CC', ...command())
    }
    return this.loadSettings()
  }
}
