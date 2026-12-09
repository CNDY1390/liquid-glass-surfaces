<p align="center"><img src="./website/corner.svg" width="360" alt="G2 连续圆角的曲率梳"></p>

<h1 align="center">liquid-glass-surfaces</h1>

<p align="center">
  <a href="./website/index.html#L84"><img src="https://img.shields.io/badge/core-0_dependencies-3f6f60?style=flat-square&amp;labelColor=343d38" alt="geometry 核心零依赖"></a>
  <a href="./AGENTS.md"><img src="https://img.shields.io/badge/TypeScript-typed-567b8a?style=flat-square&amp;logo=typescript&amp;logoColor=white&amp;labelColor=343d38" alt="内置 TypeScript 类型"></a>
  <a href="./website/index.html#L102"><img src="https://img.shields.io/badge/React-19-567b8a?style=flat-square&amp;logo=react&amp;logoColor=white&amp;labelColor=343d38" alt="支持 React 19"></a>
  <a href="./website/index.html#L114"><img src="https://img.shields.io/badge/Liquid_Glass-WebGL2-3f6f60?style=flat-square&amp;labelColor=343d38" alt="Liquid Glass 使用 WebGL2"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-3f6f60?style=flat-square&amp;labelColor=343d38" alt="Apache-2.0 许可证"></a>
</p>

<p align="center">
  为 Web 细致打磨的 Liquid Glass Tab 与 G2 连续圆角。<br>
  <a href="./README.md">English</a>
</p>

## Liquid Glass 其实没那么好做

至少现在的 AI 还写不出如此优美的效果

Liquid Glass 包括圆角曲率、按住效果、拖动惯性、背景反射等细节，需要逐个打磨

所以我做了这个库，你可以直接调用

**源码极简，开箱即用，无 AI slop，文档不烧心**

本项目包含 Apple 风格的 G2 连续圆角和 Liquid Glass 两个模块，如果只做卡片、图标，可以零依赖生成 SVG path，无需  WebGL。Liquid Glass 效果才需要 WebGL2

[在线 Demo](https://glass.cndy.dev/)

![Liquid Glass Demo](./assets/glass-tabs.webp)

## 技术栈

圆角: SVG path

Liquid Glass: WebGL2 shader

Credit to Kyant ([Shapes](https://github.com/Kyant0/Shapes), [AndroidLiquidGlass](https://github.com/Kyant0/AndroidLiquidGlass))

## 使用

1. Web 怎么做 Apple 风格的那种圆角？
2. Web 怎么做 Apple 风格的那种 Liquid Glass 效果？
3. 我需要快速看到 demo！

请看 [AGENTS.md](./AGENTS.md)
