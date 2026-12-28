// Limits of the settings. Zero in the intervals would leave the app without news of the brew, so it is not offered.
export const SETTINGS = {
  power: { min: 10, max: 100, label: 'Potência perto do alvo', unit: '%', hint: 'Nos últimos 3 graus, por até 3 minutos, a partir do segundo patamar.' },
  maxSteps: { min: 1, max: 10, label: 'Máximo de patamares', unit: '', hint: 'Vale para receitas criadas no visor do equipamento.' },
  brewInterval: { min: 1, max: 60, label: 'Atualizar a brassagem a cada', unit: 's', hint: '' },
  temperatureInterval: { min: 1, max: 60, label: 'Atualizar a temperatura em espera a cada', unit: 's', hint: '' },
  powerFailure: { min: 0, max: 255, label: 'Avisar falta de energia a cada', unit: 's', hint: 'Zero desliga o aviso.' },
  meterFactor: { min: 1, max: 10, label: 'Fator do medidor de água', unit: '', hint: 'Mude só depois de medir o volume.', decimal: true },
}
const PID = { min: 0, max: 100, decimal: true }

const wrong = (value, { min, max, decimal }) =>
  value === '' || value === null || !Number.isFinite(value) || value < min || value > max || (!decimal && !Number.isInteger(value))

export function settingProblems(settings) {
  const list = Object.entries(SETTINGS)
    .filter(([key, limits]) => wrong(settings[key], limits))
    .map(([, limits]) => `${limits.label}: use de ${limits.min} a ${limits.max}.`)
  if (['kp', 'ki', 'kd'].some((key) => wrong(settings.pid[key], PID))) list.push(`Controle PID: use de ${PID.min} a ${PID.max}.`)
  return list
}
