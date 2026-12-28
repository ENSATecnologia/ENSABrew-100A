<script setup>
import { onMounted, onUnmounted, ref } from 'vue'
import { mdiBluetooth, mdiChevronRight } from '@quasar/extras/mdi-v7'
import { connect, disconnect, openBluetoothSettings, openDemo, pairedDevices, ui } from '../app.js'
import { hasBluetooth } from '../link/bluetooth.js'

const devices = ref([])
const problem = ref('')
const native = hasBluetooth()

async function look() {
  if (!native || document.hidden) return
  try {
    devices.value = await pairedDevices()
    problem.value = ''
  } catch (error) { problem.value = error.message }
}
onMounted(() => {
  look()
  // Coming back from the Bluetooth settings of the phone.
  document.addEventListener('visibilitychange', look)
})
onUnmounted(() => document.removeEventListener('visibilitychange', look))
</script>

<template>
  <div v-if="ui.device" class="card">
    <div class="row-line">
      <div>
        <h2>{{ ui.device.name }}</h2>
        <div class="quiet">{{ ui.problem || 'Conectando…' }}</div>
      </div>
      <q-spinner color="primary" size="28px" />
    </div>
    <q-btn flat color="primary" class="q-mt-sm" label="Escolher outro equipamento" @click="disconnect" />
  </div>

  <div v-else class="card">
    <h2>Escolha o equipamento</h2>
    <p class="quiet q-mt-xs">O equipamento funciona sem o celular. O aplicativo serve para acompanhar a brassagem e enviar receitas.</p>
    <div v-if="problem" class="card alert q-mb-md" data-test="problem">
      {{ problem }}
      <q-btn flat dense color="primary" label="Tentar de novo" @click="look" />
    </div>
    <q-list v-if="devices.length" separator bordered class="rounded-borders q-mb-md">
      <q-item v-for="device in devices" :key="device.address" clickable @click="connect(device)">
        <q-item-section avatar><q-icon :name="mdiBluetooth" color="primary" /></q-item-section>
        <q-item-section>
          <q-item-label>{{ device.name }}</q-item-label>
          <q-item-label caption>{{ device.address }}</q-item-label>
        </q-item-section>
        <q-item-section side><q-icon :name="mdiChevronRight" /></q-item-section>
      </q-item>
    </q-list>
    <p v-else-if="native && !problem" class="quiet">Nenhum aparelho pareado. Pareie o equipamento (HC-05 ou HC-06) no Bluetooth do celular, só na primeira vez.</p>
    <q-btn v-if="native" unelevated color="primary" class="action" label="Parear no Bluetooth do celular" @click="openBluetoothSettings" />
    <q-btn flat color="primary" class="action q-mt-sm" label="Ver uma demonstração" @click="openDemo" />
  </div>
</template>
