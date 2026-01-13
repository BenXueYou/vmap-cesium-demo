<script setup>
import { onMounted, onUnmounted, ref } from 'vue'
import { initCesium, getHandleer } from './libs/cesiumLoader'
import Toolbar from './components/Toolbar.vue'
// import CesiumMap from './components/CesiumMap.vue'
const viewer = ref(null)
const handler = ref(null)
const isViewerReady = ref(false) 
// 初始化 Cesium
const initCesiumViewer = async () => {
  try {
    viewer.value = await initCesium('cesiumContainer', {
      geocoder: false,
      homeButton: false,
      SkyBox: false,
      skyAtmosphere: false,
      timeline: false, // 设置为false以隐藏时间轴
      animation: false, // 设置为false以隐藏动画控件
    });
    console.log('Cesium 初始化成功');
    isViewerReady.value = true; // 初始化完成后设置标志为true
    handler.value = getHandleer(viewer.value)

  } catch (error) {
    console.error('Cesium 初始化失败:', error);
    // 可以在这里添加错误提示，例如使用 ElMessage 或其他 UI 组件库的通知
  }
};

// 清理 Cesium 资源
const cleanupCesium = () => {
  if (viewer.value) {
    viewer.value.destroy();
    viewer.value = null;
    isViewerReady.value = false; // 清理时重置标志
    console.log('Cesium 资源已清理');
  }
};
onMounted(initCesiumViewer);
onUnmounted(cleanupCesium);
</script>

<template>
  <div id="cesiumContainer"></div>
  <!-- 加载中遮罩层 -->
  <div v-if="!isViewerReady" id="loadingOverlay">
    <h1>Loading...</h1>
  </div>
  <div v-else>
    <Toolbar :viewer="viewer" :handler="handler" />
  </div>
</template>

<style>
body {
  margin: 0;
  overflow: hidden;
}
#cesiumContainer {
  max-width: 1280px;
  height: 100vh;
}
</style>