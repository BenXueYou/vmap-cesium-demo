import * as Cesium from "cesium";
import type { Viewer } from "cesium";
import { flyHome, addRectanglePrimitive, addPolylinePrimitive } from "./useMaterialAdd";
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


export const primitiveMaterialDemos: MaterialDemo[] = [
  {
    key: "DynamicRings",
    label: "Primitive动态光圈贴地（采样地形高程：独立随机闪烁）",
    run(viewer) {
      // 单个光圈：通过这里指定经纬度与半径（米）
      const lon = RING_DEMO_CENTER.lon;
      const lat = RING_DEMO_CENTER.lat;
      const radiusMeters = 600; // 半径（米）

      // 样式：内向外(outward) / 外向内(inward)
      const direction: RingDirection = "inward";

      return startDynamicRing(viewer, {
        lon,
        lat,
        radiusMeters, // 半径（米）
        direction,
        // 可选参数：颜色/动画/贴地偏移
        // color: new Cesium.Color(1.0, 1.0, 1.0, 0.0),
        color: Cesium.Color.RED.withAlpha(1.0),
        heightOffset: 10,
        period: 1.3, // 每个光圈独立周期
        baseScale: 0.8, // 基础缩放
        scaleRange: 2.2, // 扩散范围
        baseAlpha: 0.9, // 最大透明度
        imageSize: 128, // 贴图尺寸
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      });
    },
  },
  {
    key: "DynamicRings1000",
    label: "Primitive / 1000动态光圈贴地（采样地形高程：独立随机闪烁）",
    run(viewer) {
      // 相比每个光圈单独 Canvas/材质：这里用 1 张共享纹理 + 1 个 BillboardCollection，
      // 每帧只做 1000 次轻量属性更新，避免大量纹理上传。

      // 视角拉到中心附近，确保能看到随机点位
      viewer.camera.flyTo({
        destination: Cesium.Cartesian3.fromDegrees(
          RING_DEMO_CENTER.lon,
          RING_DEMO_CENTER.lat,
          180000,
        ),
        orientation: {
          heading: Cesium.Math.toRadians(0),
          pitch: Cesium.Math.toRadians(-55),
        },
        duration: 0.8,
      });

      const collection = new Cesium.BillboardCollection();
      viewer.scene.primitives.add(collection);

      const count = 1000;
      const billboards: Cesium.Billboard[] = new Array(count);
      const cartographics: Cesium.Cartographic[] = new Array(count);
      const heightOffsets = new Float32Array(count);
      const periods = new Float32Array(count);
      const phases = new Float32Array(count);
      const baseScales = new Float32Array(count);
      const scaleRanges = new Float32Array(count);
      const baseAlphas = new Float32Array(count);
      const colors: Cesium.Color[] = new Array(count);
      const directions: RingDirection[] = new Array(count);

      // 随机散布在中心周围
      for (let i = 0; i < count; i++) {
        const dLon = (Math.random() - 0.5) * 0.45;
        const dLat = (Math.random() - 0.5) * 0.35;
        heightOffsets[i] = 5 + Math.random() * 25; // 离地小偏移，避免与地表 z-fight

        const lon = RING_DEMO_CENTER.lon + dLon;
        const lat = RING_DEMO_CENTER.lat + dLat;
        cartographics[i] = Cesium.Cartographic.fromDegrees(lon, lat);

        periods[i] = 0.6 + Math.random() * 2.2; // 每个光圈独立周期
        phases[i] = Math.random();
        baseScales[i] = 0.6 + Math.random() * 0.8;
        scaleRanges[i] = 1.2 + Math.random() * 2.8;
        baseAlphas[i] = 0.25 + Math.random() * 0.75;

        // 颜色可自定义（此 demo 仍用青色为主，可按需改为随机/按业务输入）
        const color = new Cesium.Color(0.0, 1.0, 1.0, 0.0);

        // 样式：内向外(outward) / 外向内(inward)
        const direction: RingDirection = Math.random() < 0.5 ? "outward" : "inward";

        const ring = addDynamicRing(collection, {
          // 先给一个临时高度，后续会按地形采样结果更新到贴地高度
          position: Cesium.Cartesian3.fromDegrees(lon, lat, 0),
          color,
          width: 900,
          height: 900,
          scale: baseScales[i],
          direction,
          imageSize: 128,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        });

        billboards[i] = ring.billboard;
        colors[i] = ring.color;
        directions[i] = ring.direction;
      }

      let disposed = false;

      // 批量采样地形高程（一次性），把光圈贴到地表起伏上
      (async () => {
        try {
          const provider = viewer.terrainProvider;
          if (!provider) return;

          // sampleTerrainMostDetailed 在不同类型定义里可能不完全声明，这里做兼容调用
          const sampler = (Cesium as any).sampleTerrainMostDetailed as
            | ((terrainProvider: any, positions: any[]) => Promise<any[]>)
            | undefined;
          if (!sampler) return;

          const updated = await sampler(provider, cartographics);
          if (disposed) return;

          for (let i = 0; i < count; i++) {
            const c = updated[i];
            // c.height 为地形高度（米）
            const h = (c?.height ?? 0) + heightOffsets[i];
            billboards[i].position = Cesium.Cartesian3.fromRadians(
              cartographics[i].longitude,
              cartographics[i].latitude,
              h,
            );
          }
        } catch {
          // 采样失败时保持默认高度（不影响闪烁演示）
        }
      })();

      const startMs = performance.now();

      const removePreRender = viewer.scene.preRender.addEventListener(() => {
        const tSec = (performance.now() - startMs) / 1000.0;

        for (let i = 0; i < count; i++) {
          const phase = (tSec / periods[i] + phases[i]) % 1.0;

          // 让“亮起”更像随机闪烁：前段快速升，后段快速降，中间保持短暂高亮
          const rise = smoothstep(0.0, 0.15, phase);
          const fall = 1.0 - smoothstep(0.55, 0.85, phase);
          const pulse = Cesium.Math.clamp(rise * fall, 0.0, 1.0);

          const alpha = baseAlphas[i] * pulse;
          colors[i].alpha = alpha;
          billboards[i].color = colors[i];

          // 光圈略微扩散 + 回落（保持“圈”的感觉）
          const outwardScale = baseScales[i] + scaleRanges[i] * smoothstep(0.0, 1.0, phase);
          const inwardScale = baseScales[i] + scaleRanges[i] * (1.0 - smoothstep(0.0, 1.0, phase));
          const scale = directions[i] === "inward" ? inwardScale : outwardScale;
          billboards[i].scale = scale;
        }
      });

      return () => {
        disposed = true;
        removePreRender();
        viewer.scene.primitives.remove(collection);
        if (!collection.isDestroyed?.()) {
          collection.destroy();
        }
      };
    },
  },
  {
    key: "Color",
    label: "Primitive / Material(Color)（纯色）",
    run(viewer) {
      flyHome(viewer);
      const material = Cesium.Material.fromType("Color", {
        color: Cesium.Color.RED.withAlpha(0.6),
      });
      const primitive = addRectanglePrimitive(viewer, material);
      return () => {
        viewer.scene.primitives.remove(primitive);
      };
    },
  },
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
    key: "Image",
    label: "Primitive / Material(Image)（图片贴图/纹理）",
    run(viewer) {
      flyHome(viewer);
      const material = Cesium.Material.fromType("Image", {
        image: demoImageUrl,
        repeat: new Cesium.Cartesian2(2, 2),
        color: Cesium.Color.WHITE,
      });
      const primitive = addRectanglePrimitive(viewer, material);
      return () => {
        viewer.scene.primitives.remove(primitive);
      };
    },
  },
  {
    key: "DiffuseMap",
    label: "Primitive / Material(DiffuseMap)（漫反射贴图：按通道采样）",
    run(viewer) {
      flyHome(viewer);
      const material = Cesium.Material.fromType("DiffuseMap", {
        image: demoImageUrl,
        channels: "rgb",
        repeat: new Cesium.Cartesian2(2, 2),
      });
      const primitive = addRectanglePrimitive(viewer, material);
      return () => viewer.scene.primitives.remove(primitive);
    },
  },
  {
    key: "AlphaMap",
    label: "Primitive / Material(AlphaMap)（透明度贴图：单通道控制 alpha）",
    run(viewer) {
      flyHome(viewer);
      const material = Cesium.Material.fromType("AlphaMap", {
        image: demoImageUrl,
        channel: "a",
        repeat: new Cesium.Cartesian2(1, 1),
      });
      const primitive = addRectanglePrimitive(viewer, material);
      return () => viewer.scene.primitives.remove(primitive);
    },
  },
  {
    key: "SpecularMap",
    label: "Primitive / Material(SpecularMap)（高光/镜面强度贴图）",
    run(viewer) {
      flyHome(viewer);
      const material = Cesium.Material.fromType("SpecularMap", {
        image: demoImageUrl,
        channel: "r",
        repeat: new Cesium.Cartesian2(2, 2),
      });
      const primitive = addRectanglePrimitive(viewer, material);
      return () => viewer.scene.primitives.remove(primitive);
    },
  },
  {
    key: "EmissionMap",
    label: "Primitive / Material(EmissionMap)（自发光贴图）",
    run(viewer) {
      flyHome(viewer);
      const material = Cesium.Material.fromType("EmissionMap", {
        image: demoImageUrl,
        channels: "rgb",
        repeat: new Cesium.Cartesian2(2, 2),
      });
      const primitive = addRectanglePrimitive(viewer, material);
      return () => viewer.scene.primitives.remove(primitive);
    },
  },
  {
    key: "BumpMap",
    label: "Primitive / Material(BumpMap)（凹凸贴图/高度图）",
    run(viewer) {
      flyHome(viewer);
      const material = Cesium.Material.fromType("BumpMap", {
        image: demoImageUrl,
        channel: "r",
        strength: 0.8,
        repeat: new Cesium.Cartesian2(2, 2),
      });
      const primitive = addRectanglePrimitive(viewer, material);
      return () => viewer.scene.primitives.remove(primitive);
    },
  },
  {
    key: "NormalMap",
    label: "Primitive / Material(NormalMap)（法线贴图）",
    run(viewer) {
      flyHome(viewer);
      const material = Cesium.Material.fromType("NormalMap", {
        image: demoImageUrl,
        channels: "rgb",
        strength: 0.8,
        repeat: new Cesium.Cartesian2(2, 2),
      });
      const primitive = addRectanglePrimitive(viewer, material);
      return () => viewer.scene.primitives.remove(primitive);
    },
  },
  {
    key: "Grid",
    label: "Primitive / Material(Grid)（网格）",
    run(viewer) {
      flyHome(viewer);
      const material = Cesium.Material.fromType("Grid", {
        color: Cesium.Color.LIME.withAlpha(0.9),
        cellAlpha: 0.2,
        lineCount: new Cesium.Cartesian2(10, 10),
        lineThickness: new Cesium.Cartesian2(2, 2),
        lineOffset: new Cesium.Cartesian2(0, 0),
      });
      const primitive = addRectanglePrimitive(viewer, material);
      return () => viewer.scene.primitives.remove(primitive);
    },
  },
  {
    key: "Stripe",
    label: "Primitive / Material(Stripe)（条纹）",
    run(viewer) {
      flyHome(viewer);
      const material = Cesium.Material.fromType("Stripe", {
        horizontal: false,
        evenColor: Cesium.Color.WHITE.withAlpha(0.8),
        oddColor: Cesium.Color.BLUE.withAlpha(0.8),
        offset: 0,
        repeat: 10,
      });
      const primitive = addRectanglePrimitive(viewer, material);
      return () => viewer.scene.primitives.remove(primitive);
    },
  },
  {
    key: "Checkerboard",
    label: "Primitive / Material(Checkerboard)（棋盘格）",
    run(viewer) {
      flyHome(viewer);
      const material = Cesium.Material.fromType("Checkerboard", {
        lightColor: Cesium.Color.WHITE.withAlpha(0.9),
        darkColor: Cesium.Color.BLACK.withAlpha(0.9),
        repeat: new Cesium.Cartesian2(8, 8),
      });
      const primitive = addRectanglePrimitive(viewer, material);
      return () => viewer.scene.primitives.remove(primitive);
    },
  },
  {
    key: "Dot",
    label: "Primitive / Material(Dot)（点阵/圆点）",
    run(viewer) {
      flyHome(viewer);
      const material = Cesium.Material.fromType("Dot", {
        lightColor: Cesium.Color.YELLOW.withAlpha(0.9),
        darkColor: Cesium.Color.CYAN.withAlpha(0.9),
        repeat: new Cesium.Cartesian2(8, 8),
      });
      const primitive = addRectanglePrimitive(viewer, material);
      return () => viewer.scene.primitives.remove(primitive);
    },
  },
  {
    key: "Water",
    label: "Primitive / Material(Water)（水面效果）",
    run(viewer) {
      flyHome(viewer);
      const material = Cesium.Material.fromType("Water", {
        baseWaterColor: Cesium.Color.fromBytes(51, 76, 153, 255),
        blendColor: Cesium.Color.fromBytes(0, 255, 178, 255),
        specularMap: demoImageUrl,
        normalMap: demoImageUrl,
        frequency: 8.0,
        animationSpeed: 0.01,
        amplitude: 3.0,
        specularIntensity: 0.5,
        fadeFactor: 1.0,
      });
      const primitive = addRectanglePrimitive(viewer, material);
      return () => viewer.scene.primitives.remove(primitive);
    },
  },
  {
    key: "RimLighting",
    label: "Primitive / Material(RimLighting)（边缘光/轮廓光）",
    run(viewer) {
      flyHome(viewer);
      const material = Cesium.Material.fromType("RimLighting", {
        color: Cesium.Color.RED.withAlpha(0.7),
        rimColor: Cesium.Color.WHITE.withAlpha(0.6),
        width: 0.3,
      });
      const primitive = addRectanglePrimitive(viewer, material);
      return () => viewer.scene.primitives.remove(primitive);
    },
  },
  {
    key: "Fade",
    label: "Primitive / Material(Fade)（渐隐/淡出）",
    run(viewer) {
      flyHome(viewer);
      const material = Cesium.Material.fromType("Fade", {
        fadeInColor: Cesium.Color.RED.withAlpha(1.0),
        fadeOutColor: Cesium.Color.BLACK.withAlpha(0.0),
        maximumDistance: 0.5,
        repeat: true,
        fadeDirection: { x: true, y: true },
        time: new Cesium.Cartesian2(0.5, 0.5),
      });
      const primitive = addRectanglePrimitive(viewer, material);
      return () => viewer.scene.primitives.remove(primitive);
    },
  },
  {
    key: "PolylineArrow",
    label: "Primitive / Material(PolylineArrow)（折线箭头）",
    run(viewer) {
      flyHome(viewer);
      const material = Cesium.Material.fromType("PolylineArrow", {
        color: Cesium.Color.CYAN.withAlpha(0.9),
      });
      const primitive = addPolylinePrimitive(viewer, material);
      return () => viewer.scene.primitives.remove(primitive);
    },
  },
  {
    key: "PolylineDash",
    label: "Primitive / Material(PolylineDash)（虚线）",
    run(viewer) {
      flyHome(viewer);
      const material = Cesium.Material.fromType("PolylineDash", {
        color: Cesium.Color.MAGENTA.withAlpha(0.9),
        gapColor: Cesium.Color.BLACK.withAlpha(0.0),
        dashLength: 16.0,
        dashPattern: 255.0,
      });
      const primitive = addPolylinePrimitive(viewer, material);
      return () => viewer.scene.primitives.remove(primitive);
    },
  },
  {
    key: "PolylineGlow",
    label: "Primitive / Material(PolylineGlow)（发光线）",
    run(viewer) {
      flyHome(viewer);
      const material = Cesium.Material.fromType("PolylineGlow", {
        color: Cesium.Color.YELLOW.withAlpha(0.9),
        glowPower: 0.25,
        taperPower: 1.0,
      });
      const primitive = addPolylinePrimitive(viewer, material);
      return () => viewer.scene.primitives.remove(primitive);
    },
  },
  {
    key: "PolylineOutline",
    label: "Primitive / Material(PolylineOutline)（描边线）",
    run(viewer) {
      flyHome(viewer);
      const material = Cesium.Material.fromType("PolylineOutline", {
        color: Cesium.Color.WHITE.withAlpha(0.9),
        outlineColor: Cesium.Color.RED.withAlpha(0.9),
        outlineWidth: 2.0,
      });
      const primitive = addPolylinePrimitive(viewer, material);
      return () => viewer.scene.primitives.remove(primitive);
    },
  },
  {
    key: "ElevationContour",
    label: "Primitive / Material(ElevationContour)（等高线）",
    run(viewer) {
      flyHome(viewer);
      const material = Cesium.Material.fromType("ElevationContour", {
        spacing: 100.0,
        color: Cesium.Color.RED.withAlpha(0.9),
        width: 2.0,
      });
      const primitive = addRectanglePrimitive(viewer, material);
      return () => viewer.scene.primitives.remove(primitive);
    },
  },
  {
    key: "ElevationRamp",
    label: "Primitive / Material(ElevationRamp)（高程色带/渐变）",
    run(viewer) {
      flyHome(viewer);
      const material = Cesium.Material.fromType("ElevationRamp", {
        image: demoImageUrl,
        minimumHeight: 0.0,
        maximumHeight: 10000.0,
      });
      const primitive = addRectanglePrimitive(viewer, material);
      return () => viewer.scene.primitives.remove(primitive);
    },
  },
  {
    key: "SlopeRamp",
    label: "Primitive / Material(SlopeRamp)（坡度色带）",
    run(viewer) {
      flyHome(viewer);
      const material = Cesium.Material.fromType("SlopeRamp", {
        image: demoImageUrl,
      });
      const primitive = addRectanglePrimitive(viewer, material);
      return () => viewer.scene.primitives.remove(primitive);
    },
  },
  {
    key: "AspectRamp",
    label: "Primitive / Material(AspectRamp)（坡向色带）",
    run(viewer) {
      flyHome(viewer);
      const material = Cesium.Material.fromType("AspectRamp", {
        image: demoImageUrl,
      });
      const primitive = addRectanglePrimitive(viewer, material);
      return () => viewer.scene.primitives.remove(primitive);
    },
  },
  {
    key: "ElevationBand",
    label: "Primitive / Material(ElevationBand)（高程分段/分层着色）",
    run(viewer) {
      flyHome(viewer);
      const material = Cesium.Material.fromType("ElevationBand", {
        heights: demoImageUrl,
        colors: demoImageUrl,
      });
      const primitive = addRectanglePrimitive(viewer, material);
      return () => viewer.scene.primitives.remove(primitive);
    },
  },
  {
    key: "WaterMask",
    label: "Primitive / Material(WaterMask)（水域遮罩）",
    run(viewer) {
      flyHome(viewer);
      const material = Cesium.Material.fromType("WaterMask", {
        waterColor: Cesium.Color.WHITE.withAlpha(1.0),
        landColor: Cesium.Color.BLACK.withAlpha(0.0),
      });
      const primitive = addRectanglePrimitive(viewer, material);
      return () => viewer.scene.primitives.remove(primitive);
    },
  },
];
