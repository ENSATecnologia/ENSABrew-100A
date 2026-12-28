// Classic Bluetooth of the HC-05/HC-06 of the equipment, through the plugin in android/app/.../BluetoothLink.java.
import { Capacitor, registerPlugin } from '@capacitor/core'

export const Bluetooth = registerPlugin('BluetoothLink')
export const hasBluetooth = () => Capacitor.isNativePlatform()

export class BluetoothPort {
  onData = () => {}
  onClose = () => {}
  listeners = []

  async open(address) {
    this.listeners = [
      await Bluetooth.addListener('data', ({ text }) => this.onData(text)),
      await Bluetooth.addListener('closed', () => this.onClose()),
    ]
    try {
      await Bluetooth.connect({ address })
    } catch (error) {
      this.#forget()
      throw error
    }
  }

  // A message that does not leave is a message without an answer, and the request already deals with that.
  send(text) { return Bluetooth.write({ text }).catch(() => {}) }
  now() { return Date.now() }

  async close() {
    this.#forget()
    await Bluetooth.disconnect()
  }

  #forget() { this.listeners.forEach((listener) => listener.remove()) }
}
