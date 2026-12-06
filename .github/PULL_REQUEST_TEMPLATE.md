## 改了什么

<!-- 一句话说清。多条就列清单。 -->

## 为什么

<!-- 动机 / 关联 issue。修 bug 的话写上复现条件和根因。 -->

Closes #

## 类型

- [ ] `feat` 新功能
- [ ] `fix` 修缺陷
- [ ] `perf` 性能（体积、首屏、帧率）
- [ ] `refactor` 重构（行为不变）
- [ ] `docs` 文档
- [ ] `chore` 构建 / 依赖 / 配置

## 影响面

- [ ] 首页
- [ ] 花卉 3DGS 展示页
- [ ] 阅读页
- [ ] 感想区 / 结语
- [ ] 构建与部署（`build-static` / workflow / `deploy/`）
- [ ] 仅文档

## 自检

- [ ] `npm run build:static` 通过，`out/index.html` 与 `out/404.html` 都在
- [ ] `npm run serve:out` 下点过 `/`、`/flower/sakura`、`/read/ming`、一个不存在的路径（应出自定义 404）
- [ ] 没有提交 `out/`、`.next/`、`node_modules/`
- [ ] 改动过 3D 渲染或模型：确认花能转、不是一片空白，且构图与旧版一致
- [ ] 新增动画挂了 `useReducedMotion`
- [ ] 新增素材有来源与授权说明
- [ ] 文案未被改写（`src/data/flowers.js` 里的是设计稿定稿）
- [ ] 涉及行为/接口变更时更新了 `CHANGELOG.md`

## 截图 / 体积对比

<!-- 有视觉变化或体积变化就贴。模型改动请给出 .ply → .bin 的体积与点数。 -->
