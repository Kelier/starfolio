# Starfolio

浏览 [Kelier 的公开 GitHub Stars](https://github.com/Kelier?tab=stars)，按用途、项目类型、工具、语言和日期整理。支持多词检索、收藏热力图、稍后看、回顾标记和自定义分类。

## 部署

使用 Node.js 24 和 npm。运行 `npm ci` 安装依赖，`npm test` 验证分类与同步，`npm run build` 执行类型检查、打包并读取 GitHub 公开数据，`npm run preview` 预览构建结果。Netlify 按 netlify.toml 发布 dist 目录。

每次生产构建通过匿名 GitHub REST API 生成公开快照，无需令牌。分页失败会中止构建，保留上一次成功发布的版本。页面上的「同步」在当前浏览器请求新数据，受 GitHub 匿名访问额度限制。重新打开时以浏览器和部署快照中较新的一份为准。

## 使用

按 ⌘ K 或 Ctrl K 搜索。多个词用空格分隔，例如 `短片 三维`。点击热力图定位某天收藏，近 7 天新增按收藏日期统计，更新按最后推送日期统计。

参考 [SkillGuide](https://skillguide.ai/zh-hk/skills) 的用途分类，规则见 src/catalog.ts。自动推断可在详情里手动修正。个人备注、分类修正和回顾状态仅保存在当前浏览器的 localStorage 中，清除站点数据后会丢失。
