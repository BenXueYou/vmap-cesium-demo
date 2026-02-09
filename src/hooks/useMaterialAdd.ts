import * as Cesium from "cesium";
import type { Viewer } from "cesium";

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

export function addPolylineEntity(viewer: Viewer, material: any) {
  const positions = Cesium.Cartesian3.fromDegreesArray([
    DEMO_CENTER.lon - 0.1,
    DEMO_CENTER.lat - 0.02,
    DEMO_CENTER.lon - 0.02,
    DEMO_CENTER.lat + 0.06,
    DEMO_CENTER.lon + 0.1,
    DEMO_CENTER.lat - 0.01,
  ]);

  return viewer.entities.add({
    name: "Material Demo Polyline",
    polyline: {
      positions,
      width: 12,
      material,
      clampToGround: false,
    },
  });
}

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

export function addPolylinePrimitive(viewer: Viewer, material: Cesium.Material) {
  const positions = Cesium.Cartesian3.fromDegreesArray([
    DEMO_CENTER.lon - 0.1,
    DEMO_CENTER.lat - 0.02,
    DEMO_CENTER.lon - 0.02,
    DEMO_CENTER.lat + 0.06,
    DEMO_CENTER.lon + 0.1,
    DEMO_CENTER.lat - 0.01,
  ]);

  const instance = new Cesium.GeometryInstance({
    geometry: new Cesium.PolylineGeometry({
      positions,
      width: 12,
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

