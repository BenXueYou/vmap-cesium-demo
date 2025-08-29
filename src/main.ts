import { createApp } from 'vue'
import './style.css'
import App from './App.vue'

import { Ion } from 'cesium'
import type { Ion as IonType } from 'cesium'

declare global {
  const Cesium: typeof import('cesium')
  interface Window {
    Cesium: typeof import('cesium')
  }
}

createApp(App).mount('#app')
