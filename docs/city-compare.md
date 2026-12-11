# 港湾街城市渲染对照

使用仓库现有的 pnpm 锁文件安装依赖。运行 `npm run dev` 后打开 `/city-compare.html`。用 `npm run build` 生成构建产物，再用 `npm run preview` 打开同一路径。示例资产全部由同一服务提供，运行不需要 Cesium ion、底图或外部贴图。

| 场景 | 观察方式 |
| --- | --- |
| 街角材质 | 依次选正视、斜视和贴近，再切换引擎。到水洼机位比较干湿混凝土，开启 Three.js 水洼反射观察立面倒影。 |
| 双街段模型 | 从共同边界机位检查窗框、立面压条和路缘。选择门洞侧壁、店招和路缘检查街面细节。勾选逐个绘制重复构件可切换导出方式。 |
| 城市漫游 | 回放 25 秒共用路线，查看鸟瞰、下探、跨界、掉头、拉远和返场。勾选精模延迟可在 Vite 开发或预览服务上看到粗层保留过程。自由漫游支持鼠标拖动和键盘移动、转向与升降。 |

## 资产与设置

资产版本为 `harbor-street-1`。几何、纹理图案和店招由 [Python 源文件](../tools/city-compare/export_city.py) 生成，未引入外部美术资产。店招使用 Pillow 内置字体。以 Python 3 和 Pillow 12.3.0 运行 `python tools/city-compare/export_city.py` 可重导出仓库中的 GLB、瓦片树和清单。

- 场景采用米制东、北、上坐标，零高为路面，人行道高 0.15 米。两块 18 米宽的瓦片在东向 0 米相接。砖墙和混凝土分别以 1.05 米、2 米为平铺周期，UV 使用共同坐标。店招独立映射。砖墙和混凝土使用底色、法线、G 粗糙度和 B 金属度；金属店招外框和玻璃使用 PBR 因子。
- 街角两端加载同一份 GLB。街段的 Three.js 分块与 Cesium 瓦片内容使用完全相同的 GLB 字节，粗层和城区背景也共用。材质和模型阶段检查静态精层，漫游阶段激活粗精替换。分块边界和原点见[资产清单](../public/city-compare/manifest.json)。
- 相机采用 48° 垂直视场角、0.08 米近裁面和 900 米远裁面。两端绘制分辨率采用 CSS 像素，关闭 MSAA、自动画质与动态阴影，背景和定向光方向一致。Three.js 使用半球光和无色调映射的 sRGB 输出。Cesium 关闭 HDR 和动态环境贴图，保留固定的图像光照系数。两端的环境照明和 PBR 着色有差异。
- Cesium 用 3D Tiles 的视图选取和 `REPLACE`，细化阈值 16 像素。瓦片缓存目标 24 MiB，额外余量 24 MiB。Three.js 在距街段包围盒 43 米内发起两个细块请求，两块可用后替换粗层。离开 58 米后显示粗层，在范围外连续停留四秒后淘汰精块。城市背景常驻，资源记录可用于区分重新请求与实际传输。
- Three.js 的水洼增强增加一个 512 × 256 平面反射目标。Cesium 侧提供同位置的 PBR 水洼，用于共同基线。真实瓦片可继续通过本地的 `/city-lod.html?street=<URL 编码后的配置地址>` 检查，前提是工作区包含既有 Cesium LOD 示例。新对照页使用随仓库提供的原创样例。

## 复现测量

固定机位可直接保存截图及下载 JSON。路线完成后 JSON 包含分段 P95、P99、超过 100 ms 的次数、内容层变化、资源失败、请求与传输明细。Cesium 瓦片内存字段覆盖瓦片几何、纹理和批表，Three.js GPU 字节数不可取得。截图与录屏单独采集，避免把视频编码开销计入路线帧间隔。

在可导入 Playwright 的 Node.js 环境中，使用 `node tools/city-compare/verify.mjs views <输出目录>`、`node tools/city-compare/verify.mjs arrivals <输出目录>` 和 `node tools/city-compare/verify.mjs routes <输出目录>`。脚本默认访问 `http://127.0.0.1:4176`，可用 `CITY_BASE_URL` 改写。可选的 `CITY_PLAYWRIGHT_MODULE` 和 `CITY_CHROMIUM` 指向现有 Playwright 模块和 Chromium 可执行文件。单独复跑一个引擎可设 `CITY_ENGINE=cesium` 或 `CITY_ENGINE=three`，用 `route-followups` 仅复跑返场、录屏、弱网和精模延迟。

- `views` 采集同机位截图、切换与自由移动证据，以及合批前后的固定机位数据。
- `arrivals` 每次从已显示的鸟瞰切到独立机位，采集门洞、店招和路缘的画面区域。用同引擎、同机位精层稳定画面作参考，从画面差异进入阈值且后续持续达标的首帧计时。每端的三项取最慢值。截图可复核所用细节。采样目标为 12 fps，JSON 记录实际帧间隔上界。
- `routes` 每端运行三个独立冷缓存会话，每个会话完整预热后刷新测热缓存。同一实例再连续回放三次。用 Chromium 网络限速单跑 20 Mbps 下载和 80 ms 延迟，另测单精块响应延迟。每次留存 JSON，同路线录屏独立采集。

## 2026-12-11 样例实测

使用 Windows 11、Ryzen 7 8745H、Playwright Headless Chromium 156.0.8078.4 和 SwiftShader 软件渲染。设备带 Radeon 780M，本轮没有使用其硬件加速。浏览器视口 1,280 × 900，绘制区 983 × 585。帧间隔由页面的 `requestAnimationFrame` 计时，系统显示器刷新率未用于判定。网络取本机 Vite 预览。热缓存刷新会触发条件请求，传输量以浏览器 Resource Timing 为准。

| 对照画面 | Cesium | Three.js |
| --- | --- | --- |
| 街角正视 | [截图](city-compare-evidence/cesium-material-front.png) | [截图](city-compare-evidence/three-material-front.png) |
| 街角斜视 | [截图](city-compare-evidence/cesium-material-oblique.png) | [截图](city-compare-evidence/three-material-oblique.png) |
| 贴近门面 | [截图](city-compare-evidence/cesium-material-close.png) | [截图](city-compare-evidence/three-material-close.png) |
| 干湿混凝土与水洼 | [基线](city-compare-evidence/cesium-material-puddle.png) | [基线](city-compare-evidence/three-material-puddle.png) · [反射开启](city-compare-evidence/three-material-reflection.png) |
| 跨街段立面 | [截图](city-compare-evidence/cesium-model-seam.png) | [截图](city-compare-evidence/three-model-seam.png) |
| 门洞、店招、路缘 | [门洞](city-compare-evidence/cesium-model-entrance.png) · [店招](city-compare-evidence/cesium-model-sign.png) · [路缘](city-compare-evidence/cesium-model-curb.png) | [门洞](city-compare-evidence/three-model-entrance.png) · [店招](city-compare-evidence/three-model-sign.png) · [路缘](city-compare-evidence/three-model-curb.png) |

两端可辨识砖缝、深色玻璃、金属窗框和店招字形。轮廓、立面压条与路缘在共同边界对齐。Three.js 基线在斜视机位更亮，水洼开启平面反射后可看到门面倒影。

| 共同边界机位 | 逐件绘制调用 | 合批绘制调用 | 逐件 P95 | 合批 P95 |
| --- | ---: | ---: | ---: | ---: |
| Cesium | 112 | 24 | 83.3 ms | 66.7 ms |
| Three.js | 51 | 17 | 33.4 ms | 33.4 ms |

计数包含各自渲染器提交的绘制调用，合批收益按引擎分别计算。每个配置采集一次固定机位样本。 [Cesium 采样](city-compare-evidence/cesium-model-batched.json) · [Three.js 采样](city-compare-evidence/three-model-batched.json)

Three.js 在水洼机位开启反射后，绘制调用从 11 增至 23，本次固定机位 P95 从 33.4 ms 增至 66.7 ms。 [反射关闭](city-compare-evidence/three-puddle-base.json) · [反射开启](city-compare-evidence/three-puddle-reflection.json)

独立机位到站时间取门洞、店招、路缘三项最大值。Cesium 冷缓存 520 ms、热缓存 591 ms，Three.js 冷缓存 407 ms、热缓存 335 ms。按样例 2,000 ms / 500 ms 参考线，Cesium 的热缓存本次未达到，实际截图采样最大间隔达 250 ms。每个机位只采一轮，设备、渲染后端和观察精度均限制对差距的解释。 [Cesium 到站明细](city-compare-evidence/cesium-arrivals.json) · [Three.js 到站明细](city-compare-evidence/three-arrivals.json)

### 固定路线

表中 P95、P99 取各组所有分段的最大值，长帧数取最差一次整程。冷、热和返场各三次，弱网另测。

| 引擎与条件 | 最差分段 P95 | 最差分段 P99 | 最多超过 100 ms | 无内容帧 |
| --- | ---: | ---: | ---: | ---: |
| Cesium · 冷缓存 | 116.7 ms | 133.4 ms | 8 | 0 |
| Cesium · 热缓存 | 66.8 ms | 116.7 ms | 5 | 0 |
| Cesium · 连续返场 | 66.8 ms | 116.7 ms | 4 | 0 |
| Cesium · 弱网 | 66.7 ms | 116.7 ms | 2 | 0 |
| Three.js · 冷缓存 | 83.2 ms | 133.3 ms | 5 | 0 |
| Three.js · 热缓存 | 83.4 ms | 133.4 ms | 3 | 0 |
| Three.js · 连续返场 | 99.9 ms | 166.7 ms | 7 | 0 |
| Three.js · 弱网 | 66.7 ms | 116.7 ms | 3 | 0 |

两端均未达到样例的 60 fps 参考线。冷缓存首个可见画面约为 Cesium 273–323 ms、Three.js 102–146 ms。Cesium 瓦片内存估算峰值约 7.57 MiB。连续回放的第二、第三轮中，Cesium 精块请求均为 0，Three.js 每轮仍发起 4 次请求，每轮共传输 1,200 字节。这个差异与样例的四秒淘汰和浏览器缓存重新验证相符。

弱网首个可见画面分别为 843 ms 和 749 ms，未记录资源失败。注入延迟后，Cesium 两个精块请求各耗时 3,022 ms，Three.js 的四次精块请求耗时 3,008–3,052 ms。门洞机位的等待截图显示粗模覆盖仍在，精模到齐后切换；回放的可见内容记录显示粗精街段没有同帧出现。表中的无内容帧按全场景计算，局部画面应结合录屏观察。 [Cesium 等待画面](city-compare-evidence/cesium-coarse-during-delay.png) · [Three.js 等待画面](city-compare-evidence/three-coarse-during-delay.png)

两段录屏均约 25 秒。抽查了下探、跨界、掉头、拉远和返场的画面。转向时街段有离开视野的区间，城区背景仍可见。Cesium 录像编码为 982 × 584，Three.js 为 983 × 585，页面绘制尺寸均为 983 × 585。

[Cesium 同路线录屏](city-compare-evidence/cesium-route.webm) · [Three.js 同路线录屏](city-compare-evidence/three-route.webm) · [逐次采样与截图](city-compare-evidence/)

## 选型边界

对有地理坐标、底图、地形和业务标注的城市场景，先用 Cesium 验证真实资产。此样例的 Cesium 侧由瓦片树处理空间选取和细化，接入真实数据的主要工作在地理配准、瓦片制作和目标图层复测。独立街景优先用 Three.js 验证需要专门控制的材质和交互。此样例中 Three.js 的平面反射可独立启用，分块加载、粗精替换及驻留规则由应用实现。

软件渲染的样例性能只能比较这两套实现的本次运行。需要归因到瓦片格式或加载器时，应以 Three.js 读取相同 3D Tiles 的控制组复测。真实街区、目标图层和最低配置设备尚待实测。
