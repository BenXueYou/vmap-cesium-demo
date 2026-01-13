# Cesium材质学习笔记

## Primitive（Cesium.Material.fromType(...) 可用的内置类型25种

### 1. Color

### 2. Image

### 3. DiffuseMap

### 4. AlphaMap

### 5. SpecularMap

### 6. EmissionMap

### 7. BumpMap

### 8. NormalMap

### 9. Grid

### 10. Stripe

### 11. Checkerboard

### 12. Dot

### 13. Water

### 14. RimLighting

### 15. Fade

### 16. PolylineArrow

### 17. PolylineDash

## Entity（entity.polygon.material / entity.polyline.material 用的 *MaterialProperty，1.134.1）

来自 DataSources 目录下的 *MaterialProperty.js 文件（以及基类）：

### 1. ColorMaterialProperty

### 2. ImageMaterialProperty

### 3. CheckerboardMaterialProperty

### 4. StripeMaterialProperty

### 5. GridMaterialProperty

### 6. PolylineArrowMaterialProperty

### 7. PolylineDashMaterialProperty

### 8. PolylineGlowMaterialProperty

### 9. PolylineOutlineMaterialProperty

### 10. CompositeMaterialProperty（把多个材质按时间区间/组合方式拼起来）

### 11. MaterialProperty（抽象基类/接口，不是具体材质）

备注：像 Water、RimLighting、ElevationRamp 这类属于 Primitive 的 Cesium.Material 内置类型，在 Entity 层并没有一一对应的 *MaterialProperty（Entity 内置的主要覆盖了常用面材质 + polyline 专用几种）。
