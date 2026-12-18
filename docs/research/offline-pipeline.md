# 离线帧生产与编码流水线架构（T4 研究稿）

> 测量数字的唯一权威来源是 `bench/README.md`；本文中重复出现的数值均仅为便于自洽阅读的引用，如与权威来源不一致，以 `bench/README.md` 为准。

- 关联：Spec #2 研究问题 2、Ticket #4
- 状态：架构研究，不含运行时代码；本里程碑不实现完整产品
- 机器背景：MacBookPro11,5 / i7-4870HQ / 16 GB / macOS 12.7.6 / Chrome 150（来源：CONTEXT.md、Spec #2；实际 WebGL renderer 字符串以当次报告为准）
- 输出目标：1920×1080、30 fps、60 分钟 = 108,000 帧（来源：Spec #2）

> 本文于 T2 基准归档前与 T4 并行写作，下表及变量表中的已知数值是合并后的同步更新（F4、U1、§12.1 的 `t_r`）；架构结论未因此改动。
> 本文的"事实"只陈述可由一手文档或 Spec 直接核对的内容；性能数字仅在有一手报告支撑时给出（见 F4 与 `bench/README.md`），其余仍标为未知。历史约 375 ms/frame 是**不同工作负载**的上下文，**不是**广州塔基准结果，本文不把它用于任何时间估算或当前结论。

---

## 0. 一句话结论（Headline recommendation）

默认选择：**离屏 WebGLRenderTarget 渲染 → `readRenderTargetPixels(Async)` 回读到有界 RGBA8 缓冲池 → 原始 RGBA 帧经 stdin 管道流式喂给独立 FFmpeg 子进程（`-f rawvideo -pixel_format rgba -video_size 1920x1080 -framerate 30 -i pipe:0`，libx264/yuv420p）**。渲染与编码处于**同一台机器、两个进程、三个可替换阶段**；不默认落盘 108,000 张 PNG。分阶段基准先测 render-only、readback/transfer、FFmpeg-only、end-to-end，拿到实测值后再决定是否调整为临时图片序列。

---

## 1. 事实（Facts，附一手来源）

### 1.1 项目约束（来源：Spec #2 / CONTEXT.md）
- F1 初始输出 1920×1080 / 30 fps / 离线批量；60 分钟 = 108,000 帧。
- F2 M0 基准**只**测浏览器渲染（`renderer.render` + `gl.finish()` + `performance.now()`），明确**不含** FFmpeg 编码和持久化帧输出（Spec §6、§9）。
- F3 当前目标机历史上观察到 ANGLE + SwiftShader 软件 WebGL；须以当次报告 renderer 字符串为准。
- F4 本文写作时集成分支尚无 A–D 报告；T2 合并后已有 `bench/README.md` 与 `bench/reports/{A,B,C,D}/` 下归档的 16 份 JSON（每档 1 次预热 + 3 次有效运行），**render-only 单帧耗时已有实测**：run-level 平均值的中位数为 A 0.3527 / B 0.2447 / C 0.3147 / D 0.2923 ms（硬件 ANGLE / AMD Radeon R9 M370X，WebGL2，非 SwiftShader）。该口径只覆盖 `renderer.render + gl.finish()`，不含回读、传输、编码与落盘；`t_rb`、`t_x`、`t_e` 仍未知（U1–U3）。

### 1.2 WebGL / Canvas 能力（一手来源）
- F5 `gl.readPixels(x,y,w,h,format,type,pixels)` 从**当前绑定的 color framebuffer** 读取像素到调用者提供的 TypedArray；`format=RGBA`、`type=UNSIGNED_BYTE` 对应 `Uint8Array`；原点在左下角；WebGL2 还可用带 `dstOffset` 的重载。[MDN readPixels](https://developer.mozilla.org/en-US/docs/Web/API/WebGLRenderingContext/readPixels)
- F6 WebGL 规范：合成后默认清空 drawing buffer；`preserveDrawingBuffer=false`（默认）时，在渲染函数返回后再把该 context 当源图（含 `readPixels`/`toDataURL`）是**未定义行为**；规范建议保持该标志为 `false`，改为在**同一函数内**同步读取（`readPixels`/`toDataURL`），并指出把该标志设为 `true` 在某些硬件上有显著性能损失。[WebGL 1.0 Spec §Drawing Buffer / WebGLContextAttributes](https://registry.khronos.org/webgl/specs/latest/1.0/)
- F7 `PACK_ALIGNMENT` 默认值为 **4**，允许 1/2/4/8，控制 `readPixels` 写入内存时的行对齐/打包。[MDN pixelStorei](https://developer.mozilla.org/en-US/docs/Web/API/WebGLRenderingContext/pixelStorei)
- F8 `getContextAttributes()` 返回实际上下文属性，示例默认值含 `alpha:true`、`antialias:true`、`premultipliedAlpha:true`、`preserveDrawingBuffer:false`、`powerPreference:"default"`。[MDN getContextAttributes](https://developer.mozilla.org/en-US/docs/Web/API/WebGLRenderingContext/getContextAttributes)
- F9 `canvas.toBlob(cb, type, quality)` 是**异步回调**；默认/不支持时导出 `image/png`；浏览器必须支持 `image/png`；canvas 非 origin-clean 时抛 `SecurityError`。[MDN toBlob](https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/toBlob)
- F10 Three.js 提供 `WebGLRenderTarget`（离屏渲染目标）和 `WebGLRenderer.readRenderTargetPixels(rt,x,y,w,h,buffer[,face])`（同步，buffer 为 TypedArray，底层封装 `readPixels`），以及 `readRenderTargetPixelsAsync(...)`（返回 Promise，非阻塞，用 `PIXEL_PACK_BUFFER` + `fenceSync` + `clientWaitSync` 轮询，要求 RT 为 RGBA/UnsignedByte 可读格式）。注意 `PIXEL_PACK_BUFFER`/`fenceSync`/`clientWaitSync` 是 WebGL2 API（WebGL1 的 `readPixels` 只支持同步路径，见 F5），故 Async 路径是否可用取决于运行时的 WebGL 版本——须在 Stage2 核实（U2）。[Three.js WebGLRenderer docs](https://threejs.org/docs/#api/en/renderers/WebGLRenderer)、[PR #28291 文档与实现](https://github.com/mrdoob/three.js/pull/28291/files)、[WebGLRenderTarget docs](https://threejs.org/docs/#api/en/renderers/WebGLRenderTarget)
- F11 Chrome Headless：112 起与有头模式统一（创建但不显示窗口）；132.0.6793.0 起旧 headless 仅作独立 `chrome-headless-shell` 二进制。[Chrome for Developers: Headless mode](https://developer.chrome.com/docs/chromium/headless)

### 1.3 FFmpeg 能力（一手来源）
- F12 `rawvideo` demuxer 无头信息，必须显式给参数：`video_size`（必须显式）、`pixel_format`（默认 `yuv420p`）、`framerate`（默认 25）、`stride`（仅行有填充时需要；多平面格式为每平面一个值）。[FFmpeg formats: rawvideo](https://ffmpeg.org/ffmpeg-formats.html#rawvideo)
- F13 `pipe` 协议：`pipe:0`/`pipe:` 从 stdin 读，`pipe:1` 写 stdout；`blocksize` 默认 `INT_MAX`，调小可改善慢速传输时的终止响应；MOV 等需 seek 的格式不能输出到 pipe。[FFmpeg protocols: pipe](https://ffmpeg.org/ffmpeg-protocols.html#pipe)
- F14 H.264 编码指南：CRF 范围 0–51，默认 **23**，常用 17–28，17/18 近视觉无损；CRF +6 约减半码率；preset 从 `ultrafast` 到 `placebo`，默认 `medium`，越慢压缩越好；为 QuickTime 和多数播放器兼容需 `-pix_fmt yuv420p`（4:2:0 planar）。[FFmpeg Wiki: Encode/H.264](https://trac.ffmpeg.org/wiki/Encode/H.264)
- F15 通用编码选项含 `threads`（默认 `auto`）、`color_range`（tv/limited 与 pc/full）、`color_primaries`/`color_trc`/`colorspace`（含 bt709 等）等。[FFmpeg codecs: general options](https://ffmpeg.org/ffmpeg-codecs.html)

### 1.4 Node 流能力（一手来源）
- F16 Writable 的 `write(chunk)` 返回 `false` 表示内部缓冲已达/超 `highWaterMark`，调用方应停止写入直到 `'drain'`；忽略背压会持续缓冲直到内存耗尽并非无条件中止；`highWaterMark` 是阈值不是硬上限；`pipe()` 的目标就是把缓冲限制在可接受水平。[Node.js docs: stream](https://nodejs.org/api/stream.html)

### 1.5 可推导的确定性数值（非实测）
- D1 单帧 RGBA8 字节数 `B = 1920×1080×4 = 8,294,400 B ≈ 7.91 MiB`。
- D2 RGB24 = `1920×1080×3 = 6,220,800 B ≈ 5.93 MiB`；yuv420p = `1920×1080×1.5 = 3,110,400 B ≈ 2.97 MiB`。
- D3 108,000 帧原始 RGBA 总量 = `108,000 × 8,294,400 = 895,795,200,000 B ≈ 834.27 GiB ≈ 0.815 TiB`；RGB24 ≈ 625.71 GiB；yuv420p ≈ 312.85 GiB。
- D4 RGBA8 行跨距 = `1920×4 = 7,680 B`，可被 `PACK_ALIGNMENT=4` 整除（F7），故**默认无行填充**，`stride=7680`，与 F12 的"仅在有填充时才需 stride"一致。
- D5 30 fps 原始 RGBA 码率 = `8,294,400×30 = 248,832,000 B/s ≈ 237.3 MiB/s`。
- D6 108,000 帧 = 60 min×30 fps；若 `N=180,000`（100 分钟）则 RGBA 总量 ≈ 1.358 TiB。

---

## 2. 假设（Assumptions）
- A1 渲染后端在本里程碑仍是浏览器 Three.js/WebGL（M0 现状），但最终渲染可能换后端；因此接口必须与渲染后端解耦（§8）。
- A2 单帧可放进 `Uint8Array` 并在 JS 主线程/Worker 与 Node 进程间传递；跨进程传输开销未知，须实测（§11 stage 2）。
- A3 机器内存 16 GB，但 Chrome、FFmpeg（多线程 lookahead）与 OS 缓存共享；必须以有界缓冲 + 背压设计，不能假设可缓存整段视频（D3 已达 ~0.8 TiB）。
- A4 输出为**无音频**视频；音轨留到后续（Spec 研究问题 7 说"audio if later needed"）。
- A5 初始不需要 HDR/10-bit；8-bit yuv420p 兼容性优先（F14）。
- A6 帧率恒定为 30，输出帧序与帧索引一一对应（CFR）；不做可变帧率。
- A7 检查点以"帧索引 + 场景输入哈希"为键；重渲染同索引帧应产生相同像素（同后端、同版本内）。跨后端/跨版本是否 bit-exact 属未知 U4。

---

## 3. 未知（Unknowns，必须实测后才能定论）
- U1 当前机器 A–D 各档 `t_render`：M0 render-only 基线已测得（F4：`bench/README.md`，A 0.3527 / B 0.2447 / C 0.3147 / D 0.2923 ms）；真实场景/真实资产的 `t_r` 仍未知，须按 §11 Stage 1 重测。
- U2 `readRenderTargetPixels(Async)` 的实际回读耗时/阻塞特性，尤其 SwiftShader 路径（F3）。
- U3 FFmpeg-only 编码吞吐 `t_e`、CRF/preset 对 CPU 与体积的影响、该机磁盘写吞吐。
- U4 跨后端/浏览器版本帧像素是否 bit-exact（影响"重放是否逐字节一致"）。
- U5 浏览器→Node 帧传输机制（WebSocket / stdin / 共享内存 / CDP）的实际吞吐与拷贝次数。
- U6 临时图片序列的 PNG 平均体积（强内容相关，不能虚构）；108,000 文件的 inode/文件系统压力。
- U7 单进程 + 多渲染实例是否稳定；本里程碑不假设可行。
- U8 `preserveDrawingBuffer=false` 下在 M0 里"渲染→finish→读像素"是否仍在同一任务内有效；若把读帧拆到另一宏任务会触发 F6 的未定义行为。

---

## 4. 端到端架构与数据流图

### 4.1 阶段划分（Stage 边界）
```
Stage 0  GPX 摄取与规范化     输入 GPX 文件 → 规范化路线模型（纯数据，无渲染依赖）
Stage 1  镜头编排（sequencer） 路线模型 + 版本化参数 → FrameSpec(i)（纯函数）
Stage 2  渲染 + 回读            FrameSpec(i) → RGBA8 帧缓冲（可替换后端）
Stage 3  编码                  RGBA8 帧流 → MP4（可替换编码器）
```
- 控制面（进度/取消/暂停/检查点）横跨全部阶段；数据面只沿 Stage0→3 单向流动。
- Stage 0/1 与 Stage 2/3 之间只通过 `FrameSpec` 与"帧身份"耦合（§7、§9）；换渲染后端只重写 Stage 2 adapter（§8）。
- 渲染与编码可在**两个进程**里运行（浏览器/渲染进程 + FFmpeg 进程），用一个有界的帧队列做背压；"分阶段"是关键，"分进程"是实现选择（§6）。

### 4.2 数据流图（Mermaid）
```mermaid
flowchart LR
  GPX[GPX track] --> S0["Stage 0<br/>GPX ingest / normalize"]
  S0 --> RM[("Route model<br/>纯数据")]
  RM --> S1["Stage 1<br/>Cinematic sequencer<br/>FrameSpec(i) = f(sceneInputs, i)"]
  S1 --> FS{{"FrameSpec stream<br/>frameId = hash + i"}}
  FS --> S2["Stage 2 Renderer adapter<br/>Three.js/WebGL to WebGLRenderTarget<br/>readRenderTargetPixels Async"]
  S2 --> RB["Readback buffer pool<br/>RGBA8 / 7680 B per row"]
  RB --> Q[["Bounded frame queue<br/>K frames / backpressure"]]
  Q --> S3["Stage 3 Encoder adapter<br/>FFmpeg rawvideo to libx264/yuv420p"]
  S3 --> MP4[("output.mp4")]
  CP["Control plane<br/>progress / cancel / pause<br/>checkpoint / retry"] -.-> S0
  CP -.-> S1
  CP -.-> S2
  CP -.-> S3
  CK[("Checkpoint store<br/>lastCommittedFrame + sceneInputsHash")] --- CP
  MP4 -.-> VAL["validate: ffprobe frameCount/duration/pix_fmt"]
```

### 4.3 单帧时序（含背压与所有权，Mermaid）
```mermaid
sequenceDiagram
  participant ORCH as Orchestrator (Node)
  participant R as Renderer proc (Chrome/WebGL)
  participant Q as Bounded queue (K)
  participant E as FFmpeg (child process)
  ORCH->>R: render(FrameSpec(i))
  R->>R: render to WebGLRenderTarget + readRenderTargetPixels(Async) into pooled Uint8Array
  R-->>ORCH: frame buffer (ownership transfer of slot i)
  Note over ORCH,Q: enqueue: write() 返回 false 时等 drain 再恢复
  ORCH->>Q: enqueue(slot i)
  alt queue full / pipe backpressure
    Q-->>ORCH: false → 'drain' 后恢复
    Note over ORCH,R: 暂停请求下一帧（有界内存）
  end
  Q->>E: write raw RGBA bytes to stdin (pipe:0)
  E-->>ORCH: frame i committed → checkpoint lastCommittedFrame=i
  ORCH->>Q: release slot i → 归还缓冲池
```

### 4.4 渲染与编码的阶段边界：同进程 / 分进程 / 可分阶段（明确选择）

| 方案 | 数据格式 | 取舍 |
|---|---|---|
| 同进程（渲染与 FFmpeg 库/子进程在同一进程） | 内存 RGBA8 直接调用编码库 | 拷贝最少；但 FFmpeg 崩溃、色彩/资源竞争会拖垮渲染；与"渲染与编码可独立测量/替换"目标相悖（Spec #2 研究问题 6/F2） |
| **分阶段（可替换 adapter）+ 分进程（浏览器渲染进程 + FFmpeg 子进程）** | 阶段边界统一为 **RGBA8 帧流 + `frameId` 元数据**；进程边界用 stdin rawvideo pipe | 故障隔离（编码崩溃不毁渲染上下文）、可独立基准、可独立替换后端；代价是一次回读 + 一次管道写（U2/U5） |
| 仅分进程不分阶段（渲染进程直接写 raw 给 FFmpeg，无 adapter） | pipe raw RGBA | 能隔离进程，但后端/编码器与业务耦合，换后端要改渲染编排 |

**选择：分阶段（硬要求）+ 分进程（默认实现）**。阶段边界是稳定的 `FrameSpec → RGBA8 帧流 → MP4`；进程边界默认放在 Stage2/3 之间，用 §6 的 rawvideo pipe。"分阶段"是本架构的硬约束（可独立测量与替换），"分进程"是针对本项目的默认实现选择（旧机 16 GB、需故障隔离、M0 已把编码剥离）；若 Stage3 实测证明同进程开销优势显著且可满足隔离要求，可在不改动阶段契约的前提下退回同进程（属未来决策，不在本里程碑）。

---

## 5. 帧生产路径比较与默认选择

对比维度：内存压力、传输/拷贝开销、可靠性与恢复、实现复杂度、与 108,000 帧的适配度。所有"开销"大小均为**定性判断**，具体数值属 U1–U6。

| 路径 | 内存压力 | 传输/拷贝 | 可靠性与恢复 | 实现复杂度 | 对 108,000 帧的适配 |
|---|---|---|---|---|---|
| A. GPU framebuffer 回读（`preserveDrawingBuffer`/默认 drawing buffer + `readPixels`） | 低（一帧缓冲） | 一次 GPU→CPU 同步拷贝；默认 drawing buffer 合成后清空，须同函数读取（F6），易踩未定义行为（U8） | 依赖当前帧可确定性重建；但 drawing-buffer 生命周期脆弱 | 低 | 可做但脆弱；不推荐作为最终接口 |
| B. 离屏 `WebGLRenderTarget` + `readRenderTargetPixels(Async)` → 内存 RGBA 缓冲池 | **有界**：K×7.91 MiB（D1） | 一次回读 + 一次管道写；`Async` 用 PIXEL_PACK_BUFFER/fence 可避免主线程阻塞（F10） | 好：帧身份确定 → 可重试/续跑；缓冲池 + 背压可控 | 中 | **默认推荐** |
| C. 原始帧管道（raw RGBA 直喂 FFmpeg stdin） | 低（有界队列） | 无图像编码/解码；rawvideo 参数须显式指定（F12）；pipe 无 seek（F13） | 单进程崩溃可重启并回退到检查点；管道断开可被检测 | 中 | **与 B 组合成默认**；传输层本身不是存储 |
| D. 临时图片序列（PNG/JPEG 帧文件） | 落盘，不以 RAM 为主 | 每帧一次 PNG 编码 + 一次磁盘写 + 编码端再解码；`toBlob` 异步且默认 PNG（F9） | 帧即文件，天然可随机访问/重试；但 108,000 文件管理成本高 | 低-中 | **不默认**；仅在特定条件下更优（见下） |

### 5.1 默认选择与理由
默认 = **B + C**：离屏 RT 回读到内存 RGBA8 池，再以 rawvideo 流送 FFmpeg。理由：
1. 避免 **108,000 张 PNG**：D3 显示原始 RGBA 已 ~0.815 TiB；PNG 体积强内容相关（U6），且每帧多一次编码/解码 + 一次文件 I/O，108,000 文件的创建/清理/失败恢复成本显著；Spec #2 明确"不要假设写 108,000 PNG 是首选"。
2. `rawvideo` 是无损、无容器头的裸流，参数显式即可（F12），与"渲染确定性 + 编码可独立测量"目标一致；M0 已明确把编码从渲染基准中剥离（F2）。
3. 有界池 + 背压把内存钉在 `K×B`（D1），适合 16 GB 且与其他进程共享的机器（A3）。
4. `readRenderTargetPixelsAsync` 提供非阻塞路径（F10），给"回读是否成为瓶颈"留出可测量、可切换的实现（§11 stage 2）。

### 5.2 何时临时图片序列更优（明确条件）
出现下列任一情况时，把 Stage 2→3 之间换成落盘序列（仍保持 Stage 0/1 不变）：
- 编码器/编码进程需要**随机访问或乱序重编码**某几帧，而 raw pipe 只能顺序消费（F13 无 seek）。
- 需要在帧进入编码器前做**人工审片**、外部工具逐帧处理或跨机器传输；文件是天然交接单元。
- 渲染与编码**时间解耦**（先整段渲染落盘，之后多次用不同 CRF/preset 反复编码）——此时 PNG 的体积代价可被"多次复用"摊薄。
- 回读/管道链路在目标机上被实测为不可靠（U2/U5），落盘能提供独立的重试点。
- 失败恢复要求**跳帧重跑单帧而不重渲染整段**：图片序列 + 帧文件名可直接定位。
即便采用序列，也应：分目录/分块编号、附 manifest（帧索引 ↔ 文件 ↔ 场景输入哈希）、完成即清理临时目录、绝不把中间图片当作最终交付物。

---

## 6. renderer→encoder 具体接口契约

这是 Stage 2 与 Stage 3 之间的**唯一数据接口**（控制面见 §7）。

| 项目 | 约定 | 依据/理由 |
|---|---|---|
| 像素格式 | 输入 `rgba`（packed RGBA8，R/G/B/A 各 8 bit）；WebGL 侧 `gl.RGBA` + `gl.UNSIGNED_BYTE` → `Uint8Array`（F5） | 与 FFmpeg `rawvideo -pixel_format rgba` 直接对齐（F12） |
| 色彩/alpha 语义 | 渲染输出**已合成到不透明背景**，A 恒为 255；编码端转 yuv420p 时不使用 alpha（A5/F14） | 避免 `premultipliedAlpha:true`（F8）带来的歧义 |
| 尺寸 | 1920×1080 固定；DPR=1（与 M0 一致） | Spec #2 profile B/C/D |
| 行跨距/打包 | `rowStrideBytes = width×4 = 7680`，紧凑无填充；`PACK_ALIGNMENT=4` 可整除（D4），FFmpeg 侧不传 `-stride` 或显式 `-stride 7680` | F7 + F12 |
| 行序 | WebGL `readPixels` 原点在**左下角**（F5）；接口约定为"自上而下"的行序，回读后由 Stage 2 做垂直翻转（或统一在编码端加 `vflip`），二选一写进 adapter 文档并保持全程一致 | 否则成片上下颠倒；必须固定一种并测试 |
| 帧序 | 严格递增 `i = 0..N-1`，无跳号、无重复；`t = i/30`（CFR）；FFmpeg 输入 `-framerate 30` | A6 + F12 |
| 缓冲所有权 | 缓冲池中的槽位由 Stage 2 填充后**转移所有权**给队列；Stage 3 `write()` 完成（并越过 `'drain'`）后由编排器把槽位**归还**池；同一槽位在飞行中不得被复用 | F16 背压；有界内存 A3 |
| 背压 | 队列深度 `K`（初始建议 K=4，待测）；`write()` 返回 `false` → 暂停向渲染器请求下一帧，等 `'drain'` 再恢复；禁止无界预渲染 | F16："忽略 false 会持续缓冲直到内存耗尽" |
| 帧元数据（旁路控制面） | `frameId = sceneInputsHash + "/" + i`（§7）；编码端提交成功才推进 `lastCommittedFrame` | 支持重试/续跑/清理（§8） |

FFmpeg 命令形态（接口示意，非生产代码）：
```
ffmpeg -y -f rawvideo -pixel_format rgba -video_size 1920x1080 -framerate 30 \
       -i pipe:0 -an -c:v libx264 -preset medium -crf 23 -pix_fmt yuv420p \
       -color_primaries bt709 -color_trc bt709 -colorspace bt709 \
       -movflags +faststart output.mp4
```
（`pipe:0`/stdin 见 F13；`rawvideo` 参数见 F12；CRF/preset/yuv420p 见 F14；色彩元数据选项见 F15。生产实现需再校验这些元数据与渲染端色彩空间一致，属 U3/§10。）

---

## 7. 确定性帧身份（Deterministic frame identity）

- 定义 `sceneInputs := canon(GPX bytes) ‖ sequencerParams(versioned) ‖ qualityProfile(version) ‖ {fps, width, height, colorConfig}`；取稳定哈希 `H = hash(sceneInputs)`（建议 SHA-256，实现层面选择）。
- `frameId = H + "/" + i`；`FrameSpec(i) = Sequencer(sceneInputs, i)`，是**纯函数**。
- 规则（禁止项）：不得用 `Date.now()`/`performance.now()` 作为动画时间；不得用"上一帧状态累加"（`delta` 积分）决定相机/物体；随机数必须来自以 `H` 为种子的 PRNG；时间一律 `t = i / fps`。
- 目的：任意帧可由 `(H, i)` 重建 → 支持失败重试、断点续跑、可复现验收；进度/ETA 可以用墙钟，但**不得**进入帧内容。
- 同后端/同版本内重放帧 `i` 应得到相同像素（A7）；跨后端 bit-exact 属未知 U4，验收应在锁定后端内进行。

---

## 8. 可替换的阶段边界（后端可换，GPX/编排不重写）

```
GPX ──Stage0──> RouteModel ──Stage1──> FrameSpec(i) ──Stage2 adapter──> RGBA8 ──Stage3 adapter──> MP4
                 ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ 稳定契约（纯数据）        ^^^^ 可替换              ^^^^ 可替换
```
- **稳定契约 A（Stage0↔1）**：`RouteModel`（规范化路线点、里程、时间戳等纯数据），不含任何渲染/编码器类型。
- **稳定契约 B（Stage1↔2）**：`FrameSpec(i)` + `frameId`，只描述"第 i 帧该画什么"（相机位姿、可见要素、样式参数），不暴露 WebGL/DOM。
- **可替换点 Stage 2**：Three.js/WebGL adapter  today；未来可换原生/Blender/WebGPU，只要实现 `render(FrameSpec) → RGBA8 缓冲 + frameId`，Stage0/1/3 不动。
- **可替换点 Stage 3**：FFmpeg CLI adapter；未来可换其他编码器或落盘图片序列 adapter，只要实现 `consume(RGBA8 流, frameId)`。
- 因此更换渲染后端**不需要**重写 GPX 处理与镜头编排；更换编码器**不需要**改渲染。接口改动必须走新版本化 `qualityProfile`/`sceneInputs`，以保证帧身份可追溯。

---

## 9. 长任务模型（60+ 分钟）

### 9.1 有界内存
- 只有 `K` 个 RGBA8 槽位在飞（初始 K=4 → `4×7.91 ≈ 31.6 MiB`，D1）+ 一个离屏 RT + FFmpeg lookahead；总量随 K 线性且可估（A3）。
- 禁止把整段帧留在 RAM（D3 会到 ~0.8 TiB）；图片序列模式下才落盘。

### 9.2 进度
- 报告 `(completedFrames / N, committedFrames / N, stageLatency, queueDepth)`；`committed` 始终 ≤ `completed`；ETA 用最近窗口均值，仅作展示，不进帧内容。

### 9.3 取消（cancel）
- 编排器置取消标志 → 停止请求新帧 → 让队列中的帧写完 → 关闭 FFmpeg stdin（EOF）使其正常收尾 → 校验产物；随后**删除部分产物**（§9.7）。F13 的 `blocksize` 调小可改善慢速传输下的终止响应。

### 9.4 暂停 / 恢复（pause / resume）
- 暂停：停止拉取下一帧（队列自然排空或直接冻结当前槽位），记录 `pauseFrame`；不销毁渲染上下文以免重新初始化成本（属 U2 范畴，可实测后决定）。
- 恢复：从 `lastCommittedFrame+1` 继续；按 `(H, i)` 重建 `FrameSpec`，不依赖进程内累积状态（§7）。

### 9.5 检查点（checkpoint）
- 原子写入：`{version, sceneInputsHash H, fps, W, H, codecParams, lastCommittedFrame, pipelineStage, outputTempPath}`；采用"写临时文件 → fsync → rename"，避免半写。
- 频率：每 `C` 帧一次（初始建议 C=300 = 10 s 输出）或每个阶段边界；过密增加 I/O，过疏增加重算，属 U3。
- 每次 `frameId` 提交成功后才推进 `lastCommittedFrame`；恢复时校验当前 `H` 与 checkpoint 中的 `H` 一致，否则判为不同任务（拒绝续跑）。

### 9.6 失败帧重试
- 渲染/回读/传输失败：同一 `frameId` 重渲染最多 `R` 次（初始建议 R=3），因为 `FrameSpec` 确定（§7）；仍失败则**中止任务并报告帧索引**，绝不静默跳过（否则帧序错乱 A6）。
- 编码进程崩溃：检测子进程退出 → 按 `lastCommittedFrame` 从检查点重连；若使用 raw pipe（不可 seek，F13），只能从检查点**重新流式送入**该索引之后的帧，不能只补单帧；需要"补单帧"时切到图片序列模式（§5.2）。

### 9.7 部分产物清理
- 编码输出到临时路径（如 `output.mp4.part`），成功并校验后才 rename 为最终 `output.mp4`。
- 取消/失败：删除 `.part`、临时图片目录、检查点中的临时引用；保留最后一次有效 checkpoint 供显式 resume。
- 校验：用 ffprobe 核对 `frameCount == N`、`duration ≈ N/30`、`pix_fmt == yuv420p`、无解码错误（工具行为属 U3，需在 stage 3 确认可用）。

---

## 10. 最小初始色彩 / alpha / 像素格式 / 编解码 / 质量策略

- 色彩：渲染端固定 sRGB 输出；编码端显式写 bt709 的 primaries/trc/matrix（F15），先不引入 OCIO/LUT/HDR；一致性靠 stage 3 的测试帧核对（U3）。
- alpha：最终视频不透明；渲染时合成到不透明背景，A=255；不用 alpha 通道承载信息（避免 `premultipliedAlpha` 歧义 F8）。
- 像素格式：内部 RGBA8（D1/D4）；输出 yuv420p 8-bit 4:2:0，兼容 QuickTime/多数播放器（F14）。
- 编解码：H.264 / libx264 / MP4；`-crf 23`（默认，F14）起步；近视觉无损时用 17–18；`-preset medium` 起步，仅在实测 `t_e` 成为瓶颈时再权衡更快的 preset（F14）。
- 质量：CRF 优先于固定码率（单遍、质量稳定，F14）；不做两遍/无损（体积与兼容性代价，F14）。
- 音频：初始无音轨（A4）；阶段 3 基准保持 `-an`。
- 输出校验：ffprobe 帧数/时长/像素格式 + 末尾帧可解码；不虚构 PSNR/SSIM 目标值，留到有实测后定义。

---

## 11. 分阶段基准计划（render-only → readback/transfer → FFmpeg-only → end-to-end）

每一阶段都单独测、单独记录机器元数据（F3 要求 renderer 字符串以当次为准）。

1. **Stage 1 — render-only**：直接复用 M0 A–D 协议（预热 30 + 测 300 帧、`finish()` 同步、`performance.now()`），得到各档 `t_render`。**明确不含**回读/编码/落盘（F2）。产出 U1。
2. **Stage 2 — readback/transfer**：同一场景 render 到 `WebGLRenderTarget`，分别测同步 `readRenderTargetPixels` 与 `readRenderTargetPixelsAsync` 的 `t_rb`；测浏览器→Node 传输 `t_x`（机制见 U5）；连续跑足够帧观察内存是否随帧数增长（验证有界性）。**不含** FFmpeg。产出 U2/U5/U8。
3. **Stage 3 — FFmpeg-only**：用程序生成的合成 RGBA 帧（不来自浏览器）按 §6 命令喂 FFmpeg，测 `t_e`、CPU 占用、输出体积、CRF/preset 矩阵、磁盘写吞吐；确认 ffprobe 校验流程。产出 U3。
4. **Stage 4 — end-to-end**：串起 Stage1→3，先小规模（如 300 帧）再扩大；同时记录 `t_render/t_rb/t_x/t_e`、队列深度、RSS；用 §12 公式识别瓶颈并验证" stages 可独立测量"。产出端到端吞吐与 U5/U6 的实测替代。

每阶段保持可证伪：若某阶段被证为瓶颈再决定是否引入图片序列或换后端；不提前建完整产品。

---

## 12. 总渲染时间估算公式（变量明确定义，实测/假设分离）

### 12.1 变量表
| 符号 | 含义 | 来源状态 |
|---|---|---|
| `N` | 总帧数（60 min = 108,000） | 事实 F1 |
| `W,H` | 1920, 1080 | 事实 F1 |
| `B` | 每帧字节数 = `W×H×4 = 8,294,400` | 推导 D1 |
| `t_r` | 单帧渲染耗时（含 `finish()` 同步） | **部分已知**：M0 render-only 基线 A 0.3527 / B 0.2447 / C 0.3147 / D 0.2923 ms（F4，run-level 平均的中位数；`bench/README.md`）。真实场景值仍**未知 U1**，Stage1 重测 |
| `t_rb` | 单帧回读耗时（含 fence 等待） | **未知 U2**，Stage2 实测 |
| `t_x` | 单帧传输/入队开销 | **未知 U5**，Stage2 实测 |
| `t_e` | 单帧 FFmpeg 编码耗时（CPU） | **未知 U3**，Stage3 实测 |
| `K` | 有界队列深度（池大小） | 设计参数，初始 4（假设） |
| `C` | 检查点间隔帧数 | 设计参数，初始 300（假设） |
| `T_setup/T_teardown` | 启动浏览器/FFmpeg、收尾、校验 | 未知 U3 |

### 12.2 公式
- 生产者单帧：`t_p = t_r + t_rb + t_x`
- **严格串行**（先渲完整段再编码，无重叠）：
  `T_serial = N×(t_p + t_e) + T_setup + T_teardown`
- **流式流水**（单生产者 + 单编码器并发，K 帧有界队列，稳态无饥饿）：
  `T_pipe ≈ N×max(t_p, t_e) + T_fill + T_drain + T_setup + T_teardown`
  - `T_fill/T_drain` 为填充/排空流水线的常数开销，量级 `K×max(t_p,t_e)`。
- 稳态有效帧率：`fps_eff = 1 / max(t_p, t_e)`；端到端时长 `T_pipe/N = 1/fps_eff`。
- 瓶颈判定：若 `t_p > t_e` → 渲染/回读/传输瓶颈，编码器空闲；若 `t_e > t_p` → 编码瓶颈，背压使队列常满；两者越接近，流水线越平衡（Amdahl 意义上加速比上限 `T_serial/T_pipe ≤ 2`，因为只有两级）。
- 内存上界：`M ≤ M_browser + M_ffmpeg + K×B + M_rt`（`K×B` 为帧池，D1）。
- 图片序列模式额外：`N×P`（`P` 为单帧图片平均字节，未知 U6）+ 目录/inode 开销；这是默认不选它的量化理由之一。

### 12.3 用法与"假设示例"
公式填入 Stage1–3 的**实测** `t_r/t_rb/t_x/t_e` 后即可给出预算。目前只有 `t_r` 的 M0 render-only 基线（F4），`t_rb/t_x/t_e` 仍未知（U2/U3/U5），因此这里只给一个纯占位的**假设示例**，不得当作结论：
> 若（纯假设，非实测）`t_r=100 ms`、`t_rb=10 ms`、`t_x=5 ms`、`t_e=20 ms`：
> `t_p=115 ms` → `max(t_p,t_e)=115 ms` → `T_pipe ≈ 108,000×0.115 s = 12,420 s ≈ 3.45 h`（不含 setup/teardown）；同参数 `T_serial ≈ 108,000×0.135 = 14,580 s ≈ 4.05 h`。
> 这些数字仅演示公式用法；`t_r` 的实测基线见 F4 与 `bench/README.md`，其余真实值必须等各阶段报告。历史 375 ms/frame 属不同工作负载，**未**代入本示例。

---

## 13. 建议（Recommendations）

- R1 采用 §0 的默认链路（离屏 RT + 有界 RGBA8 池 + rawvideo pipe + FFmpeg），**不默认写 108,000 PNG**。
- R2 以 §6 的接口契约为 Stage2/3 的硬边界，行序/跨距/帧序/所有权/背压写进 adapter 文档并用测试帧验证（本 ticket 不加运行时测试，见 §14）。
- R3 用 §7 的 `frameId = hash(sceneInputs)+"/"+i` 统一身份，禁墙钟与累积状态；Stage1/2 保持纯函数式以便重试/续跑。
- R4 按 §11 顺序做四阶段基准；先把 U1–U3 变成实测，再进 §12 公式，不在有数据前选后端/改硬件。
- R5 长任务按 §9 实现有界内存、检查点、取消/暂停恢复、重试与清理；检查点/提交以 `frameId` 为唯一键。
- R6 初始质量策略按 §10（RGBA8→yuv420p、CRF 23、preset medium、bt709、无音频），仅当实测 `t_e` 成瓶颈时再权衡。
- R7 仅在 §5.2 列出的条件出现时切换到临时图片序列；切换只替换 Stage2/3 adapter，不动 GPX 处理与镜头编排（§8）。
- R8 不推荐升级硬件、不引入完整 GIS/城市栈或生产渲染队列；下一里程碑只做最小、可证伪 PoC（§11 Stage1–2 + 一个 300 帧的端到端验证）。

---

## 14. 测试接缝说明（TDD 记录）

- 本 ticket 产出的是研究/架构文档，**不改变运行时行为、不新增运行时接口**，因此**没有适用的运行时测试接缝（no runtime test seam applies）**。
- 项目已约定的唯一公开接缝仍是 Spec #2 §6 的可下载 JSON 报告（字段、逐帧数组、元数据、下载文件名）及其测试；本 ticket 不发明新接缝。
- 未来若实现 §6 的 renderer→encoder 契约，应把该契约作为新的预约定接缝单独确认后再写测试（遵循 TDD "test only at pre-agreed seams"）；本文只提出契约，不写测试代码。

---

## 15. 一手资料链接（Primary sources）

1. FFmpeg formats — rawvideo demuxer/muxer：`-pixel_format`、`-video_size`、`-framerate`、`-stride` → https://ffmpeg.org/ffmpeg-formats.html#rawvideo
2. FFmpeg protocols — pipe：`pipe:0`/`pipe:`/`pipe:1`、`blocksize`、不可 seek 格式 → https://ffmpeg.org/ffmpeg-protocols.html#pipe
3. FFmpeg Wiki — Encode/H.264：CRF 0–51/默认 23、preset、yuv420p 兼容性 → https://trac.ffmpeg.org/wiki/Encode/H.264
4. FFmpeg codecs — 通用编码选项（`threads`、`color_range`、`color_primaries/trc/colorspace`）→ https://ffmpeg.org/ffmpeg-codecs.html
5. MDN — WebGLRenderingContext.readPixels → https://developer.mozilla.org/en-US/docs/Web/API/WebGLRenderingContext/readPixels
6. WebGL 1.0 Specification（drawing buffer 清空 / preserveDrawingBuffer / 读像素时机）→ https://registry.khronos.org/webgl/specs/latest/1.0/
7. MDN — WebGLRenderingContext.pixelStorei（`PACK_ALIGNMENT` 默认 4）→ https://developer.mozilla.org/en-US/docs/Web/API/WebGLRenderingContext/pixelStorei
8. MDN — WebGLRenderingContext.getContextAttributes → https://developer.mozilla.org/en-US/docs/Web/API/WebGLRenderingContext/getContextAttributes
9. MDN — HTMLCanvasElement.toBlob（异步、默认 PNG、origin-clean）→ https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/toBlob
10. Three.js — WebGLRenderer（`readRenderTargetPixels(Async)`、`setRenderTarget`）→ https://threejs.org/docs/#api/en/renderers/WebGLRenderer
11. Three.js PR #28291 — `readRenderTargetPixelsAsync` 文档与 PIXEL_PACK_BUFFER/fence 实现 → https://github.com/mrdoob/three.js/pull/28291/files
12. Three.js — WebGLRenderTarget → https://threejs.org/docs/#api/en/renderers/WebGLRenderTarget
13. Node.js — stream（背压、`write()`/`drain`、`highWaterMark`、`pipe()`）→ https://nodejs.org/api/stream.html
14. Chrome for Developers — Headless mode → https://developer.chrome.com/docs/chromium/headless
