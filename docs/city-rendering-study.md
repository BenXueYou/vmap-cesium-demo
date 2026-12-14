# 港湾街三方案实验

## 青岛地球与海港

青岛模式的「天空与光照」使用 2026-09-26 北京时间，滑块每格 5 分钟，可选择晨曦、白天、日落、蓝调、月升、深夜。`time=HH:MM` 优先于 `daylight=1`。关闭青岛模式后仍使用原来的傍晚开关。建议对照：

- `/city-compare.html?world=1&engine=hybrid&view=sunset&time=17:40` 西望落日、云层和海面反光。
- `/city-compare.html?world=1&engine=hybrid&view=moon&time=19:15` 东望月亮、星点和月光。
- `/city-compare.html?world=1&engine=hybrid&view=harbor&time=22:00` 观察夜间暖窗、商铺与水面倒影。
- `/city-compare.html?world=1&engine=hybrid&view=night&time=22:00` 进入「夜街 · 灯下橱窗」，切换「夜景照明与泛光」对比同机位。`nightLights=0` 关闭这一层增强，保留原有昼夜系统和自发光窗户。

灯位按 `tools/city-compare/city_layout.py` 的 80 个街坊及咖啡店避让规则计算，合计 239 个。两端根据局部坐标模拟路灯光斑、橱窗溢光和路面视角高光，并非逐灯投影或真实道路镜面反射。Three.js 在 36 米内最多启用 3 盏近景聚光灯，支持浮点渲染目标时使用半浮点画面、多尺度泛光与高光压缩；白天和关闭增强时释放后处理目标。Cesium 使用原生泛光，离开城区或升至 850 米以上时关闭。两端的夜景亮度和光晕不完全相同。`checkWorld.mjs` 覆盖夜街开关与跨引擎回切。

两端用同一时刻和青岛锚点计算太阳、月亮方向。Cesium 保留原生天体、大气和太阳照明，夜间对模型补冷光；Three.js 使用分层程序云、近满月圆盘、程序星点和日月主光。星点不是天文星图，天体视直径为便于观察做了放大。封闭港池外的近景海面延伸仅用于低机位视觉过渡，不代表测绘岸线。选定时间保持不变，云和水继续运动。

运行 `npm run dev` 后访问 `/city-compare.html?world=1&engine=hybrid&daylight=1`。在「观察机位」选「地球 · 东亚」，将鼠标放到画面中央滚轮下探，或切到「青岛 · 胶州湾」「奥帆中心 · 滨海上空」「南岸 · 游艇码头」。勾选「傍晚光照」比较水面和天空。关闭「青岛湾区 · 地球与海港」恢复本地对照；多街区压力路线仍使用原始坐标。

- 原始 3D Tiles 不变。Cesium 以青岛 ENU 矩阵乘原点 ENU 的逆矩阵重新定位整组资产；Three.js 仍使用局部米制坐标。锚点为 WGS84 经度 120.3835°、纬度 36.0618°、椭球高 2 米，仅作虚拟场景定位。地形与建筑不做测绘级高程校正，矩形城区边缘与真实岸线、道路未配准。
- Cesium 使用 Esri World Imagery 和 WorldElevation3D Terrain3D，远太空使用椭球避免极区地形缺口。外网服务不参与城区资源就绪判断。Three.js 只取锚点周围 3×3 张 13 级影像，按局部比例铺设，不含真实山体；从全球机位选择 Three.js 单引擎时回到滨海机位。外部服务仅用于联网调研，上线需确认供应商许可、署名、坐标及地图合规要求。
- 混合方案只在城区覆盖范围内预热（800 米）、进入（300 米）和退出（500 米或出界）。Cesium 使用原生大气和天体，Three.js 使用程序天空与动态云。地球拖动采用局部坐标到经纬度的近似映射，不是全地球精确测量工具。
- 选「奥帆中心 · 滨海上空」检查边界。两端按地理锚点拼接 16 级影像，在 1400 米见方的范围内分开处理陆地、港池和栈桥，俯视时沿视线投影到外圈屋顶。影像缺失的区域保留原场景。该处理仅改善视觉衔接，不改变建筑或真实海岸线的几何位置。
- `/city-compare.html?world=1&engine=hybrid&view=harbor` 直达「海上回望 · 滨水倒影」。两端共享动态波纹、岸边泡沫和高光。Three.js 在距港池约 70 米内使用一张 768×432 的平面反射纹理，至 135 米逐渐退出，不增加瓦片调度相机。只反射已加载物体；Cesium 单引擎保留近似水面，不做建筑实时倒影。原街角水洼开关独立。
- `node tools/city-compare/checkWorld.mjs` 在默认 `http://127.0.0.1:4317` 验证三方案、滚轮往返、在线瓦片与外网中断后的城区显示。可以设置 `CITY_BASE_URL`、`CITY_CHROMIUM`、`CITY_PLAYWRIGHT_MODULE` 和截图目录 `CITY_OUTPUT`。在线服务响应时间影响影像细化程度。

运行 `npm run dev` 后打开 `/city-compare.html`，默认从滨海天际线进入全城巡游。机位可直接跳至商务区、中央公园、西街商铺、北区林荫大道、游艇码头和东区路口。取消「全城巡游路线」后可回放港湾咖啡店原路线，或用 `/city-compare.html?scene=tour&panorama=0` 直接进入。顶部切换方案保留观察位置。左键拖动、右键转向、滚轮缩放，点击「步行」后可用 WASD 或方向键移动。固定路线可用拖动、滚轮或方向键接管。

`harbor-city-4` 主城区覆盖约一平方公里，共 20 个可独立细化的分区、80 个街坊，其中 5 个为公园。897 栋程序化楼体共用立面与发光窗贴图，近景补充门面、遮阳棚、街灯、长椅、车辆与树池。港湾咖啡店另用独立精模。商铺内景使用图集表达，城区以风格化几何为主。混合方案按观察高度预热，并在对应街区内容可见时交接。

| 方案 | 共同基线 | 近景增强 |
| --- | --- | --- |
| Cesium | Cesium 读取共享 3D Tiles。 | 阴影、环境遮蔽和水洼上的立面投影。投影随视角变化，覆盖咖啡店店招和橱窗。 |
| Three.js | Three.js 通过 3DTilesRendererJS 读取同一资产。 | 暖色门面灯光、近景阴影和实时平面反射。 |
| Cesium + Three.js | 延续同一相机输入，在城区与精细街区之间自动双向交接。 | 城区使用 Cesium 的增强配置，精细街区使用 Three.js 的增强配置。 |

精细街角和相邻街段沿用港湾街资产。约 1 平方公里的城区和 25 平方公里压力场景由脚本生成。压力场景共用重点店面几何，并使用两套变化的城区布局。部分精细瓦片通过不同 URL 模拟独立传输，样本的资产复用程度高于真实城市。这组数据用于观察连续访问、折返、交接和瓦片缓存压力。两套引擎的内存统计均为瓦片范围估算，重叠峰值不含独立渲染目标、浏览器及 GPU 驱动开销。

## 复现

- `python tools/city-compare/export_city.py --study` 重新生成城区与压力场景。去掉 `--study` 时也重建街面 GLB。
- `node tools/city-compare/verify.mjs districts dist/districts` 逐个检查三种方案的八个机位和就地步行。设置 `CITY_PANORAMA=1` 后运行 `study-route` 可采集 77 秒全城巡游。
- 在构建预览启动后运行 `node tools/city-compare/verify.mjs study dist/study-evidence`，验证共享瓦片、固定机位、自动交接、操作接管和混合方案失败回退。
- `node tools/city-compare/verify.mjs study-route dist/study-baseline` 按三个方案顺序采样。`CITY_HARDWARE=1` 请求硬件加速，JSON 中的 `gpu` 记录浏览器实际上报值。`CITY_HD=1` 使用 1080p 目标绘制尺寸，实际尺寸写入 JSON。
- 第二轮可独立设置 `CITY_ENHANCED=1` 与 `CITY_REFLECTION=1`。用 `CITY_PRESSURE=1` 采集多街区路线，用 `CITY_ADAPTIVE=1` 另采自适应分辨率。设置 `CITY_VIDEO=1` 独立采集录屏。
- `routes` 采三组冷、热缓存，另测连续返场、弱网和精模延迟。`CITY_ENGINE` 可指定 `cesium`、`three` 或 `hybrid`。`CITY_PLAYWRIGHT_MODULE` 和 `CITY_CHROMIUM` 可指定已有 Playwright 与浏览器。

输入响应字段 `interactionToDrawMs` 从首次相机位姿变化计到对应绘制调用返回。它用于比较应用侧响应，显示器呈现延迟需由独立采集测量。当前近景参考来自原创程序化资产，雨后材质和光影的参考画质仍需结合实测画面逐项评审。

## 旧版港湾街首轮采样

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
