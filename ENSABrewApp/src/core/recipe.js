// Recipe as the app uses it, with the limits that the firmware applies to what comes from the app
// ("parteReceitaValida", in ENSABrewReceita.ino).
export const LIMITS = {
  recipes: 5,
  name: 12,
  steps: { min: 1, max: 10 },
  stepTemperature: { min: 1, max: 100 },
  stepMinutes: { min: 1, max: 300 },
  // The protocol accepts up to 200 C, but the firmware brews at 100 C at most.
  boilTemperature: { min: 25, max: 100 },
  boilMinutes: { min: 5, max: 500 },
  additions: { max: 5 },
  additionGrams: { min: 1, max: 500 },
  additionMinutes: { min: 1, max: 255 },
  whirlpools: { max: 2 },
  whirlpoolMinutes: { min: 0, max: 60 },
  restMinutes: { min: 0, max: 60 },
}

export const emptyRecipe = () => ({
  name: '',
  steps: [{ temperature: 25, minutes: 5 }, { temperature: 25, minutes: 5 }],
  boil: { temperature: 100, minutes: 60 },
  additions: [{ name: 'Lupulo', grams: 10, minutes: 15 }],
  whirlpools: [10, 10],
  rest: 10,
})

// The display has no accents, and a brace or quote inside a name would break the packet.
export const cleanName = (text) =>
  String(text ?? '').normalize('NFD').replace(/[^A-Za-z0-9 .-]/g, '').slice(0, LIMITS.name)

const outside = (value, { min, max }) => value === '' || value === null || !Number.isInteger(Number(value)) || value < min || value > max

/** What still has to be corrected before sending, in words for the user. */
export function problems(recipe) {
  const list = []
  const check = (value, limits, what) => {
    if (outside(value, limits)) list.push(`${what}: use de ${limits.min} a ${limits.max}, sem vírgula.`)
  }
  if (!cleanName(recipe.name).trim()) list.push('Dê um nome à receita.')
  if (recipe.steps.length < LIMITS.steps.min) list.push('A receita precisa de pelo menos um patamar.')
  if (recipe.steps.length > LIMITS.steps.max) list.push(`O máximo é de ${LIMITS.steps.max} patamares.`)
  recipe.steps.forEach((step, i) => {
    check(step.temperature, LIMITS.stepTemperature, `Temperatura do patamar ${i + 1}`)
    check(step.minutes, LIMITS.stepMinutes, `Minutos do patamar ${i + 1}`)
  })
  check(recipe.boil.temperature, LIMITS.boilTemperature, 'Temperatura da fervura')
  check(recipe.boil.minutes, LIMITS.boilMinutes, 'Minutos da fervura')
  if (recipe.additions.length > LIMITS.additions.max) list.push(`O máximo é de ${LIMITS.additions.max} adições.`)
  const lastMinute = Math.min(LIMITS.additionMinutes.max, Number(recipe.boil.minutes) || LIMITS.additionMinutes.max)
  recipe.additions.forEach((addition, i) => {
    if (!cleanName(addition.name).trim()) list.push(`Dê um nome à adição ${i + 1}.`)
    check(addition.grams, LIMITS.additionGrams, `Gramas da adição ${i + 1}`)
    check(addition.minutes, { min: LIMITS.additionMinutes.min, max: lastMinute }, `Minutos da adição ${i + 1}`)
  })
  if (recipe.whirlpools.length > LIMITS.whirlpools.max) list.push(`O máximo é de ${LIMITS.whirlpools.max} whirlpools.`)
  recipe.whirlpools.forEach((minutes, i) => check(minutes, LIMITS.whirlpoolMinutes, `Minutos do whirlpool ${i + 1}`))
  check(recipe.rest, LIMITS.restMinutes, 'Minutos do descanso')
  return list
}

/** The same recipe with clean names, numbers as numbers and the additions in the order of the boil.
 *  The minutes of an addition are the ones that are left to the end, and the firmware asks them in the order they are stored. */
export const normalize = (recipe) => ({
  name: cleanName(recipe.name).trim(),
  steps: recipe.steps.map((step) => ({ temperature: Number(step.temperature), minutes: Number(step.minutes) })),
  boil: { temperature: Number(recipe.boil.temperature), minutes: Number(recipe.boil.minutes) },
  additions: recipe.additions
    .map((addition) => ({ name: cleanName(addition.name).trim(), grams: Number(addition.grams), minutes: Number(addition.minutes) }))
    .sort((a, b) => b.minutes - a.minutes),
  whirlpools: recipe.whirlpools.map(Number),
  rest: Number(recipe.rest),
})

export const sameRecipe = (a, b) => JSON.stringify(normalize(a)) === JSON.stringify(normalize(b))

/** The three parts of the protocol, in order. `number` is 0 for a new recipe. */
export function toParts(recipe, number) {
  const { name, steps, boil, additions, whirlpools, rest } = normalize(recipe)
  const receita = [number, name]
  return [
    {
      receita,
      tempPatamar: steps.map((step) => step.temperature),
      minPatamar: steps.map((step) => step.minutes),
      tempFervura: boil.temperature,
      minFervura: boil.minutes,
    },
    {
      receita,
      nomeAdicao: additions.map((addition) => addition.name),
      gramasAdicao: additions.map((addition) => addition.grams),
      minAdicao: additions.map((addition) => addition.minutes),
    },
    { receita, minWhirlpool: whirlpools, minDescanso: rest },
  ]
}

export const fromEquipment = (message) => ({
  name: String(message.receita[1]).trim(),
  steps: message.tempPatamar.map((temperature, i) => ({ temperature, minutes: message.minPatamar[i] })),
  boil: { temperature: message.tempFervura, minutes: message.minFervura },
  additions: message.nomeAdicao.map((name, i) => ({ name: name.trim(), grams: message.gramasAdicao[i], minutes: message.minAdicao[i] })),
  whirlpools: message.minWhirlpool,
  rest: message.minDescanso,
})

const sum = (list) => list.reduce((total, value) => total + value, 0)
export const totalMinutes = (recipe) => sum(recipe.steps.map((step) => step.minutes)) + recipe.boil.minutes + sum(recipe.whirlpools) + recipe.rest
