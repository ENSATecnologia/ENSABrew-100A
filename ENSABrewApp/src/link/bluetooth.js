// Classic Bluetooth of the HC-05/HC-06 of the equipment, through the plugin in android/app/.../BluetoothLink.java.
import { Capacitor, registerPlugin } from '@capacitor/core'

export const Bluetooth = registerPlugin('BluetoothLink')
export const hasBluetooth = () => Capacitor.isNativePlatform()

export class BluetoothPort {
  onData = () => {}
  onClose = () => {}
  listeners = []

  constructor(plugin = Bluetooth) { this.plugin = plugin }

  async open(address) {
    this.#forget()
    this.listeners = [
      await this.plugin.addListener('data', ({ text }) => this.onData(text)),
      await this.plugin.addListener('closed', () => this.onClose()),
    ]
    try {
      await this.plugin.connect({ address })
    } catch (error) {
      this.#forget()
      throw error
    }
  }

  // A message that does not leave is a message without an answer, and the request already deals with that.
  send(text) { return this.plugin.write({ text }).catch(() => {}) }
  now() { return Date.now() }

  async close() {
    this.#forget()
    await this.plugin.disconnect()
  }

  #forget() {
    this.listeners.forEach((listener) => listener.remove())
    this.listeners = []
  }
}
