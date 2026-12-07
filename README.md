# 微藻培养与土壤阻酸剂 · 研究方向主页

面向「资源利用与环境」方向研究生搭建的静态研究网站，聚焦 **微藻培养** 与 **土壤阻酸剂** 的交叉研究，可直接部署到 GitHub Pages。

## 目录结构

```text
microalgae-soil-research/
├── index.html        # 页面主体（研究背景 / 方向 / 计划 / 技术路线 / 成果 / 关于）
├── css/
│   └── style.css     # 样式（学术风、响应式）
├── js/
│   └── main.js       # 导航高亮、菜单、滚动动画
└── README.md
```

## 一、部署到 GitHub Pages

> 以下步骤二选一即可，推荐「方式 A」。

### 方式 A：新建仓库并推送（推荐）

1. 在 GitHub 新建一个空仓库，例如 `microalgae-soil-research`。
2. 本地初始化并推送：

   ```bash
   cd microalgae-soil-research
   git init
   git add .
   git commit -m "init: research direction site"
   git branch -M main
   git remote add origin https://github.com/<你的用户名>/microalgae-soil-research.git
   git push -u origin main
   ```

3. 在仓库页进入 **Settings → Pages**，把 **Source** 设为 `Deploy from a branch`，分支选择 `main`、目录选择 `/ (root)`，保存。
4. 稍等片刻，即可在 `https://<你的用户名>.github.io/microalgae-soil-research/` 访问。

### 方式 B：使用 /docs 目录

如果希望主分支同时保存代码与站点，可将本目录整个放进仓库的 `docs/` 文件夹，然后在 Pages 设置里把目录选为 `/docs`。

## 二、本地预览

直接双击 `index.html` 即可预览（无需构建工具）。如需本地服务器：

```bash
python -m http.server 8000
# 浏览器打开 http://localhost:8000
```

## 三、自定义内容

所有文字内容都写在 `index.html` 中，可直接搜索替换以下占位信息：

- 姓名 / 学校 / 导师：搜索 `关于我` 段落及 `关于` 区域的占位文字。
- 邮箱：搜索 `your.email@example.com`。
- GitHub 用户名：搜索 `your-username`。
- 研究方向、计划、技术路线等，按你的实际课题修改对应章节的 `<h3>`、`<li>`、`<p>` 文本。

配色与字体可在 `css/style.css` 顶部的 `:root` 变量中统一调整（`--green-*`、`--teal-*` 等）。

## 四、进阶（可选）

- 替换首页背景：把 `index.html` 中 `.hero-media` 的渐变样式替换为真实图片，例如：

  ```css
  .hero-media {
    background: url("../assets/hero.jpg") center / cover no-repeat;
  }
  ```

- 接入真实成果：在「预期成果」区域补充论文链接、DOI，或在「关于」区域加 Google Scholar / ORCID 链接。

## 许可

可按需补充 License（如 MIT）。内容版权归你本人所有，请勿直接发布他人版权素材。

## 3D 海上田园游戏

研究主页同时收录了可直接游玩的人工智能项目实践作品《潮汐一隅》：

- 游戏地址：<https://awww1233.github.io/microalgae-soil-research/game/>
- AI 应用学习笔记：<https://awww1233.github.io/ai-application-research-journal/>

游戏包含采集、建房、开垦、播种、浇水、收获、昼夜与自动存档等完整玩法。