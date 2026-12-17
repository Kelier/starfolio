# Starfolio

按用途整理自己的 GitHub Stars。未登录时可体验示例书架，示例中的收藏时间、统计和回顾标记均为模拟数据。登录后只加载当前授权账号能读取的 Star。不会修改 GitHub 上的收藏。

## 使用

点「用 GitHub 登录」完成授权。已有本站会话会自动恢复。按 ⌘ K 或 Ctrl K 搜索，空格可组合多个词。点击热力图查看某天的收藏，近七天新增按收藏日期统计，更新按最后推送日期统计。

参考 [SkillGuide](https://skillguide.ai/zh-hk/skills) 的用途分类。规则见 src/catalog.ts。个人备注、分类修正和回顾状态按 GitHub 用户 ID 保存在当前浏览器中，退出时保留。使用共享设备时建议使用无痕窗口。

## 部署

需要 Node.js 24 和 npm。运行 `npm ci`、`npm test`、`npm run build`。Netlify 发布 dist 和 netlify/functions。完整联调使用 `netlify dev` 和开发环境专用应用。

在 GitHub 注册公开 GitHub App，账户权限仅授予 Starring 只读，关闭 Webhook。回调地址为站点 HTTPS 根地址加 `/api/callback`。将以下变量配置到 Netlify 生产环境的 Functions 范围后重新部署。

- `STARFOLIO_CLIENT_ID` 为 GitHub App Client ID
- `STARFOLIO_CLIENT_SECRET` 为对应的 Client Secret
- `STARFOLIO_SESSION_KEY` 为随机生成的 32 字节密钥，编码为 64 位十六进制字符串

函数通过 OAuth 和 PKCE 验证授权，使用加密的 HttpOnly Cookie 保存会话，最长 8 小时。退出清除本站会话。如需撤销授权，请在 GitHub 的应用设置中操作。部署产物不包含用户收藏快照。
