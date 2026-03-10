import * as Cesium from "cesium";
import type { Viewer } from "cesium";
import { addRectangleEntity, flyHome, addPolylineEntity } from "./useMaterialAdd";
import {
  registerCustomMaterials,
  CustomPulseMaterialProperty,
  CustomFlowMaterialProperty,
  CustomVerticalGradientMaterialProperty,
  CustomRadarMaterialProperty,
  CustomTrailMaterialProperty,
  CustomFlightLineMaterialProperty,
  getDefaultTrailImage,
} from "./customMaterials";

export type CleanupFn = () => void;

export type MaterialDemo = {
  key: string;
  label: string;
  run: (viewer: Viewer) => CleanupFn;
};

export const entityCustomMaterialDemos: MaterialDemo[] = [
  {
    key: "CustomPulse",
    label: "Entity / 自定义材质 CustomPulse（扩散光圈，Fabric + MaterialProperty）",
    run(viewer) {
      registerCustomMaterials();
      flyHome(viewer);
      const rect = addRectangleEntity(
        viewer,
        new CustomPulseMaterialProperty({
          color: Cesium.Color.CYAN.withAlpha(0.9),
          speed: 0.9,
          ringWidth: 0.08,
        }),
      );
      return () => viewer.entities.remove(rect);
    },
  },
  {
    key: "CustomFlowPolyline",
    label: "Entity / 自定义材质 CustomFlow（流动条带线，Fabric + MaterialProperty）",
    run(viewer) {
      registerCustomMaterials();
      flyHome(viewer);
      const line = addPolylineEntity(
        viewer,
        new CustomFlowMaterialProperty({
          color: Cesium.Color.GOLD.withAlpha(0.95),
          speed: 1.6,
          repeat: 10.0,
          thickness: 0.22,
        }),
      );
      return () => viewer.entities.remove(line);
    },
  },
  {
    key: "CustomVerticalGradient",
    label: "Entity / 自定义材质 CustomVerticalGradient（竖向渐变填充）",
    run(viewer) {
      registerCustomMaterials();
      flyHome(viewer);
      const rect = addRectangleEntity(
        viewer,
        new CustomVerticalGradientMaterialProperty({
          colorTop: new Cesium.Color(0.2, 0.8, 1.0, 0.95),
          colorBottom: new Cesium.Color(0.0, 0.0, 0.2, 0.95),
          alpha: 0.9,
        }),
      );
      return () => viewer.entities.remove(rect);
    },
  },
  {
    key: "CustomRadar",
    label: "Entity / 自定义材质 CustomRadar（雷达扫描扇形：旋转扫面）",
    run(viewer) {
      registerCustomMaterials();
      flyHome(viewer);
      const rect = addRectangleEntity(
        viewer,
        new CustomRadarMaterialProperty({
          color: new Cesium.Color(0.0, 1.0, 0.6, 0.75),
          speed: 1.2,
          halfAngle: 0.55,
          radius: 1.15,
        }),
      );
      return () => viewer.entities.remove(rect);
    },
  },
  {
    key: "CustomTrail",
    label: "Entity / 自定义材质 CustomTrail（沿线贴图流动：管线 trail）",
    run(viewer) {
      registerCustomMaterials();
      flyHome(viewer);
      const line = addPolylineEntity(
        viewer,
        new CustomTrailMaterialProperty({
          image: getDefaultTrailImage(),
          color: Cesium.Color.CYAN.withAlpha(0.95),
          speed: 2.0,
          repeat: 10.0,
        }),
      );
      return () => viewer.entities.remove(line);
    },
  },
  {
    key: "CustomFlightLine",
    label: "Entity / 自定义材质 CustomFlightLine（航线：宽带箭头）",
    run(viewer) {
      registerCustomMaterials();
      flyHome(viewer);

      // Base wide arrow band
      const base = addPolylineEntity(
        viewer,
        new CustomFlightLineMaterialProperty({
          color: new Cesium.Color(0.0, 1.0, 0.3, 0.85),
          arrowColor: new Cesium.Color(0.75, 1.0, 0.75, 0.95),
          speed: 1.0, // 改成 1.0~2.0 可让箭头沿线流动
          repeat: 12.0,
          arrowLength: 0.6,
          arrowWidth: 0.32,
          edgeFade: 0.2,
        }),
        18,
        {
          // 视角拉远更稀疏，拉近更密集（并避免拉伸变形）
          distanceScale: 1000.0,
          repeatFactorClamp: new Cesium.Cartesian2(0.05, 6.0),
        },
      );

      return () => viewer.entities.remove(base);
    },
  },
];
