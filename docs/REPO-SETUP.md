# 仓库设置清单

仓库里能提交的东西已经在位（README / LICENSE / CONTRIBUTING / SECURITY / CHANGELOG / CODE_OF_CONDUCT / issue & PR 模板 / CI / Dependabot / 四篇 docs）。下面这些原本"只能在网页上点"，其中大部分已在 2026-12-06 通过 GitHub API 直接配置完成：

| 项 | 状态 |
| --- | --- |
| About：description / homepage / topics（11 个） | ✅ 已设置 |
| License 标识 MIT | ✅ |
| 合并策略（仅 squash）+ 自动删除头分支 | ✅ |
| `main` 分支保护（禁 force push / 禁删除，不强制 PR） | ✅ |
| Pages（`build_type=workflow`，根路径发布） | ✅ 已上线 <https://1956521378-droid.github.io/> |
| Dependabot alerts + security updates | ✅ |
| secret scanning + push protection | ✅（public 仓库默认开启） |
| CodeQL / code scanning | ⬜ 未开（纯前端收益有限，要单独加工作流文件） |
| social preview 图 | ⬜ 需手工上传 1280×640 |
| 第一个 Release（`v0.2.0` tag） | ⬜ 未打 |

以下是逐项细节，留作复核与迁移参考。

地址约定：`https://github.com/1956521378-droid/1956521378-droid.github.io/settings`

---

## 1. About（首页右上角）

**Settings → General → 顶部 Description / Website / Topics**，或仓库首页右侧 About 齿轮。

Description：

```text
以花为入口的中文 3DGS 沉浸式站点 · Next.js 静态导出 + three.js WebGPU 高斯泼溅，模型自研量化 63 MB → 19 MB
```

Website：填线上地址（`https://43.161.250.6.sslip.io/` 或 Pages 地址）。

Topics（逐个粘，标签页逗号分隔）：

```text
3dgs, gaussian-splatting, threejs, webgpu, nextjs, static-site, webgl, glsl, creative-coding, chinese, art
```

---

## 2. License 标识

仓库首页右侧 License 应显示 **MIT**。没显示就检查 `LICENSE` 文件是否在仓库根目录（在，文件名必须全大写）。

---

## 3. 分支保护（`main`）

**Settings → Branches → Add branch protection rule**，Branch name pattern 填 `main`：

- [x] Require a pull request before merging（自己一个人开发也可以只勾这一条，逼自己走 PR）
- [x] Require status checks to pass before merging → 选 **CI / build**
- [ ] 不建议勾 "Require approvals"（单人仓库会把自己卡死）
- [x] Do not allow force pushes

---

## 4. 合并策略与自动清理

**Settings → General → Pull Requests**：

- [x] Allow squash merging（推荐唯一开着的一项，历史干净）
- [ ] 关掉 Merge commit / Rebase merging（避免一条 PR 变十几个提交）
- [x] Automatically delete head branches

---

## 5. Pages

**Settings → Pages → Build and deployment → Source** 选 **GitHub Actions**。

> 走根路径的前提是仓库名等于 `<owner>.github.io`，否则源码里写死的 `/models/*`、`/images/*`、`/fonts/*` 会 404。原因与要改的 29 处位置见 [DEPLOY.md](DEPLOY.md) 与 [deploy/GITHUB.md](../deploy/GITHUB.md) §8。

---

## 6. Security

**Settings → Code security**：

- [x] Dependabot alerts
- [x] Dependabot security updates
- [x] Private vulnerability reporting（这样 [SECURITY.md](../SECURITY.md) 里的渠道才真的可用）
- [x] CodeQL / code scanning（选 *Advanced*，用默认的 `javascript-typescript` 配置即可；纯前端仓库价值有限，但能挡住依赖链里的明显问题）
- [x] Secret scanning + Push protection

---

## 7. Actions

- **Settings → Actions → General → Workflow permissions**：默认 `Read repository contents` 就够（`deploy.yml` 自己声明了 `pages: write` / `id-token: write`）
- 保留 "Allow GitHub Actions to create and approve pull requests" **关闭**（Dependabot 不需要它）

---

## 8. 社交预览图（可选）

**Settings → General → Social preview** 传一张 1280×640 的图（可直接裁 `docs/assets/home.png`），分享链接时才不是灰底文字。

---

## 9. 打第一个发行版

```bash
git tag -a v0.2.0 -m "0.2.0：模型量化管线 + 仓库规范化"
git push origin v0.2.0
```

然后 **Releases → Draft a new release** 选 `v0.2.0`，把 [CHANGELOG.md](../CHANGELOG.md) 里 `[0.2.0]` 那段贴进说明。之后 `CHANGELOG.md` 里的 compare 链接才会生效。

---

## 10. 自检

打开仓库首页，从上往下应该看到：

- [ ] 标题下面一行简介 + 一排 topics
- [ ] 右侧 **About** 有描述、website、topics；**Releases** 有 v0.2.0；**License** 显示 MIT
- [ ] README 里三张截图正常渲染（`docs/assets/*.png`）
- [ ] 文件列表里能直接看到 `LICENSE` `README.md` `CONTRIBUTING.md` `SECURITY.md` `CHANGELOG.md`
- [ ] `Actions` 标签下 `CI` 与 `Deploy to GitHub Pages` 都是绿的
- [ ] 点 **New issue** 出现两个模板（Bug 报告 / 功能建议），不是空白编辑器
- [ ] 点 **New pull request** 有模板预填
- [ ] `Insights → Community Standards` 全部打勾（README / LICENSE / CONTRIBUTING / CODE_OF_CONDUCT / issue 模板 / PR 模板）

---

## 11. 改名记录（已完成）

> 2026-12-06 已通过 API 完成：仓库名 `explore` → `1956521378-droid.github.io`，Pages `build_type` 设为 `workflow`，站点已在 <https://1956521378-droid.github.io/> 上线，首屏 32 个站内资源全部 200。
> 本节保留为记录与回滚参考。

原因见 [DEPLOY.md](DEPLOY.md)：只有仓库名等于 `<owner>.github.io`，Pages 才在根路径发布，源码里写死的 `'/models/*'`、`'/images/*'`、`'/fonts/*'` 才不会 404。

当时的改法：**Settings → General → Repository name** 改成 `1956521378-droid.github.io` → Rename。

改名后：

1. GitHub 会为旧地址保留 302 重定向，`git clone` / `push` 不会断，但**建议改掉本地的 remote**，省掉每次多一跳：

   ```bash
   git remote set-url origin https://github.com/1956521378-droid/1956521378-droid.github.io.git
   ```

2. 仓库内引用旧 slug 的文本（badge、clone 命令、Pages 地址、`package.json` 的 repository/bugs/homepage、issue 模板里的链接，共 16 处）**已经全部改成新名**，改名后不需要再动。

   万一你最后决定不改名，反向替换一次即可：

   ```bash
   git grep -l "1956521378-droid/1956521378-droid.github.io" \
     | xargs sed -i 's|1956521378-droid/1956521378-droid.github.io|1956521378-droid/explore|g'
   git grep -n "1956521378-droid.github.io"   # 复查应为空
   ```

3. `deploy.yml` 里的 `basePath` 会自动推导成空串（因为 `repo == owner.github.io`），不需要手工改。
4. Pages 地址从 `https://1956521378-droid.github.io/explore/` 变成 `https://1956521378-droid.github.io/`。
5. 线上那一份（`https://43.161.250.6.sslip.io/`）不受影响，两条路产物同源。

