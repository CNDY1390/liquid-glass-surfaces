<p align="center"><img src="./website/corner.svg" width="360" alt="Curvature combs on G2 continuous corners"></p>

<h1 align="center">liquid-glass-surfaces</h1>

<p align="center">
  <a href="./website/index.html#L84"><img src="https://img.shields.io/badge/core-0_dependencies-3f6f60?style=flat-square&amp;labelColor=343d38" alt="Geometry core: zero dependencies"></a>
  <a href="./AGENTS.md"><img src="https://img.shields.io/badge/TypeScript-typed-567b8a?style=flat-square&amp;logo=typescript&amp;logoColor=white&amp;labelColor=343d38" alt="TypeScript types included"></a>
  <a href="./website/index.html#L102"><img src="https://img.shields.io/badge/React-19-567b8a?style=flat-square&amp;logo=react&amp;logoColor=white&amp;labelColor=343d38" alt="Supports React 19"></a>
  <a href="./website/index.html#L114"><img src="https://img.shields.io/badge/Liquid_Glass-WebGL2-3f6f60?style=flat-square&amp;labelColor=343d38" alt="Liquid Glass uses WebGL2"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-3f6f60?style=flat-square&amp;labelColor=343d38" alt="License: Apache-2.0"></a>
</p>

<p align="center">
  Finely tuned Liquid Glass tabs and G2 continuous corners for the web.<br>
  <a href="./README.zh-CN.md">简体中文</a>
</p>

## Liquid Glass is harder than it looks

For now, AI still can't make it look this good.

The curvature of the corners, the lift on press, the inertia as you drag, and the way the glass bends the backdrop all take careful tuning.

So I built a library you can drop into your project.

**Minimal code. Ready to use. No AI slop. Crystal-clear docs.**

Just need Apple-style corners for a card or icon? Use the G2 geometry on its own to generate SVG paths with zero dependencies. Liquid Glass runs in a separate WebGL2 module.

[Live Demo](https://glass.cndy.dev/)

![Liquid Glass Demo](./assets/glass-tabs.webp)

## Tech stack

Corners use SVG paths.

Liquid Glass uses a WebGL2 shader.

Credit to Kyant ([Shapes](https://github.com/Kyant0/Shapes), [AndroidLiquidGlass](https://github.com/Kyant0/AndroidLiquidGlass))

## Usage

1. How do I make Apple-style rounded corners on the web?
2. How do I get Apple-style Liquid Glass on the web?
3. How do I get a demo running quickly?

See [AGENTS.md](./AGENTS.md).
