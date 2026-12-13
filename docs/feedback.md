# Engine feedback

## 2026-12-09 导入材质与脚本材质共用阴影程序时的注册冲突

ForgeaX 0.4.19 对导入的 `blade.glb` 材质和脚本创建的三档剑材质烘焙了同一个标准阴影程序。单材质烘焙和正式构建通过，但两份产物同时注册时，项目启动报 `material-artifact-conflict`，问题维度为 `param-schema`，错误列出的两份 schema 摘要一致。已让三档材质在自己的参数布局中声明并使用高亮倍率，避免与原导入材质共用同一程序特化键。

## 2026-12-09 GLB 拆分后导入保留已删除网格的覆盖项

ForgeaX 0.4.19 的 `asset import` 在招牌 GLB 按街区拆分网格后导入成功，生成的元数据仍带着已删除网格的 `sourceOverrides`。随后 `project play` 在组包时以 `pack-malformed-meta` 停止，详细原因为 `unknown-source-key`。当前导入脚本用生成后的 `sourceOverrideDescriptors` 清理过期覆盖项，并检查原场景、材质和纹理的 GUID。

## 2026-12-03 project play frame-step interruption

One `scripts/cultivation-lightning-solo.mjs` run stopped during `play.advance(.15)` after previously completing multiple encounters. CLI: `play-step-failed`, reason `advance-failed`, `app-frame-step-invalid {state: stopped, deltaSeconds: 0.016666666666666663, reason: state}` after 8 frames. Console/page errors were both empty. Runtime 0.4.19, hardware backend, workers disabled, owner-browser CDP recording enabled. No source edits occurred during that run. A separate FFmpeg frame extraction was also running; causation is unconfirmed. Other full routes completed. This records the observation, not a diagnosed Engine defect; rerun in isolation required.

## 2026-12-03 新近景几何与步行复核
恢复近景构件后重新从正式城市 GLB 烘焙碰撞。旧实测路径两次直线经过背巷灯杆与码头雨棚立柱，角色被正确阻挡；不是无形墙。保留实体碰撞，在测试路径中增加沿人行空间绕行的点位。不会通过移除整段碰撞来让验收脚本走通。最终整线结果另记。

原生转换第一次仍读取了旧的 8942 预览包，因此维修楼源文件改动未实装。同机位对比发现后，使用最新源构建的独立离线入口 8944 重新提取；新增 1308 个实例与四份变化几何已核对，维修楼同机位已显示真实凹入开间。

## 2026-12-13 虚空岛首帧与验收终点

在 ForgeaX 0.4.19 硬件后端，首领持续流尘使用 point-list 时，帧已提交但 `forgeax:frame-completed` 持续报告 `draw-entity-missing`。同场记录的 307 号实体属于首领的 Points 批次。换为小型体素实例后，录制中未再收到这一条。现有信息无法区分点精灵确实漏绘还是仅缺少提交凭证。

首次载入的 `scene-pipeline-preparation` 和 `material-pipeline-preparation` 可能持续到首招。岛战仅在法相形成期间等待这两种状态，普通绘制凭证缺失不会冻结战斗。

在 `scripts/island-complete-play.mjs` 中从传送阵正常返回 DOM 场景选择后，菜单可见，三维画布已卸载。以这里为最后一帧会得到 `flat-canvas`。现在先断言菜单出现，再点选同一岛屿，检查新首领、气血和传送阵状态，并保留重新入场的三维帧。
