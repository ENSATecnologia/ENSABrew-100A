<script setup>
import { onMounted, onUnmounted, ref } from 'vue'
import { useQuasar } from 'quasar'
import { mdiDotsVertical, mdiPlus, mdiRefresh } from '@quasar/extras/mdi-v7'
import { LIMITS, emptyRecipe, problems, totalMinutes } from '../core/recipe.js'
import { phoneRecipes, run, state, ui } from '../app.js'
import RecipeEditor from './RecipeEditor.vue'

const $q = useQuasar()
// { recipe, number (in the equipment, 0 = new), index (in the phone, -1 = new) }
const editing = ref(null)
const copy = (recipe) => JSON.parse(JSON.stringify(recipe))

// The back key of the phone closes the editor instead of the app.
const closed = () => { editing.value = null }
onMounted(() => addEventListener('popstate', closed))
onUnmounted(() => removeEventListener('popstate', closed))
function edit(recipe, number, index) {
  history.pushState({ editor: true }, '')
  editing.value = { recipe: copy(recipe), number, index }
}
const leave = () => history.back()

const summary = (recipe) => {
  const minutes = totalMinutes(recipe)
  const steps = recipe.steps.length === 1 ? '1 patamar' : `${recipe.steps.length} patamares`
  return `${steps}, fervura de ${recipe.boil.minutes} min. Total: ${Math.floor(minutes / 60)} h ${minutes % 60} min, mais o aquecimento`
}

function start(number) {
  const recipe = state.recipes[number - 1]
  $q.dialog({
    title: `Brassar ${recipe.name}?`, message: 'O equipamento começa a aquecer agora. Confira se há água na panela.',
    cancel: { flat: true, label: 'Voltar' }, ok: { unelevated: true, color: 'primary', label: 'Começar' },
  }).onOk(async () => { if (await run((equipment) => equipment.startBrew(number))) ui.tab = 'brew' })
}
function removeFromEquipment(number) {
  const { name } = state.recipes[number - 1]
  $q.dialog({
    title: `Apagar ${name} do equipamento?`, cancel: { flat: true, label: 'Voltar' }, ok: { unelevated: true, color: 'negative', label: 'Apagar' },
  }).onOk(() => run((equipment) => equipment.deleteRecipe(number), `${name} apagada do equipamento.`))
}
function removeFromPhone(index) {
  const [recipe] = phoneRecipes.value.splice(index, 1)
  $q.notify({ message: `${recipe.name} apagada do celular.`, actions: [{ label: 'Desfazer', color: 'white', handler: () => phoneRecipes.value.splice(index, 0, recipe) }] })
}
function keep(recipe, index = -1) {
  if (index < 0) phoneRecipes.value.push(copy(recipe))
  else phoneRecipes.value[index] = copy(recipe)
  $q.notify({ type: 'positive', message: `${recipe.name} guardada no celular.` })
}
const send = (recipe, number) => run((equipment) => equipment.sendRecipe(recipe, number), `${recipe.name} está gravada no equipamento.`)

async function sendFromEditor(recipe) {
  if (await send(recipe, editing.value.number)) leave()
}
function keepFromEditor(recipe) {
  keep(recipe, editing.value.index)
  leave()
}
</script>

<template>
  <div class="page">
    <q-btn unelevated color="primary" class="action" :icon="mdiPlus" label="Montar receita" @click="edit(emptyRecipe(), 0, -1)" />

    <div class="card">
      <div class="row-line">
        <h2>No equipamento</h2>
        <span v-if="state.settings" class="quiet">{{ state.recipes.length }} de {{ LIMITS.recipes }}</span>
      </div>
      <p v-if="!state.connected" class="quiet q-mt-sm q-mb-none">Conecte o equipamento para ver e brassar as receitas dele.</p>
      <p v-else-if="state.brew.active" class="quiet q-mt-sm q-mb-none">Durante a brassagem o equipamento não deixa mudar as receitas.</p>
      <div v-else-if="state.panelInUse" class="q-mt-sm">
        <span class="quiet">Alguém está usando o painel. Ler as receitas agora fecharia a tela dele.</span>
        <q-btn flat dense color="primary" :icon="mdiRefresh" label="Ler mesmo assim" :loading="ui.busy" @click="run((equipment) => equipment.refresh())" />
      </div>
      <p v-else-if="!state.recipes.length" class="quiet q-mt-sm q-mb-none">Nenhuma receita gravada.</p>
      <q-list v-if="state.connected && !state.brew.active" separator class="q-mx-sm" style="margin: 0 -8px">
        <q-item v-for="(recipe, i) in state.recipes" :key="recipe.name" class="q-px-sm">
          <q-item-section>
            <q-item-label class="text-weight-bold">{{ recipe.name }}</q-item-label>
            <q-item-label caption>{{ summary(recipe) }}</q-item-label>
          </q-item-section>
          <q-item-section side>
            <div class="row items-center no-wrap">
              <q-btn unelevated color="primary" label="Brassar" :disable="ui.busy" @click="start(i + 1)" />
              <q-btn flat round :icon="mdiDotsVertical" :disable="ui.busy" :aria-label="`Mais opções de ${recipe.name}`">
                <q-menu auto-close>
                  <q-list style="min-width: 200px">
                    <q-item clickable @click="edit(recipe, i + 1, -1)"><q-item-section>Ver ou editar</q-item-section></q-item>
                    <q-item clickable @click="keep(recipe)"><q-item-section>Copiar para o celular</q-item-section></q-item>
                    <q-item clickable @click="removeFromEquipment(i + 1)"><q-item-section class="text-negative">Apagar</q-item-section></q-item>
                  </q-list>
                </q-menu>
              </q-btn>
            </div>
          </q-item-section>
        </q-item>
      </q-list>
    </div>

    <div class="card">
      <h2>Neste celular</h2>
      <p v-if="!phoneRecipes.length" class="quiet q-mt-sm q-mb-none">Guarde aqui as receitas que não cabem no equipamento, ou monte uma sem estar conectado.</p>
      <q-list separator style="margin: 0 -8px">
        <q-item v-for="(recipe, i) in phoneRecipes" :key="i" class="q-px-sm">
          <q-item-section>
            <q-item-label class="text-weight-bold">{{ recipe.name || 'Sem nome' }}</q-item-label>
            <q-item-label caption>{{ summary(recipe) }}</q-item-label>
          </q-item-section>
          <q-item-section side>
            <div class="row items-center no-wrap">
              <q-btn outline color="primary" label="Enviar" :disable="ui.busy || !state.connected || state.brew.active || problems(recipe).length > 0" @click="send(recipe, 0)" />
              <q-btn flat round :icon="mdiDotsVertical" :aria-label="`Mais opções de ${recipe.name}`">
                <q-menu auto-close>
                  <q-list style="min-width: 200px">
                    <q-item clickable @click="edit(recipe, 0, i)"><q-item-section>Ver ou editar</q-item-section></q-item>
                    <q-item clickable @click="removeFromPhone(i)"><q-item-section class="text-negative">Apagar</q-item-section></q-item>
                  </q-list>
                </q-menu>
              </q-btn>
            </div>
          </q-item-section>
        </q-item>
      </q-list>
    </div>

    <RecipeEditor v-if="editing" :start="editing" @close="leave" @send="sendFromEditor" @keep="keepFromEditor" />
  </div>
</template>
