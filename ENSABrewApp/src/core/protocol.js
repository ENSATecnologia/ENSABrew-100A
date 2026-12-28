// Messages of "Protocol/protocolo EZBREW.md": one JSON object each, without another object inside.
export const MAX_PACKET = 511
const MAX_RECEIVED = 4096

export function encode(id, typeCmd, cmd, fields = {}) {
  const text = JSON.stringify({ header: '4E', product: '0002', type: 'D002', id, typeCmd, cmd, ...fields })
  // The equipment takes the first "}" as the end of the message.
  if (text.indexOf('}') !== text.length - 1) throw new Error('the message must have only one "}"')
  if (text.length > MAX_PACKET) throw new Error(`message with ${text.length} characters`)
  return text
}

/** Takes the messages out of what arrives, in pieces of any size. */
export class Receiver {
  text = ''

  push(piece) {
    this.text += piece
    const messages = []
    for (let end = this.text.indexOf('}'); end >= 0; end = this.text.indexOf('}')) {
      const candidate = this.text.slice(0, end + 1)
      this.text = this.text.slice(end + 1)
      try {
        // From the last "{": what came before is a message that was cut.
        const message = JSON.parse(candidate.slice(candidate.lastIndexOf('{')))
        if (message.header === '4E' && message.product === '0002') messages.push(message)
      } catch { /* cut or damaged: the equipment sends the data again */ }
    }
    if (this.text.length > MAX_RECEIVED) this.text = ''
    return messages
  }
}

export const codeOf = (message) => message.code?.[0] ?? null
export const isError = (code) => code !== null && code.startsWith('E')

const ERRORS = {
  E2: 'O equipamento recusou um valor fora do limite.',
  E3: 'Faltou memória no equipamento para esta mensagem.',
  E7: 'O equipamento não conhece este comando. A versão dele pode ser antiga.',
  E8: 'O equipamento não conhece este comando. A versão dele pode ser antiga.',
  E9: 'O equipamento não conhece este pedido. A versão dele pode ser antiga.',
  E10: 'O equipamento já tem 5 receitas. Apague uma ou edite uma das que estão lá.',
  E11: 'O equipamento não tem receitas gravadas.',
  E12: 'Esta receita não está mais no equipamento.',
  E13: 'Já existe outra receita com este nome no equipamento.',
  E14: 'O equipamento está em uso. Tente de novo quando a brassagem ou o enchimento terminar.',
  E15: 'O equipamento conectado não é o mesmo de antes. Conecte de novo.',
}
export const errorText = (code) => ERRORS[code] ?? `A mensagem não chegou inteira ao equipamento (${code}). Tente de novo.`
