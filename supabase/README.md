# Projects + async generation

1. 执行 `migrations/202607170001_create_user_profiles.sql`（若尚未执行）。
2. 执行 `migrations/202607210001_create_projects_and_generation_jobs.sql`（projects、generation_jobs、Realtime、Storage bucket）。
3. 执行 `migrations/202607210002_create_user_assets.sql`（用户素材）。
4. 执行 `migrations/202607210003_add_projects_page_count.sql`（projects.page_count）。
5. 执行 `migrations/202607210004_add_projects_preview_path.sql`（projects.preview_path）。
6. 执行 `migrations/202607210005_user_assets_source.sql`（user_assets.source）。
7. 执行 `migrations/202608020001_add_user_credits.sql`（profiles.credits、ai_request_logs、积分扣减函数）。新建列默认值为 100，存量账号保持 0；如需给存量用户补齐，另行执行 `update public.profiles set credits = 100;`。
8. 执行 `migrations/202608020002_add_user_feedback.sql`（user_feedback、feedback-attachments Storage bucket）。
9. 执行 `migrations/202608070002_add_brands.sql`（个人 Brand、字体元数据、公开读取但由 RLS 限制写入的 `brand-fonts` Storage bucket）。
10. 执行 `migrations/202608070003_add_projects_brand_selection.sql`（`projects.brand_kind` / `projects.brand_id`，打开项目时恢复 Brand）。
11. 在 Vercel / `.env.local` 中配置：
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`（或 `NEXT_PUBLIC_SUPABASE_ANON_KEY`）
   - **`SUPABASE_SERVICE_ROLE_KEY`**（仅服务端，用于后台更新 generation_jobs / 上传文档与 user assets、扣减积分与写入 ai_request_logs、提交 user_feedback 与附件；切勿暴露给 Vite）
10. 其余 Auth 配置同下。

# Supabase 认证配置

1. 在 Supabase SQL 编辑器中执行 `migrations/202607170001_create_user_profiles.sql`。
2. 在 **Authentication → Providers** 中，仅启用 Google 和 Apple，并填入各提供商的 OAuth 凭证。两个提供商都需保持邮箱权限开启。在 Google Cloud 和 Apple Developer 中，将 `${NEXT_PUBLIC_SUPABASE_URL}/auth/v1/callback` 配置为提供商的回调 URL（Apple 还需将该域名关联到其 Service ID）。
3. 在 **Authentication → URL Configuration** 中添加以下重定向 URL：
   - `http://localhost:5173/auth/callback`
   - `https://<your-vercel-domain>/auth/callback`
4. 在 Vercel 中配置 `NEXT_PUBLIC_SUPABASE_URL`，以及 `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`（推荐）或 `NEXT_PUBLIC_SUPABASE_ANON_KEY`，然后重新部署。

浏览器端只会拿到 URL 和 publishable/anon key。切勿将 `SUPABASE_SERVICE_ROLE_KEY`、`SUPABASE_SECRET_KEY`、数据库 URL 或 `SUPABASE_JWT_SECRET` 暴露在 Vite 的 `VITE_*` 变量中。

## AI usage credits

Apply the repository's migrations in order to the self-hosted database. New accounts receive the balance configured by the default on `public.profiles.credits`. To grant credits to an existing account, run the following in the Supabase SQL editor with the user's UUID.

```sql
select public.adjust_user_credits('<user-uuid>'::uuid, 500);
```

The open-source app uses credits to track AI usage. Its payment retirement migration disables the former payment settlement function and preserves historical records.

`auth.users` 与 `auth.identities` 仍由 Supabase 管理。迁移会将应用数据放在 `profiles`，一对一的 UI 选项放在 `user_preferences`；认证触发器会创建并刷新这两条记录。Apple 仅在用户首次授权时提供姓名和私密中继邮箱，请保留该次登录返回的值。
