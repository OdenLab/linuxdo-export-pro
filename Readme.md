# Linux.do 帖子导出 Pro

[](https://linux.do)
[License](https://www.google.com/search?q=./LICENSE)

专为 [LINUX DO](https://linux.do) 社区开发的离线帖子导出油猴脚本（支持桌面端与移动端浏览器），可将完整帖子导出为可离线阅读的 HTML、Markdown、原生 `.md` 或 JSON，并支持按块切分复制给 AI 阅读。

> 本项目完整开源并专为 [LINUX DO](https://linux.do) 社区制作，感谢 LINUX DO 社区及各位佬友的反馈与支持。

## 一键安装

安装前需先在浏览器中安装 [Tampermonkey](https://www.tampermonkey.net/) 或 [Violentmonkey](https://violentmonkey.github.io/) 扩展：

- **GitHub Raw 直链安装**：[点击安装 linuxdo-export-pro.user.js](https://www.google.com/search?q=https://raw.githubusercontent.com/OdenLab/linuxdo-export-pro/main/linuxdo-export-pro.user.js)
- **jsDelivr 加速镜像**：[点击安装（镜像）](https://www.google.com/search?q=https://cdn.jsdelivr.net/gh/OdenLab/linuxdo-export-pro%40main/linuxdo-export-pro.user.js)
- **仓库内脚本源码**：[查看 linuxdo-export-pro.user.js](https://www.google.com/search?q=./linuxdo-export-pro.user.js)（点右上角 Raw 同样可触发安装）

脚本已配置 `@updateURL` 与 `@downloadURL`，后续版本更新会自动推送。

## 主要功能

- **三种导出排版样式**（均内置独立离线阅读器，支持浅色 / 深色 / 跟随系统、字号调节、目录抽屉、正文搜索高亮、楼层跳转、单楼书签与打印）：
  - **原版经典**：保留经典毛玻璃顶栏、蓝绿渐变跳转按钮与右侧抽屉布局，并补齐全部新元素适配
  - **现代卡片**：左侧目录栏与滚动定位、代码块高亮与复制、清爽卡片排版
  - **纸质书页**：暖色调衬线书页排版，适合长文沉浸阅读
- **Discourse 新特性全覆盖**：
  - 完整导出 **Boosts 快捷回复气泡**（含头像、表情与超长折叠）、**Reactions 表情回应**、**实时投票结果与选项表情**
  - 支持 **多条已采纳解决方案汇总**、**回复跳转标签与楼层回复树**、**帖子引用卡片（同帖一键跳楼）**、**Onebox 链接与 GitHub 预览卡片**
  - 适配剧透折叠、本地时间、勾选清单、图片网格、附件下载链接、表格横向滚动、视频/B站/YouTube 离线卡片、系统操作楼层（`post_type=3`）、密语楼层（`post_type=4`）、iOS App 标识与用户签名档
- **离线资源与导出控制**：
  - 支持将正文图片、头像、表情与投票图标转为 Base64 嵌入单文件 HTML，断网可看
  - 支持自定义楼层范围、仅看楼主 / 含图 / 已解决 / 指定用户筛选、暂停/继续与断点兜底下载
  - 内置重复导出下载兼容机制（`GM_download` 优先 + 输出列表随时二次保存/打开/分享）
- **多格式导出**：支持离线 HTML、结构化 Markdown、Discourse 原生 `.md`、JSON，以及面向 AI 的分片复制模式。

## 效果预览

> 上传截图到 `screenshots/` 目录后，可取消下方注释显示：
>
> `![经典样式](./screenshots/classic.png)`
> `![现代卡片](./screenshots/modern.png)`
> `![纸质书页](./screenshots/paper.png)`

## 隐私与使用说明

- 脚本**完全在本地浏览器运行**，仅调用当前登录态的社区只读接口拉取你正在浏览的帖子内容，不会向任何第三方服务器上传数据。
- 内置请求节流与失败重试机制，避免高频请求触发社区限流；请遵守 [LINUX DO](https://linux.do) 社区规范，仅用于个人阅读备份与整理，勿用于批量抓取。

## 致谢

- 感谢 [LINUX DO](https://linux.do) 社区提供优质的技术交流环境。
- 感谢社区内早期开源帖子导出脚本的作者与提供测试反馈的各位佬友。

## 开源协议

本项目基于 [MIT License](https://www.google.com/search?q=./LICENSE) 开源。
