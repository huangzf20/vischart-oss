# VisChart

**[免费在线使用 VisChart](https://vischart.com/)** · 打开浏览器即可开始，无需安装。

VisChart 是一个数据可视化画布。你可以在同一画布上制作图表、地图、数据海报和演示文稿，调整版式后导出 PNG 或 PowerPoint。

## 免费使用

官方在线版的画布免费使用。AI 海报生成、图片处理和图表辅助等托管功能按积分计费，可按需购买积分包。[查看 AI 积分说明](https://vischart.com/pricing)

源码可免费获取，并可按 GPL 的条款使用、修改和再分发。

## 本地开发

安装 [Node.js](https://nodejs.org/) 22.12 或更高版本，然后在仓库根目录运行：

```sh
npm ci
npm run dev
```

打开 Vite 输出的本地地址。需要登录、项目保存、云端素材或 AI 功能时，将 [env.example](env.example) 复制为 `.env.local`，填入自己的服务配置后重启开发服务器。Supabase 迁移和登录设置见 [Supabase 配置](supabase/README.md)。

## 许可证

VisChart 源码采用 [GNU General Public License v3.0 only](LICENSE)（`GPL-3.0-only`）。第三方素材和数据适用各自的条款，详见[第三方素材与数据来源](THIRD_PARTY_NOTICES.md)。
