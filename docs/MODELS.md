# 3DGS 模型管线

从 SHARP 导出的高斯 PLY，到浏览器里能转起来的那朵花。全站唯一的大体积来源就是这里。

## 起点：为什么需要量化

Apple SHARP 导出的是每点 **56 字节**的标准高斯 PLY。单朵花 63 MB：

| 花 | 源 `.ply` | 量化 `.bin` | 压缩比 |
| --- | --- | --- | --- |
| 铃兰 `lily-of-the-valley` | 63.00 MB | 19.13 MB | 30% |
| 樱花 `sakura` | 63.00 MB | 19.13 MB | 30% |
| 鸢尾 `iris` | 63.00 MB | 19.13 MB | 30% |
| 郁金香 `tulip` | 63.00 MB | 19.13 MB | 30% |
| 山茶 `camellia` | 63.00 MB | 19.13 MB | 30% |
| 郁金香变体 `tulip-bloom` | 49.60 MB | 15.06 MB | 30% |
| 郁金香变体 `tulip-pink` | 30.82 MB | 9.36 MB | 30% |

一个"点开就能转"的展示页等 60 秒加载 63 MB，等于没有这个功能。所以必须压。

## 为什么不用减面 / 剪枝

试过，否决了：**减面会让 α² 直方图重心偏移、相机退远，构图直接崩。** 3DGS 的视觉体积感来自高斯的数量与分布，删掉一批点之后主体轮廓会瘦、景深变浅，而取景是靠 `measureSubject` 量出来的，分布一变机位就跟着退。

量化只降**每通道位宽**，点的数量与分布完全不变，因此 `measureSubject` 量出的主体与机位**一模一样**。这是这条路线的全部价值。

## 格式

每点 17 字节：

| 字段 | 类型 | 字节 | 说明 |
| --- | --- | --- | --- |
| position | uint16 ×3 | 6 | x/y/z 逐轴线性映射到 `[min, max]`（范围写在 header） |
| scale | uint8 ×3 | 3 | log 尺度，逐轴线性映射 |
| f_dc | uint8 ×3 | 3 | SH0 颜色，逐通道线性映射 |
| rot | int8 ×4 | 4 | 四元数 `w,x,y,z`，先归一化再 `×127` |
| opacity | uint8 ×1 | 1 | logit 值线性映射 |

文件布局：

```text
offset 0        magic  'GSQ1'           4 B
offset 4        headerLen  uint32 LE    4 B
offset 8        header     JSON         headerLen B
offset 8+len    body       点数据 n×17  B
```

header 内容：

```json
{ "n": 点数,
  "pos":     { "min": [x,y,z], "max": [x,y,z] },
  "f_dc":    { "min": [r,g,b], "max": [r,g,b] },
  "scale":   { "min": [x,y,z], "max": [x,y,z] },
  "opacity": { "min": v, "max": v } }
```

解码即 `v = min + (q / qmax) × (max − min)`，`qmax` 为 65535（position）或 255（其余）。因为量化时 `q` 已被夹在 `[0, qmax]`，解码结果必然落在 `[min, max]` 内，解码端不需要再夹一次。

## 生成

```bash
node scripts/quantize-splat.mjs [输入目录] [输出目录]
# 默认都是 public/models
```

行为：

- 只处理扩展名为 `.ply` 且**大于 1 MB** 的文件（小于 1 MB 的当测试样本跳过）
- 解析前先修 NaN / Inf：坏点按 `SAFE = { pos:0, f_dc:0, opacity:-10, scale:-10, rot:[1,0,0,0] }` 替换（即"位置归零、不透明为 0"，视觉上等于删掉）
- 逐字段统计 `min/max` 后量化，body 按 `position | scale | f_dc | rot | opacity` 顺序紧凑写出
- 输出与输入同名、扩展名换 `.bin`

> 已知小问题：脚本顶部定义了 `SIGMA_K = 12`（注释写"区间取中位数 ± 12σ"），但 `rangeOf()` 实际用的是**全量 min/max**，这个常量目前没有生效。对现有五朵花没造成可见问题（离群点不多），但如果换到坏点簇大的模型，min/max 会被少数离群点撑歪整个量程、压低有效精度——那时应当把 `rangeOf()` 改成按分位数裁剪。

## 渲染链路

```text
public/models/<slug>.bin
  → fetch + arrayBuffer
  → parseQuantizedSplat          # src/lib/quantizedSplat.js，出 geometry
  → convertOpenCVToThreeAxes     # OpenCV(x右,y下,z前) → three(x右,y上,z后)
  → applyMinimumScreenSize       # 亚像素高斯放大到 ≥ 1px
  → GaussianSplat                # autoSort 保证前后遮挡
  → WebGPURenderer               # 无 WebGPU 自动回退 WebGL2
```

反量化之后的转换路径与 three 自带的 `GaussianSplatPLYLoader` **完全一致**——两者都调用 `GaussianSplatUtils` 的 `writeCovariance` / `writeColorBytesFromSH0` / `createGaussianSplatGeometry`。所以 `.ply` 与 `.bin` 两条路径渲染出来是同一幅画面，可以互相对照排错。

如果不想走量化，把 `src/data/flowers.js` 的 `model:` 改回 `.ply` 即可，`GaussianSplatStage` 里保留了 PLY 分支。

## 两个必读的坑

### 1. 轴系转换必须是旋转，不能是镜像

```js
// ✗ 绝对不要这样
group.scale.y = -1;   // det = -1，镜像

// ✓ 正确：绕 x 轴 180°
// diag(1, -1, -1)，det = +1
```

镜像会让 `GaussianSplat` 的四边形**绕序翻转**、被背面剔除，表现是**整片空白**——看起来像模型没加载，其实加载了。代码在 `src/lib/gaussianSplat.js` 的 `convertOpenCVToThreeAxes`，它直接改 position 与 covariance 两组 attribute，不是改 transform。

### 2. 亚像素高斯会被能量守恒压到看不见

three 的 `GaussianSplat` 用 `alphaScale = sqrt(detBase / det)` 做能量守恒。SHARP 的高斯常常只有亚像素量级，代进去 α 会趋近 0，结果同样是一片空白。

所以载入后必须把协方差**各向同性地**放大到屏幕 σ 至少 `DEFAULT_MIN_PX = 1.0` 像素（`applyMinimumScreenSize`）。

## 验收口径

换模型或改量化之后，按这个顺序验：

1. `node scripts/quantize-splat.mjs` 输出里每朵花的点数 `n` 与源 PLY 一致（量化不丢点，只丢 NaN/Inf 坏点，日志会写明修补了多少）
2. `.bin` 体积约为 `.ply` 的 30%
3. `npm run build:static` → `out/models/` 里只剩 5 个被 `flowers.js` 引用的 `.bin`，`.ply` 全被剔除
4. `npm run serve:out` 打开 `/flower/<slug>`：能转、没有整片空白、没有花被裁掉一半
5. 构图与旧版一致（主体在竖栏右侧的空场里，没有被文字压住）

第 4、5 条只能靠眼睛，机器测不了——这是唯一需要人工过的一关。

## 仓库体积守则

- `public/models/*.ply` 是**源文件**，`*.bin` 是**站点用的**。两者都进仓库（CI 构建只搬 `.bin`）
- 仓库当前 ≈ 338 MB，大头是 `.ply`。GitHub 单文件硬限 100 MB，63 MB 在限内，不必上 LFS
- 换模型等于在 git 历史里再存一份 63 MB。一年换几次无所谓；**频繁换就把 `.ply` 移出仓库**，只留 `.bin` 与路径，源文件放对象存储
- 不要把 `.ply` / `.bin` 加进 `.gitignore`——CI 构建需要它们
