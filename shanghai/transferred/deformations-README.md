# CPU 顶点变形与原生片元输入

`deformTransferredGeometry(material, geometry, node, camera, {instanceIndex})` 可直接作为 `createNativeBridge` 的 `customDeformGeometry`。`classifyTransferredVertex(material)` 按真实顶点源码分类；未知变形抛 `native-vertex-contract-unresolved`。`identity`、`native-skin`、`bridge-owned` 不复制几何。所有其余输出复制改动的属性，不改变源顶点、原动画或玩法数据。

Shader 的几何位置仍为节点局部位置；原 GLSL 跳过 modelMatrix 的世界空间顶点已乘逆矩阵补偿，所以桥继续使用原 node.matrixWorld。骨骼蒙皮由原生 actor 管理，不在 CPU 再蒙皮一次。

## 原生 Surface 读取通道

未列出的通道沿用原始 geometry；uv0 保留原来的 UV，只有下述三类桥接 contract 例外。颜色中的数据可超出 0–1，均为原始物理量，不可在片元前夹紧，也不可额外乘作普通颜色。

- telegraph：uv0 为已扩展后的米制 `(floorPoint.x, floorPoint.z)`，原生片元可直接用 `p=input.uv0` 判断圆形、锥形或直线范围。
- stroke：uv0 为 `(0, (stroke.x+1)/2)`，原生片元的 `q.y=2*uv0.y-1` 即原 `across`；宽度已在 CPU 展开，强度在 vertexColor.a。
- field：uv0 为原单位圆网格 normalized `position.xz`。

| 顶点族 | uv1 | vertexColor RGBA |
| --- | --- | --- |
| elemental-wave | `(crest, flow)` | `(fromCaster.x, fromCaster.y, remainingRange, 1)` |
| sword-trail | 原值 | 原 RGB，A 为逐顶点 `fade` |
| cave-shaft | `(eyeDepth, 0)` | 原值 |
| cave-mist | `(eyeDepth, planeGap)` | `(worldY, 1, 1, 1)` |
| thunder-spread | 原值 | `(tint.r, tint.g, tint.b, strength)` |
| spirit-current | `(stream, 0)` | 原值 |
| spirit-flame | `(h, theta)` | 原值 |
| avatar-mist-banks | `(cloud.z, 0)`，即原 `seed` varying | 原值 |
| rite-lightning | `(edgeSide, light)` | 原值 |
| rift-cinders | 原值 | 原 HDR `vTint`，A=1 |
| field（桥直接处理） | `(kind, age)` | `(progress, radius, 1, 1)` |
| 各点粒子族 | `(gl_PointSize 像素值, 0)` | `(主 varying, 次 varying, 0, 1)`，见下表 |

elemental-wave 的三个颜色数据精确对应原 vertex shader：

```text
forward        = dot(deformedLocalPosition, rangeDirection)
fromCaster.x   = forward - casterFront
fromCaster.y   = dot(deformedLocalPosition, sideDirection) - casterSide
remainingRange = rangeLeft - forward
```

全部为米制，**没有归一化**。`crest` 是原水/火平方波峰强度，`flow` 是带时间的相位。原 UV 和 `authored/spread/casterHalfWidth` 等 uniform 仍由片元材质读取。这样可以保留原先人体避让、左右翼、最大射程及溶边裁剪，不能用完整亮矩形代替。

field 的 uv0 特别改为原圆形网格的 normalized `position.xz`；native Instances 的 scale 仍提供实际半径，`vertexColor.g` 同时保留米制半径供花纹按米计算。

| 点粒子族 | vertexColor.r | vertexColor.g |
| --- | --- | --- |
| avatar-currents | 原 `opacity`，已含 uFade/uForm/phase 包络 | 原 `bright = seed.z + .25*uCharge` |
| rite-splash | `f = 1-smoothstep(.10,1,p)` | 0 |
| rite-hand-dust | 原 `glow`，已含 breakup 包络及闪动 | 0 |
| rite-clasp-blast | 原 `light`，已含 age 包络 | 0 |
| rite-tide-spray | 原 `v`，已含 rise/fall；片元仍乘 opacity uniform | 0 |
| rite-ward-fragments | 原 `opacity`，已含 p 包络 | 0 |

点的 uv1.x 已计算旧 shader 的逐点深度及 clamp 范围；节点 `userData.nativePointSize=1`、`nativePointSizeUnits='pixels'` 让原生 Points 保持该像素径，原生片元自行使用点的局部坐标替代 gl_PointCoord。

## 形状覆盖

现有 CPU 变形包括水火波浪、剑拖尾、洞窟光束和雾距离、气压流/地面流、冲掌壳/水幕、可读冲击前沿、雷印展宽、蓄力汇流、火苗、环状冲击、巨灵电流/纱帘/手部雾、种芯冠流、种子爆点、手掌溃散、合掌爆屑、覆岛血潮与飞沫、护种碎片、雷电线展宽、逆升余烬及随相机天空。

Mesh+InstancedBufferGeometry 的巨灵雾与逆升余烬会将各实例结果合并为一份 native mesh，避免每个雾团/余烬新建一条 draw。普通 InstancedMesh 仍用原生 Instances；需要不同 fieldData/instanceColor 的实例分别烘焙其必要的顶点通道。

屏幕截图采样、完整屏幕后处理和 fog mask 不属于顶点变形接口；由宿主原生渲染路径实现，不能在此创建 Three renderer、RenderTarget 或第二画布。
