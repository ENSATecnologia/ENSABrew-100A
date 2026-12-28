// The simulator in the place of the equipment, to see the app working without one.
import { reactive } from 'vue'
import { Simulator } from '../core/simulator.js'

const TICK = 100
export const DEMO_SPEEDS = [1, 20]

const recipes = () => [
  {
    name: 'Pilsen', steps: [{ temperature: 52, minutes: 15 }, { temperature: 64, minutes: 45 }, { temperature: 72, minutes: 20 }, { temperature: 78, minutes: 10 }],
    boil: { temperature: 98, minutes: 60 }, additions: [{ name: 'Magnum', grams: 25, minutes: 60 }, { name: 'Saaz', grams: 30, minutes: 15 }, { name: 'Saaz', grams: 40, minutes: 5 }],
    whirlpools: [10, 5], rest: 15,
  },
  {
    name: 'Trigo', steps: [{ temperature: 45, minutes: 10 }, { temperature: 67, minutes: 60 }], boil: { temperature: 98, minutes: 60 },
    additions: [{ name: 'Hallertau', grams: 20, minutes: 60 }], whirlpools: [10], rest: 10,
  },
]

export class DemoPort {
  onClose = () => {}
  control = reactive({ speed: 1 })

  async open() {
    this.simulator = new Simulator({ id: 'DEMO', recipes: recipes(), heating: 3 })
    this.simulator.onData = (text) => this.onData(text)
    this.timer = setInterval(() => this.simulator.run(TICK * this.control.speed), TICK)
  }

  send(text) { this.simulator.send(text) }
  now() { return this.simulator.time }
  async close() { clearInterval(this.timer) }
}
