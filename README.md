# Starfolio

粘贴一个 GitHub 主页链接即可在线分析该账号的公开 Stars。首次打开显示 36 个示例项目，示例的日期和统计为模拟数据。

## 在线分析

点击「分析 GitHub 账号」，填写用户名、个人主页链接或 Stars 链接，例如 `https://github.com/octocat?tab=stars`。点「开始分析」或按回车即可查看自动分类、近期收藏、仓库更新和活跃日历。点「切换账号」可以分析另一个账号。

分享浏览器地址即可让其他人查看同一账号的公开收藏，例如 [查看 octocat](https://starfolio-yoyo.netlify.app/?user=octocat)。链接按账号查询，结果随公开数据变化。个人备注、回顾状态和分类修正只保存在当前浏览器，不会随链接分享。

网站无需登录，不会验证账号归属。仅使用 [GitHub 公开 Stars API](https://docs.github.com/en/rest/activity/starring#list-repositories-starred-by-a-user)。私密资料可能返回空列表。

## 数据更新

Netlify 函数按账号分批查询，每批最多 6 页，每页最多 100 个仓库。线上只缓存公开字段，缓存有效期 10 分钟。查询时间取各批次最早的读取时间。点「刷新」会重新请求线上数据，缓存有效期内可能拿到相同结果。

服务暂时不可用时，浏览器会尝试直连 GitHub。两种方式都受 [GitHub API 限流](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api) 约束。浏览器的 IndexedDB 保留各账号上次完整结果及未完成的进度。失败或取消后，24 小时内重试会核对已完成分页的边界。账号 ID、首尾页或总页数发生变化时会放弃旧进度，避免混合不同结果。

「返回示例」保留各账号记录。清除站点数据会删除缓存、备注及回顾状态。

## 使用

按 ⌘ K 或 Ctrl K 搜索，空格可组合多个词。点击热力图查看某天的收藏，近七天新增按收藏日期统计，更新按最后推送日期统计。分类参考 [SkillGuide](https://skillguide.ai/zh-hk/skills)，规则见 src/catalog.ts。

## 开发和部署

使用 Node.js 24 和 npm。运行 `npm ci` 安装依赖，`npm run dev` 启动前端并使用浏览器直连回退，`netlify dev` 可同时运行函数。使用 `npm test` 执行 Jest 测试，`npm run build` 执行类型检查并构建。Netlify 发布 dist 目录和 netlify/functions，无需配置密钥。
