// What the phone knows about the brew, put together from what the equipment sends. The equipment only sends the data of
// a step while its time is running; heating, it sends just the temperature.
const seconds = (text) => {
  const [minutes, rest] = String(text).split(':').map(Number)
  return minutes * 60 + rest
}

export const idleBrew = () => ({
  active: false,
  phase: 'unknown', // unknown | mash | boil | whirlpool | rest
  recipe: null, // null when the brew was started on the equipment and the app never saw the recipe
  step: 1,
  counting: false,
  paused: false,
  blocked: null, // why the equipment turned the heating off: sensor | rise | level | other. Older firmware does not tell it
  remaining: null, // seconds of the mash step, whirlpool or rest; in the boil, up to the next addition
  sinceAddition: 0,
  addition: 0, // additions already done
  whirlpool: 0,
  power: null,
  temperature: null,
  sensorFault: false,
  question: null, // { kind, text }
  result: null, // done | stopped | ended
  lastData: null,
  interval: 1, // seconds between the data
})

export function startBrew(brew, recipe, now) {
  Object.assign(brew, idleBrew(), { active: true, phase: 'mash', recipe, temperature: brew.temperature, lastData: now })
}

/** Keeps only what is still true after a time without news. */
export const lostBrew = (brew) => Object.assign(brew, idleBrew(), { active: true, recipe: brew.recipe })

function finish(brew) {
  const last = brew.phase === 'rest' || (brew.phase === 'whirlpool' && brew.recipe?.rest === 0)
  const nearEnd = brew.counting && brew.remaining !== null && brew.remaining <= brew.interval + 3
  Object.assign(brew, {
    active: false, counting: false, paused: false, blocked: null, question: null, power: null, remaining: null,
    result: brew.phase === 'unknown' ? 'ended' : last && nearEnd ? 'done' : 'stopped',
  })
}

const additionText = (addition) => (addition ? `${addition.grams} g de ${addition.name}` : null)

const QUESTIONS = {
  'Derrubar Malte?': { kind: 'malt', phase: 'mash', text: 'Coloque o malte.' },
  'Iniciar Fervura?': { kind: 'boil', phase: 'mash', text: 'Patamares prontos. Retire o malte antes de ferver.' },
  'Colocar Adicao?': { kind: 'addition', phase: 'boil', text: 'Coloque a adição.' },
  'Iniciar Whirpool?': { kind: 'whirlpool', phase: 'boil', text: 'Fervura terminada. Pode iniciar o whirlpool.' },
  'Iniciar Descanso?': { kind: 'rest', phase: 'boil', text: 'Fervura terminada. Pode iniciar o descanso.' },
}

export function applyScreen(brew, screen, option, recipes, now) {
  if (screen === 'Stand-By' || screen === 'Menu Principal') {
    if (brew.active) finish(brew)
    return
  }
  // Chosen on the panel: if the brew starts from there, this is its recipe.
  if (screen.startsWith('Menu da Receita: ') && !brew.active) {
    const name = screen.slice(17).trim()
    brew.recipe = recipes.find((recipe) => recipe.name === name) ?? null
    return
  }
  const question = QUESTIONS[screen]
  if (!question) return
  activate(brew)
  brew.phase = question.phase
  brew.paused = false
  brew.lastData = now
  let text = question.text
  if (question.kind === 'addition') {
    // "15.00g - Saaz"
    const [, grams, name] = /^([\d.]+)g - (.*)$/.exec(option ?? '') ?? []
    if (brew.recipe && name !== undefined) {
      // Found again in the middle of the boil, the phone does not know how many were done: the place is the one of this addition.
      const place = brew.recipe.additions.findIndex((other, i) => i >= brew.addition && other.name === name.trim() && other.grams === Number(grams))
      if (place < 0) brew.recipe = null
      else brew.addition = place
    }
    text = name === undefined ? text : `Coloque ${additionText({ grams: Number(grams), name: name.trim() })}.`
  }
  brew.question = { kind: question.kind, text }
}

function activate(brew) {
  if (!brew.active) Object.assign(brew, idleBrew(), { active: true, recipe: brew.recipe, temperature: brew.temperature })
}

const REASONS = { 1: 'sensor', 2: 'rise', 3: 'level' }

/** Heating blocked or free again, in the event or in the answer about the screen, where older firmware has no such field. */
export function applyBlock(brew, reason) {
  if (reason === undefined) return
  if (reason !== '0') activate(brew)
  brew.blocked = reason === '0' ? null : (REASONS[reason] ?? 'other')
  brew.paused = brew.blocked !== null && brew.counting
}

/** The user confirmed. With another addition at the same minute, the equipment asks again without telling the app. */
export function confirmed(brew) {
  if (brew.question?.kind !== 'addition') return
  brew.addition++
  const next = brew.recipe?.additions[brew.addition]
  const same = next && next.minutes === brew.recipe.additions[brew.addition - 1].minutes
  brew.question = { kind: 'addition', text: same ? `Coloque ${additionText(next)}.` : 'O equipamento ainda espera uma confirmação. Veja o visor.', waiting: !same }
}

export function applyTemperature(brew, text) {
  brew.sensorFault = !Number.isFinite(Number(text))
  brew.temperature = brew.sensorFault ? null : Number(text)
  if (!brew.active || brew.blocked) return
  if (brew.question) {
    // Only the malt question goes along with the temperature.
    if (brew.question.kind === 'malt') return
    if (brew.question.kind === 'boil') Object.assign(brew, { phase: 'boil', addition: 0 })
    brew.question = null
    brew.counting = false
  } else if (brew.counting) {
    // The temperature by itself means that the time is not running: the step ended or the equipment stopped it.
    if (brew.phase === 'mash' && brew.remaining <= brew.interval + 3) {
      Object.assign(brew, { step: brew.step + 1, counting: false, remaining: null })
    } else brew.paused = true
  }
}

export function applyBrewData(brew, message, now) {
  activate(brew)
  if (brew.counting && !brew.paused && brew.lastData !== null) {
    brew.interval = Math.min(60, Math.max(1, Math.round((now - brew.lastData) / 1000)))
  }
  Object.assign(brew, { question: null, paused: false, blocked: null, sensorFault: false, lastData: now, power: message.pwm === undefined ? 0 : Number(message.pwm) })
  if (message.patamar !== undefined) {
    const step = Number(message.patamar)
    if (brew.recipe && step > brew.recipe.steps.length) brew.recipe = null
    Object.assign(brew, {
      phase: 'mash', step, temperature: Number(message.temp), counting: message.status === '2', remaining: seconds(message.tempo),
    })
  } else if (message.nAdicao !== undefined) {
    const addition = Number(message.nAdicao)
    if (brew.recipe && addition > brew.recipe.additions.length) brew.recipe = null
    Object.assign(brew, {
      phase: 'boil', addition, remaining: Number(message.restante), sinceAddition: seconds(message.tempo),
      counting: addition > 0 || seconds(message.tempo) > 0,
    })
  } else if (message.nWhirlpool !== undefined) {
    // The last message of each whirlpool already has the number of the next, also when there is none.
    const whirlpool = Number(message.restante) === 0 && Number(message.nWhirlpool) > 0 ? brew.whirlpool : Number(message.nWhirlpool)
    Object.assign(brew, { phase: 'whirlpool', whirlpool, remaining: Number(message.restante), counting: true })
  } else {
    Object.assign(brew, { phase: 'rest', remaining: Number(message.restante), counting: true })
  }
}

const PHASES = { unknown: 'Em andamento', mash: 'Patamar', boil: 'Fervura', whirlpool: 'Whirlpool', rest: 'Descanso' }

/** The brew in words and numbers for the screen. */
export function describe(brew) {
  const { recipe, phase } = brew
  const result = { title: PHASES[phase], target: null, phaseRemaining: brew.counting ? brew.remaining : null, next: null }
  if (phase === 'mash') {
    result.title = recipe ? `Patamar ${brew.step} de ${recipe.steps.length}` : `Patamar ${brew.step}`
    result.target = recipe?.steps[brew.step - 1]?.temperature ?? null
  } else if (phase === 'boil') {
    result.target = recipe?.boil.temperature ?? null
    if (!brew.counting) return result
    // "remaining" goes to the next addition; the minutes of an addition are the ones left to the end.
    const next = recipe?.additions[brew.addition]
    if (next) {
      result.phaseRemaining = brew.remaining + next.minutes * 60
      result.next = `${additionText(next)}`
    } else if (!recipe) {
      result.phaseRemaining = null
      result.next = 'Próxima adição ou fim da fervura'
    }
  } else if (phase === 'whirlpool') {
    result.title = recipe && recipe.whirlpools.length > 1 ? `Whirlpool ${brew.whirlpool + 1} de ${recipe.whirlpools.length}` : `Whirlpool ${brew.whirlpool + 1}`
  }
  return result
}
