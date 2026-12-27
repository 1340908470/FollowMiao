# 跟屁喵

一只用黑色剪影和金色眼睛画成的指针猫。所有动画在本地计算，可以直接打开应用或单文件网页。

本页的命令在 `project/` 目录执行。网页试玩、跨平台测试和 [GPLv3 许可说明](../LICENSE) 见[仓库首页](../README.md)。

## 在 Windows 上构建和验证

在带有 C++ 桌面开发工具、Windows SDK 和 CMake 的 Visual Studio 环境中运行。支持通过命令行构建，无需打开 IDE。

```powershell
python Windows/build.py --test
Set-Location release/win-build
.\native\Release\MiaoTests.exe --web
.\native\Release\MiaoTests.exe --panel
.\native\Release\MiaoTests.exe --visibility
```

构建脚本从 `Windows/VERSION` 读取 Windows 版本号，校验并缓存依赖，用静态运行库编译 x64 程序。`Windows/cursors.py` 在构建时生成两套 24 帧动画指针，嵌入程序资源。成品位于 `release/FollowMiao-1.2.1-windows-x64.zip`。直接运行 EXE 打开互动区，附加 `--tray` 只启动托盘和桌面猫。

`--test` 在离屏画布上对照原生和 JavaScript 轮廓，检查落爪、负坐标和不同缩放比例的模拟跨屏拖动。还会在 10 个尺寸下检查 18 种指针、动画帧和点击热点。`--web` 需要 WebView2，在当前目录创建测试缓存，等待内置互动页完成首次通信。`--panel` 会短暂显示浮窗，检查鼠标穿透和焦点，不注入点击。

`--visibility` 给实际桌面线程提供模拟指针状态，短暂显示测试小猫。它检查系统隐藏、透明图案、查询失败、在新位置恢复和手动暂停，不会移动或替换系统指针。Windows 使用 `GetCursorInfo` 查询全局可见性，在离屏缓冲区检查指针是否完全透明。

启动项测试会在测试程序旁新建独立目录，检查中文路径、`--tray` 参数、重复开启、移动后移除及同名文件保护。它不写入实际的用户启动目录。运行跟屁喵时，只有用户主动开启「开机自启动」才会创建快捷方式。

可选的 `.\native\Release\MiaoTests.exe --cursor` 会短暂替换本次桌面会话的 18 种系统指针。建议先退出正在运行的跟屁喵，以便从原始指针方案开始测试。测试会核对图像、动画帧和热点，并在测试子进程意外结束后再次检查还原结果。

桌面线程用 QuickJS-NG 执行共享动作代码，用 GDI+ 绘制小猫。WebView2 只承载内置互动页。桌面金点默认关闭，启用后由独立进程在内存中保管原指针，不写入 Windows 指针方案。

## 在 Mac 上使用

本地构建适用于 Apple 芯片、macOS 13 或以上版本，采用本机临时签名。双击「跟屁喵.app」进入互动区。窗口外的猫通过透明浮窗跟随，不拦截应用里的鼠标操作。用菜单栏猫爪图标可随时暂停、重新打开窗口或退出。

桌面跟随和金点默认开启。金点会随着普通箭头、文字选择、链接、抓取、拖放、窗口调整和缩放等常用操作改变形状。在偏好设置的输入框可以试用文本指针，关闭设置后清空。应用自绘的鼠标指针与闪烁的文字插入符由各个应用控制。桌面金点用到 macOS 非公开的光标接口，不同系统或其他指针工具可能影响显示。启用失败时保留系统指针，猫仍能跟随。可以在偏好设置里单独关掉金点。关闭主窗口会保留菜单栏和桌面跟随。退出应用或关闭桌面跟随时，辅助进程会尝试恢复原有各项指针。

应用只在运行期间读取指针位置和鼠标按键，不保存操作轨迹。偏好设置保存在本机，不需要联网。

当游戏或播放器隐藏指针时，桌面猫会一起隐藏。Mac 版在运行时查询可用的 Quartz 指针显隐接口，并用 `NSCursor.currentSystem` 检查透明指针图案。仅检查指针本身，不截取屏幕。系统未提供可见性或图像信息时，会尽量保留正常跟随。原生测试用合成图案和按钮状态检查隐藏、睡眠后恢复和拖动重置。

「开机自启动」默认关闭。启用后，应用通过 `SMAppService.mainApp` 注册当前用户的登录项。收到登录启动事件时只显示菜单栏和桌面猫，首次手动打开窗口才加载互动页。若需要系统批准，点「开机自启动（待允许）」可以打开系统设置或移除登录项。

下面的测试使用模拟的登录服务和 Apple 事件，不修改本机登录项。

```sh
swiftc Source/LoginItem.swift Test/LoginItem/main.swift -o /tmp/MiaoLoginTest
/tmp/MiaoLoginTest
```

## 在 Mac 上排查桌面卡顿

先从菜单栏退出其他版本，再打开当前应用。点击菜单栏猫爪里的「排查卡顿（20 秒）」，在其他应用里重复操作。复现后可直接选「停止计时并查看报告」。20 秒后自动结束，不抢焦点，点「查看上次卡顿报告」即可。可选「复制报告」。采集默认关闭，结束后只在内存中保留最近一次汇总。不会记录具体点击位置、应用名称、输入内容和截图。

报告首行的「独立桌面进程」表示 FollowDesktop 正在运行。桌面猫自行接收鼠标输入，计算动作和绘制浮窗。主程序管理菜单、设置和互动窗口，窗口或偏好变化时发通知。若辅助进程无法启动或意外退出，主程序接管桌面动画，报告会标记「兼容模式」。此时动画仍可能受互动窗口卡顿影响。

正常模式下，20 秒的计时由桌面进程控制。两个进程各自约每 10 毫秒从后台向主队列发送一次探针，每边最多一个在途。报告把两边全程最长等待列在末尾。全程最大值可能发生在不同时间，「重叠」只统计与桌面最长更新间隔相交的探针。没有相交探针时显示「无样本」。

点击测量窗口为 550 毫秒，重叠时合并，按事件编号追踪落爪。轮询检测到的按键从首次检测时计时。每次姿势更新只记首次绘制。拖动、计时结束、合帧都可能导致没有观察到独立落爪。没有点击时报告全程的更新和绘制次数，包含主动降频的待机阶段。所有计时到本应用绘制为止，无法判断系统最终合成和屏幕显示的时刻。

macOS 14 以上使用显示回调。回调迟到且桌面主线程空闲时，备用定时器可以补帧，待机或停止跟随后取消。macOS 13 沿用定时器。

## 试试这几个动作

- 轻轻挪动鼠标。小猫先看向目标，超出站立范围后交替迈步。快速移动时，猫会根据落后的距离加速追上，接近指针时减速。沿竖直方向往下跑时，身体会挡住尾巴。往上跑时，能看到尾巴在后腿中间。停下后，尾巴从后胯一侧摆出，尾尖顺着弧线往下落，最后往脚边轻轻收回。
- 把指针移到猫上方再点一下。猫背对你抬爪。点击锁定按下时的位置。按住不动时，爪垫保持接触，肩膀继续卸力。左键用猫自己的左爪，右键用右爪，中键用双爪。猫面向你时，它的左爪在画面右侧。保持指针不动再交替点击左右键，猫会踩稳后脚、转肩换爪。点位太远时会先跑到够得着的位置。
- 按住左键从左下往右上拖。前爪扣住按下的位置再跟住指针，后脚轮流蹬地，停住时收腕。拖得很快时，猫会有短暂的追赶过程。
- 在互动区拖动或轻弹毛线球，或静置片刻等它趴下。双指滑动和鼠标滚轮由当前窗口处理，猫继续原有动作。
- 底栏是动作演示。在「动作图鉴」里可以查看 15 个动作，切换方向、调速、单步看帧或导出透明 PNG 精灵图。空格切换播放，方向键左右切帧。
- 偏好设置可调整大小、跟随速度和减少动态效果。打开减少动态效果会省略一部分过渡。

运行下面的构建命令后可打开 release 中的网页，网页版只在页面内生效。计时功能位于 Mac 应用的菜单栏。

## 在 Mac 上构建与检查

在源代码根目录使用 macOS、Xcode 命令行工具和 Python 3 构建。默认输出至 release，网页版也可以单独生成。

```sh
bash build.sh
python3 make-page.py ./Miao.html
```

Source/cat.js 负责关节、轮廓和姿势过渡。Source/motion.js 处理朝向、落点、拖动和支撑脚。Desktop/main.swift 启动独立的桌面进程，Source/Companion.swift 驱动浮窗。Source/DesktopClient.swift 管理连接和异常回退，Source/DesktopSession.swift 管理设置和计时。Source/page.js 处理网页与图鉴。Pointer 中的可选辅助进程在主应用关闭通信管道时检查和恢复指针。

运行回归测试需要 Node.js。原生测试检查本应用窗口的离屏像素，无显示器时使用 1440 × 900 的模拟桌面。以下测试不会安装金点。

```sh
node Test/check.cjs
node Test/easing.cjs
node Test/gestures.cjs
node Test/scroll.cjs
node Test/depth.cjs
node Test/acting.cjs
node Test/joints.cjs
node Test/volume.cjs
node Test/balance.cjs
node Test/strike.cjs
node Test/posture.cjs
node Test/continuity.cjs
node Test/tail.cjs
node Test/responsiveness.cjs
node Test/sidebar.cjs
node Test/preview.cjs
swiftc -O Source/Canvas.swift Source/Companion.swift Source/FrameTrace.swift Test/Refresh/main.swift -o /tmp/MiaoRefreshCheck
/tmp/MiaoRefreshCheck
swiftc -O Source/FrameTrace.swift Test/FrameTrace/main.swift -o /tmp/MiaoTraceCheck
/tmp/MiaoTraceCheck
swiftc -O Source/Canvas.swift Source/Companion.swift Source/FrameTrace.swift Test/Native/main.swift -o /tmp/MiaoNativeCheck
/tmp/MiaoNativeCheck
bash Test/Isolation/run.sh
```

进程隔离测试需要先运行 `bash build.sh`。它比较同一主线程与独立进程在宿主停顿 200 毫秒期间的离屏绘制，随后用成品的辅助进程验证计时、管道断开退出和异常回退。此处使用合成输入，桌面浮窗保持关闭。

可另行运行 `bash Test/Isolation/run.sh release/跟屁喵.app/Contents/Helpers/FollowDesktop --panel`。这项测试会在真实桌面上短暂显示约一秒钟的猫，让测试宿主主线程暂停 200 毫秒，输出浮窗的绘制计时并检查退出。不会切换指针或向其他应用发送点击。

给原生测试附加 `--cadence` 会短暂显示桌面猫，统计绘制间隔。Test/roundtrip.swift 是给开发者做真实指针切换和还原的独立测试，会短暂修改当前会话的标准鼠标指针。
