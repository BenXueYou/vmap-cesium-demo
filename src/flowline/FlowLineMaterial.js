import * as Cesium from "cesium";
import flowLineShaderSource from "./shader.glsl?raw";

export const FLOW_LINE_MATERIAL_TYPE = "FlowLineMaterial";

let materialRegistered = false;

export function registerFlowLineMaterial() {
  if (materialRegistered) return;

  const cache = Cesium.Material?._materialCache;
  if (!cache || typeof cache.addMaterial !== "function") {
    throw new Error("Cesium Material cache is unavailable. Cannot register FlowLineMaterial.");
  }

  cache.addMaterial(FLOW_LINE_MATERIAL_TYPE, {
    fabric: {
      type: FLOW_LINE_MATERIAL_TYPE,
      uniforms: {
        color: new Cesium.Color(0.2, 1.0, 0.35, 0.95),
        time: 0.0,
        speed: 1.0,
        repeat: 1.0,
        trailLength: 0.26,
        headWidth: 0.08,
        glow: 0.22,
        baseOpacity: 0.18,
        flowOpacity: 0.92,
      },
      source: flowLineShaderSource,
    },
    translucent: true,
  });

  materialRegistered = true;
}

export class FlowLineMaterialProperty {
  constructor(options = {}) {
    registerFlowLineMaterial();

    this.definitionChanged = new Cesium.Event();
    this.isConstant = false;

    this.color = options.color ?? new Cesium.Color(0.2, 1.0, 0.35, 0.95);
    this.speed = options.speed ?? 1.0;
    this.repeat = options.repeat ?? 1.0;
    this.trailLength = options.trailLength ?? 0.26;
    this.headWidth = options.headWidth ?? 0.08;
    this.glow = options.glow ?? 0.22;
    this.baseOpacity = options.baseOpacity ?? 0.18;
    this.flowOpacity = options.flowOpacity ?? 0.92;

    this._externalTime = 0.0;
    this._paused = false;
  }

  getType() {
    return FLOW_LINE_MATERIAL_TYPE;
  }

  setTime(seconds) {
    if (this._paused) return;
    this._externalTime = Number.isFinite(seconds) ? seconds : this._externalTime;
  }

  pause() {
    this._paused = true;
  }

  resume() {
    this._paused = false;
  }

  getValue(_time, result) {
    const out = result ?? {};
    out.color = this.color;
    out.time = this._externalTime;
    out.speed = this.speed;
    out.repeat = this.repeat;
    out.trailLength = this.trailLength;
    out.headWidth = this.headWidth;
    out.glow = this.glow;
    out.baseOpacity = this.baseOpacity;
    out.flowOpacity = this.flowOpacity;
    return out;
  }

  equals(other) {
    return this === other;
  }

  destroy() {
    this._paused = true;
  }
}

export function createFlowLineMaterial(options = {}) {
  registerFlowLineMaterial();
  const material = Cesium.Material.fromType(FLOW_LINE_MATERIAL_TYPE);
  material.uniforms.color = options.color ?? new Cesium.Color(0.2, 1.0, 0.35, 0.95);
  material.uniforms.time = options.time ?? 0.0;
  material.uniforms.speed = options.speed ?? 1.0;
  material.uniforms.repeat = options.repeat ?? 1.0;
  material.uniforms.trailLength = options.trailLength ?? 0.26;
  material.uniforms.headWidth = options.headWidth ?? 0.08;
  material.uniforms.glow = options.glow ?? 0.22;
  material.uniforms.baseOpacity = options.baseOpacity ?? 0.18;
  material.uniforms.flowOpacity = options.flowOpacity ?? 0.92;
  return material;
}
