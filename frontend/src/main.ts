import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { useSessionStore } from './stores/session'
import './styles/basis.css'

const app = createApp(App)
const pinia = createPinia()
app.use(pinia)

// Check the stored token without blocking the interface.
const session = useSessionStore(pinia)
if (session.token) {
  void session.loadUser()
}

app.mount('#app')
