# 跟屁喵 · FollowMiao

一只会追鼠标的小猫。慢慢移动指针，它会先转头，再挪几步。点一下，它会用爪尖去拍按下的那个位置。按住左键拖动，它会伸出两只前爪抓住目标。

![跟屁喵的七个动作，从左到右是坐好、飞奔、拍击、抱抱、扑球、伸懒腰和打盹](docs/poses.png)

**1.0.3（构建 21）** · [离线试玩](#离线试玩) · [macOS 桌面版](#macos-桌面版) · [开发与测试](#开发与测试) · [GPLv3](LICENSE)

## 离线试玩

下载并解压 [源码压缩包](https://github.com/1340908470/FollowMiao/archive/refs/heads/main.zip)，用浏览器打开 `site/reach.html`。网页不需要安装依赖，鼠标跟随只在页面内生效。

| 想试什么 | 操作 |
| --- | --- |
| 换爪拍击 | 在同一点交替按左右键。左键对应猫的左前爪，右键对应右前爪，中键用双爪。 |
| 追逐与抓握 | 把鼠标从左下拖到右上再折返，或抓住毛线球甩出去。 |
| 逐帧看动作 | 打开「动作图鉴」，从 15 个动作里选一个，按左右方向键逐帧查看，也可以导出透明 PNG 精灵图。 |
| 查看关节 | 打开 `site/lift.html`，选择「正上方」和「关节」，拖动时间轴到「拍到」，金色标出主爪。 |

## macOS 桌面版

跨应用跟随需要 Apple 芯片、macOS 13 或更高版本。先安装 Xcode 命令行工具和 Python 3，再从仓库根目录构建。

```sh
cd project
bash build.sh
open release/跟屁喵.app
```

应用使用本机临时签名。关闭互动窗口后小猫会继续跟随，点菜单栏的猫爪可以暂停或退出。金点指针依赖 macOS 非公开接口，可以在偏好设置中单独关闭。桌面版运行时读取指针位置和鼠标按键，偏好设置保存在本机。

1.0.3 将桌面跟随和绘制移入独立进程 `FollowDesktop`，以减少互动窗口繁忙时的停顿。若切换应用时拍击出现停顿，可以从菜单栏启动「排查卡顿（20 秒）」，查看报告中标注的运行模式和绘制间隔。

## 开发与测试

网页和 macOS 桌面版共用同一套 JavaScript 动画。修改 [project/Source](project/Source) 后，从仓库根目录执行下面的命令。Windows 使用 `python`，macOS 可替换为 `python3`。

```sh
python dev.py build
python dev.py test
```

`build` 只需 Python 3，生成两个离线网页。`test` 会重新生成网页，再通过 Node.js 运行 16 个测试脚本、逐帧回放和拖动扫描。直接运行 `python dev.py` 等同于 `test`。无需安装 npm 包。

| 修改目标 | 入口 |
| --- | --- |
| 姿势、骨架、轮廓与遮挡 | [cat.js](project/Source/cat.js) |
| 追逐、站位、落爪、步态与尾巴 | [motion.js](project/Source/motion.js) |
| 网页互动、毛线球与图鉴 | [page.js](project/Source/page.js) · [page.html](project/Source/page.html) · [style.css](project/Source/style.css) |
| Mac 窗口与菜单 | [主程序](project/Source/main.swift) · [进程管理](project/Source/DesktopClient.swift) |
| 桌面猫与绘制计时 | [独立进程](project/Desktop/main.swift) · [Companion](project/Source/Companion.swift) · [FrameTrace](project/Source/FrameTrace.swift) |
| 系统指针与恢复 | [Pointer](project/Pointer) |

[原生构建与测试说明](project/README.md) 包含 Swift 离屏、真实浮窗和进程隔离测试。逐帧页中的「上版」读取 [历史动作代码](checks/baseline)，仅用于动作比较。

## 许可证

本项目采用 [GNU 通用公共许可证第 3 版](LICENSE)（`GPL-3.0-only`）。分发修改后的程序时，请保留许可声明，并按 GPLv3 的要求向接收者提供对应源码。
