# 轻译

<p align="center">
  <img src="assets/icon-128.png" width="96" height="96" alt="轻译图标">
</p>

<p align="center">
  <strong>翻译这件事，轻一点就好。</strong>
</p>

<p align="center">
  网页双语、划词翻译、图片 / 漫画翻译、YouTube 双语字幕，一个插件就够了。
</p>

轻译是一款轻量的 Chrome 翻译扩展。它尽量保留网页原来的结构和排版，先翻译眼前的内容，再随着阅读继续工作。

## 为什么做轻译

我以前一直使用沉浸式翻译。它很强大，但功能越来越丰富后，对我来说也越来越臃肿。

于是我把需求交给 AI，让它参考沉浸式翻译优秀的双语阅读体验，重新实现了一个更轻、更直接的版本：留下每天会用到的功能，去掉自己的中转服务器，把 Provider、模型和 API Key 的选择权交还给用户。整个项目的代码都由 AI 完成，我没有参与开发。

至于为什么要重复造轮子？因为 Codex 的 Token 马上要重置了，而我的额度还没用完。与其让它过期，不如把它变成一个自己真的会用的插件。

轻译是独立项目，与沉浸式翻译没有隶属或官方关联。

## 它会什么

| 场景 | 功能 |
| --- | --- |
| 网页 | 双语对照、仅看译文、保留链接和行内格式、自动续翻 |
| 快捷翻译 | 划词、悬停、右键菜单、快捷键、可拖动悬浮球 |
| 图片 / 漫画 | 右键翻译、悬停翻译、漫画页批量翻译、长图分段 |
| 视频 | YouTube 普通视频和 Shorts 双语字幕；无字幕视频可用 AI 识别音轨 |
| AI | 多 Provider、多模型、31 种 AI 专家、上下文理解 |
| 自动化 | 按全局、语言或网站设置自动翻译规则 |

文本翻译可以直接使用 Google 或 Bing，也可以接入自己的 OpenAI、Anthropic、Gemini、OpenRouter、xAI、Groq、Mistral 或 DeepSeek API Key。

AI 专家包含轻译自有的“通用”和“智能选择”，以及 [Immersive Translate Prompts](https://github.com/immersive-translate/prompts) 当前公开的 29 个专家提示词；设置页可按需安装或卸载。

隐私方面，设置、API Key 和缓存只保存在浏览器本地；翻译内容直接发送到你选择的服务，不经过轻译自己的服务器。

YouTube AI 字幕同样不经过轻译服务器：扩展从 YouTube 播放器读取音轨，并直接发送到你选择的 OpenAI Whisper 或 Groq Whisper。单个音轨目前限制为 24 MB。

## 快速开始

轻译需要 Chrome 114 或更高版本。

1. 解压 `dist/轻译-vX.Y.Z.zip`
2. 打开 `chrome://extensions`
3. 开启“开发者模式”
4. 点击“加载已解压的扩展程序”
5. 选择解压后的 `轻译-extension`

Google / Bing 文本翻译开箱即用。使用 AI 翻译时，在设置页开启 Provider、填写 API Key、启用模型，然后选中它即可。

图片翻译需要选择支持视觉输入的 AI 模型。

## 图片翻译怎么工作

```text
视觉模型识别、定位并翻译
        ↓
浏览器本地擦除原文
        ↓
在原位置绘制译文
```

复杂区域会尝试通过 WebGPU 在本地运行 MI-GAN；首次需要时会下载并缓存约 28 MB 的模型。WebGPU 不可用也没关系，轻译会自动回退到普通本地修复。

扩展不会修改网页原图，翻译结果只是覆盖在上面，随时可以还原。

## 让 AI 接着写

这个项目由 AI 全程完成，继续开发也很简单。打开 Codex 或你喜欢的编码 AI，选择项目目录，然后把下面这段话发给它：

```text
请先熟悉这个项目，阅读 README.md、package.json、manifest.json，
并查看与需求相关的源码和测试。

然后帮我实现这个功能：<把 XX 写在这里>

请沿用现有架构和代码风格，不做无关重构，不要手动修改 dist/
和 extension-runtime/ 中的生成文件。完成后运行相关测试和
npm run check，并告诉我改了什么、验证结果如何。
```

本项目采用 [MIT License](./LICENSE)。
