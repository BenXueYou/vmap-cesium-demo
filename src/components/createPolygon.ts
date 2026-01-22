import * as Cesium from "cesium";

interface PolygonDrawOptions {
  id?: string;
  color?: Cesium.Color;
  outlineColor?: Cesium.Color;
}

type PolygonCallback = (polygon: Cesium.Entity) => void;

const getRandomId = (): string => {
  return `polygon-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
};

const createPoint = (viewer: Cesium.Viewer, position: Cesium.Cartesian3) => {
  return viewer.entities.add({
    position,
    point: {
      pixelSize: 8,
      color: Cesium.Color.YELLOW,
      outlineColor: Cesium.Color.WHITE,
      outlineWidth: 2
    }
  });
};

/**
 * Draws a polygon interactively on the given viewer.
 */
const createPolygon = (
  viewer: Cesium.Viewer,
  resList: Cesium.Entity[] = [],
  options: PolygonDrawOptions = {},
  callback?: PolygonCallback
): Cesium.ScreenSpaceEventHandler => {
  if (!viewer) {
    throw new Error("no viewer object!");
  }

  const id = options.id || getRandomId();
  if (viewer.entities.getById(id)) {
    throw new Error("the id is an unique value");
  }

  const color = options.color || Cesium.Color.WHITE.withAlpha(0.35);
  const outlineColor = options.outlineColor || color.withAlpha(1);

  const handler = new Cesium.ScreenSpaceEventHandler(viewer.canvas);
  const activeShapePoints: Cesium.Cartesian3[] = [];
  let polygon: Cesium.Entity | undefined;
  let floatingPoint: Cesium.Entity | undefined;

  const pickPosition = (screenPosition: Cesium.Cartesian2) => {
    const ray = viewer.camera.getPickRay(screenPosition);
    if (!ray) return undefined;
    return viewer.scene.globe.pick(ray, viewer.scene) as Cesium.Cartesian3 | undefined;
  };

  handler.setInputAction((event) => {
    const earthPosition = pickPosition(event.position);
    if (!earthPosition) return;

    if (activeShapePoints.length === 0) {
      floatingPoint = createPoint(viewer, earthPosition);
      activeShapePoints.push(earthPosition);

      const polylinePoints = new Cesium.CallbackProperty(() => {
        const vertices = activeShapePoints.concat([activeShapePoints[0]]);
        return vertices;
      }, false);

      const dynamicPositions = new Cesium.CallbackProperty(() => {
        return new Cesium.PolygonHierarchy([...activeShapePoints]);
      }, false);

      polygon = viewer.entities.add({
        name: "Polygon",
        id,
        polyline: {
          positions: polylinePoints,
          width: 5,
          material: outlineColor,
          clampToGround: true
        },
        polygon: {
          hierarchy: dynamicPositions,
          material: color,
          heightReference: Cesium.HeightReference.NONE
        }
      });

      (polygon as any).GeoType = "Polygon";
    }

    activeShapePoints.push(earthPosition);
    createPoint(viewer, earthPosition);
  }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

  handler.setInputAction((movement) => {
    const newPosition = pickPosition(movement.endPosition);
    if (!newPosition || !polygon || !floatingPoint) return;

    floatingPoint.position!.setValue(newPosition);
    activeShapePoints.pop();
    activeShapePoints.push(newPosition);

    if (activeShapePoints.length === 3 && polygon.polygon) {
      polygon.polygon.heightReference = Cesium.HeightReference.CLAMP_TO_GROUND;
    }
  }, Cesium.ScreenSpaceEventType.MOUSE_MOVE);

  handler.setInputAction(() => {
    if (!polygon) return;

    activeShapePoints.pop();
    (polygon as any).pottingPoint = [...activeShapePoints];
    resList.push(polygon);
    handler.destroy();

    if (callback) callback(polygon);
  }, Cesium.ScreenSpaceEventType.RIGHT_DOWN);

  return handler;
};

export default createPolygon;
