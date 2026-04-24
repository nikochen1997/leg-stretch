# LegStretch（一键变长腿）

只拉长腿部、背景不畸变：浏览器内姿势检测 + 拉伸合成 + 脚底接触阴影。Next.js 15 App Router。

## 本地运行

```bash
npm install
cp .env.example .env.local
# 编辑 .env.local，填写 REPLICATE_API_TOKEN
npm run dev
```

## 环境变量

| 变量 | 说明 |
|------|------|
| `REPLICATE_API_TOKEN` | 必须（API 去背景/抠人）。 |
| `NEXT_PUBLIC_USE_LOCAL_TEST` | 可选。`true` 为本地无 Key 的测试模式。 |

## 部署到 Vercel

1. 把本仓库推送到 GitHub（或 GitLab / Bitbucket）。
2. 在 [Vercel](https://vercel.com) 中 **Import** 该仓库，Framework 选 **Next.js**。
3. 在 **Settings → Environment Variables** 中配置 `REPLICATE_API_TOKEN`（与 `.env.example` 一致），生产环境需勾选 **Production**（及 Preview 若需要）。
4. 保存后 **Redeploy**。

`@vercel/analytics` 已接入；若不需要可在 `app/layout.tsx` 中移除。

## 许可证

以仓库内声明为准；使用第三方 API 时请遵守其条款。
