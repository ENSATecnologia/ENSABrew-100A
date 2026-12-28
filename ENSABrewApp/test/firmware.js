// The real firmware compiled for the PC (ENSATestBench, projects/ENSABrew-100A/run_app.py), with the same
// interface as the simulator: send(), run(), press() and set(), always in simulated time.
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'

export class FirmwareProcess {
  constructor(path) {
    this.process = spawn(path, { stdio: ['pipe', 'pipe', 'inherit'] })
    this.lines = createInterface({ input: this.process.stdout })[Symbol.asyncIterator]()
    this.ready = this.lines.next()
    this.onData = () => {}
  }

  async #command(text) {
    await this.ready
    this.process.stdin.write(text + '\n')
    const { value } = await this.lines.next()
    if (value === undefined) throw new Error('the firmware program ended')
    if (value.length > 4) this.onData(value.slice(4))
  }

  send(text) { return this.#command('send ' + text) }
  run(ms) { return this.#command('run ' + ms) }
  press(key) { return this.#command('press ' + key) }
  set(name, value) { return this.#command(`${name} ${Number(value)}`) }
  close() { this.process.kill() }
}
