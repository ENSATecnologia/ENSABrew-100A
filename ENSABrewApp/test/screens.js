// The built app in Chrome, with the demonstration in the place of the equipment: npm run screens [-- folder for pictures]
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const folder = process.argv[2]
if (folder) mkdirSync(folder, { recursive: true })
const server = await preview({ preview: { port: 4179, host: '127.0.0.1' }, logLevel: 'error' })
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 412, height: 892 }, deviceScaleFactor: 2 })
const problems = []
page.on('pageerror', (error) => problems.push(error.message))
page.on('console', (message) => { if (['error', 'warning'].includes(message.type())) problems.push(message.text()) })
page.on('request', (request) => { if (!/^(http:\/\/127\.0\.0\.1:4179|data:)/.test(request.url())) problems.push('asked the internet: ' + request.url()) })

const button = (name, exact = true) => page.getByRole('button', { name, exact })
const tab = (name) => page.getByRole('tab', { name }).click()
const test = (id) => page.locator(`[data-test=${id}]`)
const picture = async (name) => {
  if (!folder) return
  await page.locator('.q-notification').waitFor({ state: 'detached' })
  await page.locator('.q-spinner').waitFor({ state: 'detached' })
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${folder}/${name}.png` })
}
const fits = async (where) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${where} is wider than the phone`)
let failed = 0
const step = async (name, body) => {
  try { await body(); console.log('PASS', name) } catch (error) {
    failed++
    console.log('FAIL', name, '|', error.message.split('\n').slice(0, 4).join(' '))
    if (folder) await page.screenshot({ path: `${folder}/failed.png` })
  }
}
page.setDefaultTimeout(15000)

await step('without equipment, a recipe can be made and kept in the phone', async () => {
  await page.goto('http://127.0.0.1:4179')
  await tab('Receitas')
  await button('Montar receita').click()
  assert.ok(await button('Enviar ao equipamento').isDisabled())
  assert.match(await test('wrong').innerText(), /nome à receita/)
  await page.getByLabel('Nome da receita').fill('Café {preto}')
  assert.equal(await page.getByLabel('Nome da receita').inputValue(), 'Cafe preto')
  await button('Guardar no celular').click()
  await page.getByText('guardada no celular').waitFor()
  assert.ok(await button('Enviar').isDisabled())
  await page.reload()
  await tab('Receitas')
  await page.getByText('Cafe preto').waitFor()
})
await step('the demonstration connects and reads the recipes', async () => {
  await tab('Brassagem')
  await button('Ver uma demonstração').click()
  await button('Escolher uma receita').click()
  await page.getByText('2 de 5').waitFor()
  await fits('recipes')
})
await step('the recipe of the phone goes to the equipment', async () => {
  await button('Enviar').click()
  await page.getByText('Cafe preto está gravada no equipamento.').waitFor()
  await page.getByText('3 de 5').waitFor()
  await picture('2-receitas')
})
await step('a wrong value is shown in its place and cannot be sent', async () => {
  await button('Mais opções de Pilsen').click()
  await page.getByText('Ver ou editar').click()
  await page.getByLabel('Temperatura').first().fill('120')
  await page.getByText('De 1 a 100', { exact: true }).waitFor()
  assert.ok(await button('Salvar no equipamento').isDisabled())
  await page.getByLabel('Temperatura').first().fill('50')
  await fits('editor')
  await picture('3-montar-receita')
  await button('Salvar no equipamento').click()
  await page.getByText('Pilsen está gravada no equipamento.').waitFor()
})
await step('the back key closes the editor, not the app', async () => {
  await button('Montar receita').click()
  await page.getByLabel('Nome da receita').waitFor()
  await page.goBack()
  await page.getByLabel('Nome da receita').waitFor({ state: 'detached' })
  await page.getByText('3 de 5').waitFor()
})
await step('settings are saved', async () => {
  await tab('Ajustes')
  await page.getByLabel('Atualizar a temperatura em espera').fill('5')
  await picture('4-ajustes')
  await button('Salvar no equipamento').click()
  await page.getByText('Ajustes gravados no equipamento.').waitFor()
  await page.getByText('Ajustes gravados no equipamento.').waitFor({ state: 'detached' })
  assert.ok(await button('Salvar no equipamento').isDisabled())
  await fits('settings')
})
await step('a brew is followed and confirmed', async () => {
  await tab('Receitas')
  await button('Brassar').first().click()
  await button('Começar').click()
  await page.getByText('Patamar 1 de 4').waitFor()
  await button('20x').click()
  await test('question').waitFor({ timeout: 60000 })
  assert.match(await test('question').innerText(), /Coloque o malte/)
  await button('Malte colocado').click()
  await test('remaining').waitFor()
  await button('1x').click()
  await page.getByText('Contando o tempo').waitFor()
  await fits('brew')
  await picture('1-acompanhar')
})
await step('the brew is stopped only after a confirmation', async () => {
  await button('Parar a brassagem').click()
  await button('Voltar').click()
  assert.ok(await test('stage').isVisible())
  await button('Parar a brassagem').click()
  await button('Parar').click()
  await page.getByText('Brassagem encerrada antes do fim.').waitFor()
})
await step('no error in the page and nothing asked from the internet', async () => assert.equal(problems.join(' | '), ''))

await browser.close()
await server.close()
console.log(failed ? `${failed} FAILED` : 'all screens passed')
process.exit(failed ? 1 : 0)
