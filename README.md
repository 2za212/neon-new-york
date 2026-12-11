# 项目2 · 赛博朋克上海（角色战斗与副本整合版）

团队仓库 `2za212/neon-new-york` 的 `feat/shanghai-combat-dungeons` 分支包含上海网页场景、UE 重定向角色动作、敌人试炼场和洞窟副本。分支根目录就是游戏工程。玩家从七街里住宅醒来，在七街大厦天台修炼、觉醒灵根，穿行黄浦江两岸，沿陈岑下江或东岸勘察路线修到金丹。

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

预览服务启动后可选择两个本机入口。

- 新档从七街里 201 室的住宅序幕开始。[上海主场景](http://localhost:8943/)
- 直接进场试招，按 Esc 可以选择敌人，按 B 打开功法背包。[敌人试炼场](http://localhost:8943/?play=enemy-arena)

在主场景点击【占位】后，用 WASD 走出卧室，穿过客厅后下到一楼，按 E 走出单元门。沿小地图步行到七街大厦，按 E 乘外梯上楼。走到天台坐垫上就会入定。天地异象出现后，角色觉醒灵根，进入炼气前期。Shift 可奔跑。J 是基础攻击，Q 是绝技，K 是身法，M 打开全城线路。点「探索」查看角色正前方 90°、100 米内的秘境入口。选择入口可追踪距离，觉醒后走到光门旁按 E 进入。击败每只怪物即获得修为，离开副本后回到同一入口，可再次挑战。存档保存在当前浏览器与端口下。

## 验证交付

```sh
npm test
npx --yes pnpm@12.15.0 run typecheck
```

修行玩法与 28 处站点见[全城路线](docs/全城修行试玩与站点.md)。两条新档的实测和已知限制见[整合版复查](docs/上海整合版复查-20261204.md)。
