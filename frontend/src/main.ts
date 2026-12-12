import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { useSitzungStore } from './stores/sitzung'
import './styles/basis.css'

const app = createApp(App)
const pinia = createPinia()
app.use(pinia)

// Gespeichertes Token prüfen, ohne die Oberfläche zu blockieren.
const sitzung = useSitzungStore(pinia)
if (sitzung.token) {
  void sitzung.kontoLaden()
}

app.mount('#app')
