czm_material czm_getMaterial(czm_materialInput materialInput)
{
  czm_material material = czm_getDefaultMaterial(materialInput);
  vec2 st = materialInput.st;

  // st.s: 0..1 along the line, st.t: 0..1 across width
  float t = fract(st.s * repeat - time * speed);

  // Moving energy head (bright) + soft fading tail
  float head = exp(-pow((t - 0.16) / max(headWidth, 0.001), 2.0));
  float tail = exp(-pow((t - 0.36) / max(trailLength, 0.001), 2.0));
  float flow = max(head, 0.72 * tail);

  // Width mask keeps center bright and edges soft
  float center = 1.0 - abs(st.t - 0.5) * 2.0;
  center = clamp(center, 0.0, 1.0);
  float core = pow(center, 1.9);
  float halo = pow(center, 0.75) * glow;

  // Stable base opacity + animated flow opacity
  float baseAlpha = baseOpacity * (0.25 + 0.75 * core);
  float flowAlpha = flowOpacity * flow * (0.9 * core + halo);
  float alpha = color.a * clamp(baseAlpha + flowAlpha, 0.0, 1.0);

  // Energy-like color boost at flow head
  vec3 rgb = color.rgb * (1.0 + 0.45 * flow + 0.25 * halo);

  material.diffuse = rgb;
  material.alpha = alpha;
  return material;
}
