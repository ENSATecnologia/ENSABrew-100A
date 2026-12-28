<script setup>
import { mdiBarley, mdiClipboardListOutline, mdiCog, mdiBluetoothOff } from '@quasar/extras/mdi-v7'
import { computed } from 'vue'
import { state, ui } from './app.js'
import { DEMO_SPEEDS } from './link/demo.js'
import BrewPage from './pages/BrewPage.vue'
import RecipesPage from './pages/RecipesPage.vue'
import SettingsPage from './pages/SettingsPage.vue'

const where = computed(() => {
  if (ui.demo) return 'Demonstração, sem equipamento'
  if (state.connected) return `${ui.device?.name ?? 'Equipamento'} · série ${state.id}`
  return ui.connecting ? 'Conectando…' : ui.device ? 'Sem conexão. Tentando de novo…' : 'Nenhum equipamento'
})
</script>

<template>
  <q-layout view="hHh lpr fFf">
    <q-header class="bg-primary">
      <q-toolbar>
        <q-toolbar-title>
          <div class="text-weight-bold">ENSABrew</div>
          <div class="text-caption ellipsis" data-test="where">{{ where }}</div>
        </q-toolbar-title>
        <q-btn-toggle
          v-if="ui.demo" v-model="ui.demo.speed" dense unelevated color="white" text-color="primary" toggle-color="secondary" toggle-text-color="white"
          padding="6px 12px" :options="DEMO_SPEEDS.map((speed) => ({ label: `${speed}x`, value: speed }))"
        />
        <q-icon v-else-if="!state.connected" :name="mdiBluetoothOff" size="24px" />
      </q-toolbar>
    </q-header>

    <q-page-container>
      <q-page>
        <BrewPage v-if="ui.tab === 'brew'" />
        <RecipesPage v-else-if="ui.tab === 'recipes'" />
        <SettingsPage v-else />
      </q-page>
    </q-page-container>

    <q-footer bordered class="bg-white">
      <q-tabs v-model="ui.tab" no-caps active-color="primary" indicator-color="primary" class="text-grey-8">
        <q-tab name="brew" :icon="mdiBarley" label="Brassagem" />
        <q-tab name="recipes" :icon="mdiClipboardListOutline" label="Receitas" />
        <q-tab name="settings" :icon="mdiCog" label="Ajustes" />
      </q-tabs>
    </q-footer>
  </q-layout>
</template>
