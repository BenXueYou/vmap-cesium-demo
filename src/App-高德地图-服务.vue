<template>
  <div id="cesiumContainer"></div>
  <div class="toolbar">
    <button @click="zoomIn">放大</button>
    <button @click="zoomOut">缩小</button>
    <button @click="toggle2D3D">{{ is3D ? "切换到 2D" : "切换到 3D" }}</button>
    <button @click="startDrawing('point')">绘制点</button>
    <button @click="startDrawing('line')">绘制线</button>
    <button @click="startDrawing('polygon')">绘制区域</button>
    <button @click="startDrawing('polyline')">绘制轨迹</button>
    <button @click="drawFrustum">绘制视锥</button>
    <button @click="addSampleEntities">添加示例覆盖物</button>
  </div>
</template>

<script setup>
import { onMounted, ref, onUnmounted } from "vue";
// 模块化导入 Cesium 组件 - 注意：不导入 createWorldTerrain
import {
  Viewer,
  UrlTemplateImageryProvider,
  Cartesian3,
  WebMercatorProjection,
  SceneMode,
  Color,
  CallbackProperty,
  PolygonHierarchy,
  ScreenSpaceEventType,
  Math as CesiumMath,
  Cartographic,
  Matrix4,
  Quaternion,
  Cartesian2,
  VerticalOrigin,
  LabelStyle,
  GeometryInstance,
  ColorGeometryInstanceAttribute,
  FrustumOutlineGeometry,
  PerspectiveFrustum,
  Primitive,
  PerInstanceColorAppearance,
  CesiumTerrainProvider,
  createWorldTerrainAsync,
  IonResource,
  Ion, // 仍然需要导入 Ion 来设置 token
  // createWorldTerrain, // 移除此行
} from "cesium";

const CESIUM_ION_TOKEN = import.meta.env.VITE_CESIUM_TOKEN;
// 引用 Cesium Viewer 实例
const viewer = ref(null);
const drawingEntity = ref(null);
const activeShapePoints = ref([]);
const floatingPoint = ref(null);
const drawingMode = ref(null);
const is3D = ref(true);

// 初始化地图
const initMap = async () => {
  try {
    if (CESIUM_ION_TOKEN) {
      Ion.defaultAccessToken = CESIUM_ION_TOKEN;
      console.log("Cesium Ion Access Token 已设置");
    } else {
      console.warn(
        "警告: 未设置有效的 Cesium Ion Access Token。地形可能无法加载。请在代码中设置 CESIUM_ION_TOKEN。"
      );
    }
    let terrainProvider = await createWorldTerrainAsync();
    if (!terrainProvider) {
      terrainProvider = new CesiumTerrainProvider({
        url: IonResource.fromAssetId(1),
        requestWaterMask: true,
        requestVertexNormals: true
      }); // 使用上面创建的地形提供者
    }
    console.log("地形提供者已创建", terrainProvider);
    // 设置默认视角为杭州市中心
    const hangzhouCenter = Cartesian3.fromDegrees(120.16142, 30.27917, 1000);
    viewer.value = new Viewer("cesiumContainer", {
      imageryProvider: new UrlTemplateImageryProvider({
        url: "https://webst02.is.autonavi.com/appmaptile?style=6&x={x}&y={y}&z={z}", // 高德影像图 (修复了链接)
      }),
      // terrainProvider: terrainProvider,
      destination: hangzhouCenter,
      // 关闭默认UI控件
      animation: false,
      baseLayerPicker: false,
      fullscreenButton: false,
      vrButton: false,
      geocoder: false,
      homeButton: false,
      infoBox: false,
      sceneModePicker: false, // 我们自己实现切换
      selectionIndicator: false,
      timeline: false,
      navigationHelpButton: false,
      navigationInstructionsInitiallyVisible: false,
      scene3DOnly: false,
      shouldAnimate: false,
      // skyBox: true,
      // skyAtmosphere: {
      //   // ✅ 显式配置 SkyAtmosphere 并设置 dynamicAtmosphereLighting
      //   dynamicAtmosphereLighting: true,
      // },
      mapProjection: new WebMercatorProjection(),
    });
    console.log("====viewer.value===", viewer.value);
    // --- 绘制功能事件监听 ---
    viewer.value.screenSpaceEventHandler.setInputAction(function (click) {
      handleDrawingClick(click.position);
    }, ScreenSpaceEventType.LEFT_CLICK);

    viewer.value.screenSpaceEventHandler.setInputAction(function (movement) {
      handleMouseMove(movement.endPosition);
    }, ScreenSpaceEventType.MOUSE_MOVE);

    viewer.value.screenSpaceEventHandler.setInputAction(function (click) {
      finishDrawing();
    }, ScreenSpaceEventType.RIGHT_CLICK);
  } catch (error) {
    console.error("初始化 Cesium Viewer 时出错:", error);
  }
};

// --- 以下函数与之前版本基本相同 ---
const zoomIn = () => {
  if (viewer.value)
    viewer.value.camera.zoomIn(viewer.value.camera.defaultZoomAmount);
};
const zoomOut = () => {
  if (viewer.value)
    viewer.value.camera.zoomOut(viewer.value.camera.defaultZoomAmount);
};

const toggle2D3D = () => {
  if (viewer.value) {
    if (is3D.value) {
      viewer.value.scene.mode = SceneMode.SCENE2D;
    } else {
      viewer.value.scene.mode = SceneMode.SCENE3D;
    }
    is3D.value = !is3D.value;
  }
};

const startDrawing = (mode) => {
  if (drawingMode.value) cancelDrawing();
  drawingMode.value = mode;
  activeShapePoints.value = [];
  if (floatingPoint.value) {
    viewer.value.entities.remove(floatingPoint.value);
    floatingPoint.value = null;
  }
  if (mode === "point") return;
  else if (mode === "line" || mode === "polyline") {
    drawingEntity.value = viewer.value.entities.add({
      polyline: {
        positions: new CallbackProperty(() => activeShapePoints.value, false),
        width: 3,
        material: Color.RED.withAlpha(0.7),
      },
    });
  } else if (mode === "polygon") {
    drawingEntity.value = viewer.value.entities.add({
      polygon: {
        hierarchy: new CallbackProperty(
          () => new PolygonHierarchy(activeShapePoints.value),
          false
        ),
        material: Color.BLUE.withAlpha(0.5),
        outline: true,
        outlineColor: Color.BLUE,
        outlineWidth: 2,
      },
    });
  }
};

const handleDrawingClick = (position) => {
  if (!drawingMode.value) return;
  const cartesian = viewer.value.camera.pickEllipsoid(
    position,
    viewer.value.scene.globe.ellipsoid
  );
  if (cartesian) {
    activeShapePoints.value.push(cartesian);
    viewer.value.entities.add({
      position: cartesian,
      point: {
        pixelSize: 5,
        color: Color.RED,
        outlineColor: Color.WHITE,
        outlineWidth: 2,
      },
    });
    if (drawingMode.value === "point") finishDrawing();
  }
};

const handleMouseMove = (position) => {
  if (!drawingMode.value || activeShapePoints.value.length === 0) return;
  const cartesian = viewer.value.camera.pickEllipsoid(
    position,
    viewer.value.scene.globe.ellipsoid
  );
  if (cartesian) {
    if (!floatingPoint.value) {
      floatingPoint.value = viewer.value.entities.add({
        position: cartesian,
        point: {
          pixelSize: 5,
          color: Color.YELLOW,
          outlineColor: Color.WHITE,
          outlineWidth: 2,
        },
      });
    } else {
      floatingPoint.value.position.setValue(cartesian);
    }
    if (drawingEntity.value) {
      const positions = [...activeShapePoints.value, cartesian];
      if (drawingMode.value === "line" || drawingMode.value === "polyline") {
        drawingEntity.value.polyline.positions = positions;
      } else if (drawingMode.value === "polygon") {
        drawingEntity.value.polygon.hierarchy = new PolygonHierarchy(positions);
      }
    }
  }
};

const finishDrawing = () => {
  if (!drawingMode.value || activeShapePoints.value.length === 0) {
    cancelDrawing();
    return;
  }
  if (drawingEntity.value) viewer.value.entities.remove(drawingEntity.value);
  if (floatingPoint.value) {
    viewer.value.entities.remove(floatingPoint.value);
    floatingPoint.value = null;
  }

  let finalEntity,
    length = 0,
    area = 0;
  const positions = activeShapePoints.value;
  if (drawingMode.value === "point" && positions.length > 0) {
    finalEntity = viewer.value.entities.add({
      position: positions[0],
      point: {
        pixelSize: 10,
        color: Color.GREEN,
        outlineColor: Color.BLACK,
        outlineWidth: 1,
      },
      label: {
        text: "Point",
        font: "14px sans-serif",
        fillColor: Color.WHITE,
        outlineColor: Color.BLACK,
        outlineWidth: 2,
        style: LabelStyle.FILL_AND_OUTLINE,
        verticalOrigin: VerticalOrigin.BOTTOM,
        pixelOffset: new Cartesian2(0, -9),
      },
    });
  } else if (
    (drawingMode.value === "line" || drawingMode.value === "polyline") &&
    positions.length > 1
  ) {
    for (let i = 0; i < positions.length - 1; i++) {
      const p1 = Cartographic.fromCartesian(positions[i]);
      const p2 = Cartographic.fromCartesian(positions[i + 1]);
      const geodesic = new Cesium.EllipsoidGeodesic(p1, p2);
      length += geodesic.surfaceDistance;
    }
    finalEntity = viewer.value.entities.add({
      name: "final_line",
      polyline: {
        positions: positions,
        width: 4,
        material: Color.GREEN.withAlpha(0.8),
      },
      label: {
        text: `Length: ${length.toFixed(2)} m`,
        font: "14px sans-serif",
        fillColor: Color.WHITE,
        outlineColor: Color.BLACK,
        outlineWidth: 2,
        style: LabelStyle.FILL_AND_OUTLINE,
        pixelOffset: new Cartesian2(0, 20),
        eyeOffset: new Cartesian3(0.0, 0.0, -50.0),
      },
    });
    positions.forEach((p, i) => {
      viewer.value.entities.add({
        position: p,
        point: {
          pixelSize: 5,
          color: Color.GREEN,
          outlineColor: Color.WHITE,
          outlineWidth: 1,
        },
        label: {
          text: `${i + 1}`,
          font: "12px sans-serif",
          fillColor: Color.WHITE,
          outlineColor: Color.BLACK,
          outlineWidth: 1,
          style: LabelStyle.FILL_AND_OUTLINE,
          verticalOrigin: VerticalOrigin.BOTTOM,
          pixelOffset: new Cartesian2(0, -9),
        },
      });
    });
  } else if (drawingMode.value === "polygon" && positions.length > 2) {
    // 简化面积计算 (平面近似)
    const ellipsoid = viewer.value.scene.globe.ellipsoid;
    try {
      const cartographics = positions.map((p) =>
        ellipsoid.cartesianToCartographic(p)
      );
      for (let i = 0; i < cartographics.length; i++) {
        const j = (i + 1) % cartographics.length;
        area +=
          (cartographics[j].longitude - cartographics[i].longitude) *
          (cartographics[j].latitude + cartographics[i].latitude);
      }
      area =
        (Math.abs(area) * ellipsoid.maximumRadius * ellipsoid.maximumRadius) /
        2.0;
    } catch (e) {
      console.warn("面积计算错误:", e);
      area = 0;
    }
    finalEntity = viewer.value.entities.add({
      name: "final_polygon",
      polygon: {
        hierarchy: new PolygonHierarchy(positions),
        material: Color.CYAN.withAlpha(0.5),
        outline: true,
        outlineColor: Color.CYAN,
        outlineWidth: 2,
      },
      label: {
        text: `Area: ${area.toFixed(2)} m² (approx)`,
        font: "14px sans-serif",
        fillColor: Color.WHITE,
        outlineColor: Color.BLACK,
        outlineWidth: 2,
        style: LabelStyle.FILL_AND_OUTLINE,
        pixelOffset: new Cartesian2(0, 20),
        eyeOffset: new Cartesian3(0.0, 0.0, -50.0),
      },
    });
    positions.forEach((p, i) => {
      viewer.value.entities.add({
        position: p,
        point: {
          pixelSize: 5,
          color: Color.CYAN,
          outlineColor: Color.WHITE,
          outlineWidth: 1,
        },
        label: {
          text: `${i + 1}`,
          font: "12px sans-serif",
          fillColor: Color.WHITE,
          outlineColor: Color.BLACK,
          outlineWidth: 1,
          style: LabelStyle.FILL_AND_OUTLINE,
          verticalOrigin: VerticalOrigin.BOTTOM,
          pixelOffset: new Cartesian2(0, -9),
        },
      });
    });
  }
  cancelDrawing();
};

const cancelDrawing = () => {
  if (drawingEntity.value) {
    viewer.value.entities.remove(drawingEntity.value);
    drawingEntity.value = null;
  }
  if (floatingPoint.value) {
    viewer.value.entities.remove(floatingPoint.value);
    floatingPoint.value = null;
  }
  activeShapePoints.value = [];
  drawingMode.value = null;
};

const drawFrustum = () => {
  const camera = viewer.value.camera;
  const frustum = new PerspectiveFrustum();
  frustum.fov = CesiumMath.toRadians(60);
  frustum.aspectRatio = viewer.value.canvas.width / viewer.value.canvas.height;
  frustum.near = 1.0;
  frustum.far = 10000.0;
  const frustumGeometry = FrustumOutlineGeometry.createGeometry(
    new FrustumOutlineGeometry({ frustum: frustum })
  );
  if (!frustumGeometry) {
    console.warn("无法创建视锥几何体");
    return;
  }
  const instance = new GeometryInstance({
    geometry: frustumGeometry,
    modelMatrix: Matrix4.clone(camera.transform),
    attributes: {
      color: ColorGeometryInstanceAttribute.fromColor(Color.YELLOW),
    },
  });
  viewer.value.scene.primitives.add(
    new Primitive({
      geometryInstances: instance,
      appearance: new PerInstanceColorAppearance({
        flat: true,
        renderState: {
          lineWidth: Math.min(2.0, viewer.value.scene.maximumAliasedLineWidth),
        },
      }),
    })
  );
};

const addSampleEntities = () => {
  viewer.value.entities.add({
    name: "Billboard",
    position: Cartesian3.fromDegrees(120.16142, 30.27917, 100),
    billboard: {
      image:
        "https://img.alicdn.com/imgextra/i4/2213921780459/O1CN01HjzJHw27xv6b1ZJ_!!2213921780459.png",
      scale: 0.5,
    },
    label: {
      text: "杭州中心",
      font: "14px sans-serif",
      fillColor: Color.WHITE,
      outlineColor: Color.BLACK,
      outlineWidth: 2,
      style: LabelStyle.FILL_AND_OUTLINE,
      verticalOrigin: VerticalOrigin.BOTTOM,
      pixelOffset: new Cartesian2(0, -50),
    },
  });
  viewer.value.entities.add({
    name: "Cylinder",
    position: Cartesian3.fromDegrees(120.17, 30.28, 100),
    cylinder: {
      length: 200.0,
      topRadius: 50.0,
      bottomRadius: 50.0,
      material: Color.RED.withAlpha(0.5),
      outline: true,
      outlineColor: Color.BLACK,
    },
  });
};

onMounted(async () => {
  await initMap();
});
onUnmounted(() => {
  if (viewer.value) viewer.value.destroy();
});
</script>

<style scoped>
#cesiumContainer {
  width: 100%;
  height: 100vh;
  margin: 0;
  padding: 0;
  overflow: hidden;
}

.toolbar {
  position: absolute;
  top: 10px;
  left: 10px;
  z-index: 100;
  background-color: rgba(42, 42, 42, 0.8);
  padding: 10px;
  border-radius: 5px;
}

.toolbar button {
  margin: 5px;
  padding: 8px 12px;
  background-color: #4caf50;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
}

.toolbar button:hover {
  background-color: #45a049;
}
</style>
