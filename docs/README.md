# 用户手册维护说明

本目录提供面向 SimTradeDesk 自有品牌 0.8.3 的用户手册。20 个章节在中文、英文和德文中具有相同 ID、步骤结构和功能范围；首页入口继承所选语言。三语正文独立提供，未使用中文回退冒充翻译。

顶部支持浅色、深色和跟随系统主题，与首页共用主题偏好并在刷新后恢复。正文、教学界面、弹窗及嵌入回测示例同步切换；设置章节的教学主题控件与顶部控件联动。主题切换保留本次编辑和学习位置，打印保持浅色。

内容包括安装、首次回测、数据管理、Python 编辑、回测设置、日志、结果与导出、历史比较、优化、版本、终端、账户、设置、更新、权限、PTrade 迁移、live.py，以及低代码和市场的版本差异。

教学界面是独立编写的网页实现，依据实际控件和流程组织，不是 Electron 桌面截图。均线示例和图表复用本站合成行情模型；CSV 导出真实产生示例文件。历史、版本、数据状态、账户状态和诊断预览只操作浏览器示例，绝不修改真实文件、下载行情、连接账户、执行 Python 或系统 Shell。

## 核查依据

- 本地 SimTradeDeskX 的 desktop/package.json：参考版本 0.8.3。
- App、RunPanel、StrategyPanel、EditorPanel、PythonEditor：工作台、资金下限、日期范围、基准、文件入口与快捷键。
- DataManagementDrawer：本地与远程状态、统一更新、合并、取消、失败与重试。
- ResultPanel、ComparePanel、VersionPanel：指标、导出、2–5 条记录比较及版本操作。
- OptimizerPanel、OptimizerRunPanel、OptimizerResultPanel：独立脚本、优化和留存区间、试验状态。
- AuthModal、UserDropdown、DiagnosticReportModal：登录流程、字体、T+1、目录、更新与 500 字符诊断描述。
- user-permissions.md 与 smoke-brand-config：品牌模块和订阅权限。当前自有品牌关闭低代码、策略市场和多策略，订阅不能开启关闭的品牌模块。
- SimTradeLab 官方 PTrade API 支持矩阵：兼容分类、同步成交与不支持项。本文不重复旧 README 的绝对兼容或固定 API 数量主张。

这里只记录参考来源，不复制私有源码、凭据或实际客户信息到公共站点。规则依据本地代码核查，不能证明每个已部署后端的即时状态；动态权益、价格和实际可用选项以软件反馈为准。

## 文件与发布产物

- content.zh.json、content.en.json、content.de.json：用户界面和章节正文。
- manual.mjs：导航、语言、字段参考、打印和离线下载。
- manual-scenes.mjs：教学场景；不依赖私有桌面源码。
- index.html、manual.css：页面结构和响应式显示。
- DESIGN.md：早期设计记录，保留作历史参考，不能视为当前交付状态。

`npm run build` 仅将页面、样式、三语资源和打包后的脚本放到 `_site/docs/`；本文件与设计记录不发布。

## 验证

`npm run test` 检查三语章节与步骤一致性、引用有效性及源码语言分离。

`npm run test:ui -- tests/ui/manual.spec.mjs` 验证热点、深链接、三语切换保留编辑、参数错误、保存和模拟运行、数据状态、历史比较、版本弹窗、手机布局、离线下载与首页入口。

维护时同时更新三语、适用版本与权限说明。只有经过验证的交互才显示成功状态；不得把教学模拟写成真实账户操作。软件帮助入口可以使用 `/docs/?lang=zh#run-settings/2/tutorial` 之类的稳定章节链接。
