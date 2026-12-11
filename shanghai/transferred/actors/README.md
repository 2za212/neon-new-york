# 迁入的原生角色资产

此目录是复制后的作者源，旧工程 `D:/zaohua/enemy-combat-web` 与 UE 工程保持只读。`*.meta.json` 由 ForgeAX 的 `asset import` 生成，资源身份由其中的 GUID 管理；`../assets-ids.ts` 仅是这些 Meta 的 TypeScript 查询索引。运行时通过 `assets.load(guid, kind)` 加载，未使用旧 URL、`fetch`、GLTFLoader 或 Three WebGLRenderer。

- `player.glb` 使用上海场景 `shanghai/actors/resident.glb` 的 45,668 个三角面，保留 UE 玩家原本的 80 骨和全部 52 段动画，构建产物约 16.1 MB。16 个方向走跑源样本都保留，控制器使用其中的 4 个走路与 4 个奔跑样本。原网格父节点名 `PlayerRig_0` 与手骨名称保留，细剑和技能通知继续使用原来的插槽。
- 六份敌人 GLB：原二进制直接复制，共 46 段动画，约 66.1 MB。雷蛛局部正面 +Z，其余五种 -Z；原 `enemy-manifest.json` 中的模型子层偏移继续把可见正面统一为 AI +Z。
- `sword.glb`、`sword-preview.glb`：握持细剑和旧功法的静态剑；握持偏移、手骨与剑刃采样数据保留在 `rapier-blendspace.json`、`rapier-events.json`。
- `effects/`：原 UE 特效用到的 11 张贴图、挥剑音频和圆形斩击网格，均各有原生 Meta/GUID。

可复现步骤（在主工程根目录执行）：

```powershell
node shanghai/transferred/merge-player.mjs D:/zaohua/enemy-combat-web shanghai/transferred/actors/player.glb
pnpm exec forgeax asset import --path shanghai/transferred/actors/player.glb --json
# 新复制的每份 GLB、PNG、WAV 均执行一次 asset import，保留生成的 Meta。
node shanghai/transferred/generate-actor-ids.mjs
```

生成器从 `character-motion/ue-voxel` 和 `character-motion/ue-rapier` 复制动画的原始采样数据，并检查上海人体的材质、调色板、骨骼层级、局部变换和逆绑定矩阵。它沿用上海网格的权重、硬边法线、切线、UV 及索引，在绑定姿态中将顶点 Y 对齐原 UE 人体的脚底与头顶。当前模型的最大对齐量为 7.5 毫米，角色缩放、右手插槽和跳跃采样仍基于相同的骨骼与高度。要仅生成比较用候选，将输出路径换成 `artifacts/player-optimization/player.glb`。

`createNativeActorLoader(world, assets)` 返回 `loadGLTF`、`loadJSON`、`loadTexture`、`loadTextureAsync`、`loadAudio`、`syncActor`、`releaseActor` 与 `dispose`。初始化先 `await loader.preload()`，再把加载器注入旧控制器；`loadTexture` 随后同步返回包含 `nativeTextureHandle` 的 CPU 纹理代理。JSON 为源码导入的数据，音频字节来自原生 audio 资产。

模型加载返回的 `Object3D/Bone/SkinnedMesh` 只用于 CPU 姿态、包围盒、握剑、剑刃轨迹和残影采样。每个 clone 首次 `syncActor` 时独立实例化原生 scene；随后把根的世界变换与关节局部姿态写回原生实体。骨架逆绑定矩阵和几何属性来自已加载的原生资产，实际绘制始终由原生 skin 完成。挂在手骨上的剑是独立原生场景，使用独立节点路径空间。

神念可复用 Nemesis 代理并使用 `47 / 1.8` 的外层缩放。调用 `loader.setMaterialResolver(bridge.resolveMaterial)` 后，CPU 模型上的 ShaderMaterial 覆盖会写入同一原生 skinned 实体的 MeshRenderer；每帧重解材质允许半身裁切与溶解参数变化，未复制皮肤网格。

此目录完成的是资产和姿态适配。完整上海玩法、原生 shader、桥接渲染和副本入口由上层模块接入；单元测试不能代替最终原生场景的实机验收。
