# 项目2 · 赛博朋克上海（角色战斗与副本整合版）

团队仓库 `2za212/neon-new-york` 的 `feat/shanghai-combat-dungeons` 分支包含上海网页场景、UE 重定向角色动作、敌人试炼场和洞窟副本。分支根目录就是游戏工程。玩家从七街里住宅醒来，在七街大厦天台修炼、觉醒灵根，穿行黄浦江两岸，沿陈岑下江或东岸勘察路线修到金丹。

**[上海篇 09 · 接手说明与实测基线](docs/shanghai-09/README.md)**　包含分支核对、入口、当前瓶颈、六张同版实机图、下轮任务和给接手 AI 的指令。

**[虚空岛战斗交接 · 第 34 版](docs/虚空岛战斗交接.md)**　包含队友拉取方式、正式首领入口、改动位置、回归命令和后续优化顺序。

## 第一次拉取

安装 Git、Git LFS 和 Node.js 24。以下命令将整合版放入独立的 `shanghai-combat-dungeons` 目录。

```sh
git lfs install
git clone --single-branch --branch feat/shanghai-combat-dungeons https://github.com/2za212/neon-new-york.git shanghai-combat-dungeons
cd shanghai-combat-dungeons
git lfs pull
```

以后在这个目录运行 `git pull --ff-only` 即可更新。场景模型使用 Git LFS。看到模型文件只有几行文本时，在项目目录重新运行 `git lfs pull`。

## 构建和试玩

工程锁定 pnpm 12.15.0 与 ForgeaX 0.4.19。以下为首次启动命令。

```sh
npx --yes pnpm@12.15.0 install --frozen-lockfile
npm run build
npm run preview
```

预览服务启动后可选择以下本机入口。

- 新档从七街里 201 室的住宅序幕开始。[上海主场景](http://localhost:8943/)
- 自由步行与街景检查。[直达七街夜市](http://localhost:8943/?walk=market)
- 直接进场试招，按 Esc 可以选择敌人，按 B 打开功法背包。[敌人试炼场](http://localhost:8943/?play=enemy-arena)

在主场景点击「起身探索」后，用 WASD 走出卧室，穿过客厅后下到一楼，继续前进走出单元门。沿小地图步行到七街大厦，按 E 乘外梯上楼。走到天台坐垫上就会入定。天地异象出现后，角色觉醒灵根，进入炼气前期。Shift 可奔跑。J 是基础攻击，Q 是绝技，K 是身法，M 打开全城线路。点「探索」查看角色正前方 90°、100 米内的秘境入口。选择入口可追踪距离，觉醒后走到光门旁按 E 进入。击败每只怪物即获得修为，离开副本后回到同一入口，可再次挑战。存档保存在当前浏览器与端口下。

## 独立战斗调试

### 记忆洞窟 · 虚空岛原版战斗

[直达原版首领岛](http://localhost:8943/?play=combat-lab&scene=memory-cave-boss) · [从洞窟入口进入](http://localhost:8943/?play=combat-lab&scene=memory-cave)

先按上方步骤构建并运行 `npm run preview`。以下入口都使用默认端口 8943，端口变动时以终端地址为准，保留查询参数。首次进岛出现「法相凝聚中」时，首招计时会等材质准备完成。

两条路线共用副本的角色、伤害判定、功法背包与首领逻辑。按 Shift + W 跑入岛心，沿用原存档的技能栏。虚空岛沿用原有岛面碰撞和六种首领招式。开场面向返心珠，临身时按鼠标左键击回。徒手 Q 破冰、E 引雷，收招前 190 毫秒可预输入下一招。Ctrl 加方向键可在出手后闪避。菜单可切换细剑。

镇灵印有两条反击路线。连续击回开场两颗返心珠后，在尊上半血以上时等他抬掌。默认栏位下，按 4 引雷截掌再按 R 追击，或站住等掌印锁定，按住 A 或 D 再按 Ctrl 离开落点。后者会把掌根扣在金纹中 3.25 秒，靠近用 Q 接 E 破甲。持细剑时用水火，徒手时用冰雷。看到起跳提示按空格越过抽臂横扫。破甲后该掌本局不会再出现。过早移开或留在落点内无法锁腕。

破腕后优先接血海覆岛。沿脚下金纹跑向金环，停留 0.72 秒即可结印，印成后可以离开。也可在浪落时留在环内保命。想反击就等金印亮起，在冲击结束前用破冰或水剑气（默认 Q）借潮攻心，浪退后按 R 追击。

引雷截掌后先躲过三叩星阵，再应对寂灭合掌。亲身触碰第一颗紫红火种，之后可跑向其余火种，也可按 Q 引动 15.5 米内最近的一颗。一次出招只能引动一颗，细剑连续三段仍追踪同一颗。每颗抵达心口都造成伤害，全部命中后护法撤退，按 R 追击。两种大招破绽均持续 2.2 秒。换过栏位时按实际功法提示操作。

首领面板初始为 30000，降到 15000 和 7500 时分别进入震怒和燃魂（内部气血为 300、150、75）。变招从下一招开始，保留已出现的预警。怒后收招更快，燃魂时独立星阵会多一次余震。两次大招之间至少穿插两轮普通招式。

若首轮没有打出双珠反击，留意接下来的涤魂潮。每枚灵火独立起浪。神念、震怒和燃魂分别出两、三、四波。听到双音或看到起跳提示时按空格。最后一波结束后有 1.25 秒集中破火的机会，击碎本轮任一灵火可反噬 32 点内部气血（面板 3200），随后 1.8 秒内可用瞬斩追击。也可以在两波之间提早打碎已暴露的灵火，截断余波。

岛上点按功法会在近敌、当前招式目标和尊上心口之间选择，长按瞄准保留手动落点。落地前短按可保留一次输入。为应对临身的潮头而在雷术生效前中断，会返还 20 点灵力和本次冷却。通过调试场进入时，战后可按 Enter 带当前装备再战，也可在胜利后走到岛心传送阵按 F 返回场景选择。

[表现代码](shanghai/transferred/legacy/enemy-system/island-feedback.js) · [锁腕判定与实战测试](shanghai/transferred/__tests__/island-wrist.test.js) · [镇灵印实机验证](scripts/island-duel-play.mjs) · [血海、合掌及转段实机验证](scripts/island-rites-play.mjs) · [越潮、破火及追击实机验证](scripts/island-surge-play.mjs)

用 `pnpm exec forgeax project play scripts/island-complete-play.mjs --backend hardware --headless true --timeout-ms 1450000 --json` 检查完整流程。脚本从调试场用实际按键跑两种武器的涤魂潮、败阵重试、合掌救场、破腕逆潮、胜利结算及传送回场景选择。

### 独立试验 · 镜湖问道

[进入镜湖问道](http://localhost:8943/?play=combat-lab&scene=ascent)（使用其他端口时保留查询参数）。本地调试场独立运行，原有副本、存档和「蚀日天阙」均可保留。

* **破印**　WASD 移位。站到场地左半边锁定乾印，站到右半边锁定坤印。按下左键或 J 立即出一剑，持续按住每 0.72 秒自动齐发。聚满七剑需 0.48 秒，屏幕下方七颗菱形亮金时松手威力更大。出手后换侧不会更改已发飞剑的目标。
* **登天**　二印破开后镜湖下沉，沿跨山石桥穿过悬空道宫。空格切换御剑高度，升空避过水劫，下降避开天罗。山影锁定后侧移或用右键、Shift 遁出。遇到袖里乾坤时穿过中线，到未染红的一侧。每破一境回复 12 点气血。
* **渡劫**　九霄雷劫蓄势时暂停自动齐发，继续按住可保留剑阵。雷落前的 0.65 秒，松开已聚起四剑以上的剑阵即可引雷反击。来不及蓄剑时可用遁形躲开。剑意满时按 Q 放出万剑归宗。
* **操作**　Esc 暂停，R 重开。触屏使用左侧摇杆和右侧招式按钮。

[战斗状态与判定](shanghai/ascent/trial.ts) · [道君法相](shanghai/ascent/immortal.ts) · [剑阵与御剑](shanghai/ascent/swords.ts) · [场景与云海](shanghai/ascent/realm.ts) · [悬山道宫](shanghai/ascent/heights.ts) · [招式表现](shanghai/ascent/rituals.ts) · [判定测试](shanghai/__tests__/ascent.test.ts) · [实机检查脚本](scripts/ascent-play.mjs)

### 虚空岛 · 蚀日天阙

[进入无相镇守战](http://localhost:8943/?play=combat-lab&scene=eclipse)（启动其他端口时保留查询参数）。这场战斗独立使用新角色、镜头和战斗规则，不读写主线存档。以 WASD 或方向键移动，按住左键或 J 连斩，空格、Shift 或右键按移动方向闪避。原地闪避会往场地内侧横移。贴近命中时机触发瞬闪，下一次连斩立即打出强化反击。击破金色架势条后，首领有 3 秒易伤。能量满时用 Q 释放归墟。Esc 暂停，R 重开。触屏可使用左侧摇杆与右下角招式按钮。

战斗状态和判定在 [duel.ts](shanghai/eclipse/duel.ts)，岛面和天幕在 [sky.ts](shanghai/eclipse/sky.ts)，巨像和角色在 [guardian.ts](shanghai/eclipse/guardian.ts) 与 [hero.ts](shanghai/eclipse/hero.ts)。[实机脚本](scripts/eclipse-play.mjs)覆盖首次进场、三连斩、瞬闪、落败重试、二阶段、破势、归墟、通关和刷新。

### 原有战斗与地形对照

[虚空岛场景预览](http://localhost:8943/?play=combat-lab&scene=island-preview)以实时 3D 展示断崖、洞口和交战台。页面默认播放导览，点「步行查看」可用 WASD 移动、拖动转向。导览可暂停，冷雾和碎岩仍持续运动。

打开[战斗调试场](http://localhost:8943/?play=combat-lab)，直接进入试炼场，复用上海整合版的角色、敌人 AI、动作和原生特效。该入口跳过城市、住宅和主线初始化，独立保留本次调试的装备与功法，刷新从所选场景重新开始。

| 场景 | 本机入口 |
| --- | --- |
| 敌人试炼场 | [六种敌人](http://localhost:8943/?play=combat-lab&scene=practice) |
| 回收通道 | [多敌人与分波战斗](http://localhost:8943/?play=combat-lab&scene=dungeon) |
| 记忆洞窟 | [守卫与洞窟特效](http://localhost:8943/?play=combat-lab&scene=memory-cave) |
| 虚空岛 | [神念首领](http://localhost:8943/?play=combat-lab&scene=memory-cave-boss) |

WASD 移动，Shift 奔跑，鼠标左键攻击，Ctrl 加方向键闪避，B 打开功法背包。试炼场按 Esc 选择敌人，回到战斗后越过青线触发敌人。暂停菜单可重新挑战或返回场景选择。虚空岛从入口沿岛前进触发首领成形。

调试宿主在 [combat-lab.ts](shanghai/combat-lab.ts)。招式前摇和警示在 [attack-telegraph.js](shanghai/transferred/legacy/enemy-system/attack-telegraph.js)，敌人技能特效在 [effects.js](shanghai/transferred/legacy/enemy-system/effects.js) 和 [attack-visuals.js](shanghai/transferred/legacy/enemy-system/attack-visuals.js)，命中停顿与震屏在 [impact.js](shanghai/transferred/legacy/enemy-system/impact.js)，虚空岛首领特效在 [cave-spirit-effects.js](shanghai/transferred/legacy/enemy-system/cave-spirit-effects.js) 和 [cave-spirit-rites-effects.js](shanghai/transferred/legacy/enemy-system/cave-spirit-rites-effects.js)。这些模块与主游戏共用，后续改动可以直接回到主游戏验证。

编辑源码时可运行 `npm run dev`，在本机开发地址后加 `?play=combat-lab`。实机回归入口为 `pnpm exec forgeax project play scripts/combat-lab-play.mjs --json`。

## 验证交付

```sh
npm test
npx --yes pnpm@12.15.0 run typecheck
```

修行玩法与 28 处站点见[全城路线](docs/全城修行试玩与站点.md)。两条新档的实测和已知限制见[整合版复查](docs/上海整合版复查-20261204.md)。
