<script setup>
import { computed, ref, watch } from 'vue'
import { SETTINGS, settingProblems } from '../core/settings.js'
import { disconnect, openDemo, run, state, ui } from '../app.js'
import NumberField from './NumberField.vue'

const COMMON = ['brewInterval', 'temperatureInterval']
const ADVANCED = ['power', 'maxSteps', 'powerFailure', 'meterFactor']
const version = __VERSION__
const copy = (settings) => JSON.parse(JSON.stringify(settings))
const form = ref(null)
watch(() => state.settings, (settings) => { form.value = settings && copy(settings) }, { immediate: true })
const changed = computed(() => JSON.stringify(form.value) !== JSON.stringify(state.settings))
const wrong = computed(() => settingProblems(form.value))
const pid = { min: 0, max: 100, decimal: true }
</script>

<template>
  <div class="page">
    <div class="card">
      <h2>Equipamento</h2>
      <div class="quiet q-my-xs">
        {{ state.connected ? (ui.demo ? 'Demonstração' : `${ui.device.name}, série ${state.id}`) : ui.device ? `Tentando conectar em ${ui.device.name}` : 'Nenhum escolhido' }}
      </div>
      <q-btn v-if="ui.device || ui.demo" flat dense color="primary" :label="ui.demo ? 'Sair da demonstração' : 'Desconectar'" @click="disconnect" />
      <q-btn v-else flat dense color="primary" label="Conectar" @click="ui.tab = 'brew'" />
      <q-btn v-if="!ui.demo && !ui.device" flat dense color="primary" class="q-ml-md" label="Demonstração" @click="openDemo" />
    </div>

    <div v-if="!state.connected" class="card quiet">Os ajustes ficam no equipamento. Conecte para ver e mudar.</div>
    <div v-else-if="state.brew.active" class="card quiet">Durante a brassagem o equipamento não deixa mudar os ajustes.</div>
    <div v-else-if="state.panelInUse" class="card">
      <span class="quiet">Alguém está usando o painel do equipamento.</span>
      <q-btn flat dense color="primary" label="Ler mesmo assim" :loading="ui.busy" @click="run((equipment) => equipment.refresh())" />
    </div>
    <template v-else-if="form">
      <div class="card">
        <h2 class="q-mb-md">Brassagem</h2>
        <NumberField v-for="key in COMMON" :key="key" v-model="form[key]" class="q-mb-md" :label="SETTINGS[key].label" :unit="SETTINGS[key].unit" :hint="SETTINGS[key].hint" :limits="SETTINGS[key]" />
      </div>
      <q-expansion-item class="card" style="padding: 0; overflow: hidden" label="Avançado" header-class="text-weight-bold">
        <div class="q-px-md q-pb-md">
          <NumberField v-for="key in ADVANCED" :key="key" v-model="form[key]" class="q-mb-md" :label="SETTINGS[key].label" :unit="SETTINGS[key].unit" :hint="SETTINGS[key].hint" :limits="SETTINGS[key]" />
          <q-toggle v-model="form.pid.on" color="primary" label="Controle PID nos patamares" />
          <div v-if="form.pid.on" class="fields q-mt-sm" style="grid-template-columns: 1fr 1fr 1fr">
            <NumberField v-model="form.pid.kp" label="Kp" :limits="pid" /><NumberField v-model="form.pid.ki" label="Ki" :limits="pid" /><NumberField v-model="form.pid.kd" label="Kd" :limits="pid" />
          </div>
        </div>
      </q-expansion-item>
      <q-btn
        unelevated color="primary" class="action" label="Salvar no equipamento" :disable="!changed || wrong.length > 0" :loading="ui.busy"
        @click="run((equipment) => equipment.saveSettings(copy(form)), 'Ajustes gravados no equipamento.')"
      />
      <div class="quiet">Limite de litros, aquecer com a panela vazia, média do sensor e apagar a memória ficam só no painel do equipamento.</div>
    </template>

    <div class="quiet text-center text-caption">ENSABrew {{ version }} · ENSA Tecnologia · www.ensa.com.br</div>
  </div>
</template>
