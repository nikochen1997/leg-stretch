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

## 推送到 GitHub（公域）

在 `leg-stretch` 目录下已执行过 `git init` 与首次提交。若你本地尚未有 `origin`：

```bash
cd 路径/到/leg-stretch
# 在 GitHub 上新建 public 空仓库，例如 nikochen1997/leg-stretch
git remote add origin https://github.com/<你的用户名>/<仓库名>.git
git branch -M main
git push -u origin main
```

若本机已配置好 `gh`：

```bash
gh repo create <仓库名> --public --source=. --remote=origin --push
```

## 部署到 Vercel

1. 把本仓库先完整 **push 到 GitHub**。
2. 登录 [Vercel](https://vercel.com) → **Add New… → Project** → **Import** 该 GitHub 仓库，Framework 选 **Next.js**（默认即可）。
3. **Settings → Environment Variables** 中新增 `REPLICATE_API_TOKEN`（与 `.env.example` / `.env.local.example` 一致），勾选 **Production**（需要预览环境则同样勾选 Preview）。
4. **Deploy**；改环境变量后如未自动重建，在部署页选 **Redeploy**。

`@vercel/analytics` 已接入；若不需要可在 `app/layout.tsx` 中移除。

## 安全说明

- **不要** 把 `REPLICATE_API_TOKEN` 写进已提交的源文件。若曾误提交，请先在 Replicate 控制台**轮换**密钥。

## 许可证

以仓库内声明为准；使用第三方 API 时请遵守其条款。
