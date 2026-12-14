import * as Cesium from "cesium";

let registered = false;

let defaultTrailImageUrl: string | undefined;

export function getDefaultTrailImage(): string {
  if (defaultTrailImageUrl) return defaultTrailImageUrl;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 16;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    // Fallback: 1x1 transparent png
    defaultTrailImageUrl =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMB/6qS9q8AAAAASUVORK5CYII=";
    return defaultTrailImageUrl;
  }

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Create a bright head + soft tail gradient (transparent -> bright -> transparent)
  const g = ctx.createLinearGradient(0, 0, canvas.width, 0);
  g.addColorStop(0.0, "rgba(0,255,255,0.00)");
  g.addColorStop(0.15, "rgba(0,255,255,0.15)");
  g.addColorStop(0.35, "rgba(0,255,255,0.85)");
  g.addColorStop(0.55, "rgba(0,255,255,0.35)");
  g.addColorStop(1.0, "rgba(0,255,255,0.00)");

  ctx.fillStyle = g;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Add a thin bright core line
  ctx.fillStyle = "rgba(255,255,255,0.65)";
  ctx.fillRect(0, canvas.height / 2 - 1, canvas.width, 2);

  defaultTrailImageUrl = canvas.toDataURL("image/png");
  return defaultTrailImageUrl;
}

function getMaterialCache(): any {
  return (Cesium.Material as any)?._materialCache;
}

export function registerCustomMaterials(): void {
  if (registered) return;

  const cache = getMaterialCache();
  if (!cache?.addMaterial) {
    console.warn("Cesium.Material cache not found; custom materials not registered");
    return;
  }

  const ensure = (type: string, config: any) => {
    try {
      const existing = cache.getMaterial?.(type);
      if (existing) return;
    } catch {
      // ignore
    }
    cache.addMaterial(type, config);
  };
  // 脉冲
  ensure("CustomPulse", {
    fabric: {
      type: "CustomPulse",
      uniforms: {
        color: new Cesium.Color(0.0, 1.0, 1.0, 0.9),
        time: 0.0,
        speed: 0.8,
        ringWidth: 0.08,
      },
      source: `
czm_material czm_getMaterial(czm_materialInput materialInput)
{
  czm_material material = czm_getDefaultMaterial(materialInput);
  vec2 st = materialInput.st;

  // distance in [0,1]
  float r = distance(st, vec2(0.5)) * 1.41421356237;
  float t = fract(time * speed);

  // ring expands outward
  float ring = 1.0 - smoothstep(t, t + ringWidth, r);
  float fade = 1.0 - smoothstep(0.0, 1.0, r);

  material.diffuse = color.rgb;
  material.alpha = color.a * ring * fade;
  return material;
}
`,
    },
    translucent: true,
  });

  // 流动
  ensure("CustomFlow", {
    fabric: {
      type: "CustomFlow",
      uniforms: {
        color: new Cesium.Color(1.0, 0.85, 0.0, 0.9),
        time: 0.0,
        speed: 1.2,
        repeat: 6.0,
        thickness: 0.25,
      },
      source: `
czm_material czm_getMaterial(czm_materialInput materialInput)
{
  czm_material material = czm_getDefaultMaterial(materialInput);
  vec2 st = materialInput.st;

  // st.s in [0,1] along geometry; repeat stripes and scroll them over time
  float s = st.s;
  float x = fract((s - time * speed) * repeat);

  // bright segment window
  float head = smoothstep(0.0, thickness, x);
  float tail = 1.0 - smoothstep(1.0 - thickness, 1.0, x);
  float a = head * tail;

  material.diffuse = color.rgb;
  material.alpha = color.a * a;
  return material;
}
`,
    },
    translucent: true,
  });
  // 垂直渐变
  ensure("CustomVerticalGradient", {
    fabric: {
      type: "CustomVerticalGradient",
      uniforms: {
        colorTop: new Cesium.Color(0.2, 0.6, 1.0, 0.9),
        colorBottom: new Cesium.Color(0.0, 0.0, 0.2, 0.9),
        alpha: 0.9,
      },
      source: `
czm_material czm_getMaterial(czm_materialInput materialInput)
{
  czm_material material = czm_getDefaultMaterial(materialInput);
  vec2 st = materialInput.st;
  vec3 rgb = mix(colorBottom.rgb, colorTop.rgb, st.t);
  material.diffuse = rgb;
  material.alpha = alpha;
  return material;
}
`,
    },
    translucent: true,
  });

  // 雷达
  ensure("CustomRadar", {
    fabric: {
      type: "CustomRadar",
      uniforms: {
        color: new Cesium.Color(0.0, 1.0, 0.6, 0.75),
        time: 0.0,
        speed: 1.1,
        halfAngle: 0.6,
        radius: 1.15,
      },
      source: `
czm_material czm_getMaterial(czm_materialInput materialInput)
{
  czm_material material = czm_getDefaultMaterial(materialInput);
  vec2 st = materialInput.st;

  const float PI = 3.141592653589793;
  const float TWO_PI = 6.283185307179586;

  vec2 p = st - vec2(0.5);
  // r roughly in [0, ~1.414]; 1.15 fits inside most shapes
  float r = length(p) * 2.0;

  // Angle in [-PI, PI]
  float ang = atan(p.y, p.x);
  float rot = time * speed;
  // Smallest signed angle diff in [-PI, PI]
  float diff = mod(ang - rot + PI, TWO_PI) - PI;

  // Sector mask
  float edge = 0.05;
  float wedge = 1.0 - smoothstep(halfAngle, halfAngle + edge, abs(diff));
  float radiusMask = 1.0 - smoothstep(radius, radius + 0.03, r);

  // Beam intensity: brighter near center + a sharp leading line
  float centerFade = 1.0 - smoothstep(0.0, radius, r);
  float line = 1.0 - smoothstep(0.0, 0.06, abs(diff));
  float beam = (0.75 * centerFade + 0.5 * line) * wedge * radiusMask;

  material.diffuse = color.rgb;
  material.alpha = color.a * beam;
  return material;
}
`,
    },
    translucent: true,
  });

  ensure("CustomTrail", {
    fabric: {
      type: "CustomTrail",
      uniforms: {
        image: getDefaultTrailImage(),
        color: new Cesium.Color(0.0, 1.0, 1.0, 0.9),
        time: 0.0,
        speed: 1.5,
        repeat: 6.0,
      },
      source: `
czm_material czm_getMaterial(czm_materialInput materialInput)
{
  czm_material material = czm_getDefaultMaterial(materialInput);
  vec2 st = materialInput.st;

  // Scroll texture along s, keep t for width
  float u = fract(st.s * repeat - time * speed);
  vec2 uv = vec2(u, st.t);
  vec4 tex = texture(image, uv);

  material.diffuse = tex.rgb * color.rgb;
  material.alpha = tex.a * color.a;
  return material;
}
`,
    },
    translucent: true,
  });

  // 航线（宽带 + 重复箭头，可选滚动）
  ensure("CustomFlightLine", {
    fabric: {
      type: "CustomFlightLine",
      uniforms: {
        color: new Cesium.Color(0.0, 1.0, 0.3, 0.85),
        arrowColor: new Cesium.Color(0.75, 1.0, 0.75, 0.95),
        time: 0.0,
        speed: 0.0,
        repeat: 10.0,
        arrowLength: 0.55,
        arrowWidth: 0.18,
        edgeFade: 0.08,
        reverse: 0.0,
        // Distance-based repeat scaling:
        // effectiveRepeat = repeat * clamp(distanceScale / distanceToCamera, clampMin, clampMax)
        distanceScale: 100000.0,
        repeatFactorClamp: new Cesium.Cartesian2(0.05, 6.0),
      },
      source: `
czm_material czm_getMaterial(czm_materialInput materialInput)
{
  czm_material material = czm_getDefaultMaterial(materialInput);
  vec2 st = materialInput.st;

  // Optional reverse: 0.0 (forward), 1.0 (reverse)
  float s = mix(st.s, 1.0 - st.s, step(0.5, reverse));

  // Distance to camera in eye coordinates (meters). This is available in Fabric materials.
  // Use it to dynamically scale repeat so the pattern doesn't visually stretch when zooming.
  float dist = length(materialInput.positionToEyeEC);
  float repeatFactor = clamp(distanceScale / max(dist, 1.0), repeatFactorClamp.x, repeatFactorClamp.y);
  float effectiveRepeat = max(1e-6, repeat * repeatFactor);

  // Along-line coordinate (0..1) -> repeat cells (scaled by distance)
  float u = s * effectiveRepeat;
  float x = fract(u - time * speed);

  // Across-line coordinate: center=0, edges=1
  float y = abs(st.t - 0.5) * 2.0;
  float edgeMask = 1.0 - smoothstep(1.0 - edgeFade, 1.0, y);

  // Arrow triangle in each cell, pointing forward (+s)
  float y0 = abs(st.t - 0.5); // 0..0.5
  float startX = 1.0 - arrowLength;
  float t = (x - startX) / max(arrowLength, 0.0001); // 0..1 within arrow
  float inRange = step(0.0, t) * step(t, 1.0);
  float halfW = arrowWidth * (1.0 - t);
  float arrowEdge = 0.01;
  float arrowMask = inRange * (1.0 - smoothstep(halfW, halfW + arrowEdge, y0)) * edgeMask;

  vec3 rgb = mix(color.rgb, arrowColor.rgb, arrowMask);
  float aBase = color.a * edgeMask;
  float aArrow = arrowColor.a * arrowMask;
  float alpha = max(aBase, aArrow);

  material.diffuse = rgb;
  material.alpha = alpha;
  return material;
}
`,
    },
    translucent: true,
  });

  // 流光航线（无箭头，沿航线方向流动）
  ensure("FlowLineMaterial", {
    fabric: {
      type: "FlowLineMaterial",
      uniforms: {
        color: new Cesium.Color(0.2, 1.0, 0.35, 0.95),
        time: 0.0,
        speed: 1.3,
        repeat: 9.0,
        trailLength: 0.34,
        glowPower: 0.32,
        distanceScale: 120000.0,
        repeatFactorClamp: new Cesium.Cartesian2(0.12, 7.0),
      },
      source: `
czm_material czm_getMaterial(czm_materialInput materialInput)
{
  czm_material material = czm_getDefaultMaterial(materialInput);
  vec2 st = materialInput.st;

  // Distance-adaptive repeat: keep visual direction readable while zooming
  float dist = length(materialInput.positionToEyeEC);
  float repeatFactor = clamp(distanceScale / max(dist, 1.0), repeatFactorClamp.x, repeatFactorClamp.y);
  float effectiveRepeat = max(1e-6, repeat * repeatFactor);

  // Head moves in +s direction, which matches polyline direction
  float x = fract(st.s * effectiveRepeat - time * speed);
  float body = smoothstep(0.0, 0.04, x) * (1.0 - smoothstep(trailLength, trailLength + 0.08, x));

  // Width profile + soft glow
  float center = max(0.0, 1.0 - abs(st.t - 0.5) * 2.0);
  float core = pow(center, 2.2);
  float halo = pow(center, 0.75) * glowPower;

  float baseAlpha = 0.16 * center;
  float flowAlpha = body * (0.95 * core + halo);
  float alpha = color.a * clamp(baseAlpha + flowAlpha, 0.0, 1.0);

  vec3 rgb = color.rgb * (1.0 + 0.55 * body + 0.25 * halo);
  material.diffuse = rgb;
  material.alpha = alpha;
  return material;
}
`,
    },
    translucent: true,
  });

  registered = true;
}

type MaterialValue = Record<string, any>;

abstract class BaseCustomMaterialProperty {
  definitionChanged = new Cesium.Event();
  isConstant = false;

  protected readonly startTime = Cesium.JulianDate.now();

  abstract getType(time: Cesium.JulianDate): string;

  getValue(time: Cesium.JulianDate, result?: MaterialValue): MaterialValue {
    return result ?? {};
  }

  equals(other?: Cesium.Property): boolean {
    return this === other;
  }
}

export class CustomPulseMaterialProperty extends BaseCustomMaterialProperty {
  private readonly color: Cesium.Color;
  private readonly speed: number;
  private readonly ringWidth: number;

  constructor(options?: { color?: Cesium.Color; speed?: number; ringWidth?: number }) {
    super();
    this.color = options?.color ?? Cesium.Color.CYAN.withAlpha(0.9);
    this.speed = options?.speed ?? 0.8;
    this.ringWidth = options?.ringWidth ?? 0.08;
  }

  getType(): string {
    return "CustomPulse";
  }

  getValue(time: Cesium.JulianDate, result?: MaterialValue): MaterialValue {
    const out = result ?? {};
    out.color = this.color;
    out.speed = this.speed;
    out.ringWidth = this.ringWidth;
    out.time = Cesium.JulianDate.secondsDifference(time, this.startTime);
    return out;
  }
}

export class CustomFlowMaterialProperty extends BaseCustomMaterialProperty {
  private readonly color: Cesium.Color;
  private readonly speed: number;
  private readonly repeat: number;
  private readonly thickness: number;

  constructor(options?: {
    color?: Cesium.Color;
    speed?: number;
    repeat?: number;
    thickness?: number;
  }) {
    super();
    this.color = options?.color ?? Cesium.Color.GOLD.withAlpha(0.9);
    this.speed = options?.speed ?? 1.2;
    this.repeat = options?.repeat ?? 6.0;
    this.thickness = options?.thickness ?? 0.25;
  }

  getType(): string {
    return "CustomFlow";
  }

  getValue(time: Cesium.JulianDate, result?: MaterialValue): MaterialValue {
    const out = result ?? {};
    out.color = this.color;
    out.speed = this.speed;
    out.repeat = this.repeat;
    out.thickness = this.thickness;
    out.time = Cesium.JulianDate.secondsDifference(time, this.startTime);
    return out;
  }
}

export class CustomVerticalGradientMaterialProperty extends BaseCustomMaterialProperty {
  private readonly colorTop: Cesium.Color;
  private readonly colorBottom: Cesium.Color;
  private readonly alpha: number;

  constructor(options?: { colorTop?: Cesium.Color; colorBottom?: Cesium.Color; alpha?: number }) {
    super();
    this.colorTop = options?.colorTop ?? new Cesium.Color(0.2, 0.6, 1.0, 0.9);
    this.colorBottom = options?.colorBottom ?? new Cesium.Color(0.0, 0.0, 0.2, 0.9);
    this.alpha = options?.alpha ?? 0.9;
    this.isConstant = true;
  }

  getType(): string {
    return "CustomVerticalGradient";
  }

  getValue(_time: Cesium.JulianDate, result?: MaterialValue): MaterialValue {
    const out = result ?? {};
    out.colorTop = this.colorTop;
    out.colorBottom = this.colorBottom;
    out.alpha = this.alpha;
    return out;
  }
}

export class CustomRadarMaterialProperty extends BaseCustomMaterialProperty {
  private readonly color: Cesium.Color;
  private readonly speed: number;
  private readonly halfAngle: number;
  private readonly radius: number;

  constructor(options?: {
    color?: Cesium.Color;
    speed?: number;
    halfAngle?: number;
    radius?: number;
  }) {
    super();
    this.color = options?.color ?? new Cesium.Color(0.0, 1.0, 0.6, 0.75);
    this.speed = options?.speed ?? 1.1;
    this.halfAngle = options?.halfAngle ?? 0.6;
    this.radius = options?.radius ?? 1.15;
  }

  getType(): string {
    return "CustomRadar";
  }

  getValue(time: Cesium.JulianDate, result?: MaterialValue): MaterialValue {
    const out = result ?? {};
    out.color = this.color;
    out.speed = this.speed;
    out.halfAngle = this.halfAngle;
    out.radius = this.radius;
    out.time = Cesium.JulianDate.secondsDifference(time, this.startTime);
    return out;
  }
}

export class CustomTrailMaterialProperty extends BaseCustomMaterialProperty {
  private readonly image: any;
  private readonly color: Cesium.Color;
  private readonly speed: number;
  private readonly repeat: number;

  constructor(options?: {
    image?: any;
    color?: Cesium.Color;
    speed?: number;
    repeat?: number;
  }) {
    super();
    this.image = options?.image ?? getDefaultTrailImage();
    this.color = options?.color ?? Cesium.Color.CYAN.withAlpha(0.9);
    this.speed = options?.speed ?? 1.5;
    this.repeat = options?.repeat ?? 6.0;
  }

  getType(): string {
    return "CustomTrail";
  }

  getValue(time: Cesium.JulianDate, result?: MaterialValue): MaterialValue {
    const out = result ?? {};
    out.image = this.image;
    out.color = this.color;
    out.speed = this.speed;
    out.repeat = this.repeat;
    out.time = Cesium.JulianDate.secondsDifference(time, this.startTime);
    return out;
  }
}

export class CustomFlightLineMaterialProperty extends BaseCustomMaterialProperty {
  private readonly color: Cesium.Color;
  private readonly arrowColor: Cesium.Color;
  private readonly speed: number;
  private readonly repeat: number;
  private readonly arrowLength: number;
  private readonly arrowWidth: number;
  private readonly edgeFade: number;
  private readonly reverse: number;
  private readonly distanceScale: number;
  private readonly repeatFactorClamp: Cesium.Cartesian2;

  constructor(options?: {
    color?: Cesium.Color;
    arrowColor?: Cesium.Color;
    speed?: number;
    repeat?: number;
    arrowLength?: number;
    arrowWidth?: number;
    edgeFade?: number;
    reverse?: boolean;
    distanceScale?: number;
    repeatFactorClamp?: Cesium.Cartesian2;
  }) {
    super();
    this.color = options?.color ?? new Cesium.Color(0.0, 1.0, 0.3, 0.85);
    this.arrowColor = options?.arrowColor ?? new Cesium.Color(0.75, 1.0, 0.75, 0.95);
    this.speed = options?.speed ?? 0.0;
    this.repeat = options?.repeat ?? 10.0;
    this.arrowLength = options?.arrowLength ?? 0.55;
    this.arrowWidth = options?.arrowWidth ?? 0.18;
    this.edgeFade = options?.edgeFade ?? 0.08;
    this.reverse = options?.reverse ? 1.0 : 0.0;
    this.distanceScale = options?.distanceScale ?? 100000.0;
    this.repeatFactorClamp = options?.repeatFactorClamp ?? new Cesium.Cartesian2(0.05, 6.0);
  }

  getType(): string {
    return "CustomFlightLine";
  }

  getValue(time: Cesium.JulianDate, result?: MaterialValue): MaterialValue {
    const out = result ?? {};
    out.color = this.color;
    out.arrowColor = this.arrowColor;
    out.speed = this.speed;
    out.repeat = this.repeat;
    out.arrowLength = this.arrowLength;
    out.arrowWidth = this.arrowWidth;
    out.edgeFade = this.edgeFade;
    out.reverse = this.reverse;
    out.distanceScale = this.distanceScale;
    out.repeatFactorClamp = this.repeatFactorClamp;
    out.time = Cesium.JulianDate.secondsDifference(time, this.startTime);
    return out;
  }
}

export class FlowLineMaterialProperty extends BaseCustomMaterialProperty {
  private readonly color: Cesium.Color;
  private readonly speed: number;
  private readonly repeat: number;
  private readonly trailLength: number;
  private readonly glowPower: number;
  private readonly distanceScale: number;
  private readonly repeatFactorClamp: Cesium.Cartesian2;

  constructor(options?: {
    color?: Cesium.Color;
    speed?: number;
    repeat?: number;
    trailLength?: number;
    glowPower?: number;
    distanceScale?: number;
    repeatFactorClamp?: Cesium.Cartesian2;
  }) {
    super();
    this.color = options?.color ?? new Cesium.Color(0.2, 1.0, 0.35, 0.95);
    this.speed = options?.speed ?? 1.3;
    this.repeat = options?.repeat ?? 9.0;
    this.trailLength = options?.trailLength ?? 0.34;
    this.glowPower = options?.glowPower ?? 0.32;
    this.distanceScale = options?.distanceScale ?? 120000.0;
    this.repeatFactorClamp = options?.repeatFactorClamp ?? new Cesium.Cartesian2(0.12, 7.0);
  }

  getType(): string {
    return "FlowLineMaterial";
  }

  getValue(time: Cesium.JulianDate, result?: MaterialValue): MaterialValue {
    const out = result ?? {};
    out.color = this.color;
    out.speed = this.speed;
    out.repeat = this.repeat;
    out.trailLength = this.trailLength;
    out.glowPower = this.glowPower;
    out.distanceScale = this.distanceScale;
    out.repeatFactorClamp = this.repeatFactorClamp;
    out.time = Cesium.JulianDate.secondsDifference(time, this.startTime);
    return out;
  }
}

export function createCustomPulseMaterial(options?: {
  color?: Cesium.Color;
  speed?: number;
  ringWidth?: number;
}): Cesium.Material {
  registerCustomMaterials();
  const material = Cesium.Material.fromType("CustomPulse");
  material.uniforms.color = options?.color ?? Cesium.Color.CYAN.withAlpha(0.9);
  material.uniforms.speed = options?.speed ?? 0.8;
  material.uniforms.ringWidth = options?.ringWidth ?? 0.08;
  material.uniforms.time = 0.0;
  return material;
}

export function createCustomFlowMaterial(options?: {
  color?: Cesium.Color;
  speed?: number;
  repeat?: number;
  thickness?: number;
}): Cesium.Material {
  registerCustomMaterials();
  const material = Cesium.Material.fromType("CustomFlow");
  material.uniforms.color = options?.color ?? Cesium.Color.GOLD.withAlpha(0.9);
  material.uniforms.speed = options?.speed ?? 1.2;
  material.uniforms.repeat = options?.repeat ?? 6.0;
  material.uniforms.thickness = options?.thickness ?? 0.25;
  material.uniforms.time = 0.0;
  return material;
}

export function createCustomVerticalGradientMaterial(options?: {
  colorTop?: Cesium.Color;
  colorBottom?: Cesium.Color;
  alpha?: number;
}): Cesium.Material {
  registerCustomMaterials();
  const material = Cesium.Material.fromType("CustomVerticalGradient");
  material.uniforms.colorTop = options?.colorTop ?? new Cesium.Color(0.2, 0.6, 1.0, 0.9);
  material.uniforms.colorBottom = options?.colorBottom ?? new Cesium.Color(0.0, 0.0, 0.2, 0.9);
  material.uniforms.alpha = options?.alpha ?? 0.9;
  return material;
}

export function createCustomRadarMaterial(options?: {
  color?: Cesium.Color;
  speed?: number;
  halfAngle?: number;
  radius?: number;
}): Cesium.Material {
  registerCustomMaterials();
  const material = Cesium.Material.fromType("CustomRadar");
  material.uniforms.color = options?.color ?? new Cesium.Color(0.0, 1.0, 0.6, 0.75);
  material.uniforms.speed = options?.speed ?? 1.1;
  material.uniforms.halfAngle = options?.halfAngle ?? 0.6;
  material.uniforms.radius = options?.radius ?? 1.15;
  material.uniforms.time = 0.0;
  return material;
}

export function createCustomTrailMaterial(options?: {
  image?: any;
  color?: Cesium.Color;
  speed?: number;
  repeat?: number;
}): Cesium.Material {
  registerCustomMaterials();
  const material = Cesium.Material.fromType("CustomTrail");
  material.uniforms.image = options?.image ?? getDefaultTrailImage();
  material.uniforms.color = options?.color ?? Cesium.Color.CYAN.withAlpha(0.9);
  material.uniforms.speed = options?.speed ?? 1.5;
  material.uniforms.repeat = options?.repeat ?? 6.0;
  material.uniforms.time = 0.0;
  return material;
}

export function createCustomFlightLineMaterial(options?: {
  color?: Cesium.Color;
  arrowColor?: Cesium.Color;
  speed?: number;
  repeat?: number;
  arrowLength?: number;
  arrowWidth?: number;
  edgeFade?: number;
  reverse?: boolean;
  distanceScale?: number;
  repeatFactorClamp?: Cesium.Cartesian2;
}): Cesium.Material {
  registerCustomMaterials();
  const material = Cesium.Material.fromType("CustomFlightLine");
  material.uniforms.color = options?.color ?? new Cesium.Color(0.0, 1.0, 0.3, 0.85);
  material.uniforms.arrowColor = options?.arrowColor ?? new Cesium.Color(0.75, 1.0, 0.75, 0.95);
  material.uniforms.speed = options?.speed ?? 0.0;
  material.uniforms.repeat = options?.repeat ?? 10.0;
  material.uniforms.arrowLength = options?.arrowLength ?? 0.55;
  material.uniforms.arrowWidth = options?.arrowWidth ?? 0.18;
  material.uniforms.edgeFade = options?.edgeFade ?? 0.08;
  material.uniforms.reverse = options?.reverse ? 1.0 : 0.0;
  material.uniforms.distanceScale = options?.distanceScale ?? 100000.0;
  material.uniforms.repeatFactorClamp = options?.repeatFactorClamp ?? new Cesium.Cartesian2(0.05, 6.0);
  material.uniforms.time = 0.0;
  return material;
}

export function createFlowLineMaterial(options?: {
  color?: Cesium.Color;
  speed?: number;
  repeat?: number;
  trailLength?: number;
  glowPower?: number;
  distanceScale?: number;
  repeatFactorClamp?: Cesium.Cartesian2;
}): Cesium.Material {
  registerCustomMaterials();
  const material = Cesium.Material.fromType("FlowLineMaterial");
  material.uniforms.color = options?.color ?? new Cesium.Color(0.2, 1.0, 0.35, 0.95);
  material.uniforms.speed = options?.speed ?? 1.3;
  material.uniforms.repeat = options?.repeat ?? 9.0;
  material.uniforms.trailLength = options?.trailLength ?? 0.34;
  material.uniforms.glowPower = options?.glowPower ?? 0.32;
  material.uniforms.distanceScale = options?.distanceScale ?? 120000.0;
  material.uniforms.repeatFactorClamp = options?.repeatFactorClamp ?? new Cesium.Cartesian2(0.12, 7.0);
  material.uniforms.time = 0.0;
  return material;
}
