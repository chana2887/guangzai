# 光崽 V16.2

完整解压后，双击本目录的 **启动光崽.bat**。需要 Python 3.10+，正常使用无需安装 Node.js。请保留 app 文件夹和启动脚本的相对位置。

| 要做的事 | 从哪里开始 |
| --- | --- |
| 展台布置、全屏、反射、快捷键 | [现场操作说明](先读我-V16.2-现场操作.txt) |
| 设置 AI、迁移存档、重新构建 | [程序说明](app/README.md) |
| 只体验本地功能 | 用 Edge 或 Chrome 打开 [单文件网页](app/Guangzai-V16.2.html)，AI 和 Windows 自动移屏需要启动脚本 |
| 连接四键双红外开发板 | [ESP32-S3 接线与固件](app/guangzai_s3_4keys_noservo/) |
| 修改养成、剧情和投影 | [养成逻辑](app/core/) · [双屏界面](app/show/) · [Windows 展示窗口控制](app/projection_window.py) |
| 检查资源与测试 | [动画和背景](app/public/animations/) · [测试](app/tests/) · [网页校验值](app/V16.2-交付校验.txt) |

## 反射屏预览

下面是送入小屏的原始画面。文字与角色一起上下翻转，透过反射板查看时应当正立。按 V 可切换方向，也可以在电脑端「设备」里恢复默认校准。

![上下翻转的 800 × 480 展示屏菜单](docs/projection.jpg)
