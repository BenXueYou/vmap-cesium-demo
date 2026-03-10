<script setup>
// 导入Vue的ref和unref函数，以及Cesium相关功能
import { computed, onUnmounted, ref, shallowRef, unref, watch } from 'vue'
import * as Cesium from 'cesium'
import { addDrone, addCone, animateDrone } from '../libs/cesiumLoader'
import {
  entityMaterialDemos,
  primitiveMaterialDemos,
  entityCustomMaterialDemos,
  primitiveCustomMaterialDemos,
} from '../hooks/materialDemos'

// 定义组件属性，接收viewer对象
const props = defineProps(['viewer'])

const demoKind = ref('entity')
const selectedDemoKey = ref(entityMaterialDemos[0]?.key ?? '')

const demos = computed(() => {
  switch (demoKind.value) {
    case 'entity':
      return entityMaterialDemos;
    case 'primitive':
      return primitiveMaterialDemos;
    case 'customentity':
      return entityCustomMaterialDemos;
    case 'customprimitive':
      return primitiveCustomMaterialDemos;
    default:
      return entityMaterialDemos;
  }
})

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
  const viewer = unref(props.viewer)
  if (!viewer) return

  if (cleanup.value) {
    cleanup.value()
    cleanup.value = null
  }

  const demo = demos.value.find((d) => d.key === selectedDemoKey.value)
  if (!demo) return

  cleanup.value = demo.run(viewer)
}

watch([demoKind, selectedDemoKey, () => unref(props.viewer)], runSelectedDemo, {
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
    : props.viewer.scene.morphTo3D(1.5);
};

// 锥形视图添加函数
const handleAddCone = () => {
  const position = Cesium.Cartesian3.fromDegrees(120.2052342, 30.2489634, 1000);
  addCone(props.viewer, position);
  props.viewer.zoomTo(props.viewer.entities);
};

// 无人机添加函数
const handleAddDrone = async () => {
  const position = Cesium.Cartesian3.fromDegrees(120.2052342, 30.2489634, 1000) // 经纬度以及高度
  const drone = addDrone(props.viewer, position, drawingMode)

  // 确保路径正确设置
  drone.path = {
    resolution: 1,
    material: new Cesium.PolylineGlowMaterialProperty({
      glowPower: 0.2,
      color: Cesium.Color.YELLOW,
    }),
    width: 10,
  };

  // 设置时钟动画
  const { start, stop } = animateDrone(drone);
  props.viewer.clock.startTime = start.clone();
  props.viewer.clock.stopTime = stop.clone();
  props.viewer.clock.currentTime = start.clone();
  props.viewer.clock.multiplier = 10;
  props.viewer.clock.shouldAnimate = true; // 关键：启用动画

  // 确保相机聚焦到模型
  props.viewer.zoomTo(drone);
};

// 设置缩放
function setZoomLevel(level) {
  if (!props.viewer) return;
  const camera = props.viewer.camera;
  const position = camera.position;
  const cartographic = Cesium.Cartographic.fromCartesian(position);
  const height = 1000000 / level; // 简单的高度计算
  props.viewer.camera.setView({
    destination: Cesium.Cartesian3.fromRadians(
      cartographic.longitude,
      cartographic.latitude,
      height
    ),
  });
}

// 切换2D/3D
function toggle2D3D() {
  if (!props.viewer) return;
  const mode = props.viewer.scene.mode === Cesium.SceneMode.SCENE2D ? Cesium.SceneMode.SCENE3D : Cesium.SceneMode.SCENE2D;
  props.viewer.scene.mode = mode;
}

// 开始绘制
function startDrawing(type) {
  console.log("开始type绘制:", type);
  console.log("props.viewer:", props.viewer);
  console.log("props.handler:", props.handler);
  if (!props.viewer || !props.handler) return;
  console.log("开始props绘制:", props);
  drawingModeType = type;
  activeEntity = null;

  // 清除上次绘制
  props.viewer.entities.removeAll();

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

  props.handler.setInputAction((movement) => {
    console.log("左击开始绘制");
    const ellipsoid = props.viewer.scene.globe.ellipsoid;
    const cartesian = props.viewer.camera.pickEllipsoid(movement.position, ellipsoid);
    if (!cartesian) return;

    const carto = Cesium.Cartographic.fromCartesian(cartesian);
    const lon = Cesium.Math.toDegrees(carto.longitude);
    const lat = Cesium.Math.toDegrees(carto.latitude);

    if (!activeEntity) {
      if (type === "point") {
        activeEntity = props.viewer.entities.add({
          position: cartesian,
          point: { pixelSize: 8, color: Cesium.Color.RED },
        });
      } else if (type === "polyline" || type === "polygon" || type === "path") {
        activeEntity = props.viewer.entities.add({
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

  props.handler.setInputAction((movement) => {
    console.log("鼠标移动");
    if (activeEntity && drawingModeType === "point") {
      // props.handler.destroy();
      document.body.removeChild(tooltip);
      return;
    }
    // 实时更新
    const ellipsoid = props.viewer.scene.globe.ellipsoid;
    const cartesian = props.viewer.camera.pickEllipsoid(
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
  props.handler.setInputAction(() => {
    console.log("右击结束绘制");
    // props.handler.destroy();
    document.body.removeChild(tooltip);
    drawingModeType = "";
  }, Cesium.ScreenSpaceEventType.RIGHT_CLICK);
}

// 添加覆盖物
function addOverlays() {
  if (!props.viewer) return;
  props.viewer.entities.removeAll();

  const position = Cesium.Cartesian3.fromDegrees(120.2, 30.25, 100);

  props.viewer.entities.add({
    name: "Billboard",
    position: position,
    billboard: {
      image: "/cesium/Assets/Textures/maki/circle.png", // 使用 Cesium 内置图标
      scale: 1.0,
    },
  });

  props.viewer.entities.add({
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
  props.viewer.entities.add({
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
  if (!props.viewer) return;
  const camera = props.viewer.camera;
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

  props.viewer.entities.add({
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
  props.viewer.entities.removeAll(); // 清除之前的
  props.viewer.entities.add({
    name: "Frustum Line 1",
    polyline: {
      positions: [pos, farTopLeft],
      width: 1.0,
      material: Cesium.Color.CYAN.withAlpha(0.8),
    },
  });
  props.viewer.entities.add({
    name: "Frustum Line 2",
    polyline: {
      positions: [farTopLeft, farTopRight],
      width: 1.0,
      material: Cesium.Color.CYAN.withAlpha(0.8),
    },
  });
  props.viewer.entities.add({
    name: "Frustum Line 3",
    polyline: {
      positions: [farTopRight, farBottomRight],
      width: 1.0,
      material: Cesium.Color.CYAN.withAlpha(0.8),
    },
  });
  props.viewer.entities.add({
    name: "Frustum Line 4",
    polyline: {
      positions: [farBottomRight, farBottomLeft],
      width: 1.0,
      material: Cesium.Color.CYAN.withAlpha(0.8),
    },
  });
  props.viewer.entities.add({
    name: "Frustum Line 5",
    polyline: {
      positions: [farBottomLeft, farTopLeft],
      width: 1.0,
      material: Cesium.Color.CYAN.withAlpha(0.8),
    },
  });
  // 连接相机位置到其他角点
  props.viewer.entities.add({
    name: "Frustum Line 6",
    polyline: {
      positions: [pos, farTopRight],
      width: 1.0,
      material: Cesium.Color.CYAN.withAlpha(0.8),
    },
  });
  props.viewer.entities.add({
    name: "Frustum Line 7",
    polyline: {
      positions: [pos, farBottomRight],
      width: 1.0,
      material: Cesium.Color.CYAN.withAlpha(0.8),
    },
  });
  props.viewer.entities.add({
    name: "Frustum Line 8",
    polyline: {
      positions: [pos, farBottomLeft],
      width: 1.0,
      material: Cesium.Color.CYAN.withAlpha(0.8),
    },
  });
}
</script>

<template>
  <div class="c-toolbar">
    <button @click="toggleViewMode">切换2D/3D</button>
    <button @click="handleAddDrone">添加无人机</button>
    <button @click="handleAddCone">添加锥形视图</button>

    <div class="demo-panel">
      <label class="demo-row">
        <span class="demo-label">类型</span>
        <select v-model="demoKind" class="demo-select">
          <option value="entity">Entity（MaterialProperty）</option>
          <option value="customentity">Custom Entity（MaterialProperty）</option>
          <option value="primitive">Primitive（Cesium.Material）</option>
          <option value="customprimitive">Custom Primitive（Cesium.Material）</option>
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
.c-toolbar {
  position: absolute;
  top: 10px;
  right: 10px;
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
