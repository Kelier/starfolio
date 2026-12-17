# Starfolio

无需登录即可浏览、分类和回顾 GitHub 公开 Stars。首次打开可体验 36 个示例项目，收藏日期和统计为模拟数据。

## 导入与刷新

选择「导入我的 Stars」，输入 GitHub 用户名或主页链接，例如 `octocat` 或 `https://github.com/octocat?tab=stars`。任何人都能查看公开收藏，输入用户名不验证账号所有权。无法读取私有仓库。

首次导入时，浏览器直接向 GitHub 查询账号，再按每页 100 个仓库读取。再次打开或切换回已导入的账号时，优先读取本机快照。点「刷新」才会重新获取完整收藏并核对账号 ID。

[GitHub 匿名请求额度](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api)由同一出口 IP 共享。遇到限流时，应用会记住重试时间，仍可浏览已有收藏或导入文件。网络中断或取消后可在 24 小时内手动重试。已保存至少三页时，会核对账号、总页数、首页和上次保存的最后一页，只复用中间的完整页。如果发现收藏变动，应用会放弃旧进度。全部成功后才会替换旧快照。

## 导入与导出文件

在「切换账号」中点「导出文件」，可保存当前公开收藏的 JSON 快照。在「导入我的 Stars」或「切换账号」中点「导入文件」，选择可信的 Starfolio JSON 快照，文件在浏览器内读取，无需调用 GitHub API。快照不包含备注、回顾状态或登录凭据。文件中的账号仅用于标识，无法证明账号归属。

本机已登录 [GitHub CLI](https://cli.github.com/) 时，也可在项目目录使用 Node.js 24 运行以下命令，获取当前登录账号最新的公开收藏。凭据由 CLI 管理，网站无需授权。

```sh
node export-stars.ts
```

脚本默认生成带时间戳的文件，可传入输出路径，已有文件不会覆盖。仅导出公开仓库。不要把个人导出文件提交到仓库。

浏览器的 IndexedDB 按账号保存完整快照和未完成的导入进度。「返回示例」会清除全部快照和进度。备注、分类修正、稍后看和回顾状态按账号 ID 独立保存在 localStorage 中。清除站点数据会移除这些记录。

## 使用

按 ⌘ K 或 Ctrl K 搜索，空格可组合多个词。点击热力图查看某天的收藏，近七天新增按收藏日期统计，更新按最后推送日期统计。分类参考 [SkillGuide](https://skillguide.ai/zh-hk/skills)，规则见 src/catalog.ts。

## 开发和部署

使用 Node.js 24 和 npm。运行 `npm ci` 安装依赖，`npm run dev` 启动开发服务，`npm test` 执行 Jest 测试，`npm run build` 执行类型检查并构建。Netlify 发布 dist 目录，无需服务端函数、OAuth 或 API 密钥。
