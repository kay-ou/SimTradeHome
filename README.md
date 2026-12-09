# SimTrade

让交易想法，成为可以验证的策略。

SimTradeHome 是 SimTrade 生态的官方展示入口。你可以在这里了解数据、回测、机器学习与桌面研究工具，也可以先做一次模拟实验，再选择适合自己的研究方式。

## 先体验，再开始研究

点击首页的策略实验，打开 SimTradeDesk 示例工作台。在电脑和手机上，你都可以选择策略、修改参数并保存、运行模拟回测，再查看净值、风险指标、交易记录与历史结果。

工作台只在打开时加载，关闭后保留本次体验中的编辑内容和结果，方便再次比较。

手机上点击输入后，工作台会保持光标所在区域，不会在输入过程中自动切换步骤。完成修改后点击顶部的“完成输入”，再按引导保存和运行。

无需注册或安装，即可体验这些示例。准备开始真实研究时，再带入自己的数据和策略。

## 一个生态，四个入口

| 工具 | 适合解决的问题 |
| --- | --- |
| [SimTradeData](https://github.com/kay-ou/SimTradeData) | 获取、整理与管理历史金融数据，为研究准备数据基础。 |
| [SimTradeLab](https://github.com/kay-ou/SimTradeLab) | 编写交易规则、运行回测，检查策略的收益、风险与执行过程。 |
| [SimTradeML](https://github.com/kay-ou/SimTradeML) | 训练和评估预测模型，把机器学习信号加入策略研究。 |
| [SimTradeDesk](https://github.com/kay-ou/SimTradeDesk) | 在桌面工作台中完成策略开发、回测和结果分析。 |

这些工具可以独立使用，也可以组合成从数据准备到策略验证的研究流程。

## 选择你的起点

**希望快速进入研究流程**：从 [SimTradeDesk 桌面版](https://github.com/kay-ou/SimTradeDesk/releases/latest) 开始，准备历史数据，选择或编写策略，再运行回测。

**希望用 Python 自由构建**：从 [SimTradeLab 入门文档](https://github.com/kay-ou/SimTradeLab#-quick-start) 开始，按示例准备数据和策略，逐步扩展研究流程。

**已经有明确需求**：直接选择数据、回测或机器学习工具，不必一次使用整个生态。

## 关于模拟实验

首页实验使用合成行情，操作与结果均为模拟。它帮助你理解研究方法及收益与风险之间的取舍，不代表真实市场表现，也不会执行实际交易。

真实策略验证需要匹配的数据、交易成本和执行规则；可以在相应工具中继续研究。

## 项目与许可

各生态项目的许可与使用条件，请以对应项目说明为准。SimTradeDesk 的商业版本信息可在其项目页面查看。

## 本地验证与发布

安装依赖后运行完整检查：

```bash
npm ci
npm run check
```

完整检查依次运行模型与参数校验测试、生成 `_site/`，再验证真实浏览器中的桌面和手机交互。浏览器检查包含首次编辑时的视野稳定性、参数错误提示、保存与运行引导、结果对比，以及跳过和重看引导。

本地优先使用已安装的 Google Chrome；其他环境可先运行 `npx playwright install chromium`，或通过 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` 指定浏览器。测试输出保存在临时目录，失败时包含截图。

在仓库的 **Settings → Pages → Build and deployment** 中，将 **Source** 设为 **GitHub Actions**。默认分支更新后，`.github/workflows/pages.yml` 会先完成全部检查，通过后仅发布 `_site/`；拉取请求只运行检查。

构建产物包含自定义域名配置、`.nojekyll` 和带版本标识的资源。发布时使用完整构建产物，避免主页与工作台脚本版本不一致。
