<script setup>
import { onMounted, ref } from 'vue'
import * as Cesium from 'cesium'
import { initCesium } from '../libs/cesiumLoader'

const props = defineProps(['mainViewer'])
const miniViewer = ref(null)

onMounted(async () => {
  miniViewer.value = await initCesium('miniMapContainer', {
    sceneMode: Cesium.SceneMode.SCENE2D,
    geocoder: false,
    homeButton: false
  })
  // 同步主地图视角
  props.mainViewer.camera.changed.addEventListener(() => {
    syncCamera()
  })
})

function syncCamera() {
  const camera = props.mainViewer.camera
  miniViewer.value.camera.setView({
    destination: camera.position,
    orientation: {
      heading: camera.heading,
      pitch: camera.pitch,
      roll: camera.roll
    }
  })
}
</script>

<template>
  <div id="miniMapContainer" class="mini-map"></div>
</template>

<style scoped>
.mini-map {
  position: absolute;
  width: 300px;
  height: 200px;
  bottom: 20px;
  right: 20px;
  border: 2px solid white;
  box-shadow: 0 0 10px rgba(0,0,0,0.5);
}
</style>