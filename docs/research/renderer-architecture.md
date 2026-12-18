# Three.js/WebGL 渲染器架构研究（T3 研究稿）

> 测量数字的唯一权威来源是 `bench/README.md`；本文中重复出现的数值均仅为便于自洽阅读的引用，如与权威来源不一致，以 `bench/README.md` 为准。

- 关联：Spec #2 研究问题 1、Ticket #6；上游证据：T1 `docs/validation/m0-acceptance.md`、T2 `bench/README.md` + 16 份 JSON 报告、T4 `docs/research/offline-pipeline.md`
- 状态：架构研究，不含运行时代码；本里程碑不实现完整产品、不升级硬件、不引入完整 GIS/城市栈
- 机器：MacBookPro11,5 / i7-4870HQ / 16 GB / macOS 12.7.6 / Chrome 150（来源：T2 `bench/README.md`）
- 输出目标：1920×1080 / 30 fps / 60 min = 108,000 帧（来源：Spec #2）

> 本文把**事实（Facts）**、**假设（Assumptions）**、**未知（Unknowns）**、**建议（Recommendations）** 明确分节。所有性能数字只来自本次归档的 A–D 报告；历史约 375 ms/frame 是**不同工作负载**的上下文，**未**用于任何结论或估算。编排器 smoke 数字未使用。

---

## 0. 结论摘要（Headline）

**三用途分别判定：**

| 用途 | 判定 | 依据强度 |
|---|---|---|
| 交互预览 | **可用，推荐继续使用 Three.js/WebGL**。渲染在本机硬件路径上稳定、亚毫秒级；M0 的 `finish()` 是同步口径，不能据此断言交互帧率，但没有任何证据表明预览不可用。 | 实测支持（本工作负载） |
| 场景开发（程序化场景、镜头、材质迭代） | **可用，推荐作为主场景抽象**。12 draw calls / 1,016–2,448 三角形的小场景在所有档位下都能可靠出图；最终帧 PNG 与场景元数据齐备。 | 实测支持（本工作负载） |
| 离线最终渲染 | **暂定可用，但“可用”仅指画面渲染这一子步骤**。`finish()` 计时不包含回读、传输、编码和落盘（T4 的 `t_rb/t_x/t_e` 仍未知），因此**不能**据此断定整条 108,000 帧生产链路可用；需要先补第二测量模式与分阶段基准，再决定是否换后端。 | 部分实测 + 关键未知 |

**Headline recommendation（不过度设计）：** 下一里程碑**保持 Three.js/WebGL 为唯一渲染器与场景抽象**，不迁移到原生/Blender/Cesium；同时把 M0 的 `finish()` 模式保留为 render-only 基线，**新增一个“排队渲染 / 帧导出”第二模式**（T4 Stage 2/4），用实测 `t_rb/t_x/t_e` 填入 T4 的 `T_pipe` 公式，再按 §6 的输出时间预算触发条件决定是否换最终后端。

**历史假设被本次实测证伪：** Spec #2/CONTEXT.md 中“SwiftShader 软件 WebGL”的历史假设，被全部 16 份报告的同一 renderer 字符串推翻——实际是 `ANGLE (ATI Technologies Inc., AMD Radeon R9 M370X OpenGL Engine, OpenGL 4.1)`，**硬件加速**路径（见 §1.3）。

---

## 1. 事实（Facts）

### 1.1 证据来源与测量协议

- F1 证据仅取自 `bench/reports/{A,B,C,D}/run-{1,2,3,warmup}/` 共 16 份 JSON、`bench/README.md`、T4 `docs/research/offline-pipeline.md`、T1 `docs/validation/m0-acceptance.md` 与 Spec #2。全部报告 `frameCount=300`、`warmupFrames=30`、`frameTimingsMs` 长度为 300；每档 1 次预热 + 3 次有效重复（T2 协议 checklist）。
- F2 每帧计时口径：`performance.now()` 包裹 `placeCamera()` + `renderer.render(scene, camera)` + `gl.finish()`（`src/main.ts:229-235`；报告 `timingMethod` 字段）。**明确不含** `readPixels`/回读、浏览器合成显示、FFmpeg 编码、磁盘 I/O（Spec #2 §6/§9；T1 检查项 7）。
- F3 M0 的 `WebGLRenderer` 构造参数为 `antialias: profile.highQuality`、`alpha:false`、`powerPreference:"high-performance"`、`preserveDrawingBuffer:true`（`src/main.ts:129`）。这与“默认 `preserveDrawingBuffer=false`”不同，是本次结果的既定配置；帧导出模式需重新审视该标志（§3）。
- F4 场景为程序化广州塔近似：塔壳是 **`wireframe: true` 的 `MeshStandardMaterial`**（`src/main.ts:63-67`），另有 `LineSegments` 格构、6 个平台圆柱、天线、信标、地面圆与 `GridHelper`。因此**填充率与深度复杂度几乎没有被压测**。
- F5 阴影：`C/D` 开启，`key.shadow.mapSize` 高质档为 2048²（`src/main.ts:142-147`）；代码使用 `THREE.PCFSoftShadowMap`，但 T2 记录控制台警告该常量已移除、实际回退 `PCFShadowMap`。因此 C/D 的“阴影成本”是**回退后的 PCF**成本，不是 PCFSoft。
- F6 相机：A/B/C 为固定半径/高度/目标的稳定环绕；D 为半径、高度、look-at 目标均随 `t` 变化的电影感环绕（`src/main.ts:171-179`）。

### 1.2 归档实测值（run-level，单位 ms/帧）

下表逐行来自对应 JSON 的 `timingMs` 与 `scene` 字段；预热行只作完整性展示，**不参与汇总**（与 `bench/README.md` 一致）。

| Profile | 尺寸 / 配置 | run1 avg | run2 avg | run3 avg | **中位 avg** | run P95 (1/2/3) | **中位 run P95** | min~max（跨 run） | draw calls | triangles | textures |
|---|---|---:|---:|---:|---:|---|---:|---|---:|---:|---:|
| A | 720p / Base / 无阴影 / 稳定 | 0.3413 | 0.3527 | 0.3610 | **0.3527** | 0.60 / 0.60 / 0.70 | **0.60** | 0 ~ 1.10（run3 最大 1.10） | 12 | 1,016 | 1 |
| B | 1080p / Base / 无阴影 / 稳定 | 0.2503 | 0.2447 | 0.2433 | **0.2447** | 0.50 / 0.50 / 0.50 | **0.50** | 0 ~ 2.20（run3 单帧 2.20） | 12 | 1,016 | 1 |
| C | 1080p / High / 有阴影 / 稳定 | 0.3207 | 0.3147 | 0.2980 | **0.3147** | 0.50 / 0.60 / 0.50 | **0.50** | 0 ~ 0.90 | 12 | 2,448 | 3 |
| D | 1080p / High / 有阴影 / 电影感 | 0.2923 | 0.3020 | 0.2753 | **0.2923** | 0.50 / 0.50 / 0.50 | **0.50** | 0 ~ 0.70 | 11 | 1,728 | 3 |

补充事实：

- A 的 warmup avg 0.2783、B 0.3127、C 0.3743、D 0.3530；warmup 不进入结论。
- 各报告 `frameTimingsMs` 中的数值呈约 **0.1 ms 量化台阶**（大量 0、0.1、0.2…），`performance.now()` 在浏览器中有计时分辨率/钳制；最小值为 0 或 0.1 ms。
- 报告内 `effectiveFps = 1000/avg`（例如 B run2 为 4087.19）；`bench/README.md` 又给出 `1000/中位avg`（A 2835.5 / B 4087.2 / C 3178.0 / D 3420.8）。二者都是**同步微基准的倒数**，不是可实现的视频输出帧率（§2.3）。
- 几何量存在非单调现象：同为 high 档，C 为 2,448 三角形 / 12 draw calls，D 为 1,728 / 11——D 的相机路径使部分物体不在视锥内，属于 `renderer.info` 的可见性统计，不能当作“电影感相机减少几何成本”的证据。

### 1.3 渲染器字符串（硬件路径，非 SwiftShader）

全部 16 份报告 `runtime.renderer` 完全一致：

```
ANGLE (ATI Technologies Inc., AMD Radeon R9 M370X OpenGL Engine, OpenGL 4.1)
```

`webglVersion = WebGL2`、`maxTextureSize = 16384`、`platform = MacIntel`。这是 Chrome 通过 ANGLE **调用 AMD Radeon R9 M370X OpenGL 驱动**的硬件加速路径，而非软件光栅化。Spec #2 与 CONTEXT.md 中“此前观察到 ANGLE + SwiftShader”的描述属于历史上下文，被本次报告**证伪**；任何后续决策都应引用当次报告字符串，而不是硬件型号或历史假设（与 Spec #2 §7 的要求一致）。

### 1.4 `gl.finish()` 的语义（一手资料）

- MDN：`WebGLRenderingContext.finish()` “blocks execution until all previously called commands are finished”，并链接 WebGL 规范 §5.14.11；MDN 同时链接 WebGL best practices，后者建议**避免在渲染循环中依赖 `finish()`**，因为它会拖慢主循环。
- WebGL 1.0 规范：drawing buffer 在合成前实现必须确保所有渲染操作已 flush；`preserveDrawingBuffer=false` 时在渲染函数返回后把该 context 作为源图（含 `readPixels`/`toDataURL`）是**未定义行为**，规范建议改为在渲染函数内同步读取或使用 Framebuffer Object，并指出把该标志设为 `true` 在某些平台有显著性能损失（T4 F6 已记录同一规范段落）。

由此可确定的边界：`finish()` 保证**此前提交的 GL 命令完成**，所以它覆盖 `renderer.render()` 提交的 GPU 工作；它**不覆盖**之后才发出的 `readPixels`/`readRenderTargetPixels(Async)`、浏览器合成/呈现、跨进程传输、FFmpeg 编码与磁盘写入；也不代表有头交互场景中 GPU 与 CPU 重叠排队时的可达帧率。

### 1.5 项目约束与 T4 时间模型（用于 §6）

- N = 108,000（60 min × 30 fps）；单帧 RGBA8 = 1920×1080×4 = 8,294,400 B（T4 D1）。
- T4 §12：`t_p = t_r + t_rb + t_x`；`T_pipe ≈ N × max(t_p, t_e) + T_fill + T_drain + T_setup + T_teardown`；`fps_eff = 1 / max(t_p, t_e)`。
- 状态：`t_r` 有 M0 的 render-only 值（§1.2）；`t_rb`（回读）、`t_x`（传输/入队）、`t_e`（编码）**仍未知**（T4 U2/U3/U5），因此 `T_pipe` 今天**无法计算**。

---

## 2. A–D 成本解读：测量支持的结论 vs 尚未测试

### 2.1 测量支持的结论（仅限本次工作负载与本机）

1. **四档都能在本机硬件 WebGL2 路径上稳定完成 300 帧测量**，中位 avg 落在 0.2447–0.3527 ms，中位 run P95 落在 0.50–0.60 ms；无失败运行。这是“画面渲染子步骤可行”的直接证据。
2. **分辨率差异不可辨识**：A（720p）中位 avg 0.3527 ms 反而**慢于** B（1080p）0.2447 ms，差值约 0.108 ms；A 的 run 内波动（0.3413–0.3610）与档位间差值同量级，且 P95 只差 0.10 ms。结论：**不能**从 A/B 推出“1080p 比 720p 贵多少”，差异在测量噪声/计时分辨率内，方向甚至与常识相反。
3. **几何 + 阴影成本不可辨识**：同为 1080p，C（High + 阴影 + 2,448 三角形）0.3147 ms 对比 B（Base + 无阴影 + 1,016 三角形）0.2447 ms，差约 0.07 ms；C 自身三次运行 0.2980–0.3207 ms，P95 与 B 同为 0.50 ms。结论：**不能**把 0.07 ms 归因于三角形数、阴影贴图或纹理数；在 0.1 ms 量化台阶下，它们与噪声不可区分。
4. **相机更新/电影感轨道成本不可辨识**：D（电影感相机）0.2923 ms 甚至略**快于** C（稳定相机）0.3147 ms，差约 0.022 ms，小于单次运行波动（D：0.2753–0.3020）。`placeCamera()` 每帧只做少量向量运算（`src/main.ts:171-179`）；结论：**没有证据**表明相机更新或轨道形式带来可测成本。
5. **这些数字是亚毫秒、被计时分辨率钳制的**；`min=0` 与 0.1 ms 台阶说明平均值包含明显的量化误差。B run3 的单帧 2.20 ms 是孤立离群点，未改变 B 的中位/P95。

### 2.2 尚未测试的部分（明确标为未知）

- **填充率/深度/overdraw**：塔壳是 wireframe，几乎不覆盖像素；`antialias` 仅在 High 档开启。未测实心大面积几何、MSAA、后处理、半透明或大纹理的分辨率缩放——不能外推 A/B 的“分辨率不敏感”。
- **真实阴影压力**：本次只有少量投影体；C/D 还发生了 `PCFSoftShadowMap → PCFShadowMap` 回退。未测多投影体、大范围 shadow frustum、高分辨率阴影贴图、接触阴影。
- **真实城市/摄影测量资产**：3D Tiles、倾斜摄影、glTF 大模型、贴图流送、LOD、实例化均未进入 M0。
- **长时与稳定性**：未测 108,000 帧连续运行的热降频、内存增长、context loss；未重测每轮之间的电源/GPU 状态（T2 README 已把这点标为假设）。
- **交互响应与真实帧导出**：`finish()` 模式不代表交互排队 GPU 的帧率，也不代表带回读/编码的离线帧产出（§3）。
- **跨后端 bit-exact**：未知（T4 U4）。

### 2.3 关于 `effectiveFps`

报告里的 `1000/average`（数千 FPS）及 README 的 `1000/median avg` 是**同步微基准的倒数**：每帧只有一次极小的 `render + finish()`，没有回读、没有编码、没有合成呈现、没有文件输出。它**不是**可达到的视频输出吞吐，也不应与 30 fps 目标直接比较来做“性能富余多少倍”的判断。Spec #2 未设最低 FPS，本阶段只建立基线（T1 检查项与 Spec §8）。

---

## 3. `finish()` 覆盖面与第二测量模式的结论

### 3.1 `finish()` 测量了什么 / 排除了什么

| 包含（in） | 不包含（out） |
|---|---|
| 相机更新（JS）、`renderer.render()` 的 JS 提交、提交时被同步等待的 GPU 执行（`finish()` 阻塞直到此前命令完成，MDN/规范 §5.14.11） | 后续 `readPixels` / `readRenderTargetPixels(Async)` 的回读与 fence 等待；浏览器合成/呈现；跨进程帧传输；FFmpeg 编码；磁盘 I/O；有头交互中 GPU 与 CPU 重叠排队的收益 |
| 因强制同步而偏保守的“单帧完成成本” | 108,000 帧连续运行时的内存/热/稳定性；真实资产的流送与 LOD |

补充：M0 设 `preserveDrawingBuffer:true`（F3），使帧末 `toBlob` 可用，但也意味着该标志可能带来的性能损失被计入基线（WebGL 规范指出该标志在某些平台代价显著）；T4 推荐离屏 `WebGLRenderTarget` 路径，能绕开 drawing buffer 生命周期问题（T4 F6/U8）。

### 3.2 是否需要第二测量模式：**需要**

结论：**保留 M0 的 render-only `finish()` 模式作为可比的渲染基线；新增一个“排队渲染 / 帧导出”模式**，理由如下：

- `finish()` 只回答“渲染一帧要多久”，而离线最终渲染的瓶颈可能在它之外的 `t_rb`、`t_x`、`t_e`（T4 U2/U3/U5）。不补这一模式就无法把 §6 的预算公式填实，也无法判断换后端是否必要。
- 第二模式应**在同一硬件/WebGL2 路径上**做最小实现（不建完整产品）：渲染到 `WebGLRenderTarget` → 分别测同步 `readRenderTargetPixels` 与非阻塞 `readRenderTargetPixelsAsync`（后者要求 RGBA/UnsignedByte 可读格式，内部用 `PIXEL_PACK_BUFFER` + `fenceSync`/`clientWaitSync`，见 three.js PR #28291）→ 把 8,294,400 B 帧交给一个有界队列（T4 §6）→ 记录 `t_rb`、`t_x`、队列深度与 RSS，连续跑足够帧（建议 ≥3,000）观察有界性。
- 另设一个**排队对照**：连续提交 K 帧渲染后再一次 `finish()`/回读，与逐帧 `finish()` 对比。若排队模式稳定降低单帧成本，说明同步 `finish()` 的串行化确实掩盖了流水线收益；若无差异，则保持简单同步实现。这属于 §7 的可证伪实验，不在本票实现。
- 第二模式的输出仍是**单帧 RGBA8 + frameId**，不改变 Spec #2 §6 的可下载 JSON 接缝，也不引入新的运行时接缝（与 T4 §14 一致）。

---

## 4. 候选比较表（仅技术上可信者）与下一阶段推荐

评价维度对齐 Spec #2：项目约束、真实城市/摄影测量资产、确定性镜头、自动化、许可、部署复杂度、旧 Intel Mac 性能。**性能栏只对本次工作负载给出实测值；其余性能均为未知/定性判断**，不虚构数字。

| 候选 | 与项目约束的契合 | 真实城市/摄影测量资产 | 确定性镜头 | 自动化 | 许可 | 部署复杂度 | 旧 Intel Mac 表现 | 结论 |
|---|---|---|---|---|---|---|---|---|
| **Three.js / WebGL（现状）** | 高：纯前端、程序化场景、与 M0/T4 的接口一致；无需新栈 | 弱：可加载 glTF/3D Tiles 类资产，但海量倾斜摄影/流式 LOD 不是其强项；M0 完全未测 | 好：相机由 `FrameSpec(i)` 纯函数驱动（T4 §7），与 M0 `placeCamera(frame)` 同构 | 好：Chrome/CDP/Playwright 已验证；报告与 PNG 可自动落盘 | MIT（three.js LICENSE） | 低：npm + Vite，已在用 | **实测**：硬件 ANGLE，A–D 中位 avg 0.2447–0.3527 ms（仅 render）；真实资产/回读/编码未知 | **下一阶段保留**；补第二模式后再判最终渲染 |
| **原生渲染（Metal / Vulkan / SDL）** | 中：可直控帧缓冲与线程，但需从零实现场景、相机、材质、阴影 | 中：可接资产库，但本项目无现成加载/LOD 管线 | 好：完全可控 | 弱：无 DOM/CDP，需自建驱动与产物收集 | Metal SDK 免费但为 Apple 专有；SDL zlib；Vulkan 开源规范 | 高：原生工程、签名/分发、跨平台分支 | Apple 官方：2012 年及以后的 MacBook Pro 支持 Metal/Metal 2（本机型属此列）；**性能未测** | **不推荐现在迁移**：收益未量化、代价是重写 Stage 2 + 双端一致性 |
| **Blender / headless** | 中：擅长高质量离线帧，但需把 GPX/镜头编排桥接到 `.blend`/Python | 强：对摄影测量、大体量模型与 Cycles 材质友好 | 好：官方 `-f N` / `-a` 按帧号渲染，天然确定性（Blender CLI 手册） | 好：官方 `-b` 后台渲染、`-P` Python 脚本、`-o`/`-F` 输出控制 | Blender GPL（程序本身）；输出视频不因使用 GPL 工具而自动变成 GPL 衍生作品，但需按具体分发情形核对 | 中高：需维护 .blend 场景与脚本桥接、启动/进程模型 | **未知**：M0 未测；CPU Cycles 可用，GPU 后端Metal支持需现场核对 | 仅在真实资产/画质成为硬需求且实测触发时再评估 |
| **Cesium（CesiumJS / ion）** | 中：面向地理空间可视化，M0 明确不引入完整 GIS 栈 | **强**：官方支持 3D Tiles 流送建筑、摄影测量、点云；WGS84 高精度地球；glTF 模型 | 中：Camera/Clock 可脚本化，但面向交互而非逐帧导出 | 中：Web 自动化可行，但逐帧确定性导出不是一等公民 | CesiumJS Apache 2.0；**ion 资产另有服务条款/配额，需使用前核实**（未知） | 中：Web 部署，但需数据托管/网络 | 与 Three.js 同为浏览器 WebGL2 路径，真实资产开销**未知** | **不作为最终渲染器**；仅当产品明确需要真实城市底图时作为资产来源候选 |
| **混合（Three.js 预览/开发 + 另一最终后端）** | 高：保留已验证的场景抽象与预览体验 | 取决于所选最终后端 | 好：只要 `FrameSpec(i)` 是唯一真源 | 中：需双端 parity 测试 | 组合 | 中高：多一套后端与一致性测试 | 后端相关未知 | **条件性推荐**：仅在 §6 触发条件成立时启用；现在不建 |

**一手资料**：Three.js MIT 许可（[LICENSE](https://github.com/mrdoob/three.js/blob/dev/LICENSE)）；Blender 官方命令行渲染参数 `-b/--background`、`-f/--render-frame`、`-a/--render-anim`、`-o`、`-F`、`-P`（[Blender Manual](https://docs.blender.org/manual/en/latest/advanced/command_line/arguments.html)）；CesiumJS 的 3D Tiles/摄影测量能力与 Apache 2.0（[CesiumJS](https://cesium.com/platform/cesiumjs/)）；Apple Metal 支持机型（[Apple 支持](https://support.apple.com/zh-cn/102894)）；Chrome headless 模式演进（[Chrome for Developers](https://developer.chrome.com/docs/chromium/headless)）。

---

## 5. Three.js 作场景抽象 + 换最终后端是否造成不可接受的重复

**结论：不一定；是否“不可接受”取决于抽象边界放在哪里。**

- **可接受的做法**：以 T4 §8 的纯数据契约 `FrameSpec(i) + frameId` 为唯一场景真源。预览/开发用 Three.js adapter 把 `FrameSpec` 变成 Three.js 对象；最终后端 adapter 把**同一份** `FrameSpec` 变成原生/Blender/Cesium 对象。重复的只是“后端特定的构建代码”，场景语义、GPX 处理、镜头编排、帧身份与编码阶段都不重写。Three.js 文档本身也把 Scene/Object3D 与具体 renderer（WebGLRenderer/WebGPURenderer 等）分离，佐证场景图可作为后端无关抽象。
- **不可接受的做法**：把 Three.js 的 `Scene` 对象树当作最终渲染的规范模型，再试图序列化/翻译成另一个后端的场景。那会形成两份场景语义、两份材质/相机定义和持续的 parity 债务，且跨后端 bit-exact 未知（T4 U4）。
- **仍需计入的成本**：双后端会带来 parity/回归测试（同一 `FrameSpec` 两端像素哈希比对）与维护两套 adapter 的成本。因此本阶段**不预先支付**这笔成本；只有 §6 触发条件成立才启用混合方案。
- 与 T4 的一致性：T4 §8 已把 Stage 2 定义为可替换 adapter，Stage 0/1/3 稳定；本文沿用该边界，不新增接缝。

---

## 6. 与输出时间预算挂钩的量化迁移触发条件

**不使用武断 FPS 阈值。** 起点是用户可接受的**成片产出墙钟预算**，而不是“达不到 60 fps 就换后端”。

### 6.1 定义

- `N = 108,000`，输出时长 `D = N/30 = 3,600 s`（60 min）。
- `B_total` = 允许生成这段视频的墙钟总时长（**产品/用户需确认，当前未知**）。
- 允许 slowdown `R = B_total / D`；单帧端到端预算 `b = B_total / N = R × 33.33 ms`。

| R（产出时长 / 视频时长） | `B_total`（60 min 视频） | 单帧端到端预算 `b` |
|---:|---:|---:|
| 1× | 60 min | 33.33 ms |
| 2× | 120 min | 66.67 ms |
| 4× | 240 min | 133.33 ms |
| 8× | 480 min | 266.67 ms |

### 6.2 触发规则（用 T4 的 `T_pipe`，以稳态 P95 判定，不用单次平均）

设 Stage 1–3 实测得到 `t_r`（已有 render-only 基线）、`t_rb`、`t_x`、`t_e`，`t_p = t_r + t_rb + t_x`。

1. **总预算触发**：稳态 `P95(max(t_p, t_e)) > b`，且连续 ≥3,000 帧成立（排除离群点）→ 当前流水线无法满足 `B_total`，进入瓶颈处置。
2. **瓶颈归因（避免误换后端）**：若 `t_e > t_p`，先调编码器/preset（T4 §10），**不迁移渲染器**；若 `t_p > t_e` 且 `t_r` 在引入真实资产后 `P95(t_r) > 0.5 b`，说明渲染自身吃掉过半预算 → 才评估原生/Blender 最终后端。
3. **浏览器帧导出触发**：若 `P95(t_rb + t_x) > 0.5 b` 或 108,000 帧级运行出现 RSS 无界增长/context loss → 浏览器回读链路成为瓶颈或不可靠 → 评估不经浏览器回读的后端（原生/Blender 直写帧）。
4. **资产触发（时间以外的硬约束）**：若产品必须接入真实摄影测量/3D Tiles，且 Three.js adapter 无法在 `b` 内完成资产流送与 LOD → 评估 Cesium 作为资产源或混合方案；这仍需用实测 `t_r` 验证，不凭框架宣传。
5. **未触发时**：保持现状。今天 `t_rb/t_x/t_e` 与真实资产 `t_r` 均未知，`T_pipe` 无法计算，**上述任何触发条件都不能判定为成立**；M0 的 0.2447–0.3527 ms 只覆盖 `t_r` 的一小部分场景，不能用来宣称预算充足。

规则的一致性检查：这些条件全部以 `b = B_total/N` 为标尺，随用户预算变化而变；`B_total` 一旦确认，触发线即可重算。它们不以“有效 FPS”“30 fps 实时”或历史 375 ms/frame 为依据。

---

## 7. 提交前值得做的小规模、可证伪实验（均不在本票实现）

1. **计时器地板对照**：空场景只做 `performance.now()` + `finish()`（或纯两次 `performance.now()`）跑 300 帧；若其 avg 与 A–D 同量级（~0.2–0.4 ms），则 A–D 差异确为计时地板产物；若显著更低，则重新审视档位差异。**成本：极低。**
2. **填充率探针**：把塔壳改为实心不透明材质（保留 720p/1080p 两档），再跑 A/B；若 B avg 显著高于 A（例如 >2× 且绝对差 >2 ms），说明分辨率/填充成本此前被 wireframe 掩盖；若仍 ~0.3 ms，则确认填充率不是当前瓶颈。**成本：低。**
3. **阴影压力探针**：增加投影体数量并把 shadow map 提到 4096²，确认实际使用的 PCF 回退；若 `t_r` 仍 <1 ms，则阴影在本场景可忽略；若升到数 ms，则记录 scaling 再谈 LOD。**成本：低。**
4. **排队 vs 逐帧 `finish()`**：同一场景比较“每帧 finish”与“提交 K 帧后一次 finish/回读”（K=4/8/16），跑 3,000 帧；若排队模式单帧成本稳定下降 >20%，采用异步/流水线；否则保持简单同步。**成本：中。**
5. **回读/传输微型基准**：1080p `WebGLRenderTarget` 上对比同步 `readRenderTargetPixels` 与 `readRenderTargetPixelsAsync`，加上到 Node 的传输，测 `t_rb/t_x` 与 RSS 随帧数曲线（对应 T4 Stage 2）。**成本：中；这是把最大未知变成实测的关键一步。**
6. **确定性/parity 检查**：同一 `FrameSpec(i)` 在两个独立会话（未来跨后端）渲染后比对像素哈希，验证 T4 U4。**成本：低—中。**
7. **单块真实资产探针**：只加载一小块摄影测量/3D Tiles 模型（限制在数万三角形量级）到 Three.js，测 `t_r` 与加载/流送时间；不建完整城市栈。**成本：中；用于验证 §6 资产触发条件。**

---

## 8. 假设（Assumptions）

- A1 下一里程碑的输出预算 `B_total` 尚未由产品/用户确认；§6 的 R 表是**参数化工具**，不是既定目标。
- A2 以下一代真实产品会引入 GPX 路线、镜头编排与可能的真实城市资产；M0 的程序化塔只是性能代理，不代表成品场景复杂度。
- A3 T4 的默认链路（离屏 RT → 有界 RGBA8 池 → rawvideo pipe → FFmpeg）在架构层成立，但 `t_rb/t_x/t_e` 与回读稳定性未经实测。
- A4 M0 的 `preserveDrawingBuffer:true` 与 `antialias` 配置代表了我们愿意在预览/开发路径上承担的成本；最终导出路径会重新选择。
- A5 双后端 parity 若启用，以 `FrameSpec(i)` 像素哈希为验收口径；跨后端 bit-exact 目前未知（T4 U4），不预设成立。
- A6 历史 SwiftShader 假设已被 16 份报告证伪；本机后续运行仍以当次 renderer 字符串为准（可能随浏览器设置变化）。

## 9. 未知（Unknowns）

- U1 `t_rb`（回读）、`t_x`（传输/入队）、`t_e`（编码）、`T_setup/T_teardown` 的实际值 → T4 Stage 2/3；今天 `T_pipe` 不可计算。
- U2 真实城市/摄影测量/3D Tiles 资产下的 `t_r`、显存与流送行为。
- U3 长时运行（108,000 帧）的热降频、内存增长、context loss；每轮之间的电源/GPU 状态（T2 已标为未验证假设）。
- U4 跨渲染后端/浏览器版本的像素 bit-exact 性（T4 U4）。
- U5 `preserveDrawingBuffer:false` 或离屏 RT 路径下，M0 的“渲染→finish→读像素”是否仍有效且不触发未定义行为（T4 U8）。
- U6 Cesium ion 资产的服务条款/配额，以及 Blender GPL 在具体分发场景下的义务边界（需法务/具体使用情形确认，本文不作法律结论）。
- U7 用户可接受的总产出时长 `B_total` / R。
- U8 `PCFSoftShadowMap` 回退为 `PCFShadowMap` 对最终画质与成本的定量影响。

## 10. 建议（Recommendations）

- R1 **三用途判定按 §0 执行**：交互预览与场景开发继续用 Three.js/WebGL；离线最终渲染暂定可用，但只到“画面渲染”这一子步骤，整链路可用性待实测。
- R2 **不迁移、不升级硬件、不引入完整 GIS/城市栈**；下一里程碑保持 Three.js/WebGL 单一渲染器，避免提前支付双后端成本。
- R3 **保留 M0 `finish()` 模式作为 render-only 基线**，并新增“排队渲染 / 帧导出”第二模式（§3.2），把 `t_rb/t_x` 变成实测值；这是进入最终后端决策的前置条件。
- R4 按 T4 Stage 1–4 分阶段基准补 `t_rb/t_x/t_e`，用 `T_pipe` 与 §6 的 `b` 做判断；**先定位瓶颈再谈换后端**（`t_e` 主导则调编码器，不迁移渲染器）。
- R5 把 `FrameSpec(i) + frameId` 固定为唯一场景契约（T4 §8）；若未来启用混合方案，只允许后端特定 adapter 重复，禁止复制场景语义到 Three.js Scene 树中作规范模型。
- R6 在正式引用性能结论前，先跑 §7 的计时器地板、填充率、阴影压力和回读/传输探针；这些小实验能直接证伪本文的“差异不可辨识”判断。
- R7 所有后续性能声明必须附当次报告路径与 renderer 字符串；禁止把 A–D 亚毫秒值当作端到端视频吞吐，也禁止使用历史 375 ms/frame 或编排器 smoke 数字。

---

## 11. 一手资料（Primary sources）

1. WebGL 1.0 规范（drawing buffer、`preserveDrawingBuffer`、`finish`/`flush` §5.14.11）→ https://registry.khronos.org/webgl/specs/latest/1.0/
2. MDN — `WebGLRenderingContext.finish()`（阻塞直到此前命令完成）→ https://developer.mozilla.org/en-US/docs/Web/API/WebGLRenderingContext/finish
3. MDN — WebGL best practices（避免依赖 `finish()`）→ https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices
4. three.js — WebGLRenderer / WebGLRenderTarget 文档 → https://threejs.org/docs/#api/en/renderers/WebGLRenderer 、https://threejs.org/docs/#api/en/renderers/WebGLRenderTarget
5. three.js PR #28291 — `readRenderTargetPixelsAsync` 实现（PIXEL_PACK_BUFFER + fenceSync/clientWaitSync、RGBA/UnsignedByte 约束）→ https://github.com/mrdoob/three.js/pull/28291/files
6. three.js LICENSE（MIT）→ https://github.com/mrdoob/three.js/blob/dev/LICENSE
7. Blender Manual — Command Line Arguments（`-b`、`-f`、`-a`、`-o`、`-F`、`-P`）→ https://docs.blender.org/manual/en/latest/advanced/command_line/arguments.html
8. Cesium — CesiumJS（3D Tiles/摄影测量/点云、Apache 2.0）→ https://cesium.com/platform/cesiumjs/
9. Apple 支持 — Mac 的 Metal 支持情况 → https://support.apple.com/zh-cn/102894
10. Chrome for Developers — Headless mode → https://developer.chrome.com/docs/chromium/headless
11. 本地一手证据：`bench/README.md`、`bench/reports/**/*-report.json`（16 份）、`docs/validation/m0-acceptance.md`、`docs/research/offline-pipeline.md`、Spec #2 / Ticket #6 正文。
