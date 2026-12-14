# 港湾街三方案实验

运行 `npm run dev` 后打开 `/city-compare.html?scene=tour`。使用页面顶部的方案切换保留观察位置。左键拖动、右键转向、滚轮缩放，点击「步行」后可用 WASD 或方向键移动。固定路线可用拖动、滚轮或方向键接管。

| 方案 | 共同基线 | 近景增强 |
| --- | --- | --- |
| Cesium | Cesium 读取共享 3D Tiles。 | 阴影、环境遮蔽和水洼上的立面投影。投影随视角变化，覆盖咖啡店店招和橱窗。 |
| Three.js | Three.js 通过 3DTilesRendererJS 读取同一资产。 | 暖色门面灯光、近景阴影和实时平面反射。 |
| Cesium + Three.js | 延续同一相机输入，在城区与精细街区之间自动双向交接。 | 城区使用 Cesium 的增强配置，精细街区使用 Three.js 的增强配置。 |

精细街角和相邻街段沿用港湾街资产。约 1 平方公里的城区和 25 平方公里压力场景由脚本生成。压力场景共用重点店面几何，并使用两套变化的城区布局。部分精细瓦片通过不同 URL 模拟独立传输，样本的资产复用程度高于真实城市。这组数据用于观察连续访问、折返、交接和瓦片缓存压力。两套引擎的内存统计均为瓦片范围估算，重叠峰值不含独立渲染目标、浏览器及 GPU 驱动开销。

## 复现

- `python tools/city-compare/export_city.py --study` 重新生成城区与压力场景。去掉 `--study` 时也重建街面 GLB。
- 在构建预览启动后运行 `node tools/city-compare/verify.mjs study dist/study-evidence`，验证共享瓦片、固定机位、自动交接、操作接管和混合方案失败回退。
- `node tools/city-compare/verify.mjs study-route dist/study-baseline` 按三个方案顺序采样。`CITY_HARDWARE=1` 请求硬件加速，JSON 中的 `gpu` 记录浏览器实际上报值。`CITY_HD=1` 使用 1080p 目标绘制尺寸，实际尺寸写入 JSON。
- 第二轮可独立设置 `CITY_ENHANCED=1` 与 `CITY_REFLECTION=1`。用 `CITY_PRESSURE=1` 采集多街区路线，用 `CITY_ADAPTIVE=1` 另采自适应分辨率。设置 `CITY_VIDEO=1` 独立采集录屏。
- `routes` 采三组冷、热缓存，另测连续返场、弱网和精模延迟。`CITY_ENGINE` 可指定 `cesium`、`three` 或 `hybrid`。`CITY_PLAYWRIGHT_MODULE` 和 `CITY_CHROMIUM` 可指定已有 Playwright 与浏览器。

输入响应字段 `interactionToDrawMs` 从首次相机位姿变化计到对应绘制调用返回。它用于比较应用侧响应，显示器呈现延迟需由独立采集测量。当前近景参考来自原创程序化资产，雨后材质和光影的参考画质仍需结合实测画面逐项评审。

## 首轮采样

Windows 上的 Chrome 通过 ANGLE D3D11 使用 Radeon 780M，实际画布 1920 × 1080。每种配置回放同一条城区路线一次。最低分段 FPS 取各段平均 FPS 中的最小值。超过 100 ms 的帧间隔按整条路线累计。

| 配置 | 方案 | 最低分段 FPS | 最差分段 P95 | 长帧 | 无内容帧 |
| --- | --- | ---: | ---: | ---: | ---: |
| 共同基线 | Cesium | 55.68 | 16.80 ms | 1 | 0 |
| 共同基线 | Three.js | 59.19 | 16.80 ms | 0 | 0 |
| 共同基线 | 混合 | 58.68 | 16.80 ms | 1 | 0 |
| 光影与反射 | Cesium | 36.36 | 50.00 ms | 2 | 0 |
| 光影与反射 | Three.js | 50.91 | 16.80 ms | 2 | 0 |
| 光影与反射 | 混合 | 45.27 | 33.50 ms | 4 | 0 |

混合方案两轮各记录四次引擎交接。两组数据均来自一次开发机回放，多轮缓存、不同设备、参考画质及业务图层条件仍有待验证。逐段 JSON 与三组增强截图见[采样资料](city-rendering-study-evidence/)。

增强配置的录屏单独采集，以免录视频的开销计入性能采样。[Cesium 路线](city-rendering-study-evidence/cesium-route.webm) · [Three.js 路线](city-rendering-study-evidence/three-route.webm) · [混合方案路线](city-rendering-study-evidence/hybrid-route.webm)

多街区路线当前仅完成混合方案的一次采样。为外围街区增加粗模保底后，同一路线的无内容帧由 262 降为 0。复测记录 13 次交接、1 次超过 100 ms 的帧间隔，最低分段平均 54.67 FPS，双引擎瓦片重叠驻留峰值约 62.4 MiB。[多街区路线复测](city-rendering-study-evidence/pressure-hybrid-route.json)
