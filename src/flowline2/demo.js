import * as Cesium from "cesium";
import { FlowArrowLine } from "./FlowArrowLine";

export function createFlowArrowLineDemo(viewer) {
  const flowArrowLine = new FlowArrowLine(viewer, {
    spacingPx: 56,
    minRepeat: 2,
    maxRepeat: 96,
    repeatLerp: 0.2,
  });

  const entityRouteId = flowArrowLine.addEntityRoute({
    id: "flow_arrow_entity_demo",
    positions: Cesium.Cartesian3.fromDegreesArrayHeights([
      120.130, 30.255, 1200,
      120.145, 30.268, 1450,
      120.162, 30.281, 1100,
      120.181, 30.293, 1300,
      120.202, 30.302, 950,
    ]),
    width: 9,
    theme: "green",
    speed: 1.05,
    trailLength: 0.3,
    glow: 0.26,
    clampToGround: false,
    dashEnabled: false,
    alarmEnabled: false,
    showEndArrow: true,
  });

  const primitiveRouteId = flowArrowLine.addPrimitiveRoute({
    id: "flow_arrow_primitive_demo",
    positions: Cesium.Cartesian3.fromDegreesArrayHeights([
      120.105, 30.245, 1000,
      120.128, 30.258, 1000,
      120.148, 30.270, 1000,
      120.171, 30.283, 1000,
      120.190, 30.296, 1000,
    ]),
    width: 7,
    theme: "cyan",
    speed: 0.95,
    trailLength: 0.28,
    dashEnabled: true,
    dashRatio: 0.62,
    alarmEnabled: false,
    showEndArrow: true,
  });

  const alertRouteId = flowArrowLine.addEntityRoute({
    id: "flow_arrow_alert_demo",
    positions: Cesium.Cartesian3.fromDegreesArrayHeights([
      120.085, 30.235, 800,
      120.103, 30.248, 900,
      120.122, 30.260, 950,
      120.140, 30.271, 900,
      120.157, 30.280, 860,
    ]),
    width: 8,
    theme: "alert",
    speed: 1.2,
    trailLength: 0.26,
    dashEnabled: true,
    dashRatio: 0.54,
    alarmEnabled: true,
    alarmIntensity: 0.82,
    showEndArrow: true,
  });

  return {
    flowArrowLine,
    entityRouteId,
    primitiveRouteId,
    alertRouteId,
  };
}
