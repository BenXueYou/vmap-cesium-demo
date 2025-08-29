<script setup>
import { ref, unref } from 'vue'
import * as Cesium from 'cesium'
import { addDrone, addCone, animateDrone } from '../libs/cesiumLoader'

const props = defineProps(['viewer'])
const drawingMode = {
  uri: '/CesiumMan.gltf', // 确认路径正确
  minimumPixelSize: 64
}

const toggleViewMode = () => {
  if (!props.viewer) return;
  props.viewer.scene.mode === Cesium.SceneMode.SCENE3D
    ? props.viewer.scene.morphTo2D(1.5)
    : props.viewer.scene.morphTo3D(1.5)
}

// 锥形视图添加函数
const handleAddCone = () => {
  const position = Cesium.Cartesian3.fromDegrees(120.2052342, 30.2489634, 1000)
  addCone(props.viewer, position)
  props.viewer.zoomTo(props.viewer.entities)
}

// 天机无人机添加函数
const handleAddDrone = async () => {
  const position = Cesium.Cartesian3.fromDegrees(120.2052342, 30.2489634, 500)
  const drone = addDrone(props.viewer, position, drawingMode)

  // 确保路径正确设置
  drone.path = {
    resolution: 1,
    material: new Cesium.PolylineGlowMaterialProperty({
      glowPower: 0.2,
      color: Cesium.Color.YELLOW
    }),
    width: 10
  }

  // 设置时钟动画
  const { start, stop } = animateDrone(drone)
  props.viewer.clock.startTime = start.clone()
  props.viewer.clock.stopTime = stop.clone()
  props.viewer.clock.currentTime = start.clone()
  props.viewer.clock.multiplier = 10
  props.viewer.clock.shouldAnimate = true; // 关键：启用动画

  // 确保相机聚焦到模型
  props.viewer.zoomTo(drone);
}
</script>

<template>
  <div class="toolbar">
    <button @click="toggleViewMode">切换2D/3D</button>
    <button @click="handleAddDrone">添加无人机</button>
    <button @click="handleAddCone">添加锥形视图</button>
  </div>
</template>

<style scoped>
.toolbar {
  position: absolute;
  top: 10px;
  left: 10px;
  z-index: 999;
  background: rgba(42, 42, 42, 0.8);
  padding: 10px;
  border-radius: 5px;
}

button {
  padding: 8px 12px;
  margin: 0 5px;
  background: #4a5c6b;
  color: white;
  border: none;
  border-radius: 3px;
  cursor: pointer;
}

button:hover {
  background: #5d7283;
}
</style>