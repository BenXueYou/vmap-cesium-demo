import * as Cesium from "cesium";
import {
  FlowArrowLineMaterialProperty,
  createFlowArrowLineMaterial,
  registerFlowArrowLineMaterial,
  FLOW_ARROW_THEMES,
} from "./FlowArrowLineMaterial";

const DEFAULT_END_ARROW_SVG =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" viewBox="0 0 44 44">' +
      '<polygon points="22,4 38,36 22,30 6,36" fill="rgb(90,255,130)"/>' +
      '<polygon points="22,6 35,33 22,28 9,33" fill="rgb(150,255,180)"/>' +
    "</svg>"
  );

function toWindowCoordinates(scene, position, result) {
  const transforms = Cesium.SceneTransforms;
  if (transforms && typeof transforms.wgs84ToWindowCoordinates === "function") {
    return transforms.wgs84ToWindowCoordinates(scene, position, result);
  }
  if (transforms && typeof transforms.worldToWindowCoordinates === "function") {
    return transforms.worldToWindowCoordinates(scene, position, result);
  }
  return undefined;
}

function toWindowCoordinatesScratch(scene, position, result) {
  return toWindowCoordinates(scene, position, result);
}

function totalWorldLength(positions) {
  let total = 0;
  for (let i = 0; i < positions.length - 1; i++) {
    total += Cesium.Cartesian3.distance(positions[i], positions[i + 1]);
  }
  return total;
}

function totalScreenLength(viewer, positions, options = {}) {
  let total = 0;
  let validSegments = 0;
  const scratchWorld = options.scratchWorld ?? new Cesium.Cartesian3();
  const scratchScreen = options.scratchScreen ?? new Cesium.Cartesian2();
  const sampleStepMeters = Math.max(50, options.sampleStepMeters ?? 3500);
  const maxSegmentSamples = Math.max(1, options.maxSegmentSamples ?? 24);

  for (let i = 0; i < positions.length - 1; i++) {
    const start = positions[i];
    const end = positions[i + 1];
    const worldLength = Cesium.Cartesian3.distance(start, end);
    const samples = Math.min(maxSegmentSamples, Math.max(1, Math.ceil(worldLength / sampleStepMeters)));

    const first = toWindowCoordinatesScratch(viewer.scene, start, scratchScreen);
    if (!first) continue;

    let prevX = first.x;
    let prevY = first.y;

    for (let j = 1; j <= samples; j++) {
      const t = j / samples;
      const world = j === samples ? end : Cesium.Cartesian3.lerp(start, end, t, scratchWorld);
      const current = toWindowCoordinatesScratch(viewer.scene, world, scratchScreen);
      if (!current) continue;

      const dx = current.x - prevX;
      const dy = current.y - prevY;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (Number.isFinite(d) && d > 0.01) {
        total += d;
        validSegments += 1;
      }

      prevX = current.x;
      prevY = current.y;
    }
  }

  if (validSegments === 0) return NaN;
  return total;
}

function maxRepeatByCameraHeight(height, maxRepeat) {
  if (!Number.isFinite(height)) return maxRepeat;
  if (height < 2000) return maxRepeat;
  if (height < 10000) return Math.min(maxRepeat, 64);
  if (height < 50000) return Math.min(maxRepeat, 32);
  if (height < 100000) return Math.min(maxRepeat, 12);
  return Math.min(maxRepeat, 2);
}

function buildEndArrowRotation(viewer, prevPoint, endPoint) {
  const scratchPrev = new Cesium.Cartesian2();
  const scratchEnd = new Cesium.Cartesian2();

  return new Cesium.CallbackProperty(() => {
    const p1 = toWindowCoordinates(viewer.scene, prevPoint, scratchPrev);
    const p2 = toWindowCoordinates(viewer.scene, endPoint, scratchEnd);
    if (!p1 || !p2) return 0;

    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    if (Math.abs(dx) < 1e-4 && Math.abs(dy) < 1e-4) return 0;

    return Math.atan2(dy, dx) - Cesium.Math.PI_OVER_TWO;
  }, false);
}

function getTheme(themeName) {
  return FLOW_ARROW_THEMES[themeName] ?? FLOW_ARROW_THEMES.green;
}

export class FlowArrowLine {
  constructor(viewer, options = {}) {
    if (!viewer) throw new Error("FlowArrowLine requires a Cesium viewer.");

    registerFlowArrowLineMaterial();

    this.viewer = viewer;
    this.options = options;

    this._routes = new Map();
    this._elapsed = 0;
    this._lastMs = performance.now();
    this._running = true;

    this._spacingPx = options.spacingPx ?? 56;
    this._minSpacingPx = options.minSpacingPx ?? 40;
    this._maxSpacingPx = options.maxSpacingPx ?? 80;
    this._minRepeat = options.minRepeat ?? 1;
    this._maxRepeat = options.maxRepeat ?? 96;
    this._repeatLerp = options.repeatLerp ?? 0.18;
    this._sampleStepMeters = options.sampleStepMeters ?? 3500;
    this._maxSegmentSamples = options.maxSegmentSamples ?? 24;

    this._preRender = this._onPreRender.bind(this);
    this.viewer.scene.preRender.addEventListener(this._preRender);
  }

  _computeAdaptiveRepeat(route) {
    const minSpacingPx = Cesium.Math.clamp(route.minSpacingPx ?? this._minSpacingPx, 24, 120);
    const maxSpacingPx = Math.max(minSpacingPx, route.maxSpacingPx ?? this._maxSpacingPx);
    const spacingPx = Cesium.Math.clamp(route.spacingPx ?? this._spacingPx, minSpacingPx, maxSpacingPx);
    const screenLen = totalScreenLength(this.viewer, route.positions, route);
    const cameraHeight = this.viewer.camera.positionCartographic?.height ?? NaN;

    if (!Number.isFinite(screenLen) || screenLen <= minSpacingPx) {
      return { target: 1, hardMax: 1 };
    }

    const screenRepeat = Math.floor(screenLen / spacingPx);
    const spacingHardMax = Math.max(1, Math.floor(screenLen / minSpacingPx));
    const heightHardMax = maxRepeatByCameraHeight(cameraHeight, route.maxRepeat);
    const hardMax = Cesium.Math.clamp(Math.min(spacingHardMax, heightHardMax), 1, route.maxRepeat);
    const readableMin = screenLen >= maxSpacingPx * 2 ? route.minRepeat : 1;
    const lowerBound = Math.min(readableMin, hardMax);
    const target = Cesium.Math.clamp(screenRepeat, lowerBound, hardMax);

    return { target, hardMax };
  }

  _onPreRender() {
    const now = performance.now();
    const dt = Math.min((now - this._lastMs) / 1000, 0.1);
    this._lastMs = now;

    if (!this._running) return;
    this._elapsed += dt;

    for (const route of this._routes.values()) {
      if (route.paused) continue;

      const { target, hardMax } = this._computeAdaptiveRepeat(route);
      route.currentRepeat = Math.min(
        hardMax,
        Cesium.Math.lerp(route.currentRepeat, target, route.repeatLerp)
      );

      if (route.kind === "entity") {
        route.materialProperty.setTime(this._elapsed);
        route.materialProperty.setRepeat(route.currentRepeat);
      } else {
        route.material.uniforms.time = this._elapsed;
        route.material.uniforms.repeat = route.currentRepeat;
      }
    }
  }

  _buildRouteMeta(options, positions) {
    const worldLen = totalWorldLength(positions);
    const cycleMeters = options.cycleMeters ?? 9000;
    const initialRepeat = Cesium.Math.clamp(worldLen / Math.max(500, cycleMeters), this._minRepeat, this._maxRepeat);
    return {
      positions,
      spacingPx: options.spacingPx ?? this._spacingPx,
      minSpacingPx: options.minSpacingPx ?? this._minSpacingPx,
      maxSpacingPx: options.maxSpacingPx ?? this._maxSpacingPx,
      minRepeat: options.minRepeat ?? this._minRepeat,
      maxRepeat: options.maxRepeat ?? this._maxRepeat,
      repeatLerp: options.repeatLerp ?? this._repeatLerp,
      currentRepeat: initialRepeat,
      sampleStepMeters: options.sampleStepMeters ?? this._sampleStepMeters,
      maxSegmentSamples: options.maxSegmentSamples ?? this._maxSegmentSamples,
      scratchWorld: new Cesium.Cartesian3(),
      scratchScreen: new Cesium.Cartesian2(),
    };
  }

  _createEndArrow(options, positions) {
    if (options.showEndArrow === false || positions.length < 2) return null;

    const theme = getTheme(options.theme);
    const prevPoint = positions[positions.length - 2];
    const endPoint = positions[positions.length - 1];

    return this.viewer.entities.add({
      position: endPoint,
      billboard: {
        image: options.endArrowImage ?? DEFAULT_END_ARROW_SVG,
        width: options.endArrowWidth ?? 28,
        height: options.endArrowHeight ?? 28,
        color: options.endArrowColor ?? theme.accentColor,
        rotation: buildEndArrowRotation(this.viewer, prevPoint, endPoint),
        alignedAxis: Cesium.Cartesian3.ZERO,
        scaleByDistance:
          options.endArrowScaleByDistance ?? new Cesium.NearFarScalar(2500, 1.0, 900000, 0.33),
        distanceDisplayCondition:
          options.endArrowDistanceDisplayCondition ?? new Cesium.DistanceDisplayCondition(0.0, 1500000.0),
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
        verticalOrigin: Cesium.VerticalOrigin.CENTER,
        horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
      },
    });
  }

  addEntityRoute(options = {}) {
    const positions = options.positions ?? [];
    if (!Array.isArray(positions) || positions.length < 2) {
      throw new Error("Entity route requires at least 2 positions.");
    }

    const id = options.id ?? `flow_arrow_entity_${Date.now()}_${Math.random().toString(16).slice(2)}`;
    const meta = this._buildRouteMeta(options, positions);
    const theme = getTheme(options.theme);

    const materialProperty = new FlowArrowLineMaterialProperty({
      theme: options.theme ?? "green",
      color: options.color ?? theme.color,
      accentColor: options.accentColor ?? theme.accentColor,
      speed: options.speed ?? 1.0,
      repeat: meta.currentRepeat,
      direction: options.direction ?? 1,
      trailLength: options.trailLength ?? 0.3,
      arrowShaft: options.arrowShaft ?? 0.56,
      arrowHead: options.arrowHead ?? 0.3,
      edgeSoftness: options.edgeSoftness ?? 0.015,
      glow: options.glow ?? 0.24,
      baseOpacity: options.baseOpacity ?? 0.18,
      flowOpacity: options.flowOpacity ?? 0.9,
      dashEnabled: options.dashEnabled ?? false,
      dashRatio: options.dashRatio ?? 0.6,
      alarmEnabled: options.alarmEnabled ?? false,
      alarmPhase: options.alarmPhase ?? 0.0,
      alarmIntensity: options.alarmIntensity ?? 0.75,
    });

    const entity = this.viewer.entities.add({
      id,
      polyline: {
        positions,
        width: options.width ?? 8,
        clampToGround: options.clampToGround ?? false,
        material: materialProperty,
        depthFailMaterial:
          options.depthFailMaterial ??
          new Cesium.PolylineGlowMaterialProperty({
            color: (options.color ?? theme.color).withAlpha(0.72),
            glowPower: 0.2,
            taperPower: 1.0,
          }),
      },
    });

    const endArrowEntity = this._createEndArrow(options, positions);

    this._routes.set(id, {
      id,
      kind: "entity",
      paused: false,
      entity,
      endArrowEntity,
      materialProperty,
      ...meta,
    });

    return id;
  }

  addPrimitiveRoute(options = {}) {
    const positions = options.positions ?? [];
    if (!Array.isArray(positions) || positions.length < 2) {
      throw new Error("Primitive route requires at least 2 positions.");
    }

    const id = options.id ?? `flow_arrow_primitive_${Date.now()}_${Math.random().toString(16).slice(2)}`;
    const meta = this._buildRouteMeta(options, positions);
    const theme = getTheme(options.theme);

    const material = createFlowArrowLineMaterial({
      theme: options.theme ?? "green",
      color: options.color ?? theme.color,
      accentColor: options.accentColor ?? theme.accentColor,
      speed: options.speed ?? 1.0,
      repeat: meta.currentRepeat,
      direction: options.direction ?? 1,
      trailLength: options.trailLength ?? 0.3,
      arrowShaft: options.arrowShaft ?? 0.56,
      arrowHead: options.arrowHead ?? 0.3,
      edgeSoftness: options.edgeSoftness ?? 0.015,
      glow: options.glow ?? 0.24,
      baseOpacity: options.baseOpacity ?? 0.18,
      flowOpacity: options.flowOpacity ?? 0.9,
      dashEnabled: options.dashEnabled ?? false,
      dashRatio: options.dashRatio ?? 0.6,
      alarmEnabled: options.alarmEnabled ?? false,
      alarmPhase: options.alarmPhase ?? 0.0,
      alarmIntensity: options.alarmIntensity ?? 0.75,
      time: this._elapsed,
    });

    const useGroundPrimitive =
      options.clampToGround === true &&
      typeof Cesium.GroundPolylinePrimitive === "function" &&
      typeof Cesium.GroundPolylineGeometry === "function";

    const geometry = useGroundPrimitive
      ? new Cesium.GroundPolylineGeometry({
          positions,
          width: options.width ?? 8,
        })
      : new Cesium.PolylineGeometry({
          positions,
          width: options.width ?? 8,
          vertexFormat: Cesium.PolylineMaterialAppearance.VERTEX_FORMAT,
        });

    const primitive = new (useGroundPrimitive ? Cesium.GroundPolylinePrimitive : Cesium.Primitive)({
      geometryInstances: new Cesium.GeometryInstance({
        geometry,
      }),
      appearance: new Cesium.PolylineMaterialAppearance({
        material,
        translucent: true,
      }),
      asynchronous: options.asynchronous ?? true,
    });

    this.viewer.scene.primitives.add(primitive);

    const endArrowEntity = this._createEndArrow(options, positions);

    this._routes.set(id, {
      id,
      kind: "primitive",
      paused: false,
      primitive,
      endArrowEntity,
      material,
      ...meta,
    });

    return id;
  }

  setAlert(id, enabled) {
    const route = this._routes.get(id);
    if (!route) return;

    if (route.kind === "entity") {
      route.materialProperty.setAlarmEnabled(enabled);
    } else {
      route.material.uniforms.alarmEnabled = enabled ? 1.0 : 0.0;
    }
  }

  pause(id) {
    if (typeof id === "string") {
      const route = this._routes.get(id);
      if (!route) return;
      route.paused = true;
      if (route.kind === "entity") route.materialProperty.pause();
      return;
    }
    this._running = false;
  }

  resume(id) {
    if (typeof id === "string") {
      const route = this._routes.get(id);
      if (!route) return;
      route.paused = false;
      if (route.kind === "entity") route.materialProperty.resume();
      return;
    }
    this._running = true;
    this._lastMs = performance.now();
  }

  remove(id) {
    const route = this._routes.get(id);
    if (!route) return false;

    if (route.kind === "entity") {
      route.materialProperty.destroy();
      this.viewer.entities.remove(route.entity);
    } else {
      this.viewer.scene.primitives.remove(route.primitive);
    }

    if (route.endArrowEntity) this.viewer.entities.remove(route.endArrowEntity);

    this._routes.delete(id);
    return true;
  }

  clear() {
    const ids = Array.from(this._routes.keys());
    for (const id of ids) this.remove(id);
  }

  destroy() {
    this.clear();
    if (this.viewer?.scene?.preRender) {
      this.viewer.scene.preRender.removeEventListener(this._preRender);
    }
    this._running = false;
  }
}
