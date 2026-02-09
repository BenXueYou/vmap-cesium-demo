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
  getDefaultTrailImage,
} from "./customMaterials";

export type CleanupFn = () => void;

export type MaterialDemo = {
  key: string;
  label: string;
  run: (viewer: Viewer) => CleanupFn;
};

const demoImageUrl = "/CesiumMan_img0.jpg";

export const entityMaterialDemos: MaterialDemo[] = [
  {
    key: "ColorMaterialProperty",
    label: "Entity / ColorMaterialProperty（纯色材质）",
    run(viewer) {
      flyHome(viewer);
      const rect = addRectangleEntity(viewer, Cesium.Color.RED.withAlpha(0.7));
      return () => {
        viewer.entities.remove(rect);
      };
    },
  },
  {
    key: "ImageMaterialProperty",
    label: "Entity / ImageMaterialProperty（图片贴图/纹理）",
    run(viewer) {
      flyHome(viewer);
      const material = new Cesium.ImageMaterialProperty({
        image: demoImageUrl,
        repeat: new Cesium.Cartesian2(2, 2),
        color: Cesium.Color.WHITE,
        transparent: true,
      });
      const rect = addRectangleEntity(viewer, material);
      return () => {
        viewer.entities.remove(rect);
      };
    },
  },
  {
    key: "CheckerboardMaterialProperty",
    label: "Entity / CheckerboardMaterialProperty（棋盘格）",
    run(viewer) {
      flyHome(viewer);
      const material = new Cesium.CheckerboardMaterialProperty({
        evenColor: Cesium.Color.WHITE.withAlpha(0.9),
        oddColor: Cesium.Color.BLACK.withAlpha(0.9),
        repeat: new Cesium.Cartesian2(8, 8),
      });
      const rect = addRectangleEntity(viewer, material);
      return () => {
        viewer.entities.remove(rect);
      };
    },
  },
  {
    key: "StripeMaterialProperty",
    label: "Entity / StripeMaterialProperty（条纹）",
    run(viewer) {
      flyHome(viewer);
      const material = new Cesium.StripeMaterialProperty({
        evenColor: Cesium.Color.WHITE.withAlpha(0.8),
        oddColor: Cesium.Color.BLUE.withAlpha(0.8),
        repeat: 12,
        offset: 0,
        orientation: Cesium.StripeOrientation.VERTICAL,
      });
      const rect = addRectangleEntity(viewer, material);
      return () => {
        viewer.entities.remove(rect);
      };
    },
  },
  {
    key: "GridMaterialProperty",
    label: "Entity / GridMaterialProperty（网格）",
    run(viewer) {
      flyHome(viewer);
      const material = new Cesium.GridMaterialProperty({
        color: Cesium.Color.LIME.withAlpha(0.9),
        cellAlpha: 0.2,
        lineCount: new Cesium.Cartesian2(10, 10),
        lineThickness: new Cesium.Cartesian2(2, 2),
      });
      const rect = addRectangleEntity(viewer, material);
      return () => {
        viewer.entities.remove(rect);
      };
    },
  },
  {
    key: "PolylineArrowMaterialProperty",
    label: "Entity / PolylineArrowMaterialProperty（线箭头）",
    run(viewer) {
      flyHome(viewer);
      const material = new Cesium.PolylineArrowMaterialProperty(
        Cesium.Color.CYAN.withAlpha(0.9),
      );
      const line = addPolylineEntity(viewer, material);
      return () => {
        viewer.entities.remove(line);
      };
    },
  },
  {
    key: "PolylineDashMaterialProperty",
    label: "Entity / PolylineDashMaterialProperty（虚线）",
    run(viewer) {
      flyHome(viewer);
      const material = new Cesium.PolylineDashMaterialProperty({
        color: Cesium.Color.MAGENTA.withAlpha(0.9),
        gapColor: Cesium.Color.BLACK.withAlpha(0.0),
        dashLength: 16,
      });
      const line = addPolylineEntity(viewer, material);
      return () => {
        viewer.entities.remove(line);
      };
    },
  },
  {
    key: "PolylineGlowMaterialProperty",
    label: "Entity / PolylineGlowMaterialProperty（发光线）",
    run(viewer) {
      flyHome(viewer);
      const material = new Cesium.PolylineGlowMaterialProperty({
        color: Cesium.Color.YELLOW.withAlpha(0.9),
        glowPower: 0.2,
        taperPower: 1.0,
      });
      const line = addPolylineEntity(viewer, material);
      return () => {
        viewer.entities.remove(line);
      };
    },
  },
  {
    key: "PolylineOutlineMaterialProperty",
    label: "Entity / PolylineOutlineMaterialProperty（描边线）",
    run(viewer) {
      flyHome(viewer);
      const material = new Cesium.PolylineOutlineMaterialProperty({
        color: Cesium.Color.WHITE.withAlpha(0.9),
        outlineColor: Cesium.Color.RED.withAlpha(0.9),
        outlineWidth: 2,
      });
      const line = addPolylineEntity(viewer, material);
      return () => {
        viewer.entities.remove(line);
      };
    },
  },
  {
    key: "CompositeMaterialProperty",
    label: "Entity / CompositeMaterialProperty（按时间区间切换材质：Color -> Checkerboard）",
    run(viewer) {
      flyHome(viewer);

      const originalClock = {
        startTime: viewer.clock.startTime.clone(),
        stopTime: viewer.clock.stopTime.clone(),
        currentTime: viewer.clock.currentTime.clone(),
        multiplier: viewer.clock.multiplier,
        shouldAnimate: viewer.clock.shouldAnimate,
      };

      const start = Cesium.JulianDate.now();
      const mid = Cesium.JulianDate.addSeconds(start, 3, new Cesium.JulianDate());
      const stop = Cesium.JulianDate.addSeconds(start, 6, new Cesium.JulianDate());

      const composite = new Cesium.CompositeMaterialProperty();
      composite.intervals.addInterval(
        new Cesium.TimeInterval({
          start,
          stop: mid,
          data: new Cesium.ColorMaterialProperty(Cesium.Color.ORANGE.withAlpha(0.8)),
        }),
      );
      composite.intervals.addInterval(
        new Cesium.TimeInterval({
          start: mid,
          stop,
          data: new Cesium.CheckerboardMaterialProperty({
            evenColor: Cesium.Color.WHITE.withAlpha(0.9),
            oddColor: Cesium.Color.BLACK.withAlpha(0.9),
            repeat: new Cesium.Cartesian2(8, 8),
          }),
        }),
      );

      const rect = addRectangleEntity(viewer, composite);

      viewer.clock.startTime = start.clone();
      viewer.clock.stopTime = stop.clone();
      viewer.clock.currentTime = start.clone();
      viewer.clock.multiplier = 1;
      viewer.clock.shouldAnimate = true;

      return () => {
        viewer.entities.remove(rect);
        viewer.clock.startTime = originalClock.startTime;
        viewer.clock.stopTime = originalClock.stopTime;
        viewer.clock.currentTime = originalClock.currentTime;
        viewer.clock.multiplier = originalClock.multiplier;
        viewer.clock.shouldAnimate = originalClock.shouldAnimate;
      };
    },
  },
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
];
