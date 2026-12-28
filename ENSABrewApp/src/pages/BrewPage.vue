<script setup>
import { computed } from 'vue'
import { useQuasar } from 'quasar'
import { mdiAlert, mdiCheckCircle, mdiCircleOutline, mdiPlayCircle, mdiThermometer, mdiWater } from '@quasar/extras/mdi-v7'
import { describe } from '../core/brew.js'
import { run, silent, state, ui } from '../app.js'
import ConnectCard from './ConnectCard.vue'

const $q = useQuasar()
const brew = computed(() => state.brew)
const view = computed(() => describe(state.brew))
const degrees = (value) => (value === null ? '--' : value.toFixed(1).replace('.', ','))
const time = (total) => {
  const hours = Math.floor(total / 3600)
  const rest = `${String(Math.floor((total % 3600) / 60)).padStart(2, '0')}:${String(Math.floor(total % 60)).padStart(2, '0')}`
  return hours ? `${hours}:${rest}` : rest
}
const RESULTS = {
  done: 'Brassagem concluída.',
  stopped: 'Brassagem encerrada antes do fim.',
  ended: 'O equipamento terminou o que estava fazendo.',
}
const powerFail = computed(() => state.powerFailAt !== null && ui.now - state.powerFailAt < 60000)

const BLOCKS = {
  sensor: { title: 'Sensor de temperatura sem leitura', text: 'Confira o cabo do sensor.' },
  rise: { title: 'A temperatura não está subindo', text: 'Confira a resistência, a ligação elétrica dela e se o sensor está dentro do líquido.' },
  level: { title: 'Panela de baixo sem líquido', text: 'Complete até o nível mínimo. Se já houver líquido, confira o cabo do sensor de nível.' },
  other: { title: 'O equipamento desligou o aquecimento', text: 'Veja o motivo no visor.' },
}

const doing = computed(() => {
  if (brew.value.blocked) return 'Aquecimento desligado'
  if (brew.value.question) return 'Esperando você'
  if (brew.value.paused) return 'Tempo parado'
  if (brew.value.phase === 'unknown') return 'Os dados da etapa chegam em seguida'
  return brew.value.counting ? 'Contando o tempo' : 'Aquecendo'
})

/** Every stage of the recipe, with the place of the brew in it. */
const stages = computed(() => {
  const { recipe, phase, step, whirlpool } = brew.value
  if (!recipe) return []
  const list = [
    ...recipe.steps.map((item, i) => ({ text: `Patamar ${i + 1}: ${item.temperature} °C`, minutes: item.minutes, phase: 'mash', place: i + 1 === step })),
    { text: `Fervura: ${recipe.boil.temperature} °C`, minutes: recipe.boil.minutes, phase: 'boil', place: true },
    ...recipe.whirlpools.map((minutes, i) => ({ text: `Whirlpool ${i + 1}`, minutes, phase: 'whirlpool', place: i === whirlpool })),
    { text: 'Descanso', minutes: recipe.rest, phase: 'rest', place: true },
  ]
  const now = list.findIndex((item) => item.phase === phase && item.place)
  return list.map((item, i) => ({ ...item, when: now < 0 || i > now ? 'later' : i === now ? 'now' : 'done' }))
})
const ICONS = { done: mdiCheckCircle, now: mdiPlayCircle, later: mdiCircleOutline }

const CONFIRM = { malt: 'Malte colocado', boil: 'Iniciar a fervura', addition: 'Adição colocada', whirlpool: 'Iniciar o whirlpool', rest: 'Iniciar o descanso' }
const stop = () => $q.dialog({
  title: 'Parar a brassagem?', message: 'O aquecimento desliga e a receita recomeça do início na próxima vez.',
  cancel: { flat: true, label: 'Voltar' }, ok: { color: 'negative', unelevated: true, label: 'Parar' },
}).onOk(() => run((equipment) => equipment.stopBrew()))
</script>

<template>
  <div class="page">
    <ConnectCard v-if="!state.connected" />
    <template v-else>
      <div v-if="powerFail" class="card danger row-line">
        <span>Falta de energia na rede, avisada pelo equipamento.</span><q-icon :name="mdiAlert" size="26px" color="negative" />
      </div>

      <template v-if="brew.active">
        <div v-if="brew.blocked" class="card alert" data-test="blocked">
          <h2>{{ BLOCKS[brew.blocked].title }}</h2>
          <div>O aquecimento foi desligado. {{ BLOCKS[brew.blocked].text }} Depois de resolver, aperte ENTER no equipamento para continuar.</div>
        </div>
        <div v-else-if="brew.question" class="card question" data-test="question">
          <div class="text-h6 q-mb-md">{{ brew.question.text }}</div>
          <q-btn unelevated color="white" text-color="secondary" class="action" :label="CONFIRM[brew.question.kind]" :loading="ui.busy" @click="run((equipment) => equipment.confirm())" />
        </div>
        <div v-else-if="brew.sensorFault || brew.paused" class="card alert" data-test="paused">
          <h2>{{ brew.sensorFault ? 'Sensor de temperatura sem leitura' : 'O equipamento parou o tempo da etapa' }}</h2>
          <div>
            {{ brew.sensorFault ? 'Confira o cabo do sensor' : 'Veja no visor o motivo: falta de líquido, sensor ou temperatura que não sobe' }}.
            Depois de resolver, aperte ENTER no equipamento.
          </div>
        </div>
        <div v-else-if="silent()" class="card alert" data-test="silent">
          Sem novidades há mais de 15 segundos. O equipamento pode estar esperando uma confirmação: veja o visor.
        </div>

        <div class="card">
          <div class="row-line">
            <h2 data-test="stage">{{ view.title }}</h2>
            <span class="quiet">{{ doing }}</span>
          </div>
          <div class="row-line q-mt-md" style="align-items: flex-end">
            <div>
              <div class="big" data-test="temperature">{{ degrees(brew.temperature) }}<span class="text-h5"> °C</span></div>
              <div class="quiet q-mt-xs">{{ view.target ? `Alvo: ${view.target} °C` : 'Temperatura' }}</div>
            </div>
            <div v-if="view.phaseRemaining !== null && !brew.question" class="text-right">
              <div class="text-h4 number" data-test="remaining">{{ time(view.phaseRemaining) }}</div>
              <div class="quiet">para o fim da etapa</div>
            </div>
          </div>
          <div v-if="brew.phase === 'boil' && brew.counting && view.next" class="q-mt-md">
            Em <span class="number">{{ time(brew.remaining) }}</span>: {{ view.next }}
          </div>
          <div v-if="brew.power !== null && brew.counting && (brew.phase === 'mash' || brew.phase === 'boil')" class="quiet q-mt-sm">Potência: {{ Math.round(brew.power) }}%</div>
        </div>

        <div v-if="stages.length" class="card">
          <h2 class="q-mb-sm">{{ brew.recipe.name }}</h2>
          <div class="stages">
            <div v-for="stage in stages" :key="stage.text" class="stage" :class="stage.when">
              <q-icon :name="ICONS[stage.when]" :color="stage.when === 'later' ? 'grey-6' : 'primary'" />
              <span class="col">{{ stage.text }}</span><span class="number">{{ stage.minutes }} min</span>
            </div>
          </div>
        </div>
        <q-btn outline color="negative" class="action" label="Parar a brassagem" :loading="ui.busy" @click="stop" />
      </template>

      <template v-else>
        <div v-if="brew.result" class="card" data-test="result"><h2>{{ RESULTS[brew.result] }}</h2></div>
        <div v-if="state.water" class="card">
          <div class="row-line"><h2>Enchendo a panela</h2><q-icon :name="mdiWater" color="primary" size="26px" /></div>
          <div class="big q-mt-md">{{ degrees(state.water.liters) }}<span class="text-h5"> L</span></div>
          <div class="quiet q-mt-xs">{{ degrees(state.water.flow) }} L/min</div>
        </div>
        <div v-else class="card">
          <div class="row-line"><h2>Pronto para brassar</h2><q-icon :name="mdiThermometer" color="primary" size="26px" /></div>
          <div class="big q-mt-md" data-test="temperature">{{ degrees(brew.temperature) }}<span class="text-h5"> °C</span></div>
          <div v-if="brew.sensorFault" class="text-negative q-mt-sm">Sensor de temperatura sem leitura. Confira o cabo.</div>
          <div v-if="state.levels.minimum === false" class="q-mt-sm">A panela de baixo está sem líquido no nível mínimo.</div>
          <div v-if="state.levels.maximum" class="q-mt-sm">A panela de cima está no nível máximo.</div>
        </div>
        <q-btn unelevated color="primary" class="action" label="Escolher uma receita" @click="ui.tab = 'recipes'" />
      </template>
    </template>
  </div>
</template>
