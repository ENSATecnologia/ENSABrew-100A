// ENSABrew-100A for tests and for the demonstration, without the equipment. It follows the firmware
// (ENSABrewFirmware/ATMEL/ENSABrew): same answers, same silences and same screens. The suite in test/equipment.test.js
// runs on it and on the real firmware. Only the first two menus of the panel exist here.
const STEP = 50
const TICK = STEP / 1000
const SERIAL_BUFFER = 64 // what fits in the serial port while the equipment shows a message and does not read
const PACKET = 511
const FREE_IN_BREW = [0x00, 0x05, 0x0c, 0x0d, 0x0e, 0x0f]
const HEATING = ['MASH', 'BOIL', 'ADDITION']
const PROCESS = ['START', 'MALT', 'MASH', 'ASK_BOIL', 'START_BOIL', 'BOIL', 'ADDITION', 'ASK_WHIRLPOOL', 'START_WHIRLPOOL', 'WHIRLPOOL', 'ASK_REST', 'START_REST', 'REST']
const SCREENS = {
  STANDBY: 'Stand-By', MENU: 'Menu Principal', RECIPES: 'Menu Receitas', MALT: 'Derrubar Malte?', ASK_BOIL: 'Iniciar Fervura?',
  ADDITION: 'Colocar Adicao?', ASK_WHIRLPOOL: 'Iniciar Whirpool?', ASK_REST: 'Iniciar Descanso?',
}

const clock = (seconds) => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
const between = (list, size, min, max) => Array.isArray(list) && list.length === size && list.every((value) => value >= min && value <= max)
const integer = (value) => Math.trunc(Number(value)) || 0

export class Simulator {
  onData = () => {}
  time = 0
  id = '1020ABC01'
  recipes = []
  settings = { maxSteps: 7, power: 95, brewInterval: 1, powerFailure: 0, temperatureInterval: 15, meterFactor: 4.5, pid: { status: 0, kp: 2, ki: 5, kd: 1 } }
  kettle = 25
  heating = 8 // C per minute at full power
  temperature = 25
  inputs = { level1: true, level2: false, sensorLoose: false, ac: true }

  constructor(options = {}) {
    Object.assign(this, options)
    this.temperature = this.kettle
    this.samples = Array(15).fill(this.kettle)
    this.state = this.shown = 'STANDBY'
    this.option = ''
    this.input = ''
    this.packet = ''
    this.keys = []
    this.pwm = 0
    this.element = 0
    this.temperatureTimer = this.settings.temperatureInterval - 9 // already on for some seconds
    this.keepAlive = this.waitAlive = 0
    this.powerTimer = 0
    this.fault = null // '1' sensor, '3' empty kettle; the temperature that does not rise ('2') only exists in the firmware
    this.told = null
    this.parts = 0
    this.levels = { level1: this.inputs.level1, level2: this.inputs.level2 }
    this.dryTime = 0
    this.looseTime = 0
    this.#clearTimes()
    this.counting = false
    this.dataTimer = 0
  }

  send(text) { this.input += text }
  press(key) { this.keys.push(key); this.run(400) }
  set(name, value) {
    if (name in this.inputs) this.inputs[name] = Boolean(value)
    else this[name] = value
  }

  run(ms) {
    for (let done = 0; done < ms; done += STEP) this.#step()
  }

  #step() {
    this.time += STEP
    this.kettle = Math.min(100, this.kettle + ((this.heating * this.element) / 100 - (this.kettle - 25) * 0.004) * (TICK / 60))
    if (this.time % 1000 === 0) this.#second()
    if (this.time % 500 === 0) this.#sensor()
    if (this.time < this.blockedUntil) return
    if (this.blockedUntil) {
      this.input = this.input.slice(0, SERIAL_BUFFER)
      this.blockedUntil = 0
    }
    this.#machine(this.keys.shift())
    if (this.time < this.blockedUntil) return
    this.#display()
    this.#serial()
    this.#temperatureNews()
    this.#safety()
    this.#ports()
    if (this.told !== this.fault) {
      this.told = this.fault
      this.#answer('EE', '05', { bloqueio: this.fault ?? '0' })
    }
    if (this.sendAlive) {
      this.sendAlive = false
      this.waitAlive = 10
      this.#answer('EE', '00')
    }
  }

  #second() {
    if (this.counting) {
      this.elapsed++
      this.since++
      this.dataTimer = (this.dataTimer + 255) % 256
      if (this.dataTimer === 0) {
        this.dataDue = true
        this.dataTimer = this.settings.brewInterval
      }
    }
    if (this.keepAlive && --this.keepAlive === 0) this.sendAlive = true
    if (this.waitAlive) this.waitAlive--
    if (this.settings.temperatureInterval && this.temperatureTimer) this.temperatureTimer--
    if (this.settings.powerFailure && !this.inputs.ac && --this.powerTimer <= 0) {
      this.powerTimer = this.settings.powerFailure
      this.#answer('EE', '04', { ac: '0' })
    }
  }

  #sensor() {
    this.looseTime = this.inputs.sensorLoose ? this.looseTime + 1 : 0
    if (this.inputs.sensorLoose) {
      if (this.looseTime >= 4) this.temperature = NaN
      return
    }
    if (Number.isNaN(this.temperature)) this.samples.fill(this.kettle)
    this.samples = [this.kettle, ...this.samples.slice(0, -1)]
    this.temperature = this.samples.reduce((a, b) => a + b) / this.samples.length
  }

  // ---- Messages -----------------------------------------------------------------------------------------------------

  #write(fields) {
    this.onData(JSON.stringify({ header: '4E', product: '0002', type: 'D002', ...fields }, null, 2).replaceAll('\n', '\r\n'))
  }
  #answer(typeCmd, cmd, fields = {}) { this.#write({ id: this.id, typeCmd, cmd, ...fields }) }
  #code(type, cmd, code) { this.#answer(hex(type), hex(cmd), { code: [code] }) }
  #setOption() {
    if (this.state === 'STANDBY' || this.state === 'MALT' || this.state === 'ASK_BOIL' || this.state === 'ASK_WHIRLPOOL' || this.state === 'ASK_REST') this.option = null
    if (this.state === 'MENU') this.option = 'Escolhe Receita'
    if (this.state === 'RECIPES') this.option = 'Voltar'
    if (this.state === 'ADDITION') {
      const { name, grams } = this.recipe.additions[this.addition]
      this.option = `${grams.toFixed(2)}g - ${name}`
    }
  }
  #screen(status) {
    const tela = status?.screen ?? SCREENS[this.state]
    if (!tela) return
    this.#setOption()
    this.#write({ id: this.id, tela, ...(this.option !== null ? { opcao: this.option } : {}), ...(status ? { status: status.text } : {}) })
  }
  #display() {
    if (this.fault) return
    if (this.shown !== this.state) this.#screen()
    this.shown = this.state
  }

  #serial() {
    while (this.input) {
      const char = this.input[0]
      this.input = this.input.slice(1)
      if (char !== '{' && !this.packet) continue
      this.packet = this.packet.length >= PACKET ? '' : this.packet + char
      if (char !== '}' || !this.packet) continue
      const text = this.packet
      this.packet = ''
      this.#receive(text)
      return
    }
  }

  #receive(text) {
    let message
    try { message = JSON.parse(text) } catch { return this.#code(0, 0, 'E2') }
    if (message.header !== '4E' || message.product !== '0002') return
    this.keepAlive = 60
    this.waitAlive = 0
    const type = parseInt(message.typeCmd, 16) || 0
    const cmd = parseInt(message.cmd, 16) || 0
    if (type !== 0xff && message.id !== this.id) return this.#write({ code: ['E15'] })
    if (type === 0xcc) this.#command(cmd, message)
    else if (type === 0xff) this.#query(cmd, message)
    else if (type !== 0xee) {
      if (!this.#busy()) this.state = 'STANDBY'
      this.#code(type, cmd, 'E7')
    }
  }

  #busy() { return PROCESS.includes(this.state) }

  #command(cmd, message) {
    const refuse = (code) => this.#code(0xcc, cmd, code)
    if ((this.maltIn && cmd !== 0x05) || (this.#busy() && !FREE_IN_BREW.includes(cmd))) return refuse('E14')
    const accept = () => this.#answer('CC', cmd.toString(16).toUpperCase(), { code: ['A1'] })
    const { settings } = this
    const number = integer(message.receita?.[0])
    const lacks = () => {
      if (this.recipes.length && number >= 1 && number <= this.recipes.length) return false
      this.state = 'STANDBY'
      refuse(this.recipes.length ? 'E12' : 'E11')
      return true
    }
    switch (cmd) {
      case 0x00: return this.#answer('CC', '00', { connection: 'ack' })
      case 0x01:
      case 0x02: return this.#recipePart(cmd, message, number)
      case 0x03:
        if (lacks()) return
        this.#code(0xcc, cmd, 'A1')
        this.deleting = number - 1
        this.state = 'DELETE'
        return
      case 0x04:
        if (lacks()) return
        this.recipe = structuredClone(this.recipes[number - 1])
        this.state = 'START'
        return this.#code(0xcc, cmd, 'A1')
      case 0x05:
        this.keys.push(message.vKey)
        return accept()
      case 0x06: {
        const value = integer(message.maxPatamar)
        if (value < 1 || value > 10) return refuse('E2')
        settings.maxSteps = value
        this.state = 'MENU'
        return accept()
      }
      case 0x07: return accept()
      case 0x08: {
        const value = integer(message.setPWM)
        if (value < 10 || value > 100) return refuse('E2')
        settings.power = value
        this.state = 'MENU'
        return accept()
      }
      case 0x09: return
      case 0x0b:
        settings.brewInterval = integer(message.setTime) & 255
        this.state = 'MENU'
        return accept()
      case 0x0d: {
        const value = Math.min(10, Number(message.calFactor))
        if (!(value >= 1)) return refuse('E2')
        settings.meterFactor = value
        return accept()
      }
      case 0x0e:
        this.powerTimer = settings.powerFailure = integer(message.time) & 255
        return accept()
      case 0x0f:
        this.temperatureTimer = settings.temperatureInterval = integer(message.time) & 255
        return accept()
      case 0x10:
        settings.pid = { status: integer(message.status), kp: Number(message.kp), ki: Number(message.ki), kd: Number(message.kd) }
        return accept()
      default:
        // Valves, erasing the memory and the serial number: the app does not use them.
        this.state = 'STANDBY'
        return refuse('E8')
    }
  }

  #recipePart(cmd, message, number) {
    const creating = cmd === 0x01
    const refuse = (code) => {
      this.parts = 0
      this.state = 'STANDBY'
      this.#code(0xcc, cmd, code)
    }
    if (creating && this.recipes.length >= 5) return refuse('E10')
    if (!creating && !this.recipes.length) return refuse('E11')
    if (!creating && (number < 1 || number > this.recipes.length)) return refuse('E12')
    if (message.tempPatamar !== undefined) this.parts = 0
    else if (!this.parts || this.creating !== creating || (!creating && this.editing !== number - 1)) return refuse('E2')

    // The part is known only by its order, and what is missing in it counts as empty or zero.
    let fields
    if (this.parts === 0) {
      const { tempPatamar, minPatamar } = message
      const [temperature, minutes] = [integer(message.tempFervura), integer(message.minFervura)]
      if (!between(tempPatamar, minPatamar?.length, 1, 100) || !tempPatamar.length || tempPatamar.length > 10 ||
          !between(minPatamar, tempPatamar.length, 1, 300) || temperature < 25 || temperature > 200 || minutes < 5 || minutes > 500) return refuse('E2')
      fields = { steps: tempPatamar.map((t, i) => ({ temperature: t, minutes: minPatamar[i] })), boil: { temperature, minutes } }
    } else if (this.parts === 1) {
      const { nomeAdicao = [], gramasAdicao = [], minAdicao = [] } = message
      const size = nomeAdicao.length
      if (size > 5 || !between(gramasAdicao, size, 1, 500) || !between(minAdicao, size, 1, Math.min(255, this.draft.boil.minutes))) return refuse('E2')
      fields = { additions: nomeAdicao.map((name, i) => ({ name: name.slice(0, 12), grams: gramasAdicao[i], minutes: minAdicao[i] })) }
    } else {
      const { minWhirlpool = [] } = message
      const rest = integer(message.minDescanso)
      if (minWhirlpool.length > 2 || !between(minWhirlpool, minWhirlpool.length, 0, 60) || rest < 0 || rest > 60) return refuse('E2')
      fields = { whirlpools: minWhirlpool, rest }
    }
    if (this.parts === 0) {
      this.draft = {}
      this.creating = creating
      this.editing = number - 1
    }
    const name = String(message.receita?.[1] ?? '').slice(0, 12)
    if (this.recipes.some((other, i) => (creating || i !== number - 1) && other.name.trimEnd() === name.trimEnd())) return refuse('E13')
    Object.assign(this.draft, { name }, fields)
    if (++this.parts === 3) {
      this.parts = 0
      this.state = 'STORE'
    }
    this.#code(0xcc, cmd, 'A1')
  }

  #query(cmd, message) {
    if ((this.maltIn && cmd !== 0x03) || (cmd === 0x01 && this.#busy())) return this.#code(0xff, cmd, 'E14')
    const { settings } = this
    const reply = (fields) => this.#answer('FF', hex(cmd), { ...fields, code: ['A2'] })
    switch (cmd) {
      case 0x01: {
        const number = integer(message.receita?.[0])
        const recipe = this.recipes[number - 1]
        if (!recipe) {
          this.state = 'STANDBY'
          return this.#code(0xff, cmd, this.recipes.length ? 'E12' : 'E11')
        }
        this.parts = 0
        reply({
          receita: [number, recipe.name],
          tempPatamar: recipe.steps.map((step) => step.temperature),
          minPatamar: recipe.steps.map((step) => step.minutes),
          tempFervura: recipe.boil.temperature,
          minFervura: recipe.boil.minutes,
          nomeAdicao: recipe.additions.map((addition) => addition.name),
          gramasAdicao: recipe.additions.map((addition) => addition.grams),
          minAdicao: recipe.additions.map((addition) => addition.minutes),
          minWhirlpool: recipe.whirlpools,
          minDescanso: recipe.rest,
        })
        if (number === this.recipes.length) this.state = 'STANDBY'
        return
      }
      case 0x02: return reply({
        qtdeMaxPatamar: String(settings.maxSteps), pwmSetpoint: String(settings.power), tempoEnvioBrassagem: String(settings.brewInterval), grauPorMinuto: '1.00',
      })
      case 0x03:
        this.#setOption()
        return reply({ tela: SCREENS[this.state] ?? 'Void', opcao: this.option ?? 'Void', bloqueio: this.fault ?? '0' })
      case 0x0d: return reply({ calFactor: settings.meterFactor.toFixed(2) })
      case 0x0e: return reply({ time: String(settings.powerFailure) })
      case 0x0f: return reply({ time: String(settings.temperatureInterval) })
      case 0x10: {
        const { status, kp, ki, kd } = settings.pid
        return reply({ status: String(status), kp: kp.toFixed(2), ki: ki.toFixed(2), kd: kd.toFixed(2) })
      }
      case 0xff: return reply({})
      default:
        if (!this.#busy()) this.state = 'STANDBY'
        return this.#code(0xff, cmd, 'E9')
    }
  }

  // ---- Brew ---------------------------------------------------------------------------------------------------------

  #clearTimes() {
    this.elapsed = 0
    this.since = 0
  }
  #message(ms) { this.blockedUntil = this.time + ms }
  #newsNow() {
    this.dataDue = true
    this.dataTimer = this.settings.brewInterval
  }

  #machine(key) {
    if (this.fault) {
      if (key === 'ENTER' && this.looseTime === 0 && !this.#dry()) {
        this.fault = null
        this.counting = this.countingBefore
        if (this.state === 'ADDITION') this.pwm = this.element = 100
      } else if (key === 'ESC') {
        this.fault = null
        this.#abort()
      }
      return
    }
    if (key === 'ESC' && this.#busy()) return this.#abort()
    const { recipe } = this
    switch (this.state) {
      case 'STANDBY':
        this.counting = false
        this.#clearTimes()
        if (key === 'ENTER') this.state = 'MENU'
        return
      case 'MENU':
        if (key === 'ESC') this.state = 'STANDBY'
        else if (key === 'ENTER' && this.recipes.length) this.state = 'RECIPES'
        return
      case 'RECIPES':
        if (key === 'ESC' || key === 'ENTER') this.state = 'MENU'
        return
      case 'STORE':
        this.#screen({ screen: this.creating ? 'Fim da Criacao da Receita' : 'Fim da Edicao da Receita', text: 'Receita Salva' })
        if (this.creating) this.recipes.push(this.draft)
        else this.recipes[this.editing] = this.draft
        this.state = 'STANDBY'
        return this.#message(1000)
      case 'DELETE':
        this.recipes.splice(this.deleting, 1)
        this.state = 'MENU'
        return this.#message(1000)
      case 'START':
        Object.assign(this, { step: 0, counting: false, reached: false, closeTime: 0 })
        this.#clearTimes()
        this.state = 'MASH'
        this.temperatureTimer = this.settings.brewInterval
        return
      case 'MALT':
        if (key === 'ENTER') {
          this.maltIn = this.counting = true
          this.#newsNow()
          this.temperatureTimer = this.settings.brewInterval
          this.state = 'MASH'
        }
        return
      case 'MASH': return this.#mash()
      case 'ASK_BOIL':
        if (key === 'ENTER') this.state = 'START_BOIL'
        return
      case 'START_BOIL':
        Object.assign(this, { addition: 0, counting: false, reached: false, state: 'BOIL' })
        this.#clearTimes()
        this.temperatureTimer = this.settings.brewInterval
        return
      case 'BOIL':
        if (key === 'ENTER') {
          if (this.temperature >= 95) {
            this.counting = true
            this.#newsNow()
          }
          return
        }
        return this.#boil()
      case 'ADDITION':
        if (key === 'ENTER') {
          this.addition++
          const next = recipe.additions[this.addition]
          if (!next || (next.minutes !== recipe.additions[this.addition - 1].minutes && !this.#boilOver())) {
            this.state = 'BOIL'
            this.temperatureTimer = this.settings.brewInterval
          }
        }
        if (this.#boilOver()) this.counting = false
        return
      case 'ASK_WHIRLPOOL':
        if (key === 'ENTER') this.state = 'START_WHIRLPOOL'
        return
      case 'START_WHIRLPOOL':
        Object.assign(this, { whirlpool: 0, counting: false, state: 'WHIRLPOOL' })
        this.#clearTimes()
        this.temperatureTimer = this.settings.brewInterval
        return this.#message(2000)
      case 'WHIRLPOOL': return this.#pause(recipe.whirlpools[this.whirlpool], 'nWhirlpool', this.whirlpool, () => {
        this.whirlpool++
        if (this.whirlpool >= recipe.whirlpools.length) this.state = 'START_REST'
        this.#message(2000)
      })
      case 'ASK_REST':
        if (key === 'ENTER') this.state = 'START_REST'
        return
      case 'START_REST':
        this.#clearTimes()
        this.state = 'REST'
        return this.#message(2000)
      case 'REST': return this.#pause(recipe.rest, 'nDescanso', 0, () => this.#end())
    }
  }

  #abort() {
    this.#end()
  }
  #end() {
    Object.assign(this, { maltIn: false, counting: false, element: 0, pwm: 0, state: 'STANDBY' })
    this.#clearTimes()
    this.temperatureTimer = this.settings.temperatureInterval
    this.#message(2000)
  }

  #news(fields) {
    if (!this.dataDue) return
    this.dataDue = false
    this.#answer('FF', '2', { ...fields, code: ['A1'] })
  }
  #count() {
    if (!this.counting) this.#newsNow()
    this.counting = true
  }

  #mash() {
    const { recipe, settings } = this
    const { temperature: target, minutes } = recipe.steps[this.step]
    const lack = target - this.temperature
    let status = 7
    if (this.temperature < target && this.elapsed === 0) {
      status = 1
      // Close to the target the setting is used for 180 s of each step (TEMPO_PWM), and then the full power comes back.
      const close = this.step > 0 && lack <= 3
      if (close || this.closeTime) this.closeTime += STEP
      this.pwm = close && this.closeTime <= 180000 ? settings.power : 100
    } else if (this.temperature >= target) {
      status = 2
      this.#count()
      this.pwm = this.closeTime = 0
      if (!this.reached) {
        this.reached = true
        this.#message(2000)
        if (this.step === 0 && !this.maltIn) {
          this.counting = false
          this.state = 'MALT'
        }
      }
    } else if (this.elapsed > 0) {
      status = 2
      this.#count()
      this.pwm = lack >= 3 ? 100 : 50
    } else this.counting = false
    this.element = this.pwm
    const left = minutes * 60 - this.elapsed
    if (this.elapsed > 0 && left <= 0) {
      this.step++
      this.reached = this.counting = false
      this.closeTime = 0
      this.#clearTimes()
      this.dataTimer = settings.brewInterval
      if (this.step >= recipe.steps.length) {
        this.pwm = this.element = 0
        this.state = 'ASK_BOIL'
      }
      return this.#message(2000)
    }
    this.#news({
      temp: this.temperature.toFixed(2), status: String(status), pwm: this.pwm.toFixed(2), speed: '0.00', patamar: String(this.step + 1), tempo: clock(left),
    })
  }

  #boilOver() { return this.elapsed > 0 && this.elapsed >= this.recipe.boil.minutes * 60 }

  #boil() {
    const { recipe } = this
    const total = recipe.boil.minutes * 60
    this.pwm = this.element = 100
    if (this.temperature >= Math.min(100, recipe.boil.temperature)) this.#count()
    const left = total - this.elapsed
    if (this.#boilOver()) {
      this.pwm = this.element = 0
      this.counting = false
      this.#clearTimes()
      this.state = recipe.whirlpools.length ? 'ASK_WHIRLPOOL' : 'ASK_REST'
      this.dataTimer = this.settings.brewInterval
      return this.#message(2000)
    }
    const minutes = recipe.additions.map((addition) => addition.minutes * 60)
    const before = this.addition === 0 ? total : minutes[this.addition - 1]
    const next = this.addition < minutes.length ? minutes[this.addition] : 0
    const toNext = Math.max(0, before - next - this.since)
    if (this.addition < minutes.length && this.elapsed > 0 && left <= next) {
      this.since = 0
      this.state = 'ADDITION'
    }
    this.#news({ restante: String(toNext), proximo: clock(toNext), nAdicao: String(this.addition), pwm: this.pwm.toFixed(2), tempo: clock(this.since) })
  }

  #pause(minutes, field, number, over) {
    this.pwm = this.element = 0
    this.#count()
    const left = Math.max(0, minutes * 60 - this.since)
    const ended = left === 0 && this.elapsed > 0
    // The last message of the stage already has the number of the next one, also when there is no next.
    this.#news({ restante: String(left), proximo: clock(left), [field]: String(ended ? number + 1 : number), tempo: clock(this.since) })
    if (ended) {
      this.#clearTimes()
      over()
    }
  }

  #temperatureNews() {
    if (!this.settings.temperatureInterval || this.temperatureTimer) return
    if (this.state === 'MASH' || this.state === 'BOIL') this.temperatureTimer = this.settings.brewInterval
    else if (PROCESS.includes(this.state) && this.state !== 'MALT') return
    else this.temperatureTimer = this.settings.temperatureInterval
    if (!this.counting) this.#answer('EE', '02', { temp: Number.isNaN(this.temperature) ? 'nan' : this.temperature.toFixed(2) })
  }

  #dry() { return this.dryTime >= 2000 }
  #safety() {
    this.dryTime = this.inputs.level1 ? 0 : this.dryTime + STEP
    const cause = this.looseTime >= 4 ? '1' : this.looseTime === 0 && this.#dry() ? '3' : null
    if (!HEATING.includes(this.state)) {
      this.element = this.pwm = 0
      this.fault = null
    } else if (this.fault) {
      this.fault = cause ?? this.fault
    } else if (cause) {
      this.element = this.pwm = 0
      this.countingBefore = this.counting
      this.counting = false
      this.closeTime = 0
      this.fault = cause
    }
  }

  #ports() {
    for (const [name, port] of [['level1', '01'], ['level2', '02']]) {
      if (this.levels[name] === this.inputs[name]) continue
      this.levels[name] = this.inputs[name]
      this.#answer('EE', '01', { port, state: this.inputs[name] ? 'HIGH' : 'LOW' })
    }
  }
}

const hex = (value) => value.toString(16).toUpperCase().padStart(2, '0')
