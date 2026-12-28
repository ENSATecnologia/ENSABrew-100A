<script setup>
import { computed, reactive } from 'vue'
import { mdiArrowLeft, mdiClose, mdiPlus } from '@quasar/extras/mdi-v7'
import { LIMITS, cleanName, normalize, problems } from '../core/recipe.js'
import { state, ui } from '../app.js'
import NumberField from './NumberField.vue'

const props = defineProps({ start: Object })
const emit = defineEmits(['close', 'send', 'keep'])
const recipe = reactive(props.start.recipe)
const wrong = computed(() => problems(recipe))
const canSend = computed(() => state.connected && !state.brew.active)
const additionLimits = computed(() => ({ min: 1, max: Math.min(LIMITS.additionMinutes.max, Number(recipe.boil.minutes) || LIMITS.additionMinutes.max) }))

const addStep = () => recipe.steps.push({ ...recipe.steps.at(-1) })
const addAddition = () => recipe.additions.push({ name: 'Lupulo', grams: 10, minutes: Math.min(15, additionLimits.value.max) })
</script>

<template>
  <q-dialog :model-value="true" persistent maximized no-esc-dismiss transition-show="slide-up" transition-hide="slide-down">
    <q-layout view="hHh lpr fFf" container class="bg-grey-2">
      <q-header class="bg-primary">
        <q-toolbar>
          <q-btn flat round :icon="mdiArrowLeft" aria-label="Voltar" @click="emit('close')" />
          <q-toolbar-title>{{ start.number || start.index >= 0 ? 'Editar receita' : 'Montar receita' }}</q-toolbar-title>
        </q-toolbar>
      </q-header>
      <q-page-container>
        <div class="page">
          <div class="card">
            <q-input
              :model-value="recipe.name" outlined label="Nome da receita" :maxlength="LIMITS.name" counter hint="Sem acentos, como no visor"
              @update:model-value="recipe.name = cleanName($event)"
            />
          </div>

          <div class="card">
            <h2 class="q-mb-md">Patamares</h2>
            <div v-for="(step, i) in recipe.steps" :key="i" class="row no-wrap items-start q-mb-md q-gutter-x-sm">
              <div class="number q-pt-sm" style="width: 22px">{{ i + 1 }}</div>
              <NumberField v-model="step.temperature" class="col" label="Temperatura" unit="°C" :limits="LIMITS.stepTemperature" />
              <NumberField v-model="step.minutes" class="col" label="Tempo" unit="min" :limits="LIMITS.stepMinutes" />
              <q-btn flat round dense :icon="mdiClose" :disable="recipe.steps.length === 1" :aria-label="`Tirar o patamar ${i + 1}`" @click="recipe.steps.splice(i, 1)" />
            </div>
            <q-btn flat color="primary" :icon="mdiPlus" label="Patamar" :disable="recipe.steps.length >= LIMITS.steps.max" @click="addStep" />
          </div>

          <div class="card">
            <h2 class="q-mb-md">Fervura</h2>
            <div class="fields">
              <NumberField v-model="recipe.boil.temperature" label="Temperatura" unit="°C" :limits="LIMITS.boilTemperature" />
              <NumberField v-model="recipe.boil.minutes" label="Tempo" unit="min" :limits="LIMITS.boilMinutes" />
            </div>
          </div>

          <div class="card">
            <h2>Adições na fervura</h2>
            <p class="quiet">O tempo é o que falta para o fim da fervura.</p>
            <div v-for="(addition, i) in recipe.additions" :key="i" class="q-mb-lg">
              <div class="row no-wrap items-start q-gutter-x-sm q-mb-sm">
                <q-input
                  :model-value="addition.name" class="col" outlined dense label="Nome" :maxlength="LIMITS.name" :error="!addition.name.trim()" hide-bottom-space
                  @update:model-value="addition.name = cleanName($event)"
                />
                <q-btn flat round dense :icon="mdiClose" :aria-label="`Tirar a adição ${i + 1}`" @click="recipe.additions.splice(i, 1)" />
              </div>
              <div class="fields">
                <NumberField v-model="addition.grams" label="Quantidade" unit="g" :limits="LIMITS.additionGrams" />
                <NumberField v-model="addition.minutes" label="Faltando" unit="min" :limits="additionLimits" />
              </div>
            </div>
            <q-btn flat color="primary" :icon="mdiPlus" label="Adição" :disable="recipe.additions.length >= LIMITS.additions.max" @click="addAddition" />
          </div>

          <div class="card">
            <h2 class="q-mb-md">Whirlpool e descanso</h2>
            <div v-for="(minutes, i) in recipe.whirlpools" :key="i" class="row no-wrap items-start q-mb-md q-gutter-x-sm">
              <NumberField v-model="recipe.whirlpools[i]" class="col" :label="`Whirlpool ${i + 1} (${i ? 'rápido' : 'lento'})`" unit="min" :limits="LIMITS.whirlpoolMinutes" />
              <q-btn flat round dense :icon="mdiClose" :aria-label="`Tirar o whirlpool ${i + 1}`" @click="recipe.whirlpools.splice(i, 1)" />
            </div>
            <q-btn flat color="primary" class="q-mb-md" :icon="mdiPlus" label="Whirlpool" :disable="recipe.whirlpools.length >= LIMITS.whirlpools.max" @click="recipe.whirlpools.push(10)" />
            <NumberField v-model="recipe.rest" label="Descanso" unit="min" :limits="LIMITS.restMinutes" />
          </div>

          <div v-if="wrong.length" class="card alert" data-test="wrong">
            <div v-for="text in wrong" :key="text">{{ text }}</div>
          </div>
          <q-btn
            unelevated color="primary" class="action" :label="start.number ? 'Salvar no equipamento' : 'Enviar ao equipamento'" :loading="ui.busy"
            :disable="wrong.length > 0 || !canSend" @click="emit('send', normalize(recipe))"
          />
          <div v-if="!canSend" class="quiet text-center">
            {{ state.connected ? 'O equipamento aceita receitas quando a brassagem terminar.' : 'Sem conexão: guarde no celular e envie depois.' }}
          </div>
          <q-btn outline color="primary" class="action" label="Guardar no celular" :disable="wrong.length > 0" @click="emit('keep', normalize(recipe))" />
        </div>
      </q-page-container>
    </q-layout>
  </q-dialog>
</template>
