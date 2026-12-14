import * as Cesium from "cesium";
import shaderSource from "./shader.glsl?raw";

export const FLOW_ARROW_LINE_MATERIAL_TYPE = "FlowArrowLineMaterial";

let registered = false;

export const FLOW_ARROW_THEMES = {
  green: {
    color: new Cesium.Color(0.18, 1.0, 0.34, 0.95),
    accentColor: new Cesium.Color(0.65, 1.0, 0.7, 1.0),
  },
  cyan: {
    color: new Cesium.Color(0.1, 0.95, 0.95, 0.94),
    accentColor: new Cesium.Color(0.65, 1.0, 1.0, 1.0),
  },
  amber: {
    color: new Cesium.Color(1.0, 0.78, 0.2, 0.95),
    accentColor: new Cesium.Color(1.0, 0.9, 0.55, 1.0),
  },
  alert: {
    color: new Cesium.Color(1.0, 0.26, 0.26, 0.96),
    accentColor: new Cesium.Color(1.0, 0.72, 0.72, 1.0),
  },
};

function resolveTheme(themeName, color, accentColor) {
  const theme = FLOW_ARROW_THEMES[themeName] ?? FLOW_ARROW_THEMES.green;
  return {
    color: color ?? theme.color,
    accentColor: accentColor ?? theme.accentColor,
  };
}

export function registerFlowArrowLineMaterial() {
  if (registered) return;

  const cache = Cesium.Material?._materialCache;
  if (!cache || typeof cache.addMaterial !== "function") {
    throw new Error("Cesium material cache is unavailable.");
  }

  cache.addMaterial(FLOW_ARROW_LINE_MATERIAL_TYPE, {
    fabric: {
      type: FLOW_ARROW_LINE_MATERIAL_TYPE,
      uniforms: {
        color: FLOW_ARROW_THEMES.green.color,
        accentColor: FLOW_ARROW_THEMES.green.accentColor,
        time: 0.0,
        speed: 1.0,
        repeat: 8.0,
        direction: 0.0,
        trailLength: 0.3,
        arrowShaft: 0.56,
        arrowHead: 0.3,
        edgeSoftness: 0.015,
        glow: 0.24,
        baseOpacity: 0.18,
        flowOpacity: 0.9,
        dashEnabled: 0.0,
        dashRatio: 0.6,
        alarmEnabled: 0.0,
        alarmPhase: 0.0,
        alarmIntensity: 0.75,
      },
      source: shaderSource,
    },
    translucent: true,
  });

  registered = true;
}

export class FlowArrowLineMaterialProperty {
  constructor(options = {}) {
    registerFlowArrowLineMaterial();

    const theme = resolveTheme(options.theme, options.color, options.accentColor);

    this.definitionChanged = new Cesium.Event();
    this.isConstant = false;

    this.color = theme.color;
    this.accentColor = theme.accentColor;
    this.speed = options.speed ?? 1.0;
    this.repeat = options.repeat ?? 8.0;
    this.direction = options.direction === -1 ? 1.0 : 0.0;
    this.trailLength = options.trailLength ?? 0.3;
    this.arrowShaft = options.arrowShaft ?? 0.56;
    this.arrowHead = options.arrowHead ?? 0.3;
    this.edgeSoftness = options.edgeSoftness ?? 0.015;
    this.glow = options.glow ?? 0.24;
    this.baseOpacity = options.baseOpacity ?? 0.18;
    this.flowOpacity = options.flowOpacity ?? 0.9;
    this.dashEnabled = options.dashEnabled ? 1.0 : 0.0;
    this.dashRatio = options.dashRatio ?? 0.6;
    this.alarmEnabled = options.alarmEnabled ? 1.0 : 0.0;
    this.alarmPhase = options.alarmPhase ?? 0.0;
    this.alarmIntensity = options.alarmIntensity ?? 0.75;

    this._time = 0.0;
    this._paused = false;
  }

  getType() {
    return FLOW_ARROW_LINE_MATERIAL_TYPE;
  }

  setTime(seconds) {
    if (!this._paused && Number.isFinite(seconds)) this._time = seconds;
  }

  setRepeat(repeat) {
    if (Number.isFinite(repeat) && repeat > 0) this.repeat = repeat;
  }

  setAlarmEnabled(enabled) {
    this.alarmEnabled = enabled ? 1.0 : 0.0;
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
    out.accentColor = this.accentColor;
    out.time = this._time;
    out.speed = this.speed;
    out.repeat = this.repeat;
    out.direction = this.direction;
    out.trailLength = this.trailLength;
    out.arrowShaft = this.arrowShaft;
    out.arrowHead = this.arrowHead;
    out.edgeSoftness = this.edgeSoftness;
    out.glow = this.glow;
    out.baseOpacity = this.baseOpacity;
    out.flowOpacity = this.flowOpacity;
    out.dashEnabled = this.dashEnabled;
    out.dashRatio = this.dashRatio;
    out.alarmEnabled = this.alarmEnabled;
    out.alarmPhase = this.alarmPhase;
    out.alarmIntensity = this.alarmIntensity;
    return out;
  }

  equals(other) {
    return this === other;
  }

  destroy() {
    this._paused = true;
  }
}

export function createFlowArrowLineMaterial(options = {}) {
  registerFlowArrowLineMaterial();
  const theme = resolveTheme(options.theme, options.color, options.accentColor);
  const material = Cesium.Material.fromType(FLOW_ARROW_LINE_MATERIAL_TYPE);

  material.uniforms.color = theme.color;
  material.uniforms.accentColor = theme.accentColor;
  material.uniforms.time = options.time ?? 0.0;
  material.uniforms.speed = options.speed ?? 1.0;
  material.uniforms.repeat = options.repeat ?? 8.0;
  material.uniforms.direction = options.direction === -1 ? 1.0 : 0.0;
  material.uniforms.trailLength = options.trailLength ?? 0.3;
  material.uniforms.arrowShaft = options.arrowShaft ?? 0.56;
  material.uniforms.arrowHead = options.arrowHead ?? 0.3;
  material.uniforms.edgeSoftness = options.edgeSoftness ?? 0.015;
  material.uniforms.glow = options.glow ?? 0.24;
  material.uniforms.baseOpacity = options.baseOpacity ?? 0.18;
  material.uniforms.flowOpacity = options.flowOpacity ?? 0.9;
  material.uniforms.dashEnabled = options.dashEnabled ? 1.0 : 0.0;
  material.uniforms.dashRatio = options.dashRatio ?? 0.6;
  material.uniforms.alarmEnabled = options.alarmEnabled ? 1.0 : 0.0;
  material.uniforms.alarmPhase = options.alarmPhase ?? 0.0;
  material.uniforms.alarmIntensity = options.alarmIntensity ?? 0.75;

  return material;
}
