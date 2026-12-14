import * as Cesium from "cesium";
import {
  FlowLineMaterialProperty,
  createFlowLineMaterial,
  registerFlowLineMaterial,
} from "./FlowLineMaterial";

const DEFAULT_ARROW_SVG =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28">' +
      '<defs><filter id="g"><feGaussianBlur stdDeviation="1.2"/></filter></defs>' +
      '<polygon points="14,2 24,22 14,18 4,22" fill="rgb(90,255,130)" filter="url(#g)"/>' +
      '<polygon points="14,3 23,21 14,17.5 5,21" fill="rgb(130,255,160)"/>' +
    "</svg>"
  );

function toWindowCoordinates(scene, point) {
  const transforms = Cesium.SceneTransforms;
  if (transforms && typeof transforms.wgs84ToWindowCoordinates === "function") {
    return transforms.wgs84ToWindowCoordinates(scene, point);
  }
  if (transforms && typeof transforms.worldToWindowCoordinates === "function") {
    return transforms.worldToWindowCoordinates(scene, point);
  }
  return undefined;
}

function getLastSegmentTangent(positions) {
  if (!Array.isArray(positions) || positions.length < 2) return null;
  return {
    prev: positions[positions.length - 2],
    end: positions[positions.length - 1],
  };
}

function buildEndArrowRotationCallback(viewer, prevPoint, endPoint) {
  return new Cesium.CallbackProperty(() => {
    const p1 = toWindowCoordinates(viewer.scene, prevPoint);
    const p2 = toWindowCoordinates(viewer.scene, endPoint);
    if (!p1 || !p2) return 0;

    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    if (Math.abs(dx) < 1e-3 && Math.abs(dy) < 1e-3) return 0;

    // Arrow SVG points to screen-up, rotate tangent angle by -PI/2.
    return Math.atan2(dy, dx) - Cesium.Math.PI_OVER_TWO;
  }, false);
}

export class FlowLine {
  constructor(viewer, options = {}) {
    if (!viewer) throw new Error("FlowLine requires a Cesium viewer.");

    registerFlowLineMaterial();

    this.viewer = viewer;
    this.options = options;

    this._routes = new Map();
    this._running = true;
    this._elapsedSeconds = 0;
    this._lastTickMs = performance.now();
    this._boundPreRender = this._onPreRender.bind(this);

    this.viewer.scene.preRender.addEventListener(this._boundPreRender);
  }

  _onPreRender() {
    const now = performance.now();
    const dt = Math.min((now - this._lastTickMs) / 1000, 0.1);
    this._lastTickMs = now;

    if (!this._running) return;
    this._elapsedSeconds += dt;

    for (const route of this._routes.values()) {
      if (route.paused) continue;

      if (route.kind === "entity") {
        route.materialProperty.setTime(this._elapsedSeconds);
      }

      if (route.kind === "primitive") {
        route.material.uniforms.time = this._elapsedSeconds;
      }
    }
  }

  _defaultRepeatByLength(positions, cycleMeters = 8000) {
    if (!Array.isArray(positions) || positions.length < 2) return 1;

    let total = 0;
    for (let i = 0; i < positions.length - 1; i++) {
      total += Cesium.Cartesian3.distance(positions[i], positions[i + 1]);
    }

    return Math.max(1, total / Math.max(100, cycleMeters));
  }

  addEntityRoute(options = {}) {
    const id = options.id ?? `route_entity_${Date.now()}_${Math.random().toString(16).slice(2)}`;
    const positions = options.positions ?? [];
    if (!Array.isArray(positions) || positions.length < 2) {
      throw new Error("Entity route requires at least 2 Cartesian3 positions.");
    }

    const color = options.color ?? new Cesium.Color(0.2, 1.0, 0.35, 0.95);
    const repeat = options.repeat ?? this._defaultRepeatByLength(positions, options.cycleMeters ?? 8000);

    const materialProperty = new FlowLineMaterialProperty({
      color,
      speed: options.speed ?? 1.0,
      repeat,
      trailLength: options.trailLength ?? 0.26,
      headWidth: options.headWidth ?? 0.08,
      glow: options.glow ?? 0.22,
      baseOpacity: options.baseOpacity ?? 0.18,
      flowOpacity: options.flowOpacity ?? 0.92,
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
            color: color.withAlpha(0.75),
            glowPower: 0.18,
            taperPower: 1.0,
          }),
      },
    });

    let endArrowEntity = null;
    if (options.showEndArrow !== false) {
      const tangent = getLastSegmentTangent(positions);
      if (tangent) {
        endArrowEntity = this.viewer.entities.add({
          position: tangent.end,
          billboard: {
            image: options.arrowImage ?? DEFAULT_ARROW_SVG,
            width: options.arrowWidth ?? 22,
            height: options.arrowHeight ?? 22,
            color: options.arrowColor ?? new Cesium.Color(0.35, 1.0, 0.55, 0.98),
            rotation: buildEndArrowRotationCallback(this.viewer, tangent.prev, tangent.end),
            alignedAxis: Cesium.Cartesian3.ZERO,
            scaleByDistance:
              options.arrowScaleByDistance ??
              new Cesium.NearFarScalar(3000.0, 1.0, 800000.0, 0.35),
            distanceDisplayCondition:
              options.arrowDistanceDisplayCondition ??
              new Cesium.DistanceDisplayCondition(0.0, 1200000.0),
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
            verticalOrigin: Cesium.VerticalOrigin.CENTER,
            horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
          },
        });
      }
    }

    this._routes.set(id, {
      id,
      kind: "entity",
      paused: false,
      entity,
      endArrowEntity,
      materialProperty,
    });

    return id;
  }

  addPrimitiveRoute(options = {}) {
    const id = options.id ?? `route_primitive_${Date.now()}_${Math.random().toString(16).slice(2)}`;
    const positions = options.positions ?? [];
    if (!Array.isArray(positions) || positions.length < 2) {
      throw new Error("Primitive route requires at least 2 Cartesian3 positions.");
    }

    const color = options.color ?? new Cesium.Color(0.2, 1.0, 0.35, 0.95);
    const repeat = options.repeat ?? this._defaultRepeatByLength(positions, options.cycleMeters ?? 8000);

    const material = createFlowLineMaterial({
      color,
      speed: options.speed ?? 1.0,
      repeat,
      trailLength: options.trailLength ?? 0.26,
      headWidth: options.headWidth ?? 0.08,
      glow: options.glow ?? 0.22,
      baseOpacity: options.baseOpacity ?? 0.18,
      flowOpacity: options.flowOpacity ?? 0.92,
      time: this._elapsedSeconds,
    });

    const geometryInstance = new Cesium.GeometryInstance({
      geometry: new Cesium.PolylineGeometry({
        positions,
        width: options.width ?? 8,
        vertexFormat: Cesium.PolylineMaterialAppearance.VERTEX_FORMAT,
      }),
    });

    const primitive = new Cesium.Primitive({
      geometryInstances: geometryInstance,
      appearance: new Cesium.PolylineMaterialAppearance({
        material,
        translucent: true,
      }),
      asynchronous: options.asynchronous ?? true,
    });

    this.viewer.scene.primitives.add(primitive);

    let endArrowEntity = null;
    if (options.showEndArrow !== false) {
      const tangent = getLastSegmentTangent(positions);
      if (tangent) {
        endArrowEntity = this.viewer.entities.add({
          position: tangent.end,
          billboard: {
            image: options.arrowImage ?? DEFAULT_ARROW_SVG,
            width: options.arrowWidth ?? 22,
            height: options.arrowHeight ?? 22,
            color: options.arrowColor ?? new Cesium.Color(0.35, 1.0, 0.55, 0.98),
            rotation: buildEndArrowRotationCallback(this.viewer, tangent.prev, tangent.end),
            alignedAxis: Cesium.Cartesian3.ZERO,
            scaleByDistance:
              options.arrowScaleByDistance ??
              new Cesium.NearFarScalar(3000.0, 1.0, 800000.0, 0.35),
            distanceDisplayCondition:
              options.arrowDistanceDisplayCondition ??
              new Cesium.DistanceDisplayCondition(0.0, 1200000.0),
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
            verticalOrigin: Cesium.VerticalOrigin.CENTER,
            horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
          },
        });
      }
    }

    this._routes.set(id, {
      id,
      kind: "primitive",
      paused: false,
      primitive,
      material,
      endArrowEntity,
    });

    return id;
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
    this._lastTickMs = performance.now();
  }

  remove(id) {
    const route = this._routes.get(id);
    if (!route) return false;

    if (route.kind === "entity") {
      route.materialProperty.destroy();
      this.viewer.entities.remove(route.entity);
    } else if (route.kind === "primitive") {
      this.viewer.scene.primitives.remove(route.primitive);
    }

    if (route.endArrowEntity) {
      this.viewer.entities.remove(route.endArrowEntity);
    }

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
      this.viewer.scene.preRender.removeEventListener(this._boundPreRender);
    }
    this._running = false;
  }
}
