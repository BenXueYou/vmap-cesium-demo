import * as Cesium from "cesium";
import type { Viewer } from "cesium";
import {
  flyHome,
  addRectanglePrimitive,
  addPolylinePrimitive,
  addFlightLinePrimitive,
} from "./useMaterialAdd";
import { addDynamicRing, startDynamicRing, type RingDirection } from "./useDynamicRing";
import {
  registerCustomMaterials,
  createCustomPulseMaterial,
  createCustomFlowMaterial,
  createCustomRadarMaterial,
  createCustomTrailMaterial,
  getDefaultTrailImage,
} from "./customMaterials";



export type CleanupFn = () => void;

export type MaterialDemo = {
  key: string;
  label: string;
  run: (viewer: Viewer) => CleanupFn;
};

const demoImageUrl = "/CesiumMan_img0.jpg";

const RING_DEMO_CENTER = { lon: 120.3052342, lat: 29.0248963 };

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = Cesium.Math.clamp((x - edge0) / (edge1 - edge0), 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}


export const primitiveCustomMaterialDemos: MaterialDemo[] = [
  {
    key: "CustomPulse",
    label: "Primitive / 自定义材质 CustomPulse（扩散光圈，Fabric + Material）",
    run(viewer) {
      registerCustomMaterials();
      flyHome(viewer);

      const material = createCustomPulseMaterial({
        color: Cesium.Color.CYAN.withAlpha(0.9),
        speed: 0.9,
        ringWidth: 0.08,
      });
      const primitive = addRectanglePrimitive(viewer, material);

      const startMs = performance.now();
      const removePreRender = viewer.scene.preRender.addEventListener(() => {
        material.uniforms.time = (performance.now() - startMs) / 1000.0;
      });

      return () => {
        removePreRender();
        viewer.scene.primitives.remove(primitive);
      };
    },
  },
  {
    key: "CustomFlowPolyline",
    label: "Primitive / 自定义材质 CustomFlow（流动条带线，Fabric + Material）",
    run(viewer) {
      registerCustomMaterials();
      flyHome(viewer);

      const material = createCustomFlowMaterial({
        color: Cesium.Color.GOLD.withAlpha(0.95),
        speed: 0.1,
        repeat: 10.0,
        thickness: 0.22,
      });
      const primitive = addPolylinePrimitive(viewer, material);

      const startMs = performance.now();
      const removePreRender = viewer.scene.preRender.addEventListener(() => {
        material.uniforms.time = (performance.now() - startMs) / 1000.0;
      });

      return () => {
        removePreRender();
        viewer.scene.primitives.remove(primitive);
      };
    },
  },
  {
    key: "CustomRadar",
    label: "Primitive / 自定义材质 CustomRadar（雷达扫描扇形：旋转扫面）",
    run(viewer) {
      registerCustomMaterials();
      flyHome(viewer);

      const material = createCustomRadarMaterial({
        color: new Cesium.Color(0.0, 1.0, 0.6, 0.75),
        speed: 1.2,
        halfAngle: 0.55,
        radius: 1.15,
      });
      const primitive = addRectanglePrimitive(viewer, material);

      const startMs = performance.now();
      const removePreRender = viewer.scene.preRender.addEventListener(() => {
        material.uniforms.time = (performance.now() - startMs) / 1000.0;
      });

      return () => {
        removePreRender();
        viewer.scene.primitives.remove(primitive);
      };
    },
  },
  {
    key: "CustomTrail",
    label: "Primitive / 自定义材质 CustomTrail（沿线贴图流动：管线 trail）",
    run(viewer) {
      registerCustomMaterials();
      flyHome(viewer);

      const material = createCustomTrailMaterial({
        image: getDefaultTrailImage(),
        color: Cesium.Color.CYAN.withAlpha(0.95),
        speed: 2.0,
        repeat: 10.0,
      });
      const primitive = addPolylinePrimitive(viewer, material);

      const startMs = performance.now();
      const removePreRender = viewer.scene.preRender.addEventListener(() => {
        material.uniforms.time = (performance.now() - startMs) / 1000.0;
      });

      return () => {
        removePreRender();
        viewer.scene.primitives.remove(primitive);
      };
    },
  },
  {
    key: "CustomFlightLine",
    label: "Primitive / 自定义材质 CustomFlightLine（航线：宽带箭头 + 中心虚线，PolylineGeometry + PolylineMaterialAppearance）",
    run(viewer) {
      registerCustomMaterials();
      flyHome(viewer);

      // wrapper 内部会创建 2 个 Primitive，并自动更新 baseMaterial.uniforms.time
      return addFlightLinePrimitive(viewer, {
        baseWidth: 18,
        centerWidth: 2,
        flight: {
          color: new Cesium.Color(0.0, 1.0, 0.3, 0.85),
          arrowColor: new Cesium.Color(0.75, 1.0, 0.75, 0.95),
          speed: 1.4,
          repeat: 12.0,
          arrowLength: 0.6,
          arrowWidth: 0.16,
          edgeFade: 0.1,
        },
        dash: {
          color: Cesium.Color.WHITE.withAlpha(0.9),
          dashLength: 18.0,
          dashPattern: 255.0,
        },
      });
    },
  }
];
