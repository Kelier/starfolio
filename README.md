# Starfolio

无需登录即可浏览、分类和回顾 GitHub 公开 Stars。首次打开可体验 36 个示例项目，收藏日期和统计为模拟数据。

## 导入与刷新

选择「导入我的 Stars」，输入 GitHub 用户名或主页链接，例如 `octocat` 或 `https://github.com/octocat?tab=stars`。任何人都能查看公开收藏，输入用户名不验证账号所有权。无法读取私有仓库。

浏览器直接请求 GitHub 的公开接口。每次导入先确认账号，再按每页 100 个仓库读取。GitHub 的匿名请求有额度限制。中途取消、失败或限流时保留原列表，稍后可以重试。

本浏览器的 IndexedDB 保存最近一次完整导入的公开收藏。重新打开时直接读取本机快照，点「刷新」获取最新数据。「切换账号」可导入其他用户或返回示例。返回示例会清除收藏快照，备注、分类修正、稍后看和回顾状态按账号 ID 独立保存在 localStorage 中。清除站点数据会移除这些记录。

## 使用

按 ⌘ K 或 Ctrl K 搜索，空格可组合多个词。点击热力图查看某天的收藏，近七天新增按收藏日期统计，更新按最后推送日期统计。分类参考 [SkillGuide](https://skillguide.ai/zh-hk/skills)，规则见 src/catalog.ts。

## 开发和部署

使用 Node.js 24 和 npm。运行 `npm ci` 安装依赖，`npm run dev` 启动开发服务，`npm test` 执行 Jest 测试，`npm run build` 执行类型检查并构建。Netlify 发布 dist 目录，无需服务端函数、OAuth 或 API 密钥。
