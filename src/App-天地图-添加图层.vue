<template>
  <div class="cesium-container">
    <!-- Cesium地图容器 -->
    <div id="cesiumContainer" ref="cesiumContainer"></div>

    <!-- 控制按钮 -->
    <div class="toolbar">
      <button @click="setZoomLevel(10)">缩放至10级</button>
      <button @click="startDrawing('point')">测点</button>
      <button @click="startDrawing('polyline')">测距</button>
      <button @click="startDrawing('polygon')">测面</button>
      <button @click="startDrawing('path')">轨迹</button>
      <button @click="toggle2D3D">
        {{ is2D ? "切换到3D" : "切换到2D" }}
      </button>
      <button @click="addOverlays">添加覆盖物</button>
      <button @click="drawFrustum">绘制视锥</button>
    </div>
  </div>
</template>

<script setup>
import { onMounted, ref, shallowRef } from "vue";
import * as Cesium from "cesium";

// 容器引用
const cesiumContainer = ref(null);

// Cesium Viewer 实例
let viewer = null;
let is2D = shallowRef(false);

// 绘制相关
let drawingMode = "";
let activeEntity = null;
let handler = null;

// 天地图影像与地形服务 (请替换为你的有效Token)
// const tdtToken = "57962be20a8da51ffd5d652bbc86325a"; // 请访问 https://www.tianditu.gov.cn/ 获取
// const tdtImgUrl = `https://t{s}.tianditu.gov.cn/img_c/wmts?service=wmts&request=GetTile&version=1.0.0&layer=img&tileMatrixSet=c&TileMatrix={TileMatrix}&TileRow={TileRow}&TileCol={TileCol}&style=default&format=tiles&tk=${tdtToken}`;
// const tdtTerUrl = `https://t{s}.tianditu.gov.cn/ter_c/wmts?service=wmts&request=GetTile&version=1.0.0&layer=ter&tileMatrixSet=c&TileMatrix={TileMatrix}&TileRow={TileRow}&TileCol={TileCol}&style=default&format=tiles&tk=${tdtToken}`;
// const tdtImgUrl = `https://t{s}.tianditu.gov.cn/DataServer?T=vec_c&x={x}&y={y}&l={z}&tk=${tdtToken}`;
// const tdtCvaUrl = `https://t{s}.tianditu.gov.cn/DataServer?T=cva_c&x={x}&y={y}&l={z}&tk=${tdtToken}`; // 标注层
// 初始化地图
onMounted(async () => {
  if (!cesiumContainer.value) return;
  const tdtToken = "57962be20a8da51ffd5d652bbc86325a"; // 您的有效 Token
  const tdtImgUrl = `https://t{s}.tianditu.gov.cn/DataServer?T=vec_c&x={x}&y={reverseY}&l={z}&tk=${tdtToken}`;
  const tdtCvaUrl = `https://t{s}.tianditu.gov.cn/DataServer?T=cva_c&x={x}&y={reverseY}&l={z}&tk=${tdtToken}`;
  let imgProvider, cvaProvider;

  try {
    imgProvider = new Cesium.UrlTemplateImageryProvider({
      url: tdtImgUrl,
      subdomains: ["0", "1", "2", "3", "4", "5", "6", "7"], // ✅ 正确的子域
      tilingScheme: new Cesium.WebMercatorTilingScheme(), // 可选
      maximumLevel: 18,
      credit: "天地图矢量底图",
    });

    cvaProvider = new Cesium.UrlTemplateImageryProvider({
      url: tdtCvaUrl,
      subdomains: ["0", "1", "2", "3", "4", "5", "6", "7"], // ✅ 正确的子域
      tilingScheme: new Cesium.WebMercatorTilingScheme(), // 可选
      tileWidth: 256,
      tileHeight: 256,
      maximumLevel: 18,
      credit: "天地图标注",
    });

    console.log("TDT ImageryProviders created with reverseY");
  } catch (error) {
    console.error("Failed to create TDT imagery providers:", error);
    return;
  }

  viewer = new Cesium.Viewer(cesiumContainer.value, {
    // terrainProvider: new Cesium.CesiumTerrainProvider({
    //   url: Cesium.IonResource.fromAssetId(1),
    //   requestVertexNormals: true,
    //   requestWaterMask: true,
    // }),
    // 替换掉你的天地图 imageryProvider 配置
    imageryProvider: imgProvider,
    baseLayerPicker: false,
    animation: false,
    timeline: false,
    fullscreenButton: false,
    geocoder: false,
    homeButton: false,
    sceneModePicker: false,
    navigationHelpButton: false,
    infoBox: false,
    selectionIndicator: false,
    scene3DOnly: false,
    useBrowserRecommendedResolution: false,
    requestRenderMode: false,
    sceneMode: Cesium.SceneMode.SCENE3D,
    targetFrameRate: 30, // 限制帧率
    useBrowserRecommendedResolution: false,
    resolutionScale: 0.75, // 降低渲染分辨率
    requestRenderMode: true, // 只在需要时渲染
    destination: Cesium.Cartesian3.fromDegrees(120.16, 30.25, 5000000),
  });

  // 添加标注层
  viewer.imageryLayers.addImageryProvider(cvaProvider);

  // 飞到杭州
  viewer.camera.flyTo({
    destination: Cesium.Cartesian3.fromDegrees(120.193826, 30.267507, 5000),
    duration: 3,
  });

  handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
});

// 设置缩放
function setZoomLevel(level) {
  if (!viewer) return;
  const camera = viewer.camera;
  const position = camera.position;
  const cartographic = Cesium.Cartographic.fromCartesian(position);
  const height = 1000000 / level; // 简单的高度计算
  viewer.camera.setView({
    destination: Cesium.Cartesian3.fromRadians(
      cartographic.longitude,
      cartographic.latitude,
      height
    ),
  });
}

// 切换2D/3D
function toggle2D3D() {
  if (!viewer) return;
  const mode = is2D.value ? Cesium.SceneMode.SCENE3D : Cesium.SceneMode.SCENE2D;
  viewer.scene.mode = mode;
  is2D.value = !is2D.value;
}

// 开始绘制
function startDrawing(type) {
  if (!viewer || !handler) return;
  drawingMode = type;
  activeEntity = null;

  // 清除上次绘制
  viewer.entities.removeAll();

  const tooltip = document.createElement("div");
  tooltip.style.position = "absolute";
  tooltip.style.background = "rgba(0,0,0,0.7)";
  tooltip.style.color = "white";
  tooltip.style.padding = "4px 8px";
  tooltip.style.zIndex = "1000";
  tooltip.style.pointerEvents = "none";
  tooltip.style.fontSize = "12px";
  document.body.appendChild(tooltip);

  const showTooltip = (text, position) => {
    tooltip.style.left = position.x + 10 + "px";
    tooltip.style.top = position.y + 10 + "px";
    tooltip.innerHTML = text;
  };

  handler.setInputAction((movement) => {
    const ellipsoid = viewer.scene.globe.ellipsoid;
    const cartesian = viewer.camera.pickEllipsoid(movement.position, ellipsoid);
    if (!cartesian) return;

    const carto = Cesium.Cartographic.fromCartesian(cartesian);
    const lon = Cesium.Math.toDegrees(carto.longitude);
    const lat = Cesium.Math.toDegrees(carto.latitude);

    if (!activeEntity) {
      if (type === "point") {
        activeEntity = viewer.entities.add({
          position: cartesian,
          point: { pixelSize: 8, color: Cesium.Color.RED },
        });
      } else if (type === "polyline" || type === "polygon" || type === "path") {
        activeEntity = viewer.entities.add({
          polyline: {
            positions: [cartesian],
            width: 3,
            material: Cesium.Color.YELLOW,
          },
        });
      }
    } else {
      if (activeEntity.polyline) {
        const positions = activeEntity.polyline.positions.getValue();
        positions.push(cartesian);
        activeEntity.polyline.positions.setValue(positions);
      }
    }

    showTooltip(
      `经度: ${lon.toFixed(6)}°<br>纬度: ${lat.toFixed(6)}°`,
      movement.position
    );
  }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

  handler.setInputAction((movement) => {
    if (activeEntity && drawingMode === "point") {
      handler.destroy();
      document.body.removeChild(tooltip);
      return;
    }
    // 实时更新
    const ellipsoid = viewer.scene.globe.ellipsoid;
    const cartesian = viewer.camera.pickEllipsoid(
      movement.endPosition,
      ellipsoid
    );
    if (!cartesian || !activeEntity) return;

    if (activeEntity.polyline) {
      const positions = activeEntity.polyline.positions.getValue();
      if (positions.length > 0) {
        positions[positions.length - 1] = cartesian;
        activeEntity.polyline.positions.setValue(positions);
      }
    }
  }, Cesium.ScreenSpaceEventType.MOUSE_MOVE);

  // 右键结束
  handler.setInputAction(() => {
    handler.destroy();
    document.body.removeChild(tooltip);
    drawingMode = "";
  }, Cesium.ScreenSpaceEventType.RIGHT_CLICK);
}

// 添加覆盖物
function addOverlays() {
  if (!viewer) return;
  viewer.entities.removeAll();

  const position = Cesium.Cartesian3.fromDegrees(120.2, 30.25, 100);

  viewer.entities.add({
    name: "Billboard",
    position: position,
    billboard: {
      image: "/cesium/Assets/Textures/maki/circle.png", // 使用 Cesium 内置图标
      scale: 1.0,
    },
  });

  viewer.entities.add({
    name: "Label",
    position: Cesium.Cartesian3.fromDegrees(120.21, 30.25, 100),
    label: {
      text: "杭州",
      font: "16px sans-serif",
      fillColor: Cesium.Color.WHITE,
      outlineColor: Cesium.Color.BLACK,
      outlineWidth: 2,
      verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
      pixelOffset: new Cesium.Cartesian2(0, -10),
    },
  });

  // 3D 模型 (使用 Cesium 内置模型)
  viewer.entities.add({
    name: "3D Model",
    position: Cesium.Cartesian3.fromDegrees(120.19, 30.24, 100),
    model: {
      uri: "/cesium/Apps/SampleData/models/CesiumAir/Cesium_Air.glb",
      scale: 10,
    },
  });
}

// 绘制视锥体（简化版：从相机位置向当前方向绘制一个锥体）
function drawFrustum() {
  if (!viewer) return;
  const camera = viewer.camera;
  const pos = camera.positionWC;
  const dir = camera.directionWC;
  const up = camera.upWC;
  const right = camera.rightWC;

  const length = 1000;
  const fovY = camera.frustum.fovy;
  const aspectRatio = camera.frustum.aspectRatio;

  const halfHeight = Math.tan(fovY / 2) * length;
  const halfWidth = halfHeight * aspectRatio;

  // 计算远平面四个角点
  const centerFar = Cesium.Cartesian3.add(
    pos,
    Cesium.Cartesian3.multiplyByScalar(dir, length, new Cesium.Cartesian3()),
    new Cesium.Cartesian3()
  );

  const farUp = Cesium.Cartesian3.multiplyByScalar(
    up,
    halfHeight,
    new Cesium.Cartesian3()
  );
  const farRight = Cesium.Cartesian3.multiplyByScalar(
    right,
    halfWidth,
    new Cesium.Cartesian3()
  );

  const farTopLeft = Cesium.Cartesian3.subtract(
    centerFar,
    farRight,
    new Cesium.Cartesian3()
  );
  Cesium.Cartesian3.add(farTopLeft, farUp, farTopLeft);

  const farTopRight = Cesium.Cartesian3.add(
    centerFar,
    farRight,
    new Cesium.Cartesian3()
  );
  Cesium.Cartesian3.add(farTopRight, farUp, farTopRight);

  const farBottomRight = Cesium.Cartesian3.subtract(
    centerFar,
    farUp,
    new Cesium.Cartesian3()
  );
  Cesium.Cartesian3.add(farBottomRight, farRight, farBottomRight);

  const farBottomLeft = Cesium.Cartesian3.subtract(
    centerFar,
    farUp,
    new Cesium.Cartesian3()
  );
  Cesium.Cartesian3.subtract(farBottomLeft, farRight, farBottomLeft);

  // 创建视锥线
  const positions = [
    pos,
    farTopLeft,
    farTopLeft,
    farTopRight,
    farTopRight,
    farBottomRight,
    farBottomRight,
    farBottomLeft,
    farBottomLeft,
    farTopLeft,
    pos,
    farTopRight,
    pos,
    farBottomRight,
    pos,
    farBottomLeft,
    pos,
    farTopLeft,
  ];

  viewer.entities.add({
    name: "Camera Frustum",
    polylineCollection: new Cesium.PolylineCollection({
      polylines: [
        {
          positions: positions,
          width: 1.0,
          material: Cesium.Color.CYAN.withAlpha(0.8),
        },
      ],
    }),
  });

  // 为了兼容性，我们使用多个 polyline 实体
  viewer.entities.removeAll(); // 清除之前的
  viewer.entities.add({
    name: "Frustum Line 1",
    polyline: {
      positions: [pos, farTopLeft],
      width: 1.0,
      material: Cesium.Color.CYAN.withAlpha(0.8),
    },
  });
  viewer.entities.add({
    name: "Frustum Line 2",
    polyline: {
      positions: [farTopLeft, farTopRight],
      width: 1.0,
      material: Cesium.Color.CYAN.withAlpha(0.8),
    },
  });
  viewer.entities.add({
    name: "Frustum Line 3",
    polyline: {
      positions: [farTopRight, farBottomRight],
      width: 1.0,
      material: Cesium.Color.CYAN.withAlpha(0.8),
    },
  });
  viewer.entities.add({
    name: "Frustum Line 4",
    polyline: {
      positions: [farBottomRight, farBottomLeft],
      width: 1.0,
      material: Cesium.Color.CYAN.withAlpha(0.8),
    },
  });
  viewer.entities.add({
    name: "Frustum Line 5",
    polyline: {
      positions: [farBottomLeft, farTopLeft],
      width: 1.0,
      material: Cesium.Color.CYAN.withAlpha(0.8),
    },
  });
  // 连接相机位置到其他角点
  viewer.entities.add({
    name: "Frustum Line 6",
    polyline: {
      positions: [pos, farTopRight],
      width: 1.0,
      material: Cesium.Color.CYAN.withAlpha(0.8),
    },
  });
  viewer.entities.add({
    name: "Frustum Line 7",
    polyline: {
      positions: [pos, farBottomRight],
      width: 1.0,
      material: Cesium.Color.CYAN.withAlpha(0.8),
    },
  });
  viewer.entities.add({
    name: "Frustum Line 8",
    polyline: {
      positions: [pos, farBottomLeft],
      width: 1.0,
      material: Cesium.Color.CYAN.withAlpha(0.8),
    },
  });
}
</script>

<style scoped>
.cesium-container {
  position: relative;
  width: 100%;
  height: 100vh;
}

#cesiumContainer {
  width: 100%;
  height: 100%;
  margin: 0;
  padding: 0;
  overflow: hidden;
}

.toolbar {
  position: absolute;
  top: 20px;
  left: 20px;
  z-index: 1000;
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  background: rgba(255, 255, 255, 0.9);
  padding: 10px;
  border-radius: 6px;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.2);
}

button {
  padding: 8px 12px;
  background: #1a73e8;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 14px;
}

button:hover {
  background: #1558b6;
}
</style>
