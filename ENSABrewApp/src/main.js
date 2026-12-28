import { createApp } from 'vue'
import { Dialog, Notify, Quasar } from 'quasar'
import ptBR from 'quasar/lang/pt-BR.js'
import icons from 'quasar/icon-set/svg-mdi-v7.js'
import 'quasar/dist/quasar.css'
import './app.css'
import App from './App.vue'
import { begin } from './app.js'

createApp(App)
  .use(Quasar, {
    lang: ptBR,
    iconSet: icons,
    plugins: { Dialog, Notify },
    config: { brand: { primary: '#008075', secondary: '#12211f', positive: '#1b6e45', negative: '#b3261e', warning: '#b86e00' }, notify: { position: 'top', timeout: 4000 } },
  })
  .mount('#app')
begin()
