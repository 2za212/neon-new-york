# 旧战斗与副本的原生场景接入

当前整合分支为 `feat/shanghai-combat-dungeons`，场景基线为远端 `art/shanghai-full-scene@0046e8e`（2026-12-10 上海全城外观与碰撞更新）。旧改动另外保存在 `feat/enemy-test-arena@2191499` 与 `feat/memory-cave-spirit@cf51919`，方便逐项追溯。

从上海网页正常进入即可播放新档住宅序幕。按 Esc 或在队友的街区、修行界面点“菜单”，可进入回收通道、记忆洞窟或敌人试炼场，也可装备、卸下细剑。试炼场的“菜单”里可以选择测试敌人，B 打开四栏功法背包。返回上海后会恢复进入前的位置、装备和功法。地面持剑使用 UE 重定向动作，城市徒手及展翼身法使用上海原生人物和动作。

仍使用工程原有的 `pnpm dev` 启动方式与同一个 ForgeAX 原生画布。快速入口为 `?play=enemy-arena`、`?play=dungeon-1`、`?play=memory-cave`；`?play=memory-cave-boss` 可直接检查虚空岛神念战。

`session.js` 是上海宿主可调用的控制层。`legacy/` 保留 Three 的向量、几何、骨架、动画混合与玩法计算，不创建 WebGLRenderer、旧城市入口、iframe 或第二条帧循环。实际画面由 `bridge.ts` 转换成 ForgeAX 原生实体；角色、动作、贴图和声音由 `actors.ts` 按 GUID 读取。

来源为已保存的旧分支 `2191499`（敌人战斗）与 `cf51919`（记忆洞窟神念）。合并保留了敌人分支的监工体型/外观、真实虹吸插槽、障碍裁剪、闪避距离、挥剑音效和水火剑气；加入神念六招、返心珠近身反击、全岛仪式伤害及对应状态/提示。旧 `nyc-game.js` 的副本输入、相机和流程装配已抽到门面，没有作为入口执行。

```js
const session = createTransferredSession({canvas, actors, world, assets, onExit, onPause});
await session.enter('dungeon');
// 宿主每帧：
session.tick(dt, {realDt, advance: !paused});
if (session.scene) bridge.sync(session.scene, session.camera);
// 退出后暂停桥并恢复上海的现场与相机：
bridge.suspend();
```

`enter` 支持 `practice`、`dungeon`、`memory-cave` 和调试入口 `memory-cave-boss`。别名 `enemy-arena`/`arena`、`dungeon-1` 也可用。练习场可通过 `enter('practice', {enemyType:'Overseer'})` 指定敌人。`init()` 可提前预热；默认第一次 `enter` 才载入全部角色动作。

门面还提供 `leave()`、`retry()`、`setPaused(bool)`、`setWeapon(null|'rapier')`、`interact()`、`investigate()`、`getState()` 和 `dispose()`。`scene`、`camera`、`avatar`、`arena`、`motor`、`combat`、`equipment`、`artLoadout` 为实时 getter；洞窟切区会在一帧内更换 world/motor/combat，宿主每帧读取，不要缓存。`onWorldChanged` 可监听地图切换。

装备与四栏功法属于 session，会跨重试、退出和再次进入保留。洞窟重试沿用原检查点，暂停菜单中的“重新探索”可重置整段探索。退出时 `onExit` 提供 `{reason, destination, state, weapon, loadout}`；洞窟的旧纽约坐标只作为剧情目的地信息，上海宿主应恢复自己的返回点或显式映射目的地。

进入前宿主暂停上海原控制器、存下位置和相机。session 活跃时独占键鼠/触屏：WASD 移动、Shift 奔跑、空格跳跃、Ctrl+方向闪避、左键攻击、1–4 或 Q/E/R 使用已装备栏位、B 功法背包、F 洞窟调查/打坐、E 交互。退出时输入监听被卸除；暂停、失焦和隐藏页面会清空输入与冲击反馈。整个附加界面由独立 host 托管，旧查询限定在该 host 内。

`legacy/native-assets.js` 统一提供资源注入，接受 `loadGLTF`、`loadJSON`、`loadTexture`、`loadAudio` 与可选 `preload`。这里没有 URL 或网络备用路径。`getState().assets` 返回缺失资源诊断。材质的 PMREM 和掌风的后台捕获仅在显式传入 Three WebGLRenderer 时才会执行；当前门面始终传入 null，由原生材质/环境光完成呈现。

`getState().arena` 保留副本阶段、供电状态、洞窟雾/遮黑/检查点、神念招式、敌人血量与特效数据。`camera` 是已应用临时冲击和洞窟震动的展示相机，技能瞄准使用独立的 `aimCamera`，两者都只有数学状态。

本目录的回归检查：

```sh
node --test shanghai/transferred/session.test.mjs shanghai/transferred/legacy/*.test.mjs shanghai/transferred/legacy/enemy-system/*.test.mjs
```

目前涵盖 229 项流程、碰撞、攻击判定、元素剑气、六招神念和生命周期检查。原生画面的验收记录如下。

2026-12-10 整合验收：工程 206 项测试与上述 229 项逻辑检查通过，正式原生构建通过。输入流程已记录三段挥剑、Q/E/R、水火剑气、实际敌人扣血、暂停、上海回程、回收通道重试和洞窟入口；最后用 `scripts/transferred-boss-playthrough.mjs` 对修复后的蒙皮材质和光照交接复测，28 步通过，1280×720 / 1280×600 均已采图，浏览器 console/page 错误均为 0。副本各关卡的完整通关状态由逻辑回归覆盖。本地实机证据位于 `artifacts/play/scripts/transferred-boss-playthrough/`。

2026-12-11 使用 `scripts/merged-scene-regression.mjs` 完成了 107 步本地硬件渲染验收。覆盖住宅序幕、持剑展翼与卸剑、试炼场六种敌人的切换、五门功法连续施放、穿过白雾换房和无敌尊上的涤魂潮。两个验收尺寸均通过布局检查。截图与报告保存在 `artifacts/play/scripts/merged-scene-regression/`。同期通过 215 项工程测试和 229 项玩法测试。
