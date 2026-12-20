# STOCK LAB 当前架构审查

> 审查分支：develop
> 审查方式：GitHub 源码静态检查，未运行项目、未连接真实数据源或券商。
> 原则：文件存在不代表功能已经可用；本报告不作为直接删除目录的依据。

## 1. 总体结论

当前项目已经有可复用的量化研究基础，但还没有形成真正可扩展的多券商架构。主要问题不是缺少目录，而是接口边界、注册机制、生命周期和数据契约尚未稳定。

建议：保留研究核心，先修数据接入与领域边界；交易系统重新定义接口，不沿用当前 TradingPipeline 作为实盘基础。

## 2. 当前目录盘点

| 路径 | 当前内容 | 初步处置 |
|---|---|---|
| core/models | 股票、行情、财务、估值、指数、ETF、新闻、交易等模型 | 保留，逐步规范 |
| core/storage | 基础存储、关系存储、Mongo 存储、Pipeline | 保留并评估实际使用 |
| core/trading | 当前主要是 PnL 计算 | 保留研究用途，交易领域模型需补齐 |
| infra/gateways | 股票、Crypto、Forex 数据 Gateway | 保留概念，拆分注册和领域契约 |
| infra/providers | AkShare、银河、腾讯、iFinD、Binance | 保留并按能力重构 |
| infra/managers | 股票、Crypto、Forex、商品 Manager | 股票优先，其他资产域按需启用 |
| infra/analysis | 财务分析、估值分析 | 保留 |
| infra/indicators | 技术指标计算 | 保留 |
| infra/service | FastAPI、行业表现、财务服务、路由 | 保留 API 能力，静态前端部署解耦 |
| docs | HTML/CSS/JS 页面，含 market、news、research、stock、trade、tools 等 | 逐页盘点；不等同于教材，不能整体删除 |
| tools | ETF 回测、股票分析、监控、策略，以及视频相关脚本 | 逐文件分类；量化脚本迁入正式模块，视频脚本迁出 |
| main.py | 大型股票信息中心示例，说明中仍包含模拟数据 | 评估后拆分或移除，不应直接视为核心入口 |
| tests | 指标、Provider、API、交易、风险等测试 | 保留，区分单元测试与网络集成测试 |
| common / utils | 常量、映射和通用工具 | 保留，逐步明确职责 |

## 3. 数据接入现状

### 3.1 已有 Provider

| Provider | 代码位置 | 当前观察 |
|---|---|---|
| 银河 | infra/providers/yinhe/gateway.py | 注册为 yinhe；行情、K 线、财务、估值、ETF 等方法较多，是当前主要股票 Provider |
| 腾讯 | infra/providers/tencent/gateway.py | 注册为 tencent；已有行情、K 线和部分财务方法，覆盖面与银河不一致 |
| AkShare | infra/providers/akshare/gateway.py | 注册为 akshare；已有行情、K 线、财务和估值方法 |
| iFinD | infra/providers/ifind/gateway.py | 类继承 StockDataGateway，但源码未看到注册装饰器；不能确认能通过统一注册入口创建 |
| Binance | infra/providers/binance/gateway.py | Crypto Gateway，不应进入股票 Provider 注册表 |
| Forex | infra/gateways/forex_data.py 与 Forex Manager | 资产域代码存在，但不应成为股票研究 MVP 的启动依赖 |

以上“已有”只代表代码文件和方法存在，不代表接口已通过测试、数据口径一致或当前环境可连接。

### 3.2 Provider 注册问题

- infra/registry.py 的注册表注解为 StockDataGateway 类型，但注册时同时允许 CryptoDataGateway，类型契约不成立。
- infra/__init__.py 只显式导入 AkShare 与银河 Gateway；腾讯、iFinD 未在该入口加载。
- infra/providers/__init__.py 声明导入 AkShare、银河、腾讯、Binance，但 __all__ 中 TencentGateway 与 BinanceGateway 之间缺少逗号，字符串会拼接。
- iFinD 类没有看到 GatewayRegistry 注册装饰器。
- 注册依赖 Python import 副作用，容易出现文件存在但未注册的情况。
- 建议先用显式加载清单与独立的 Market/Fundamental/Broker 注册中心，不急于引入动态插件扫描。

### 3.3 Gateway 契约问题

在 infra/gateways/stock_data.py 中观察到：
- fetch_equity_structure 和 fetch_equity_structures 抽象方法定义缺少 self 参数。
- fetch_etf_composition 默认实现调用 self.gateway.fetch_etf_composition，但该基类没有定义或初始化 self.gateway。
- fetch_cash_flow 只接收 symbol，财务报表接口的报告期参数需要统一核对。
- Provider 能力差异通过部分方法缺失或 NotImplementedError 表达，缺少机器可读的能力声明。
- 当前大接口把基础信息、行情、K 线、财务、估值、股权结构、ETF 成分等放在一起；应逐步拆为小接口或 Capability，避免每家 Provider 被迫实现不支持的能力。

## 4. DataManager 与服务启动

已确认问题：
- DataManager.__init__ 无条件创建股票和 Crypto Gateway；即使只研究 A 股，也需要 Binance 注册成功并创建 CryptoManager。
- start、stop、health_check 都把 stock 和 crypto Gateway 放入生命周期列表；Crypto 出错可能影响股票服务。
- infra/service/api.py 的 lifespan 硬编码 DataManager("yinhe")，没有按配置选择 Provider。
- API 启动时没有检查 data_manager.start() 的布尔结果，仍继续启动服务。
- DataManager.start 定义不接收 config 参数，但部分旧工具脚本调用 dm.start(config)，接口调用不一致。
- API 将 docs/ 作为静态前端根目录，并直接挂载多组页面；/document 挂载目录与当前目录盘点结果不一致，需要核查启动行为。
- infra/__init__.py 的 __all__ 包含未见定义的 TdxGateway。

建议：由配置驱动的 Application Container 按需创建服务；股票研究默认只装配股票数据源。Crypto/Forex 不应成为股票服务启动依赖。

## 5. 券商与交易代码现状

### 5.1 真实代码边界

- 全仓搜索未发现 BrokerAdapter、BrokerFactory 的实现。
- infra/trading_pipeline.py 引用了 base_storage、rel_storage、broker_interface 等模块路径；仓库可见存储实现实际位于 core/storage。
- 因此当前 TradingPipeline 不能视为已经可运行的券商接入实现。
- core/models/trading/stock_order.py 只有简化 StockOrderModel，状态仅有 PENDING 和 FILLED，缺少部分成交、撤单中、已撤、拒单、过期、失败等状态。
- 未发现完整的账户、资金、持仓、成交、交易费用和券商回报模型。

### 5.2 TradingPipeline 风险

当前顺序是先向券商提交订单，收到响应后才把订单记录放入内存队列，最后由后台消费者写数据库。风险包括：
- 进程在券商已接单、订单入队前崩溃，会导致本地丢失订单记录。
- 将 executed_quantity / executed_price 作为订单数量和价格，混淆委托与成交。
- 用本地毫秒时间戳构造订单 ID，不能作为可靠幂等键。
- 没有券商订单状态同步、部分成交更新、重复回报去重和日终对账。
- 内存队列不是订单事实记录的持久化保障。
- 未看到账户级风险检查或实盘交易开关。

结论：保留异步处理/存储作为可能的工程思路，但不要把此 Pipeline 直接接到真实账户。先建立 FakeBroker 和订单状态机，再实现券商适配器。

## 6. 研究代码与工具分类

### 建议保留或迁移为正式模块

- tools/etf_grid_backtest.py：ETF 网格回测研究脚本；需修复执行价格、成交路径、交易成本、现金约束等问题后再纳入标准回测模块。
- tools/etf_perfomance.py：ETF 表现分析，保留并迁移。
- tools/stock_analyze.py、stock_predict.py、stock_strategy.py：股票研究原型，评估复用并拆分确定性计算和 AI 解释。
- tools/stock_monitor.py、watchlists.py：可保留为研究工作流或产品功能。
- infra/analysis、infra/indicators、财务与估值服务：研究系统的核心资产。

### 建议迁出或删除前再确认

- tools/add_video_subtitle.py、tools/video_text_summary.py：属于视频内容生产，不属于量化研究。
- main.py：虽然名为股票信息中心，但文件说明其部分数据采集和耗时是模拟实现；先确认调用者，再决定拆分或归档。
- docs/news、docs/tools 等页面不一定是教程，可能是研究产品 UI；需逐页检查 API 依赖后再决定保留、改造或移除。

## 7. 建议目标架构

~~~text
API / CLI / Research UI
          |
Application Services / Use Cases
          |
Research Domain
Company | Financial | Valuation | Index | ETF
Factors | Strategy | Portfolio | Backtest
          |
Domain Models + Pure Calculation Core
          |
Ports (interfaces)
  |                    |                    |
MarketDataPort     FundamentalDataPort   BrokerPort
  |                    |                    |
Yinhe/Tencent/     AkShare/iFinD/         Broker A/B
AkShare/...        other vendors          PaperBroker
          |
Data Platform
Normalization | Quality | Cache | Storage | PIT
          |
AI Research Services
(调用研究用例，提供摘要/假设/解释，不替代计算核心)
~~~

关键边界：
- Market Data、Fundamental Data、Broker 三类端口独立。
- Provider 是外部系统适配器；领域模型不依赖第三方 SDK。
- 多个 Provider 实例可以并存，按数据类别、市场、能力和质量策略路由。
- 券商账户配置独立于行情数据源配置。
- 研究和回测在没有券商 SDK、没有券商凭据时必须可运行。
- 真实交易必须先经过订单状态机、风险控制和人工授权。

## 8. 推荐执行顺序

### P0-1：修复数据接入底座
1. 修复 Gateway 抽象接口签名和 ETF 默认方法。
2. 将 Stock、Crypto、Forex 注册分开，或采用明确的领域注册表。
3. 改为显式加载 Provider，确保 AkShare、银河、腾讯、iFinD 的注册状态可测试。
4. 给每个 Provider 加 capabilities 与覆盖范围声明。
5. DataManager 改为按需创建资产域，不默认初始化 Crypto。
6. 配置文件/环境变量控制数据源实例，API 不再硬编码银河。
7. 统一生命周期：启动失败必须可见，关闭时只关闭实际创建的服务。

### P0-2：建立多源契约测试
1. 为每类接口建立统一输入、输出、异常、时间、单位和空值规范。
2. 使用 Fake Provider 做不依赖网络的 CI 测试。
3. 为银河、腾讯、AkShare 做逐项能力对照，不强求每家 Provider 实现全部能力。
4. 对同一股票、同一交易日、同一字段建立跨源抽样校验。

### P0-3：独立设计多券商
1. 新建 BrokerPort 与 BrokerAdapter，不复用 StockDataGateway。
2. 定义 Account、Balance、Position、Order、Execution、Fee、TradingCalendar 模型。
3. 定义完整订单状态机和幂等键。
4. 先实现 FakeBroker / PaperBroker。
5. 通过模拟交易验收后，再逐家接入实际券商。

### P1：收敛产品范围
1. 保留现有研究 API 和有用页面，不因清理教程而误删研究 UI。
2. 将视频脚本迁出。
3. 将研究脚本逐个迁入 research/quant 模块并增加测试。
4. 把 README 从“数据采集/教程/交易/网页工具混合”改为“量化研究与 AI 分析”。
5. 上述基础稳定后，再决定静态前端是否独立部署。

## 9. 审查限制

- 本次为 GitHub 源码静态审查，未安装依赖、未运行单元测试、未连接真实数据源或券商。
- Provider 的可用性、数据准确性和实际覆盖范围，需要后续通过契约测试和真实数据抽样验证。
- docs 每个页面、tools 每个脚本及全部依赖引用尚未完成全量调用链盘点。
- 不应基于本报告直接删除目录；应逐个确认调用方和数据资产后执行迁移。


## 10. 补充发现：iFinD 当前无法直接纳入 Provider 装配

进一步检查 iFinD 文件顶部发现：
- infra/providers/ifind/gateway.py 从 infra.base 导入 StockDataGateway。
- 当前仓库 infra 目录没有 base.py；统一股票抽象实际位于 infra/gateways/stock_data.py。
- 文件还直接导入 iFinDPy，这是可选的商业 SDK；不能在普通股票研究环境启动时强制导入。
- 因此 iFinD 不只是“缺少注册装饰器”，还存在抽象类导入路径不一致，以及可选依赖隔离问题。

建议处理方式：
1. 先把 iFinD Gateway 改为依赖稳定的股票数据端口，不从 infra.base 导入。
2. 将 iFinDPy 导入延迟到实例初始化/连接阶段，或在缺少 SDK 时返回明确的 ProviderUnavailable 错误。
3. 增加可选依赖声明与配置说明，不把 iFinD SDK 设为基础安装必需项。
4. 完成离线 Fake Provider 测试后，再加入显式注册清单。

这也说明 Provider 装配不能简单地在 infra/__init__.py 一次性 import 所有 Provider；商业 SDK、可选依赖和网络客户端需要隔离加载。
