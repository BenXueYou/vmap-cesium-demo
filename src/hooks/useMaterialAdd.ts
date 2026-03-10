import * as Cesium from "cesium";
import type { Viewer } from "cesium";

import { createCustomFlightLineMaterial } from "./customMaterials";

export {
  addDynamicRing,
  getRingCanvas,
  startDynamicRing,
  type RingDirection,
  type AddDynamicRingOptions,
  type DynamicRingInstance,
  type StartDynamicRingOptions,
} from "./useDynamicRing";

export type CleanupFn = () => void;

export type MaterialDemo = {
  key: string;
  label: string;
  run: (viewer: Viewer) => CleanupFn;
};

const DEMO_CENTER = { lon: 120.3052342, lat: 30.0248963};

export function flyHome(viewer: Viewer) {
  viewer.camera.flyTo({
    destination: Cesium.Cartesian3.fromDegrees(DEMO_CENTER.lon, DEMO_CENTER.lat - 0.6, 100000),
    orientation: {
      heading: Cesium.Math.toRadians(0),
      pitch: Cesium.Math.toRadians(-55),
    },
    duration: 0.8,
  });
}

export function addRectangleEntity(viewer: Viewer, material: any) {
  const rectangle = Cesium.Rectangle.fromDegrees(
    DEMO_CENTER.lon - 0.08,
    DEMO_CENTER.lat - 0.03,
    DEMO_CENTER.lon + 0.08,
    DEMO_CENTER.lat + 0.03,
  );

  return viewer.entities.add({
    name: "Material Demo Rectangle",
    rectangle: {
      coordinates: rectangle,
      material,
      outline: true,
      outlineColor: Cesium.Color.WHITE.withAlpha(0.8),
    },
  });
}

export type AddPolylineEntityOptions = {
  positions?: Cesium.Cartesian3[];
  // CustomFlightLine only: distance-based repeat scaling uniforms
  distanceScale?: number;
  repeatFactorClamp?: Cesium.Cartesian2;
};

export function addPolylineEntity(
  viewer: Viewer,
  material: any,
  width = 12,
  options?: AddPolylineEntityOptions,
) {
  const positions =
    options?.positions ??
    Cesium.Cartesian3.fromDegreesArray([
      DEMO_CENTER.lon - 0.1,
      DEMO_CENTER.lat - 0.02,
      DEMO_CENTER.lon - 0.02,
      DEMO_CENTER.lat + 0.06,
      DEMO_CENTER.lon + 0.1,
      DEMO_CENTER.lat - 0.01,
    ]);

  const wrappedMaterial = wrapCustomFlightLineUniforms(material, options);

  return viewer.entities.add({
    name: "Material Demo Polyline",
    polyline: {
      positions,
      width,
      material: wrappedMaterial,
      clampToGround: false,
    },
  });
}

function wrapCustomFlightLineUniforms(
  material: any,
  options?: Pick<AddPolylineEntityOptions, "distanceScale" | "repeatFactorClamp">,
): any {
  if (!options || (options.distanceScale == null && options.repeatFactorClamp == null)) {
    return material;
  }

  const getType = material?.getType?.bind?.(material);
  if (typeof getType !== "function") return material;

  // Only wrap CustomFlightLine; other materials should be untouched.
  const isCustomFlightLine = (time: any) => {
    try {
      return getType(time) === "CustomFlightLine";
    } catch {
      return false;
    }
  };

  return {
    definitionChanged: material.definitionChanged ?? new Cesium.Event(),
    isConstant: material.isConstant ?? false,
    getType(time: any) {
      return material.getType(time);
    },
    getValue(time: any, result?: any) {
      if (!isCustomFlightLine(time)) return material.getValue(time, result);
      const out = material.getValue(time, result) ?? (result ?? {});
      if (options.distanceScale != null) out.distanceScale = options.distanceScale;
      if (options.repeatFactorClamp != null) out.repeatFactorClamp = options.repeatFactorClamp;
      return out;
    },
    equals(other: any) {
      return typeof material.equals === "function" ? material.equals(other) : material === other;
    },
  };
}

// (internal helpers are above)

export function addRectanglePrimitive(viewer: Viewer, material: Cesium.Material) {
  const rectangle = Cesium.Rectangle.fromDegrees(
    DEMO_CENTER.lon - 0.08,
    DEMO_CENTER.lat - 0.03,
    DEMO_CENTER.lon + 0.08,
    DEMO_CENTER.lat + 0.03,
  );

  const instance = new Cesium.GeometryInstance({
    geometry: new Cesium.RectangleGeometry({
      rectangle,
      vertexFormat: Cesium.VertexFormat.POSITION_AND_ST,
    }),
  });

  const primitive = viewer.scene.primitives.add(
    new Cesium.Primitive({
      geometryInstances: instance,
      appearance: new Cesium.MaterialAppearance({
        material,
        faceForward: true,
        translucent: material.isTranslucent(),
      }),
      asynchronous: false,
    }),
  );

  return primitive;
}

export function addPolylinePrimitive(
  viewer: Viewer,
  material: Cesium.Material,
  width = 12,
  positions?: Cesium.Cartesian3[],
) {
  const resolvedPositions =
    positions ??
    Cesium.Cartesian3.fromDegreesArray([
      DEMO_CENTER.lon - 0.1,
      DEMO_CENTER.lat - 0.02,
      DEMO_CENTER.lon - 0.02,
      DEMO_CENTER.lat + 0.06,
      DEMO_CENTER.lon + 0.1,
      DEMO_CENTER.lat - 0.01,
    ]);

  const instance = new Cesium.GeometryInstance({
    geometry: new Cesium.PolylineGeometry({
      positions: resolvedPositions,
      width,
      // Cesium exposes this at runtime; some @types/cesium versions don't type it.
      vertexFormat: (Cesium.PolylineMaterialAppearance as any).VERTEX_FORMAT,
    }),
  });

  const primitive = viewer.scene.primitives.add(
    new Cesium.Primitive({
      geometryInstances: instance,
      appearance: new Cesium.PolylineMaterialAppearance({
        material,
        translucent: material.isTranslucent(),
      }),
      asynchronous: false,
    }),
  );

  return primitive;
}

export type AddFlightLinePrimitiveOptions = {
  positions?: Cesium.Cartesian3[];
  baseWidth?: number;
  centerWidth?: number;
  baseMaterial?: Cesium.Material;
  centerMaterial?: Cesium.Material;
  flight?: {
    color?: Cesium.Color;
    arrowColor?: Cesium.Color;
    speed?: number;
    repeat?: number;
    arrowLength?: number;
    arrowWidth?: number;
    edgeFade?: number;
  };
  dash?: {
    color?: Cesium.Color;
    gapColor?: Cesium.Color;
    dashLength?: number;
    dashPattern?: number;
  };
};

// 航线 Primitive（PolylineGeometry + PolylineMaterialAppearance）：宽带箭头（可选中心虚线）
export function addFlightLinePrimitive(
  viewer: Viewer,
  options?: AddFlightLinePrimitiveOptions,
): CleanupFn {
  const positions =
    options?.positions ??
    Cesium.Cartesian3.fromDegreesArray([
      DEMO_CENTER.lon - 0.1,
      DEMO_CENTER.lat - 0.02,
      DEMO_CENTER.lon - 0.02,
      DEMO_CENTER.lat + 0.06,
      DEMO_CENTER.lon + 0.1,
      DEMO_CENTER.lat - 0.01,
    ]);

  const baseMaterial =
    options?.baseMaterial ??
    createCustomFlightLineMaterial({
      color: options?.flight?.color ?? new Cesium.Color(0.0, 1.0, 0.3, 0.85),
      arrowColor: options?.flight?.arrowColor ?? new Cesium.Color(0.75, 1.0, 0.75, 0.95),
      speed: options?.flight?.speed ?? 0.0,
      repeat: options?.flight?.repeat ?? 12.0,
      arrowLength: options?.flight?.arrowLength ?? 0.6,
      arrowWidth: options?.flight?.arrowWidth ?? 0.16,
      edgeFade: options?.flight?.edgeFade ?? 0.1,
    });

  const centerMaterial =
    options?.centerMaterial ??
    (options?.dash
      ? Cesium.Material.fromType("PolylineDash", {
          color: options?.dash?.color ?? Cesium.Color.WHITE.withAlpha(0.9),
          gapColor: options?.dash?.gapColor ?? Cesium.Color.WHITE.withAlpha(0.0),
          dashLength: options?.dash?.dashLength ?? 18.0,
          dashPattern: options?.dash?.dashPattern ?? 255.0,
        })
      : undefined);

  const basePrimitive = addPolylinePrimitive(
    viewer,
    baseMaterial,
    options?.baseWidth ?? 18,
    positions,
  );

  const centerPrimitive =
    centerMaterial && (options?.centerWidth ?? 2) > 0
      ? addPolylinePrimitive(viewer, centerMaterial, options?.centerWidth ?? 2, positions)
      : undefined;

  const startMs = performance.now();
  const removePreRender = viewer.scene.preRender.addEventListener(() => {
    const uniforms: any = (baseMaterial as any)?.uniforms;
    if (uniforms && typeof uniforms.time === "number") {
      uniforms.time = (performance.now() - startMs) / 1000.0;
    }
  });

  return () => {
    removePreRender();
    if (centerPrimitive) viewer.scene.primitives.remove(centerPrimitive);
    viewer.scene.primitives.remove(basePrimitive);
  };
}

