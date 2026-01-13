import { createApp } from 'vue'
import './style.css'
import App from './App.vue'

import { Ion } from 'cesium'
import type { Ion as IonType } from 'cesium'

// 设置 Cesium 资源路径
window.CESIUM_BASE_URL = import.meta.env.DEV ? '/node_modules/cesium/Build/Cesium/' : '/cesium/';

declare global {
  const Cesium: typeof import('cesium')
  interface Window {
    Cesium: typeof import('cesium')
  }
}

createApp(App).mount('#app')
