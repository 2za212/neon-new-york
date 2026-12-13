# 赛博修仙传 · 上海篇 09 交接

2026 年 12 月 13 日　|　万家灯火 09 与虚空岛战斗第 34 版　|　内部试玩

**接手从 `feat/shanghai-combat-dungeons` 的远端最新提交开始。** 上海篇的改动在 `4170f74`，队友的战斗和说明在 `df437c2`、`2714860`，双方合并代码在 `26074605d1553b45a03540fb29e1df70be2cdb15`。后续从包含该合并的提交继续。旧的增量包和 Windows 试玩包对应合并前的版本，请勿覆盖新工作区。

## 给接手 AI 的第一条指令

> 在 `2za212/neon-new-york` 的 `feat/shanghai-combat-dungeons` 分支接手《赛博修仙传 · 上海篇》。先读根目录 AGENTS.md、本交接和 docs/虚空岛战斗交接.md。核对远端、未提交改动、合并提交和 LFS 文件。保留虚空岛第 34 版与上海主线的两个入口、输入和存档逻辑。优先重测住宅出门、夜市首次可操作和跨区飞行，提交优化前后同机同路线的耗时与最长帧证据。美术按体素、赛博朋克、现代上海和修仙主题统一，至少对照东街、西街、分岔口及空中视角，保留七街夜市作参照。禁止靠遮挡加载、减少可游玩范围或只调夜市来改善指标。先定位一项瓶颈再做可验证的小改动。改共享模块后回归上海进出副本和独立虚空岛。交付时列出提交、验证、实机图、回退点和未解决问题。

[项目约定](../../AGENTS.md) · [根目录玩法与调试](../../README.md) · [虚空岛战斗第 34 版交接](../虚空岛战斗交接.md) · [重建 Windows 试玩包](../../tools/windows/README.md)

## 先确认拿到同一份工程

需要有仓库访问权的 Git 账号、Git LFS、Node.js 24。验证环境用 Node 24.18.0、pnpm 12.15.0、ForgeaX 0.4.19。目录根部有 `forge.json` 和 `package.json`。本次合并时共 207 个 LFS 文件，约 3.51 GB，上海 09 涉及其中 20 个模型，约 351 MB。下载仓库的源代码 ZIP 可能只有指针。

首次克隆在工程外执行。下文命令按 PowerShell 编写。

```powershell
git lfs install
git clone --single-branch --branch feat/shanghai-combat-dungeons https://github.com/2za212/neon-new-york.git shanghai-combat-dungeons
Set-Location shanghai-combat-dungeons
```

已有工程先运行 `git status -sb` 和 `git remote get-url origin`。保留本地修改。如果已有分叉或有未提交的工作，使用独立目录克隆或先将工作保存在自己的分支。确认工作区干净且已有整合分支，再执行以下命令。

```powershell
git lfs install
git switch feat/shanghai-combat-dungeons
if ($LASTEXITCODE) { throw '请检查工程目录和整合分支' }
git pull --ff-only origin feat/shanghai-combat-dungeons
if ($LASTEXITCODE) { throw '本地和远端有分叉或拉取失败，请保留本地提交并核对' }
```

两种方式完成后都执行以下核验。判断标准为本地 HEAD 与此刻远端一致，并包含这次合并。后续队友推新版本时仍然有效。

```powershell
$branch = 'feat/shanghai-combat-dungeons'
git lfs pull
if ($LASTEXITCODE) { throw '拉取模型失败' }
git lfs fsck --objects HEAD
if ($LASTEXITCODE) { throw '模型缺失或损坏' }
git lfs fsck --pointers HEAD
if ($LASTEXITCODE) { throw 'LFS 指针异常' }
$remote = git ls-remote --exit-code origin "refs/heads/$branch"
if ($LASTEXITCODE -or !$remote) { throw '请核对远端和仓库权限' }
if ((git rev-parse HEAD) -ne ($remote -split '\s+')[0]) { throw '本地和远端版本不一致' }
git merge-base --is-ancestor 26074605d1553b45a03540fb29e1df70be2cdb15 HEAD
if ($LASTEXITCODE) { throw '未找到双方合并提交，请检查分支或补全浅克隆历史' }
git log -1 --oneline
git status -sb
```

## 构建和进入

```powershell
npx --yes pnpm@12.15.0 install --frozen-lockfile
npm run build
npm run preview
```

构建脚本会生成 `shanghai/generated-cel/`。仅执行测试时也可先运行 `node scripts/prepare-cel-shaders.mjs`。改动后重建预览，开发时也可运行 `npm run dev` 并使用它输出的地址。预览的默认地址如下。

| 检查位置 | 入口和动作 |
|---|---|
| 主线 | [上海住宅](http://localhost:8943/) → 起身探索 → 穿过客厅下楼 → 单元门 → 七街大厦电梯 → 天台坐垫。觉醒后用「身法」起飞，在开阔屋顶「收起」。 |
| 自由步行 | [直达夜市](http://localhost:8943/?walk=market)，WASD 移动，V 切换视角。检查可操作前落脚点和附近建筑是否就绪。 |
| 上海与战斗切换 | [敌人试炼场](http://localhost:8943/?play=enemy-arena) 和 [主工程虚空岛](http://localhost:8943/?play=memory-cave-boss)，按 Esc 返回上海，检查场景、光照、按键和玩家位置。 |
| 独立战斗 | [虚空岛首领战](http://localhost:8943/?play=combat-lab&scene=memory-cave-boss)，使用原角色和 HUD，单独核验战斗，不会加载整座上海。 |

推荐用支持 WebGPU 且开启硬件加速的浏览器。同一浏览器配置、主机名和端口下才共享原存档。请用独立测试配置测新档，避免清理玩家存档。

## 本轮整合内容与边界

- `shanghai/runtime.ts` 先判断战斗调试场入口。进入上海时按需载入城市模块、画质选项和网格读取器。调试场保留队友的独立入口，退出时分别清理各自资源。
- `shanghai/transferred/session.js`、`runtime.ts`、`bridge.ts` 和 `legacy/nyc-controls.js` 串起上海与副本。主场景切换在有帧回执的宿主上等待连续就绪的画面，再放开操作。保留队友的蓄势镜头、战斗恢复和重新锁定视角时的反击输入。若出现能动却黑屏、不能施法或回城后光照错误，优先查这一组。
- `shanghai/transferred/materials.ts` 与 `transferred-surface.wgsl` 要成对修改。第 34 版保留 `island-jade` 到 `seal-storm` 的编号 53 至 56。上海问星台 `observatory` 分到 57，继续走实体材质。绑定在 `legacy/enemy-system/arena-world.js`，场景搭建见同目录 `tide-terrace.js`。后续新增材质时检查编号、着色器分支和材质基底，避免两个场景套到同一效果。
- 09 的城市数据含 3,951 块橱窗面板，覆盖 129 个街块，1,561 个雨篷覆盖 124 个街块。新增 116 条短途路线和 314 个街边人物点位，涉及 91 个街块、38 组双人点位。这是场景数据统计，同时出现在画面上的人数随距离和调度变化。

## 下一轮按什么顺序改

玩家反馈集中在进场慢、飞行卡顿，以及夜市以外街区的观感。以下路径均相对 `shanghai/`，验收要求是给下一轮的建议。

| 优先级 | 现象和排查位置 | 怎么判断改动有用 |
|---|---|---|
| P0 首次可操作 | `native-render.ts`、`first-access.ts`、`market-arrival.js`、`play.js`。09 夜市跟踪中首街块约 8.86 秒，渲染就绪约 23.34 秒。先把资源读取、管线准备、缺对象和等可见帧分开计时。 | 新档、读档、直达夜市、同页重载分别测。记录按键生效和首帧时间。人物出现时脚下有地、附近有建筑，不能先放行再补地面。 |
| P0 飞行长帧 | `flight-stream.ts`、`district-read-ahead.ts`、`city-mesh-reader.ts`、`district-trim.worker.ts`、`air-detail.ts`、`street-detail-stream.ts`。先看爬升与减速时分块解码、主线程提交、细节切换和回收是否撞在一起。 | 测起飞、爬升、跨区、掉头、返程、减速和落地。列每段 P95/P99、最长帧、超 50 毫秒帧数和代理停留时间。检查脚下缺块、近景缺失、掉头回补和落地穿插。 |
| P1 全城识别度 | `gallery-bays.ts`、`roof-lights.ts`、`facade.wgsl`、`district-trim.wgsl`、`night-sky.ts`、`sky-air.wgsl`。先处理重复的「星河百货」横牌和远处楼顶轮廓雷同。 | 同一机位对比商街、住宅、江岸和高空。近看能分出店面用途，中景能辨街区，远景保留上海地标和明暗层次。同步看绘制与帧耗时。 |
| P1 道路与穿帮 | `road-junctions.json`、`walkable.wgsl`、`city-ground.js` 以及对应烘焙脚本。先复现 77 号岔路材质接缝、100 号西街桥下竖杆。 | 沿缝双向步行，切换 V 视角再从空中接近。检查模型、碰撞与高度，保留修复前后同角度截图。 |
| P1 NPC 与车流 | `walkers.js`、`traffic.js`、`sidewalk-life.json`、`street-walker-mesh.ts` 和 `scripts/bake-sidewalks.mjs`（项目根目录下）。支路仍有空段。 | 走东街和西街，检查站位、穿墙、路口让行、突然消失及远近切换。优先补空段与行为差异，控制可见人数和更新成本。 |

建议同一显卡、画质、分辨率和路线各测至少三次，冷缓存与热缓存分开，记录中位数和最差一次。对照时关掉录像。不要直接编辑 `dist/`、`.forgeax/`、生成的材质或导入缓存。模型与元数据一起维护，保留原 GUID。`scripts/bake-sidewalks.mjs` 可用 `SIDEWALKS_OUT` 指向临时文件后对比，避免直接覆盖已有数据。

## 09 合并前基线

[机器可读记录](baseline.json) 来自 `4170f74` 对应的上海 09 实机。路线 `home,city,views,flight,ramble,sidewalks` 共 131 步，43 个取景点、73 张截图。WebGPU 硬件后端，1280 × 720、自动画质，开启完整场景。08 和 09 在同机各采一轮，仅供定位。下表不代表合并后的性能，也无法据此保证所有设备达到 60 FPS。

| 观察项 | 08 | 09 |
|---|---:|---:|
| 从单元门到可操作 | 18.27 秒 | 8.65 秒 |
| 直达夜市打开页面到可操作 | 29.94 秒 | 23.68 秒 |
| 屋顶场景切换 | 18.11 秒 | 13.43 秒 |
| 五段飞行总帧数除以总时长 | 59.6 FPS | 60.1 FPS |
| 飞行最慢一帧 | 72.9 毫秒 | 59.9 毫秒 |
| 飞行超过 50 毫秒的帧 | 2 | 2 |

09 五段飞行合计 22.74 秒，长帧出现在爬升与减速。到云边检查点累计 36 帧使用过代理，约 681 毫秒，脚下缺块和近景不完整计数均为 0。平均帧率掩盖了偶发卡顿。夜市加载和街景一致性仍需继续优化，当前属于内部试玩阶段。

| 09 原始实机取景 | 对照重点 |
|---|---|
| [44 餐饮街](44-food.png) · [77 东侧岔路](77-junction-east.png) | 商铺重复、路面拼接和夜间层次 |
| [83 江岸天际线](83-pearl-skyline.png) · [85 飞行](85-city-flight.png) | 近中远景分离、地标和跨区连续性 |
| [99 东街](99-east-radio.png) · [100 西街](100-west-shift.png) | 步行视角、NPC 分布、桥下竖杆及路侧细节 |

## 如何复测

在工程根目录运行，需要 WebGPU 硬件后端和项目使用的 ForgeaX 浏览器环境。若未全局安装 pnpm，使用 `npx --yes pnpm@12.15.0` 代替下方的 `pnpm`。每条命令成功后再继续。先按上文安装依赖并生成着色器。

```powershell
pnpm exec tsc --noEmit
pnpm exec forgeax project check --json
pnpm exec forgeax project test --json
node --test shanghai/transferred/legacy/nyc-combat.test.mjs shanghai/transferred/legacy/nyc-rapier-afterimages.test.mjs shanghai/transferred/legacy/enemy-system/impact-audio.test.mjs
```

以下使用项目构建时相同的两个预加载模块。按 `AGENTS.md` 每次只运行一条完整的试玩命令，等待其结束。按需选择范围。

```powershell
$env:NODE_OPTIONS = '--max-old-space-size=8192'
$env:FORGEAX_EXECUTION_WORKERS = '{"engine":false,"render":false,"kernels":false}'
$fx = @('--import','./scripts/forgeax-texture-preview-observation.mjs','--import','./scripts/forgeax-material-program-prewarm.mjs','node_modules/@forgeax/engine/dist/bin/forgeax.mjs')

# 住宅、主工程虚空岛和返回上海、跨区飞行
$env:SHANGHAI_ROUTE = 'home,island,flight'
node @fx project play scripts/tide-delivery.mjs --backend hardware --headless true --timeout-ms 1800000 --json

# 09 基线全路线，包括夜市重载、非核心街区、东街和西街
$env:SHANGHAI_ROUTE = 'home,city,views,flight,ramble,sidewalks'
node @fx project play scripts/tide-delivery.mjs --backend hardware --headless true --timeout-ms 3400000 --json
Remove-Item Env:SHANGHAI_ROUTE

# 独立虚空岛的专项及完整测试
node @fx project play scripts/island-duel-play.mjs --backend hardware --headless true --timeout-ms 1450000 --json
node @fx project play scripts/island-complete-play.mjs --backend hardware --headless true --timeout-ms 1450000 --json
```

每次完成后先保存当次 `artifacts/play/scripts/tide-delivery/` 下的 `play.json`、`route.json`、`flight.json` 和报告列出的实机截图，再跑下一组。命令退出码、断言、控制台和实际画面一起核验。同目录可能留有旧图。单跑 `flight` 时检查飞行各段及检查点，`ramble` 看直达夜市与重载，`sidewalks` 看东西街。战斗报告在对应脚本同名目录。验收使用项目指定的浏览器实例。

## 本次合并后的复核

- 整合提交 `2607460` 通过 TypeScript、ForgeaX 工程检查、105 个测试文件的 594 项测试及 70 项独立 Node 战斗测试。LFS 对象与指针校验均通过。
- 上海 `home,island,flight` 实机回归通过，86 步、22 张截图。主线走到单元门外，巨灵形成后返回上海，再进问星台并回城。飞行路线最远偏离起点约 560 米。到云边的脚下缺块与近景不完整计数均为 0。此次显示帧间隔分布与 09 采样不同，不能直接据此推算玩家设备的性能提升。[合并实测摘要](merged-check.json) · [虚空岛](merged-09-02-native-spirit-complete.png) · [问星台](merged-11-04-native-practice-after-spirit.png) · [跨区飞行](merged-14-city-flight.png)
- `island-duel-play.mjs` 独立入口通过 500 步、12 张截图，检查了反珠、追击、锁腕和破印等行为。[独立战斗实机图](merged-duel-jade.png)。两次硬件回归均无控制台错误、页面错误、输入或布局告警。
- 这次合并复核覆盖上述两条路线。全城取景、夜市重载、东西街步行的整套数据来自合并前的 09。合并后未重新跑全路线和 `island-complete-play.mjs`，也未覆盖所有硬件、全流程通关或发行验收。
