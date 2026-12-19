# 光崽 V16.1

双击 Play-V16.1.bat 可离线运行。现场操作见同目录说明。请用独立浏览器配置文件试展，现场人员每次接待前点「下一位体验者」清掉上一位的展台进度和对话。日常存档独立，手动清除展台不会删除个人记录。

## 模型记忆

安装 Python 3.10 或更新版本后，双击 Play-DeepSeek.bat。默认使用 deepseek-flash，密钥在终端中隐藏输入，仅供当前进程使用。也支持 DEEPSEEK_API_KEY 和旧版 GUANGZAI_CHAT_KEY。可选 GUANGZAI_CHAT_URL 为完整的对话接口地址，默认 https://api.deepseek.com/chat/completions 。可选 GUANGZAI_CHAT_MODEL 为模型名。旧地址须支持 JSON 输出，非官方地址只会使用显式配置的 GUANGZAI_CHAT_KEY。请勿将密钥放入 HTML、脚本或压缩包。

服务仅监听 http://127.0.0.1:8765/ 。日常养成中点「启用 AI」才发起模型对话。每次提交发送当前文字、近三条用户消息、至多 24 条有效事实、性格和部分故事与旅行摘要。可能产生费用。展台、双击打开的 HTML、未启用时都只使用本地规则。模型不可用或响应无效时自动回退。切换模式或刷新会关闭 AI。存档由浏览器管理，切换文件位置、浏览器或 HTTP 入口前请在设备里下载个人备份，然后在目标页恢复。恢复时会替换目标日常记录，先备份。

前端通过 POST /api/chat 请求结构化回复和事实建议。只接受当前输入中的原文片段，不允许模型改写游戏进度、奖励或历史事件。偏好按项目独立保存，旧偏好可在记忆簿中收起或恢复。模型可能误判，请检查记忆簿。收起事实不删除原始聊天日志。

## 从源码重建

Node.js 20.19+、Python 3.10+。在解压目录运行 npm ci 和 npm run build。离线页生成于当前目录，两个 ZIP 输出到上一级。npm run serve 启动本机 HTTP 服务。npm test 执行单元测试，服务启动后 npm run browser 执行 Edge 回归。python -X utf8 tests/ai_mock.py 使用本机模拟接口，不调用付费模型。固件源码在 guangzai_s3_4keys_noservo。

视频已经修好并随源码发布，常规构建无需 FFmpeg。tools/repair-alpha.mjs 仅在从 V16 原素材重做透明通道时使用。

