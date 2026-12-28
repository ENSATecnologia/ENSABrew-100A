import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BluetoothPort } from '../src/link/bluetooth.js'

class FakePlugin {
  listeners = []
  async addListener(event, callback) {
    const listener = { event, callback, remove: () => { this.listeners = this.listeners.filter((other) => other !== listener) } }
    this.listeners.push(listener)
    return listener
  }
  emit(event, data) { this.listeners.filter((listener) => listener.event === event).forEach((listener) => listener.callback(data)) }
  async connect() { if (this.off) throw new Error('off') }
  async disconnect() {}
}

test('after the link drops and comes back, each message arrives only once', async () => {
  const plugin = new FakePlugin()
  const port = new BluetoothPort(plugin)
  const received = []
  port.onData = (text) => received.push(text)
  await port.open('A')
  plugin.emit('closed')
  plugin.off = true
  await assert.rejects(port.open('A'))
  plugin.off = false
  await port.open('A')
  plugin.emit('data', { text: 'x' })
  assert.deepEqual(received, ['x'])
  await port.close()
  assert.equal(plugin.listeners.length, 0)
})
