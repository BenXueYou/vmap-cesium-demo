czm_material czm_getMaterial(czm_materialInput materialInput)
{
  czm_material material = czm_getDefaultMaterial(materialInput);
  vec2 st = materialInput.st;

  // Direction control: 0 = forward (+s), 1 = reverse (-s)
  float s = mix(st.s, 1.0 - st.s, step(0.5, direction));

  // Each cell is one procedural arrow; animated shift keeps arrows flowing.
  float cell = fract(s * repeat - time * speed);
  float cellAa = max(edgeSoftness, fwidth(cell) * 1.5);
  float yAa = max(edgeSoftness, fwidth(st.t) * 1.5);

  // Lane profile across width: center bright, edges soft.
  float center = clamp(1.0 - abs(st.t - 0.5) * 2.0, 0.0, 1.0);
  float laneCore = pow(center, 2.0);
  float laneHalo = pow(center, 0.7) * glow;
  float edgeFade = smoothstep(0.0, 0.08, st.t) * (1.0 - smoothstep(0.92, 1.0, st.t));

  // Procedural arrow shape (shaft + triangle head) in cell space.
  float y = abs(st.t - 0.5);
  float shaftHalfWidth = 0.075;
  float shaftEnd = clamp(arrowShaft, 0.25, 0.85);
  float headLen = clamp(arrowHead, 0.08, 0.6);
  float headStart = shaftEnd;
  float headEnd = min(1.0, headStart + headLen);

  float shaftMask =
    (1.0 - smoothstep(shaftEnd, shaftEnd + cellAa, cell)) *
    (1.0 - smoothstep(shaftHalfWidth, shaftHalfWidth + yAa, y));

  float triT = clamp((cell - headStart) / max(headLen, 0.0001), 0.0, 1.0);
  float headHalfWidth = mix(shaftHalfWidth, 0.0, triT);
  float inHeadRange = step(headStart, cell) * (1.0 - step(headEnd, cell));
  float headMask = inHeadRange * (1.0 - smoothstep(headHalfWidth, headHalfWidth + yAa, y));

  float arrowMask = max(shaftMask, headMask);

  // Energy trail: bright head and fading tail in each cell.
  float headPulse = exp(-pow((cell - (headStart + headLen * 0.72)) / max(trailLength * 0.35, 0.001), 2.0));
  float tailPulse = exp(-pow((cell - (headStart + headLen * 0.20)) / max(trailLength, 0.001), 2.0));
  float flow = arrowMask * max(headPulse, 0.65 * tailPulse);

  // Optional dash mode (keep directional arrows but gate segments).
  float dashMask = 1.0;
  if (dashEnabled > 0.5) {
    float dashCell = fract(s * repeat * 0.5);
    dashMask = 1.0 - smoothstep(dashRatio, dashRatio + cellAa, dashCell);
  }

  // Optional alert pulse without hard flicker.
  float alertMask = 1.0;
  if (alarmEnabled > 0.5) {
    float pulse = 0.5 + 0.5 * sin(alarmPhase + time * 8.0);
    alertMask = mix(1.0, 0.75 + 0.5 * pulse, clamp(alarmIntensity, 0.0, 1.0));
  }

  vec3 baseRgb = mix(color.rgb, accentColor.rgb, 0.2 + 0.3 * laneCore);
  vec3 flowRgb = baseRgb * (1.0 + 0.5 * flow + 0.22 * laneHalo);

  float baseAlpha = baseOpacity * (0.3 + 0.7 * laneCore);
  float flowAlpha = flowOpacity * flow * (0.85 * laneCore + laneHalo);
  float alpha = color.a * clamp(baseAlpha + flowAlpha, 0.0, 1.0) * dashMask * alertMask * edgeFade;

  material.diffuse = flowRgb;
  material.alpha = alpha;
  return material;
}
