# 光崽 V15 · 双屏交接

使用方法见 [现场操作说明](README.md)。请统一从 Guangzai-V15.html 打开。Play-V15.bat 只打开同一个文件。录屏中左边是电脑控制台，右边是展示窗口，两边来自同一构建，按键数据用浏览器模拟串口注入。

## 接线与操作

- [S3 四键工程](guangzai_s3_4keys_noservo/README.md) 包含 .ino、press.h、platformio.ini 和 boards 定义。保留原 GPIO。首次短按只唤醒，下一次短按开始选择。旧固件不支持长按区分。
- [经典 ESP32 三键](firmware/guangzai_ir/guangzai_ir.ino) 维持 GZK1 协议。网页在 135 ms 内收到左右两个不同按键时识别为返回。两侧红外通过独立的 GZ1 帧上报，不参与组合键。
- 使用扩展模式。电脑操作台一直正向，展示窗口只复制舞台的场景、角色、对话、菜单和反馈。窗口管理和全屏可能受浏览器限制，主屏状态栏显示是否进入网页全屏。若仍看到 Windows 任务栏或标题栏，把焦点放在展示窗口按 F11。
- 光学参数在电脑「设备」调整，文字以反射板中看到的为准。校准结束后关闭校准框。原版演示人员使用的构建号未知。现场开始前可核对控制台标题中的 V15、四键和红外输入提示。
- 存档仍用 gz-offline-v13。本地文件换路径、浏览器或电脑后可能读不到原进度。请保留旧文件和存档。

## 实现

| 位置 | 内容 |
| --- | --- |
| show/index.html、public/showcase.css | 双屏控制台和展示屏样式，左右分栏菜单 |
| show/console.js、show/app.js | Web Serial、按键分发、故事显示、场景和双屏同步 |
| show/story.js | 长短故事、串口序号去重及红外解析 |
| offline.js | 日常、菜单、试穿、换景、成长和本地存档 |
| public/js/display.js | 透明动画解码、等待首帧、超时恢复 |
| build_offline.py | 生成单文件网页，公共素材只嵌入一次 |

红外跟随时保留当前动画，按原素材尺寸标定脚底位置和角色高度，移动整只狐狸。主屏和副屏共享解码后的透明帧。切换动画要等下一段首帧，短暂卡顿保留上一帧。原跑出、探头、回中素材仍可在动作预览查看。日常跟随使用平移，避免旧素材自带的尾巴截断和衣服切换。

背景与角色独立。黑底只影响场景显示，不更换视频。换景会退出黑底，取消后回到原场景，换景预览未确认时不写入存档。小游戏使用当前背景，故事里的服装选择仅在本轮有效。普通 S3 短按标识由网页映射为左选、确认、右选、返回。长按走固件单独上报的 HOLD_ 标识。

## 重建和测试

从解压后的根目录运行。开发依赖为 Python 3.10+、Node.js 18+，浏览器测试还需要 Playwright 和 Edge。旧 Python 服务保留作日常版和数据构建依赖。V15 双屏入口使用根目录 HTML。

```powershell
Push-Location v15
python -X utf8 -B build_offline.py
node tests/test_show.mjs
node tests/test_offline.mjs
node --test tests/test_display.mjs
python -X utf8 -B -m unittest discover -s tests -q
Pop-Location
node v15/tests/browser_display.cjs
node v15/tests/browser_menu.cjs
```

C++17 编译器对 tests/test_press.cpp 做语法检查时会执行按键静态断言。S3 工程建议放到全英文路径，否则部分 Windows 链接器可能无法创建 map 文件。

## 已检查和现场待测

- 软件回归覆盖 32 条故事路径、12 项播放器测试、55 项 Python 测试、11 个背景、预览取消、自习恢复、按键去重、长短按边界、成长反馈和存档。
- 在 Edge 的两个窗口检查 480×320、800×480、1024×600、1280×720 的舞台尺寸及菜单排布。连续换边时检查原始白狐和六套衣服，验证使用同一视频并抽样检查透明通道。另检查白狐和蓝斗篷在两窗的左右位置与尾巴边界。
- S3 固件已用 PlatformIO 编译，未烧录。没有连接真实红外、按键、HDMI 小屏及反射板。现场需要确认串口、观众左右与红外对应、实际边界、环境光和文字可读性。视频为窗口采样，适合看操作流程，实际流畅度以现场设备为准。

