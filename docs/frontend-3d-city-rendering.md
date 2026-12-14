# 前端 3D 城市渲染选型：从城市鸟瞰到街面近景

调研日期 2026-12-11。目标是一台浏览器设备能沿同一路径从全城鸟瞰进入街道，在人眼高度看清建筑入口、路缘和材质，掉头或拉远时仍有连续画面。本文的选型和预算建议属于工程判断，性能要以目标设备、网络和城市资产实测为准。

## 选型结论

**对当前 Cesium 项目，首选一个 Cesium Viewer，加载分层的 3D Tiles 城市和经过近景制作的街区资产。** 两个尺度共用相机、深度和地理坐标。城市层提供长期可见的粗几何，重点街区逐级替换为可贴近观察的网格及 PBR 材质。若交付物是一个独立可漫游的虚构街区、且美术需要精确控制阴影、反射和后处理，优先试 Three.js。需要大范围分块时可给 Three.js 接入 3DTilesRendererJS。引入第二个渲染器会增加相机、深度遮挡、坐标与内存同步的工作量。[CesiumJS 的瓦片能力](https://cesium.com/learn/cesiumjs/ref-doc/Cesium3DTileset.html) · [3DTilesRendererJS 官方实现](https://github.com/NASA-AMMOS/3DTilesRendererJS) · [参考项目的 Three.js 渲染管线][fps-render]

| 交付场景 | 建议框架与内容 | 需要验证的代价 |
| --- | --- | --- |
| 真实城市，与底图、地形、业务标注连续联动 | CesiumJS + 3D Tiles；全域粗模、重点街区精模共享瓦片层级 | 实景网格接缝、高程和贴图质量；同一建筑的粗细代理需有对应关系。[3D Tiles 规范][tiles] |
| 独立街区、室外展厅、游戏式可视化 | Three.js + 分区 GLB；区域扩大后用 3DTilesRendererJS 管理瓦片 | 自建移动控制、参与碰撞的简模、地理与业务拾取适配；合批应限制在可独立裁剪的街区内。[Three.js 分块合并示例](https://threejs.org/manual/en/optimize-lots-of-objects.html) · [3DTilesRendererJS](https://github.com/NASA-AMMOS/3DTilesRendererJS) |
| 全域定位且仅少数地点需要特殊近景效果 | 先在同一 Cesium 场景验证精细 GLB 和标准材质。只有实测出现材质或交互缺口时，再评估独立 Three.js 近景模式 | 独立模式应明确出入口、目标预热和回退画面；若验收要求一次无缝连续俯冲，应优先兑现单渲染器方案。[Cesium Model](https://cesium.com/learn/cesiumjs/ref-doc/Model.html) · [Three.js 后处理实现][fps-render] |

## 参考仓库实际做了什么

核对提交为 [a7e1df3](https://github.com/wquguru/fable52-fps-repro/tree/a7e1df3ce32eb2bb05e23ae457fe5fe2bffab961)。应分别看材质展示和最终室内演示，两者依赖版本不同。

| 阅读位置 | 源码观察 | 值得迁移到城市的部分 |
| --- | --- | --- |
| 最终演示 `04-fps` | 使用 Three.js 0.170.0 的 WebGLRenderer、ACES 色调映射。相机远裁面为 90 个场景单位，主要地面尺寸为 26 × 18，场景由代码构造。 | 借鉴街区材质与光照，不从该演示外推全城帧率。[渲染器及相机][fps-base] · [房间范围与地面][fps-floor] |
| 材质展示 `02-materials` 与最终演示 | 独立材质演示固定 Three.js 0.187.0，叠加大尺度遮罩和小尺度细节控制锈蚀、法线和粗糙度。最终演示用程序纹理表现混凝土接缝、污渍等，并给地面积水叠加平面反射。 | 一套可平铺的墙面/路面纹理复用到多栋楼，大尺度脏污打散重复。店招、地标和入口单独制作。[材质演示版本][mat-ver] · [材质着色][mat] · [混凝土与地面积水][fps-material] |
| 几何与画质控制 | 按材质合并静态几何，按档位开关 GTAO、平面反射或降低阴影分辨率，并依据帧耗时调节内部渲染比例。 | 按街段与材质合批；将近景阴影和反射作为可降级效果，保持路缘和建筑外形稳定。[材质合批][fps-batch] · [效果分档][fps-render] · [运行时比例调整][fps-scale] |

该仓库提供的是固定室内场景的实现，发布的统计表记录生成时长、token 和费用。城市流式加载、穿越多个街区的峰值内存与长帧，需要单独验证。[参考仓库统计字段][metrics] · [室内场景源码][fps-floor]

## 怎样兼顾远景和近景

1. **数据按观看距离生产。** 全域先交付道路形态、建筑体量、屋顶色彩和主要地标；街区层增加屋顶构件、建筑退台、窗带和路口；步行区域补做入口凹进、台阶、窗框、阳台、路缘和街具。会改变轮廓或遮挡的部分做几何，砂粒、墙缝和油渍做法线、粗糙度或局部贴花。真城可用实景网格提供大范围色彩和体量，步行区另取立面纹理、地面采集或手工制作。没有街面源数据时，程序材质可提升观感，真实店招、入口形状等仍需采集。以上是资产制作建议，材质渠道和层级依据来自 [glTF 2.0 材质规范](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#materials) · [参考材质着色][mat] · [3D Tiles 层级][tiles]。
2. **将粗细模型做成同一空间层级。** 离线按区块切瓦片，使用可信的包围体、局部坐标变换和以米计的 `geometricError`。同一建筑的不同精度用 `REPLACE`，真正独立的附加物可以用 `ADD`。子块覆盖边界要和父块相合，尤其检查道路与地形高程。推荐粗层保持可画，子块可绘制后再细化。直接叠两个全覆盖城市或按相机高度一刀切换，会引入重面闪烁或加载空洞。选择层级由屏幕空间误差驱动；误差更小通常要求更多细块。[3D Tiles 的几何误差、变换和细化][tiles] · [CesiumJS 对应版本实现][cesium134]
3. **区分预定飞行与自由漫游。** 程序化飞往固定地点时，评估 `preloadFlightDestinations` 加载终点；它针对飞行目的地，自由相机持续移动时要单测。自由漫游优先维持可见粗层，让视野中心先变清晰；核对 `cullRequestsWhileMoving`、`foveatedTimeDelay` 是否导致连续移动后中心或侧向迟迟不清晰。地面远眺可试 `dynamicScreenSpaceError`，再沿同一路线逐项调参。允许普通街段停留在较粗精度，保留重点入口近景的清晰度。[CesiumJS 1.134.1 瓦片参数及语义][cesium134]
4. **把解码和上传也纳入资产预算。** 离线生成层级、纹理 mipmap 与材质图集；用 glTF 的 KTX2/Basis Universal 降低适配 GPU 格式后的纹理驻留开销。按街段共享窗框、路灯、树等重复资产，选择实例化或小范围按材质合批；用同一街区比较请求数、纹理解码/转码、GPU 上传和画质。单个巨型 GLB 会把首批可见内容与全包交付绑在一起；过细切片又放大请求与调度成本。最佳粒度应以首次抵达和折返两段采样结果定。[Khronos KHR_texture_basisu](https://github.com/KhronosGroup/glTF/tree/main/extensions/2.0/Khronos/KHR_texture_basisu) · [Three.js InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html) · [3D Tiles 空间层级][tiles]
5. **先保运动稳定，再分档增加近景效果。** 基线用 PBR 和烘焙细节，优先保证建筑轮廓和可读材质；在目标 GPU 有余量时，增加有限范围的动态阴影、环境遮蔽和湿地反射。参考实现的反射有独立渲染目标，GTAO 和辉光有额外渲染步骤。离开街面即可减少这些开销；效果开关应有滞回，避免在边界反复切换。降低渲染比例前后需同时检查细节清晰度和瓦片选择变化。[参考画质分档与反射缓冲][fps-render] · [参考运行时分辨率控制][fps-scale]

## 在当前仓库推进验证

当前应用由 `src/main.ts` 挂载 `App.vue`，并通过 `CesiumMapTools` 创建 Viewer。锁文件固定 CesiumJS 1.134.1。首轮用独立入口验证一个 Viewer 加载一个瓦片集，样例配置和目标街区预算分别记录。CesiumJS 1.134.1 默认 `maximumScreenSpaceError` 为 16，`cacheBytes` 和 `maximumCacheOverflowBytes` 各为 512 MiB，后两项是瓦片缓存目标和当前视图的额外余量。街区预算以实际资产测量结果为准。[入口](../src/main.ts) · [应用](../src/App.vue) · [Viewer 初始化](../src/libs/CesiumMapTools.ts) · [锁文件](../pnpm-lock.yaml) · [CesiumJS 1.134.1 源码][cesium134]

| 阶段 | 执行方式 | 退出条件 |
| --- | --- | --- |
| A. 确认父子替换 | 在仓库运行 `npm run dev`，打开开发服务的 `/city-lod.html`。本地样例用同一街区的粗、精两级模型，按鸟瞰、下探、拉回的固定轨迹各跑一次正常回放和精瓦片延迟 3 秒回放。延迟由 Vite 开发或预览服务施加，页面会检查实际请求耗时。 | 等待期间粗瓦片可见，替换期间没有空洞或重面，事件和画面能相互对应。官方离散 LOD 样例也可用于对照父子替换。[验证入口](../city-lod.html) · [固定版本的官方样例瓦片树][lod-sample] · [3D Tiles 细化规范][tiles] |
| B. 确认街区资产质量 | 数据方交付一片可见天际线的城区粗模、相邻两个街区的精模、坐标与高程基准，以及门洞、店招、路缘的参考图。先在固定机位用已加载的最细层核对三处细节，再把粗细网格接入同一 `REPLACE` 层级，检查父子覆盖范围和跨瓦片的连续立面。 | 三处细节达到参考图，对照正视、侧看和掉头画面时，道路高程和建筑轮廓对齐，替换后应保留的内容完整。 |
| C. 在目标设备验收 | 先用实际资产跑纯瓦片基线，再加目标地形、底图和必要业务图层，用同一条路线复测。 | 以目标图层齐备的构建产物和商定的最低配置设备判定。有关键缺口就按记录定位原因并复跑。 |

街面资产可先按验收截图估算纹理需求。例如 10 米宽的店面在绘制结果里占 1,000 像素宽，若它只占图集中 128 个纹素，拉近后应检查招牌的 UV 分配。可给招牌独立纹理区域，同时为混凝土等重复表面使用平铺材质。最终以固定机位截图核对斜视和压缩后的表现。

### 阶段 A 实测

2026-12-11 使用 Playwright Chromium 打开构建产物的 Vite 预览页面。浏览器视口为 1,280 × 720，Cesium 画布为 1,280 × 558。两种回放各采一次。计时从首个粗模渲染帧开始。帧计数以 Cesium 的可见瓦片事件为准，并抽查延迟前后的画面。[等待期间的粗模](assets/frontend-3d-city-rendering/coarse-during-delay.png) · [替换后的精模](assets/frontend-3d-city-rendering/detail-after-delay.png)

| 回放 | 精模请求 | 精模首帧 | 精模首帧前的粗模帧 | 无瓦片帧 | 粗精同帧 | 拉远回到粗模 |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| 正常 | 6 ms | 0.59 s | 6 | 0 | 0 | 是 |
| 精模延迟 3 秒 | 3,012 ms | 3.60 s | 215 | 0 | 0 | 是 |

### 阶段 B 街区检查

打开 `/city-lod.html?street`。内置两街段样例包含一个可整体替换的粗瓦片和东西两个精瓦片。瓦片边界取局部东向坐标 0 米，立面压条、人行道和路缘连续跨过边界。路线从鸟瞰下探至 1.7 米眼高，沿街穿过边界，经过店招和路缘，原地掉头 180°，再返回鸟瞰。也可选择固定机位，待该机位配置的目标瓦片可见后对照截图。

2026-12-11 在 Playwright Chromium 上用构建产物回放样例，视口 1,280 × 720，画布 1,280 × 574。16 秒路线共采到 960 帧，0 帧无可见瓦片，32 帧可见根瓦片，693 帧有多个子瓦片同时可见，整条路线共见到 3 个瓦片。五个街面机位均达到各自的目标瓦片可见条件。抽查截图可见门洞侧壁、店招字形、路缘高度差及跨界对齐的立面压条。帧计数来自 Cesium 可见瓦片事件，用于判断瓦片覆盖变化。样例为简化几何，真实地形贴合、纹理画质与最低配置设备性能仍待测。[门洞](assets/frontend-3d-city-rendering/street-entrance.png) · [跨界立面](assets/frontend-3d-city-rendering/street-seam.png) · [店招](assets/frontend-3d-city-rendering/street-sign.png) · [路缘](assets/frontend-3d-city-rendering/street-curb.png)

真实街区可通过 `/city-lod.html?street=配置地址` 接入同一页面，配置地址作为查询参数应做 URL 编码。复制[样例路线配置](../public/city-lod/street/route.json)，按以下约定替换数据。配置文件、瓦片和参考图可由同一服务托管，跨域资源需允许浏览器访问。

- `origin` 是 `[经度, 纬度, WGS84 椭球高]`，单位为度、度、米。先将目标街区资产、相机原点与地面高程统一。配置只改变相机参考系，瓦片必须带正确的地理配准。
- `tileset` 是相对配置文件的瓦片地址，也可填写完整 URL。每个机位的 `position` 是相对原点的局部东、北、上坐标，单位为米。`heading` 从正北顺时针计算，`pitch` 向上为正，均为度。角度按原值插值，跨过正北或指定掉头方向时可用负值或超过 360° 的值。`seconds` 从 0 开始并严格递增。
- `inspect: true` 将机位加入下拉列表。可通过 `reference` 提供相对配置文件的参考图地址，通过 `tiles` 指定该机位应可见的瓦片内容路径。瓦片内容路径相对于瓦片集入口解析，匹配时使用来源和路径。页面的“可对照画面”表示当前视图达到加载条件且指定瓦片被报告可见，几何接缝、材质和细节清晰度仍通过固定机位和回放画面核对。

### 采样和判定

记录设备、GPU、浏览器版本、刷新率、视口、实际绘制分辨率、资产版本和 Viewer 参数。路线包括鸟瞰、俯冲至约 1.7 米相对地面眼高、沿街跨瓦片、转向 180°、拉远、再次抵达。自由漫游独立复测，避免把固定 `camera.flyTo()` 的终点预载收益计入自由相机。CesiumJS 1.134.1 默认开启 `preloadFlightDestinations`，需要量化收益时保持路线不变，只切换该选项。若通过脚本逐帧设置相机位置回放，应另录一组实际 `camera.flyTo()` 结果用于评估该选项。[CesiumJS 1.134.1 瓦片集选项][cesium134] · [Camera.flyTo 源码][camera134]

常规网络至少采三次浏览器冷缓存和三次浏览器热缓存。冷缓存每次清空浏览器缓存并打开新页面，热缓存用完整路线预热后刷新页面再跑，另在同一 Viewer 连续返场三次测瓦片驻留和重复下载。弱网可用 20 Mbps 下载速率和 80 ms 延迟作一组独立实验，记录工具及其配置。样例的单瓦片延迟服务于阶段 A，街区弱网实验应对整条路线施加同一网络条件。[Chrome DevTools 缓存与限速](https://developer.chrome.com/docs/devtools/network/reference#change_loading_behavior)

| 验收项 | 候选门槛和证据 |
| --- | --- |
| 内容连续 | 空洞、整块消失、重面闪烁均为 0。记录发生段、相机位姿和冻结帧。 |
| 街景清晰 | 按固定机位抵达时间起算，门洞侧壁、店招、路缘逐项与参考图比对，取三项最慢值。常规网络冷缓存 ≤ 2 s，热缓存 ≤ 0.5 s，弱网单列。加入场景、`loadProgress` 归零和 `allTilesLoaded` 都只能辅助定位，`allTilesLoaded` 的范围是当前视图的屏幕空间误差目标。[CesiumJS 1.134.1 事件实现][cesium134] |
| 运动连续 | 目标为 60 Hz / 60 fps 时，在固定刷新率下逐段记录 P95 ≤ 20 ms、P99 ≤ 33.4 ms、超过 100 ms 的帧间隔次数为 0。每组保留最差一次。页面帧间隔用于筛查，复跑时在 Chrome DevTools 的 Frames 轨核对掉帧，并用相同机位录屏判断视觉问题。[Chrome DevTools 帧与性能轨迹](https://developer.chrome.com/docs/devtools/performance/reference#frames) |
| 资源稳定 | 记录请求中和处理中数量、失败瓦片、重复传输、返场峰值及稳定区间。`totalMemoryUsageInBytes` 汇总瓦片纹理、几何和批表占用估算。全场预算另计底图、地形及渲染目标，待首测据实确定。[CesiumJS 1.134.1 指标实现][cesium134] |

阶段 B 若已加载的最细层依然模糊或缺少几何，先修资产。阶段 C 若等待时间与下载阶段重合，先查瓦片体积和请求顺序。若下载结束后仍有长帧，用复跑的性能轨迹区分解码、场景创建和渲染开销。同一街口反复传输时，对照浏览器缓存命中和 Cesium 瓦片淘汰。每次只改一个变量并重跑基线。只有必要的近景交互或画质仍达不到门槛时，再用同一份街区与机位开展 Three.js 对照。

阶段 A 的简化街区用于复现父子瓦片切换。阶段 B、C 的门槛和覆盖范围待真实街区、目标图层和最低配置设备到位后验证。

[tiles]: https://github.com/CesiumGS/3d-tiles/blob/main/specification/README.adoc
[cesium134]: https://github.com/CesiumGS/cesium/blob/1.134.1/packages/engine/Source/Scene/Cesium3DTileset.js
[camera134]: https://github.com/CesiumGS/cesium/blob/1.134.1/packages/engine/Source/Scene/Camera.js
[lod-sample]: https://github.com/CesiumGS/3d-tiles-samples/blob/a30bfdf2d6cc55f4c3078e8aea3a793af6ebfd56/1.0/TilesetWithDiscreteLOD/tileset.json
[fps-base]: https://github.com/wquguru/fable52-fps-repro/blob/a7e1df3ce32eb2bb05e23ae457fe5fe2bffab961/demos/04-fps/index.html#L70-L160
[fps-material]: https://github.com/wquguru/fable52-fps-repro/blob/a7e1df3ce32eb2bb05e23ae457fe5fe2bffab961/demos/04-fps/index.html#L165-L220
[fps-floor]: https://github.com/wquguru/fable52-fps-repro/blob/a7e1df3ce32eb2bb05e23ae457fe5fe2bffab961/demos/04-fps/index.html#L528-L592
[fps-batch]: https://github.com/wquguru/fable52-fps-repro/blob/a7e1df3ce32eb2bb05e23ae457fe5fe2bffab961/demos/04-fps/index.html#L303-L337
[fps-render]: https://github.com/wquguru/fable52-fps-repro/blob/a7e1df3ce32eb2bb05e23ae457fe5fe2bffab961/demos/04-fps/index.html#L681-L744
[fps-scale]: https://github.com/wquguru/fable52-fps-repro/blob/a7e1df3ce32eb2bb05e23ae457fe5fe2bffab961/demos/04-fps/index.html#L1230-L1241
[mat-ver]: https://github.com/wquguru/fable52-fps-repro/blob/a7e1df3ce32eb2bb05e23ae457fe5fe2bffab961/demos/02-materials/index.html#L29
[mat]: https://github.com/wquguru/fable52-fps-repro/blob/a7e1df3ce32eb2bb05e23ae457fe5fe2bffab961/demos/02-materials/index.html#L287-L309
[metrics]: https://github.com/wquguru/fable52-fps-repro/blob/a7e1df3ce32eb2bb05e23ae457fe5fe2bffab961/data/metrics.tsv
