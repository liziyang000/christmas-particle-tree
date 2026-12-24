# Christmas Tree · WebGL 粒子圣诞树

一棵在极光下逐层生长的粒子圣诞树。纯前端，WebGL2 实时渲染，默认用面部表情操控，也可以切换到手势。

基于 [VvCrsi/christmas](https://github.com/VvCrsi/christmas/tree/afded882ba5d4907baca2d983c5d50cb20e13014) 修改。[上游演示](https://vvcrsi.github.io/christmas/) 展示原始横屏构图。

## 效果

- **开场**：一颗星划过夜空，落在冰面上弹起，拖出螺旋光带
- **生长**：粒子自下而上逐层堆叠，圣诞树从地面长出来
- **成型**：树身发光、光带环绕旋转，树顶星芒，地下铺满金色铃铛与彩球，极光在背景流动

## 摄像头交互

打开页面后，开场动画照常播放，页面会自动请求使用前置摄像头。允许后，等祝福语出现即可互动。顶部的「表情 / 手势」可以随时切换，切换时保留当前粒子形态。拒绝授权也可以看完整动画。

### 表情（默认）

保持光线充足，让一张脸完整出现在镜头里。自然表情会保留当前形态。

- 微笑片刻，粒子组成跳动的粉色爱心。张大嘴稍作停留，粒子散成螺旋星云。
- 皱眉变成旋转的冰蓝色六角雪花，抬起双眉变成金色五角星，向左或右歪头约 25° 变成带光环的蓝紫色行星。这三个动作各保持约 0.4 秒。尝试时放松嘴部，歪头时让耳朵靠近肩膀。
- 双眼闭合约半秒，粒子重新聚成圣诞树。普通眨眼不会触发复位。
- 左右转头可转动树或星云。重新入镜时会以当前头部方向为起点。
- 嘟嘴送出一颗飞吻爱心，单眼眨一下并稍作停留，在对应一侧绽放金色烟花。

### 手势

- 双手比心时，两根食指在上方相接、两根拇指在下方相接。也可以单手交叉拇指和食指，收起另外三指。保持片刻，粒子就会组成跳动的粉色爱心。
- 张开手掌，稍作停留，树会散成螺旋星云。
- 单手比耶（食指和中指张开成 V）变雪花，竖起拇指点赞变五角星，只竖起食指朝上变行星。保持手掌位置稳定，连续识别到 3 帧后变形。
- 握拳，稍作停留，粒子重新聚成圣诞树。
- 单手左右挥动可转动树或星云。双手同时入镜时会暂停旋转识别，方便比心。

各形态之间可直接切换，无需先还原圣诞树。关闭相机后恢复树形，切换模式不会重新开启相机。系统开启减弱动态效果时，直接切换形态，关闭飞吻和烟花动效。

### 资源加载

摄像头获准且视频开始播放后才加载所选模式的模型。两种模式共用约 14.31 MB 的 MediaPipe 运行库。表情模型约 3.76 MB，合计约 18.07 MB。手势模型约 8.37 MB，合计约 22.68 MB。以上为未压缩文件大小。

识别在本机进行。iPhone、iPad 和缺少 Worker 取帧能力的浏览器直接在页面内读取视频，每秒最多识别 10 帧，避开部分 WebKit 环境下的 Worker 初始化和传帧问题。其他浏览器使用 Web Worker，每秒最多识别 15 帧。切换模式时会释放原识别器，沿用同一视频流。切到后台会释放摄像头，回到页面时恢复所选模式。手动关闭或拒绝授权后，切回页面不会自动重启。

表情控制参考了 [Reactive Particle Demo](https://github.com/okanerturan/reactive-particle-demo) 的头部姿态平滑和追踪恢复思路，沿用本项目的 WebGL 与 Canvas 渲染器。

## 两个版本

| 文件 | 说明 |
|---|---|
| `index.html` | **自适应版**。手机竖屏铺满可视区域，横屏保留 16∶9 构图，隐藏左侧代码装饰层 |
| `original.html` | **原版**。保留左侧半透明的 Python 代码装饰层（`def ember` / `def bloom` / `def starlight` …） |

竖屏下会提前拉远镜头，让星星绕树时保持在画面内，并按屏幕宽度调整飘雪、挂饰和祝福语的布局。旋转屏幕时动画从当前进度继续。

## 技术实现

- **WebGL2** 渲染，粒子在顶点着色器里按时间戳计算位置与亮度，CPU 只在初始化时分发一次属性
- **Bloom 泛光**：阈值 0.20、强度 1.53，用多级降采样模糊后叠加，让粒子有真实的发光质感
- **自适应分辨率**：`maxRenderHeight` 限制在 1080，按设备像素比和视口尺寸自动降级
- **Canvas 2D 回退**：WebGL 初始化失败（或不支持）时自动切到 Canvas 渲染器，保证低端设备也能看
- **分层飘雪**：背景星点 → 全域小雪花 → 左右两侧加密雪层 → 40 颗六角枝状大雪花（六主枝带分叉、缓慢自转）→ 50 颗近景虚化光斑，由 Canvas 2D 叠加绘制。新增三层各带独立出现时间（2.15~7.65 秒）与 0.9 秒淡入，氛围感来自「能看出形状的大雪花」与「层次」，而不是单纯堆数量
- **无障碍**：遵循 `prefers-reduced-motion`，用户开启"减弱动态效果"时直接呈现最终画面，不做动画

## 本地运行与静态部署

```bash
python3 -m http.server 8000 --bind 127.0.0.1
# 访问 http://127.0.0.1:8000/
```

直接双击 HTML 可以看动画。摄像头交互需要本机回环地址或 HTTPS。部署时保留 `index.html`、`gestures.js`、`face-worker.js`、`gesture-worker.js`、`vendor/mediapipe/` 和 `LICENSE` 的相对路径。确保服务器为 `.mjs` 和 `.js` 返回 JavaScript 类型，为 `.wasm` 返回 `application/wasm`，并直接提供 `.task` 文件。

本地资源包括 [MediaPipe Tasks Vision 1.5.0](https://www.npmjs.com/package/@mediapipe/tasks-vision/v/1.5.0)、[Face Landmarker 模型](https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task) 和 [Gesture Recognizer 模型](https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task)。详见 [第三方许可证](vendor/mediapipe/LICENSE) 和 [NOTICE](vendor/mediapipe/NOTICE)。SDK 的声明涉及使用与性能指标。`index.html` 已限制页面内识别只允许同源连接。若要对 Worker 应用相同限制，在服务器上给 `face-worker.js` 和 `gesture-worker.js` 响应设置 `Content-Security-Policy: connect-src 'self'`。

## 关于视频

同项目另录制了 1080P 60 帧的成片（20 秒，原版/改版各一），因体积较大（单文件约 70MB）未纳入本仓库。

录制方式不是屏幕录像，而是逐帧渲染：该动画的画面本质上是 `paint(time)` 的纯函数，给定时间点即对应唯一一帧，因此按 1/60 秒步进调用渲染函数并逐帧截取，再编码为 H.264。这样帧率是真正的恒定 60 帧，不会因机器卡顿丢帧或拖慢动画进度。

## License

[MIT](LICENSE)
