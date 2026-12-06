# 安全策略

## 报告漏洞

**不要用 public issue 报告安全问题。**

优先用 GitHub 的私密渠道：仓库 → **Security** → **Report a vulnerability**（Private vulnerability reporting）。这样报告、讨论与修复都在公开之前完成。

如果这个入口不可用，请发邮件到 `1956521378@qq.com`，标题带 `[security]`。

请附上：

- 受影响的路径（URL 或文件）
- 复现步骤 / PoC
- 影响面（读到什么、改到什么、是否需要用户交互）
- 你的环境（浏览器 / 版本 / 设备）

## 范围

这个仓库是一个**纯静态站点**：没有服务端、没有数据库、没有登录态、不接收用户输入到后端。

因此真正有意义的问题集中在：

| 类别 | 关注什么 |
| --- | --- |
| XSS / HTML 注入 | `public/ming/index.html` 与 `src/data/readings.js` 的 `html` 块是直接插入 DOM 的；新增内容若有不可信来源需说明 |
| 依赖漏洞 | `next` / `react` / `three` / `gsap` 的已知 CVE，经 `npm audit` 或 Dependabot 报出 |
| 供应链 | `package-lock.json` 被篡改、`scripts/` 下脚本执行意外命令 |
| 部署配置 | `deploy/` 里的 nginx / Docker 配置本身（例如目录穿越、错误的 `root`、缺失的 `X-Content-Type-Options`） |
| 内容安全 | 越权引用第三方素材、泄露内部路径或凭据 |

## 明确不算漏洞

- 静态站点"缺少 CSRF 防护"之类的结论（没有服务端状态可被篡改）
- `deploy/` 里示例用的占位 IP、占位域名、示例证书路径
- 3D 模型体积大导致的加载慢（这是已知取舍，见 [docs/MODELS.md](docs/MODELS.md)）
- 依赖的自动化工具（Dependabot、CodeQL）报出的低危提示，除非能给出可利用路径

## 处理

- 三个工作日内确认收到
- 修复走短分支 + PR，合并后随下一次 `main` 推送上线
- 修复公布后再在 [CHANGELOG.md](CHANGELOG.md) 的 Security 段记录（如需）
