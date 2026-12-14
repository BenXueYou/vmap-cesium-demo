import * as Cesium from "cesium";
import { FlowLine } from "./FlowLine";

export function createFlowLineDemo(viewer) {
  const flowLine = new FlowLine(viewer);

  // Entity route example (supports clampToGround/depthFailMaterial directly)
  const entityRouteId = flowLine.addEntityRoute({
    id: "demo_entity_route",
    positions: Cesium.Cartesian3.fromDegreesArrayHeights([
      120.130, 30.255, 1200,
      120.145, 30.268, 1450,
      120.162, 30.281, 1100,
      120.181, 30.293, 1300,
      120.202, 30.302, 950,
    ]),
    width: 9,
    color: new Cesium.Color(0.2, 1.0, 0.35, 0.95),
    speed: 1.2,
    trailLength: 0.28,
    glow: 0.25,
    clampToGround: false,
    showEndArrow: true,
  });

  // Primitive route example (best performance for a large number of long routes)
  const primitiveRouteId = flowLine.addPrimitiveRoute({
    id: "demo_primitive_route",
    positions: Cesium.Cartesian3.fromDegreesArrayHeights([
      120.105, 30.245, 1000,
      120.128, 30.258, 1000,
      120.148, 30.270, 1000,
      120.171, 30.283, 1000,
      120.190, 30.296, 1000,
    ]),
    width: 7,
    color: new Cesium.Color(0.14, 0.95, 0.33, 0.92),
    speed: 0.95,
    trailLength: 0.24,
    glow: 0.2,
    showEndArrow: true,
  });

  return {
    flowLine,
    entityRouteId,
    primitiveRouteId,
  };
}
