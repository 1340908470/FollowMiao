# 跟屁喵 · FollowMiao

一只会追鼠标的小猫。慢慢移动指针，它会先转头，再挪几步。点一下，它会用爪尖去拍按下的那个位置。按住左键拖动，它会伸出两只前爪抓住目标。

![跟屁喵的七个动作，从左到右是坐好、飞奔、拍击、抱抱、扑球、伸懒腰和打盹](docs/poses.png)

[下载 Windows x64 1.2.1](https://github.com/1340908470/FollowMiao/releases/download/v1.2.1/FollowMiao-1.2.1-windows-x64.zip) · [下载 macOS 1.2.1（Apple 芯片）](https://github.com/1340908470/FollowMiao/releases/download/v1.2.1/FollowMiao-1.2.1-macos-arm64.zip) · [下载离线网页 1.2.1](https://github.com/1340908470/FollowMiao/releases/download/v1.2.1/FollowMiao-1.2.1-web.zip) · [开发与测试](#开发与测试) · [GPLv3](LICENSE)

**桌面小猫跟随指针一起显隐。** 游戏或视频播放器隐藏系统指针时，睡着的小猫也会一起消失。指针重新出现后，小猫从当前位置继续跟随，不会补拍隐藏期间的点击。全屏时指针仍可见，小猫就继续跟随。手动暂停优先。

**开机自启动默认关闭。** 在偏好设置、Windows 托盘右键菜单或 Mac 菜单栏猫爪中打开「开机自启动」。下次登录当前账户时，小猫会在后台运行，保留上次的跟随或暂停状态。手动打开应用才会显示互动窗口。关闭同一开关即可移除登录项，退出应用只结束本次运行。

## Windows 桌面版

下载 [Windows x64 便携包 1.2.1（构建 25）](https://github.com/1340908470/FollowMiao/releases/download/v1.2.1/FollowMiao-1.2.1-windows-x64.zip)，完整解压后双击 `FollowMiao.exe`。升级前请先右键托盘猫咪，选择「退出跟屁喵」。新版会沿用本机偏好。

面向 Windows 10/11 x64，已在 Windows 11 实测。程序未签名，可在 [发布页](https://github.com/1340908470/FollowMiao/releases/tag/v1.2.1) 核对 SHA-256。运行不需要管理员权限、Python 或 Node.js。

- **暂停与退出**　关掉互动窗口后，桌面小猫会继续跟随。单击任务栏通知区域的猫咪图标可重新打开窗口，右键可以暂停、换猫、调速或退出。也可以在偏好设置底部点「退出跟屁喵」。
- **桌面金点指针**　默认保留原生指针。在偏好设置或托盘菜单中开启后，当前桌面的箭头、文字、链接、缩放等 18 种系统指针会临时变成金点。金点右上角转圈表示「后台工作」，围着金点转圈表示「忙碌」。系统自动滚动、应用自绘和无法可靠备份的自定义指针保留原样。关闭选项、暂停跟随或退出会还原。
- **开机自启动**　请先把程序放到固定目录。开启后，跟屁喵在当前用户的启动文件夹中创建一个「跟屁喵」快捷方式。如果移动了程序，请在新位置关闭再开启此项。若 Windows 禁用了启动应用，可到「设置 → 应用 → 启动」中查看。
- **互动窗口**　使用 [Microsoft Edge WebView2 运行时](https://developer.microsoft.com/microsoft-edge/webview2/)。缺少运行时时也可用托盘控制桌面猫。设置和 WebView2 缓存保存在 `%LOCALAPPDATA%\FollowMiao`。

金点开启时，另一个跟屁喵进程负责在主程序意外退出时还原指针。请勿同时强行结束两个进程。若仍需恢复，请在 Windows「鼠标属性 → 指针」里重新应用你的指针方案。

## 离线试玩

解压 [离线网页包](https://github.com/1340908470/FollowMiao/releases/download/v1.2.1/FollowMiao-1.2.1-web.zip)，用浏览器打开 `site/reach.html`。网页不需要安装依赖，鼠标跟随只在页面内生效。

| 想试什么 | 操作 |
| --- | --- |
| 换爪拍击 | 在同一点交替按左右键。左键对应猫的左前爪，右键对应右前爪，中键用双爪。 |
| 追逐与抓握 | 把鼠标从左下拖到右上再折返，或抓住毛线球甩出去。 |
| 逐帧看动作 | 打开「动作图鉴」，从 15 个动作里选一个，按左右方向键逐帧查看，也可以导出透明 PNG 精灵图。 |
| 查看关节 | 打开 `site/lift.html`，选择「正上方」和「关节」，拖动时间轴到「拍到」，金色标出主爪。 |

## macOS 桌面版

适用于 Apple 芯片和 macOS 13 或更高版本。下载 [Mac 版 ZIP](https://github.com/1340908470/FollowMiao/releases/download/v1.2.1/FollowMiao-1.2.1-macos-arm64.zip)，在 Mac 上解压，把「跟屁喵.app」拖进「应用程序」并打开。应用使用临时签名，未经 Apple 公证。如果首次打开时系统提示无法验证开发者，请先核对 [SHA-256](https://github.com/1340908470/FollowMiao/releases/download/v1.2.1/SHA256SUMS.txt) 并参阅 [Apple 的安全说明](https://support.apple.com/zh-cn/102445)。

在「应用程序」里打开跟屁喵后即可选择开机自启动。如果菜单显示「待允许」，点该项可打开系统设置，允许跟屁喵在登录时打开，或移除该登录项。

关闭互动窗口后小猫会继续跟随，点菜单栏的猫爪可以暂停或退出。金点指针依赖 macOS 非公开接口，可以在偏好设置中单独关闭。桌面版运行时读取指针位置和鼠标按键，偏好设置保存在本机。

如需从源码构建，先安装 Xcode 命令行工具和 Python 3，再从仓库根目录执行以下命令。

```sh
cd project
bash build.sh
open release/跟屁喵.app
```

1.0.3 将桌面跟随和绘制移入独立进程 `FollowDesktop`，以减少互动窗口繁忙时的停顿。若切换应用时拍击出现停顿，可以从菜单栏启动「排查卡顿（20 秒）」，查看报告中标注的运行模式和绘制间隔。

## 开发与测试

Windows、macOS 和网页共用同一套 JavaScript 动画。1.1.0 会复用小猫的轮廓和中间缓冲区，减少每帧跨语言绘图调用。修改 [project/Source](project/Source) 后，从仓库根目录执行下面的命令。Windows 使用 `python`，macOS 可替换为 `python3`。

```sh
python dev.py build
python dev.py test
```

`build` 只需 Python 3，生成两个离线网页。`test` 会重新生成网页，再通过 Node.js 运行 17 个测试脚本、逐帧回放和拖动扫描。直接运行 `python dev.py` 等同于 `test`。无需安装 npm 包。

构建 Windows x64 版需要 Python 3、Visual Studio 2022 17.8 或更新版本的 C++ 桌面开发工具、Windows SDK 和 CMake。首次运行会下载并校验固定版本的 [QuickJS-NG](https://github.com/quickjs-ng/quickjs/tree/v0.19.0) 和 [WebView2 SDK](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.3856.49)。在仓库根目录运行 `python project/Windows/build.py --test`，完成后在 `project/release/` 里取便携包。

| 修改目标 | 入口 |
| --- | --- |
| 姿势、骨架、轮廓与遮挡 | [cat.js](project/Source/cat.js) |
| 追逐、站位、落爪、步态与尾巴 | [motion.js](project/Source/motion.js) |
| 网页互动、毛线球与图鉴 | [page.js](project/Source/page.js) · [page.html](project/Source/page.html) · [style.css](project/Source/style.css) |
| Windows 窗口、托盘与金点 | [app.cpp](project/Windows/app.cpp) · [web.cpp](project/Windows/web.cpp) · [cursor.cpp](project/Windows/cursor.cpp) · [startup.cpp](project/Windows/startup.cpp) |
| Windows 桌面跟随与绘制 | [desktop.cpp](project/Windows/desktop.cpp) · [engine.cpp](project/Windows/engine.cpp) · [contour.cpp](project/Windows/contour.cpp) |
| Mac 窗口与菜单 | [主程序](project/Source/main.swift) · [进程管理](project/Source/DesktopClient.swift) · [登录项](project/Source/LoginItem.swift) |
| 桌面猫与绘制计时 | [独立进程](project/Desktop/main.swift) · [Companion](project/Source/Companion.swift) · [FrameTrace](project/Source/FrameTrace.swift) |
| 系统指针与恢复 | [Pointer](project/Pointer) |

[原生构建与测试说明](project/README.md) 包含 Windows 离屏、浮窗、指针还原与 WebView2 测试，以及 Mac 的 Swift 绘制和进程隔离测试。逐帧页中的「上版」读取 [历史动作代码](checks/baseline)，仅用于动作比较。

## 许可证

本项目采用 [GNU 通用公共许可证第 3 版](LICENSE)（`GPL-3.0-only`）。分发修改后的程序时，请保留许可声明，并按 GPLv3 的要求向接收者提供对应源码。
