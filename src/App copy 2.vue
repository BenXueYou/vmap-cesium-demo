<template>
  <div class="cesium-container">
    <div id="cesiumContainer" ref="cesiumContainer" style="width: 100%; height: 100vh;"></div>

    <!-- 控制按钮 -->
    <div class="toolbar">
      <button @click="setZoom(10)">缩放至级别 10</button>
      <button @click="startMeasure('Point')">测点</button>
      <button @click="startMeasure('Line')">测距</button>
      <button @click="startMeasure('Polygon')">测面</button>
      <button @click="startMeasure('Polyline')">绘制轨迹</button>
      <button @click="toggle2D3D">{{ is3D ? '切换到2D' : '切换到3D' }}</button>
      <button @click="drawViewFrustum">绘制视锥体</button>
      <button @click="addSampleOverlay">添加覆盖物</button>
    </div>
  </div>
</template>

<script setup>
import { onMounted, ref, onBeforeUnmount } from 'vue'
import * as Cesium from 'cesium'

// 初始化默认视角：杭州市中心 (西湖)
const hangzhouCenter = Cesium.Cartesian3.fromDegrees(120.15507, 30.274085, 100)
const CESIUM_ION_TOKEN = import.meta.env.VITE_CESIUM_TOKEN;

// Cesium Viewer 实例
let viewer = null
let drawingMode = null // 当前测量模式
let activeEntity = null // 当前绘制实体
let handler = null // 事件处理器
let viewFrustumPrimitive = null // 视锥图

const is3D = ref(true)

// 初始化地图
const initCesium = () => {
  // 设置 Cesium 静态资源路径（由 vite-plugin-cesium 自动处理）
  Cesium.Ion.defaultAccessToken = CESIUM_ION_TOKEN // 可选，用于 Ion 服务

  // 创建 Viewer
  viewer = new Cesium.Viewer('cesiumContainer', {
    terrain: Cesium.Terrain.fromWorldTerrain(),
    animation: false,
    baseLayerPicker: false,
    fullscreenButton: false,
    vrButton: false,
    geocoder: false,
    homeButton: false,
    infoBox: false,
    sceneModePicker: false, // 手动控制 2D/3D
    selectionIndicator: false,
    timeline: false,
    navigationHelpButton: false,
    navigationInstructionsInitiallyVisible: false,
    scene3DOnly: true,
    // 使用高德影像图作为底图
    imageryProvider: createGaodeImageryProvider('img'), // 'img' 影像, 'ter' 地形, 'cva' 标注
    contextOptions: {
      webgl: {
        alpha: false,
       抗锯齿: true
      }
    }
  })

  // 添加高德标注图层
  const annotationLayer = new Cesium.UrlTemplateImageryProvider({
    url: 'https://webrd0{1}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}',
    subdomains: ['1', '2', '3', '4']
  })
  viewer.imageryLayers.addImageryProvider(annotationLayer)

  // 设置初始视角到杭州
  viewer.scene.camera.setView({
    destination: Cesium.Cartesian3.fromDegrees(120.15507, 30.274085, 5000) // 初始高度5km
  })

  // 锁定为3D模式初始
  viewer.sceneMode = Cesium.SceneMode.SCENE3D

  // 启用深度检测（用于视锥体绘制）
  viewer.scene.globe.depthTestAgainstTerrain = true
}

// 创建高德地图图层
const createGaodeImageryProvider = (type) => {
  let url = ''
  switch (type) {
    case 'img':
      url = 'https://webst0{1}.is.autonavi.com/appmaptile?style=6&x={x}&y={y}&z={z}'
      break
    case 'ter':
      url = 'https://webst0{1}.is.autonavi.com/appmaptile?style=7&x={x}&y={y}&z={z}'
      break
    case 'cva':
      url = 'https://webst0{1}.is.autonavi.com/appmaptile?style=8&x={x}&y={y}&z={z}'
      break
    default:
      url = 'https://webst0{1}.is.autonavi.com/appmaptile?style=6&x={x}&y={y}&z={z}'
  }
  return new Cesium.UrlTemplateImageryProvider({
    url: url,
    subdomains: ['1', '2', '3', '4']
  })
}

// 设置缩放级别
const setZoom = (level) => {
  viewer.camera.flyTo({
    destination: Cesium.Cartesian3.fromDegrees(120.15507, 30.274085, getZoomHeight(level))
  })
}

// 根据缩放级别估算飞行高度（简化）
const getZoomHeight = (level) => {
  const heights = [5000000, 2500000, 1250000, 650000, 300000, 150000, 70000, 35000, 18000, 9000, 4500, 2200, 1100]
  return heights[level] || 1000
}

// 测量功能
const startMeasure = (type) => {
  clearDrawing()
  drawingMode = type
  handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas)

  if (type === 'Point') {
    handler.setInputAction((movement) => {
      const cartesian = viewer.scene.pickPosition(movement.position)
      if (cartesian) {
        const cartographic = Cesium.Cartographic.fromCartesian(cartesian)
        const lng = Cesium.Math.toDegrees(cartographic.longitude)
        const lat = Cesium.Math.toDegrees(cartographic.latitude)
        const height = cartographic.height

        alert(`坐标: 经度=${lng.toFixed(6)}, 纬度=${lat.toFixed(6)}, 高度=${height.toFixed(2)}m`)
      }
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK)
  } else {
    activeEntity = viewer.entities.add({
      name: type,
      polyline: type === 'Line' || type === 'Polyline' ? {
        positions: [],
        width: 3,
        material: Cesium.Color.YELLOW
      } : undefined,
      polygon: type === 'Polygon' ? {
        hierarchy: [],
        material: Cesium.Color.YELLOW.withAlpha(0.5)
      } : undefined
    })

    handler.setInputAction((movement) => {
      const cartesian = viewer.scene.pickPosition(movement.position)
      if (!cartesian) return

      const positions = activeEntity[type === 'Polygon' ? 'polygon' : 'polyline'].positions.getValue([])
      positions.push(cartesian)
      activeEntity[type === 'Polygon' ? 'polygon' : 'polyline'].positions = new Cesium.CallbackProperty(() => positions, false)

      // 双击结束绘制
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK)

    handler.setInputAction(() => {
      if (drawingMode) {
        finishDrawing()
      }
    }, Cesium.ScreenSpaceEventType.LEFT_DOUBLE_CLICK)
  }
}

// 完成绘制
const finishDrawing = () => {
  if (activeEntity) {
    const positions = activeEntity.polyline?.positions?.getValue([]) || activeEntity.polygon?.hierarchy?.getValue([])?.positions || []
    if (positions.length > 1) {
      const distance = Cesium.Cartesian3.distance(positions[0], positions[positions.length - 1])
      console.log(`${drawingMode} 绘制完成，共${positions.length}个点`)
    }
  }
  clearDrawing()
}

// 清除绘制状态
const clearDrawing = () => {
  if (handler) {
    handler.removeInputAction(Cesium.ScreenSpaceEventType.LEFT_CLICK)
    handler.removeInputAction(Cesium.ScreenSpaceEventType.LEFT_DOUBLE_CLICK)
    handler.destroy()
    handler = null
  }
  if (activeEntity) {
    viewer.entities.remove(activeEntity)
    activeEntity = null
  }
  drawingMode = null
}

// 切换2D/3D
const toggle2D3D = () => {
  if (is3D.value) {
    viewer.scene.mode = Cesium.SceneMode.SCENE2D
  } else {
    viewer.scene.mode = Cesium.SceneMode.SCENE3D
  }
  is3D.value = !is3D.value
}

// 绘制视锥体（以当前视角中心点上方1000米）
const drawViewFrustum = () => {
  clearViewFrustum()

  const center = viewer.scene.camera.positionWC
  const cartographic = Cesium.Cartographic.fromCartesian(center)
  const height = cartographic.height + 1000 // 上方1000米

  const frustumPosition = Cesium.Cartesian3.fromRadians(
    cartographic.longitude,
    cartographic.latitude,
    height
  )

  // 创建一个视锥体（模拟 FOV）
  const orientation = Cesium.Transforms.eastNorthUpToFixedFrame(frustumPosition)
  const frustum = new Cesium.Frustum()
  frustum.fov = Cesium.Math.toRadians(60)
  frustum.near = 100
  frustum.far = 5000

  viewFrustumPrimitive = new Cesium.Primitive({
    geometryInstances: new Cesium.GeometryInstance({
      geometry: Cesium.FrustumOutlineGeometry.fromCamera(new Cesium.Camera(viewer.scene), {
        frustum: frustum,
        origin: frustumPosition,
        orientation: Cesium.Quaternion.fromRotationMatrix(Cesium.Matrix3.fromRotationY(Cesium.Math.toRadians(-30)))
      })
    }),
    appearance: new Cesium.PerInstanceColorAppearance({
      flat: true,
      translucent: true
    }),
    modelMatrix: orientation
  })

  viewer.scene.primitives.add(viewFrustumPrimitive)
}

// 清除视锥体
const clearViewFrustum = () => {
  if (viewFrustumPrimitive) {
    viewer.scene.primitives.remove(viewFrustumPrimitive)
    viewFrustumPrimitive = null
  }
}

// 添加示例覆盖物
const addSampleOverlay = () => {
  const position = Cesium.Cartesian3.fromDegrees(120.16, 30.28, 100)
  viewer.entities.add({
    name: 'Sample Label',
    position: position,
    point: {
      pixelSize: 10,
      color: Cesium.Color.RED
    },
    label: {
      text: '示例覆盖物',
      font: '14px sans-serif',
      fillColor: Cesium.Color.WHITE,
      outlineColor: Cesium.Color.BLACK,
      outlineWidth: 2,
      verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
      pixelOffset: new Cesium.Cartesian2(0, -20)
    },
    billboard: {
      image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAABGdBTUEAAK/INwWK6QAAABl0RVh0U29mdHdhcmUAQWRvYmUgSW1hZ2VSZWFkeXHJZTwAAAJOSURBVDjLpZPLaxNRFIe/996ZSSZp0jRNM5mmadKmTdKmTZq0aZqkTdK0aZq0TZO0TZOmaZqmTZOmaZqkTZOmaZqkTdKZzCSZzL33HBE86EEQD3px4XsQ9OIFf0DxE7jx4EUvIiKC3hS8iOJFj4oXvHjx4kFEvHjx4MHj4X2dSTpZdPHBwXv58Z3znO/8zjkMwzB/IfwL4Z8I913XvXv79u3dWq12Y3V19XQ2mz3Z29v7KZfL3a3X6z9UKpWfFhcXb7ZarXO1Wu1Cq9W6UK/XLzcajQuNRuN8s9k832g0zjUajQvNZvNCq9U632g0zjebzQvNZvN8s9k832w2z7daLfjvcrkcCoVCJpPJTExMjKXT6fFUKjU2NjY2lk6nx8bHx8fS6fT4+Pj4WDqdHh8fHx9Lp9Pj6XR6fHx8fHx8fHw8nU6Pj4+Pj6fT6fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx......'
    }
  })
}

// 生命周期
onMounted(() => {
  initCesium()
})

onBeforeUnmount(() => {
  if (viewer) {
    viewer.destroy()
    viewer = null
  }
  clearDrawing()
  clearViewFrustum()
})
</script>

<style scoped>
.cesium-container {
  position: relative;
}

.toolbar {
  position: absolute;
  top: 10px;
  left: 10px;
  z-index: 1000;
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  background: rgba(255, 255, 255, 0.8);
  padding: 10px;
  border-radius: 6px;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
}

button {
  padding: 8px 12px;
  font-size: 14px;
  border: none;
  background: #4285f4;
  color: white;
  border-radius: 4px;
  cursor: pointer;
}

button:hover {
  background: #3367d6;
}
</style>