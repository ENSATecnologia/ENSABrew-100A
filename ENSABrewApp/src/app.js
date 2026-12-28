// What the screens share: the equipment, the connection and what is kept in the phone.
import { reactive, ref, watch } from 'vue'
import { Notify } from 'quasar'
import { Equipment, initialState } from './core/equipment.js'
import { Bluetooth, BluetoothPort, hasBluetooth } from './link/bluetooth.js'
import { DemoPort } from './link/demo.js'

const RETRY = 5000
const SILENCE = 15000

const read = (key, otherwise) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? otherwise } catch { return otherwise }
}
const store = (key, value) => (value === null ? localStorage.removeItem(key) : localStorage.setItem(key, JSON.stringify(value)))
export const pause = (ms) => new Promise((done) => setTimeout(done, ms))

export const state = reactive(initialState())
export const ui = reactive({
  tab: 'brew',
  device: read('device', null), // { name, address } of the last equipment
  demo: null, // controls of the demonstration, or null
  connecting: false,
  problem: '', // why it is not connected
  busy: false,
  now: 0, // clock of the equipment link, once a second
})
export const phoneRecipes = ref(read('recipes', []))
watch(phoneRecipes, (list) => store('recipes', list), { deep: true })

let port = null
let equipment = null

async function open(newPort, address) {
  await port?.close()
  Object.assign(state, initialState())
  port = newPort
  equipment = new Equipment({ send: (text) => newPort.send(text), wait: pause, now: () => newPort.now() }, state)
  const own = equipment
  newPort.onData = (text) => own.receive(text)
  newPort.onClose = () => {
    if (own !== equipment) return
    own.disconnected()
    ui.problem = 'A conexão caiu. O equipamento continua sozinho; o celular está tentando de novo.'
    reconnect(newPort, address)
  }
  await link(newPort, address)
}

async function link(which, address) {
  await which.open(address)
  if (which !== port) return which.close()
  const known = read('brew', null)
  if (known) equipment.restore(known)
  await equipment.connect()
  ui.problem = ''
}

async function reconnect(which, address) {
  // The link can drop again while it is being opened: one loop is enough.
  if (which.retrying) return
  which.retrying = true
  while (which === port && !state.connected) {
    await pause(RETRY)
    if (which !== port) return
    try { await link(which, address) } catch { if (which === port) await which.close().catch(() => {}) }
  }
  which.retrying = false
}

/** Opens the last equipment, or the one chosen; keeps trying while the user does not choose something else. */
export async function connect(device) {
  ui.demo = null
  ui.device = device
  store('device', device)
  ui.connecting = true
  ui.problem = ''
  const newPort = new BluetoothPort()
  try {
    await open(newPort, device.address)
  } catch (error) {
    if (newPort !== port) return
    await newPort.close().catch(() => {})
    ui.problem = error.message
    reconnect(newPort, device.address)
  } finally { ui.connecting = false }
}

export async function openDemo() {
  const demo = new DemoPort()
  ui.demo = demo.control
  ui.connecting = true
  try { await open(demo) } finally { ui.connecting = false }
}

export async function disconnect() {
  const old = port
  port = equipment = null
  ui.demo = null
  ui.device = null
  ui.problem = ''
  store('device', null)
  Object.assign(state, initialState())
  await old?.close()
}

export const pairedDevices = async () => (await Bluetooth.list()).devices
export const openBluetoothSettings = () => Bluetooth.openSettings()

/** Runs something on the equipment and tells how it went. Returns true if it worked. */
export async function run(action, success) {
  if (ui.busy) return false
  ui.busy = true
  try {
    await action(equipment)
    if (success) Notify.create({ type: 'positive', message: success })
    return true
  } catch (error) {
    Notify.create({ type: 'negative', message: error.message, timeout: 7000 })
    return false
  } finally { ui.busy = false }
}

export const silent = () => state.connected && state.brew.active && !state.brew.question && ui.now - state.lastNews > SILENCE

function beep() {
  navigator.vibrate?.([400, 200, 400])
  try {
    const audio = new AudioContext()
    const sound = audio.createOscillator()
    sound.frequency.value = 880
    sound.connect(audio.destination)
    sound.start()
    sound.stop(audio.currentTime + 0.5)
    sound.onended = () => audio.close()
  } catch { /* no sound: the vibration and the screen are enough */ }
}

export function begin() {
  setInterval(() => { ui.now = port?.now() ?? 0 }, 1000)
  watch(() => state.brew.question?.text, (text) => { if (text) beep() })
  watch(() => state.brew.blocked, (reason) => { if (reason) beep() })
  // Only the recipe in progress, to name the additions if the app is closed and opened again.
  watch(() => state.brew.active, (active) => { if (!active && state.connected) store('brew', null) })
  watch(() => state.brew.active && state.brew.recipe, (recipe) => { if (recipe && !ui.demo) store('brew', recipe) })
  watch(() => state.connected && state.brew.active, (on) => { if (hasBluetooth()) Bluetooth.keepAwake({ on: Boolean(on) }) })
  // Connected during a brew, or with someone at the panel: reads the recipes as soon as the equipment is free.
  watch(() => state.connected && !state.brew.active && !state.water && state.settings === null && ['Stand-By', 'Menu Principal'].includes(state.screen), (free) => {
    if (free) equipment.refresh().catch(() => { /* the panel is in use again: next time */ })
  })
  if (hasBluetooth() && ui.device) connect(ui.device)
}
