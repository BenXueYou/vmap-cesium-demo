<script setup>
// 导入Vue的ref和unref函数，以及Cesium相关功能
import { computed, onUnmounted, ref, shallowRef, unref, watch } from 'vue'
import * as Cesium from 'cesium'
import { addDrone, addCone, animateDrone } from '../libs/cesiumLoader'
import {
  entityMaterialDemos,
  primitiveMaterialDemos,
} from '../hooks/materialDemos'

// 定义组件属性，接收viewer对象
const props = defineProps(['viewer'])

const demoKind = ref('entity')
const selectedDemoKey = ref(entityMaterialDemos[0]?.key ?? '')

const demos = computed(() =>
  demoKind.value === 'entity' ? entityMaterialDemos : primitiveMaterialDemos,
)

watch(
  demos,
  () => {
    if (!demos.value.some((d) => d.key === selectedDemoKey.value)) {
      selectedDemoKey.value = demos.value[0]?.key ?? ''
    }
  },
  { immediate: true },
)

const cleanup = shallowRef(null)

const runSelectedDemo = () => {
  const viewer = props.viewer
  if (!viewer) return

  if (cleanup.value) {
    cleanup.value()
    cleanup.value = null
  }

  const demo = demos.value.find((d) => d.key === selectedDemoKey.value)
  if (!demo) return

  cleanup.value = demo.run(viewer)
}

watch([demoKind, selectedDemoKey, () => props.viewer], runSelectedDemo, {
  immediate: true,
})

onUnmounted(() => {
  if (cleanup.value) cleanup.value()
})

/**
 * 定义3D模型绘制模式配置，三种高度参考方式
 * Cesium.HeightReference.NONE          // 绝对高度（默认）
 * Cesium.HeightReference.CLAMP_TO_GROUND // 贴地
 * Cesium.HeightReference.RELATIVE_TO_GROUND // 相对地面高度
 */
const drawingMode = {
  uri: '/ui.gltf', // 确认路径正确
  minimumPixelSize: 32, // 模型在屏幕上至少显示为64x64像素
  heightReference: Cesium.HeightReference.CLAMP_TO_GROUND
}

/**
 * 切换2D/3D视图模式
 * 检查当前场景模式，如果是3D则切换到2D，反之亦然
 */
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
  const position = Cesium.Cartesian3.fromDegrees(120.2052342, 30.2489634, 1000) // 经纬度以及高度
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

    <div class="demo-panel">
      <label class="demo-row">
        <span class="demo-label">类型</span>
        <select v-model="demoKind" class="demo-select">
          <option value="entity">Entity（MaterialProperty）</option>
          <option value="primitive">Primitive（Cesium.Material）</option>
        </select>
      </label>

      <label class="demo-row">
        <span class="demo-label">材质</span>
        <select v-model="selectedDemoKey" class="demo-select">
          <option v-for="d in demos" :key="d.key" :value="d.key">
            {{ d.label }}
          </option>
        </select>
      </label>
    </div>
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

.demo-panel {
  margin-top: 10px;
}

.demo-row {
  display: flex;
  align-items: center;
  margin-top: 6px;
}

.demo-label {
  display: inline-block;
  width: 42px;
  color: white;
  margin-right: 8px;
}

.demo-select {
  flex: 1;
  padding: 6px 8px;
  border-radius: 3px;
  border: none;
  background: #4a5c6b;
  color: white;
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