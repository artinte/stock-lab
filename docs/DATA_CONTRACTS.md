# Stock Lab Provider 与数据契约规范

> 状态：基础设计规范（Draft 1.0）  
> 适用对象：所有股票数据 Provider、Adapter、Repository 和 Research Engine。  
> 验收基准：DATA_ARCHITECTURE.md + DATA_DICTIONARY.md + 本文。

## 1. 契约目标

所有数据源必须通过统一契约接入 Stock Lab。Provider 可以有不同接口覆盖范围、字段质量和更新频率，但返回给上层的业务语义必须一致。

现有核心抽象为 infra/gateways/stock_data.py 的 StockDataGateway；现有装配由 infra/registry.py 和 infra/data_manager.py 管理。本规范先约束现有接口行为，再逐步补充能力声明、统一结果元数据和更细粒度异常类型。

不允许：
- 研究层直接调用 AmazingData、AkShare 或其他供应商 SDK。
- 将供应商原始 DataFrame 作为跨模块公共返回类型。
- 把未支持能力伪装成空数据或模拟数据。
- 把缺失字段静默填零。
- 将实时行情、最近交易日快照和延迟行情混称为实时数据。
- 在未验证字段口径前直接映射到标准字段。

## 2. Provider 生命周期契约

每个 Provider 必须提供：
- name：稳定且唯一的 Provider ID；
- display_name：可读名称；
- login(config) -> bool：建立连接并初始化必要资源；
- logout() -> None：释放连接和资源；
- health_check() -> bool：检查当前连接/服务状态；
- version -> str：Provider 或适配器版本；未知时可返回 unknown。

行为要求：
1. login 成功后才允许调用依赖连接的接口。
2. login 失败必须返回失败或抛出可识别异常，不能留下半初始化状态。
3. logout 应可重复调用，不应破坏进程。
4. health_check 只检查真实状态，不得用静态 True 冒充连接成功。
5. 凭据只能从配置/环境变量读取，不得写入日志、提交到仓库或进入 Raw 数据。
6. DataManager 负责装配与生命周期管理，不负责字段映射和财务计算。

## 3. 能力声明

不同 Provider 可以只支持部分数据域。后续建议为 Provider 增加 capability 声明，例如：
- security_basic_info
- quote_snapshot
- kline_history
- equity_structure
- corporate_actions
- balance_sheet
- income_statement
- cash_flow
- valuation
- etf_composition
- trading_calendar
- industry_classification
- estimates

每项能力至少包含 supported、history_available、granularity、limitations 等信息。当前 StockDataGateway 尚未统一实现能力声明；本节是目标契约，落地时先增加兼容属性，不要求现有 Provider 一次性全部实现。

未支持行为：
- 可选单条记录查询可返回 None，但调用方必须能够区分“无记录”和“能力不支持”。
- 对于明确不支持的接口，应抛出 NotImplementedError 或统一的 UnsupportedCapabilityError。
- 不得返回伪造记录、Mock 数据或空 DataFrame 造成成功假象。

## 4. 统一接口与返回语义

当前接口基线如下：

| 方法 | 返回类型 | 语义 |
|---|---|---|
| fetch_basic_info(symbol) | BasicInfo | 单证券主数据 |
| fetch_basic_infos(symbols) | list[BasicInfo] | 批量主数据 |
| fetch_kline(symbol, interval, start_time, end_time, limit) | list[Kline] | 单证券历史 K 线 |
| fetch_klines(symbols, ...) | dict[symbol, list[Kline]] | 批量历史 K 线 |
| fetch_quote(symbol, level) | Quote | 单证券行情快照 |
| fetch_quotes(symbols, level) | list[Quote] | 批量行情快照 |
| fetch_equity_structure(symbol) | EquityStructure or None | 单证券股本结构 |
| fetch_equity_structures(symbols) | list[EquityStructure] | 批量股本结构 |
| fetch_balance_sheet(symbol, period range) | list[BalanceSheet] | 资产负债表 |
| fetch_income_statement(symbol, period range) | list[IncomeStatement] | 利润表 |
| fetch_cash_flow(symbol, period range) | list[CashFlow] | 现金流量表 |
| fetch_financial(symbol, period range) | Financial | 财务聚合对象 |
| fetch_valuation(symbol) | Valuation | 估值数据 |
| fetch_etf_composition(symbol, trade_date) | provider-defined current result | ETF 持仓；当前需进一步标准化 |

注：上表是现有接口形态与目标语义的结合。实现时应以实际方法签名为准，不应为了文档假定所有 Provider 已支持全部方法。

### 4.1 证券代码

- 所有接口输入和标准模型输出使用 Stock Lab 标准代码。
- Provider 内部可转换成供应商代码。
- 代码转换必须可逆或有明确映射规则。
- 不允许仅凭六位代码猜测交易所；必须依据证券主数据或明确市场规则。

### 4.2 K 线

- 结果按 timestamp 升序排列。
- 查询区间采用闭区间还是半开区间，必须在统一接口层固定；目标约定为 start_time <= timestamp <= end_time。
- interval 必须是 Stock Lab 的标准周期枚举。
- timestamp 语义统一为周期开始时间，与当前 Kline 模型文档一致。
- 每条记录的 symbol、interval、timestamp 不得缺失。
- 必须验证 high >= max(open, close)、low <= min(open, close)、high >= low。
- 成交量和成交额单位必须已知；未知时不能进入标准研究计算。
- 复权序列必须标注 adjustment 类型，未复权数据不能假装为前复权。

### 4.3 Quote

- Quote 表示一个明确时间点的行情快照。
- timestamp 是市场行情时间，fetched_at 是系统抓取时间，二者不可混用。
- 若 Provider 返回的是最近交易日收盘行情，应明确标记为历史快照/收盘快照，而不是实时行情。
- 缺失字段保留 None；不得用 0 替代未知值。
- change_percent、turnover、amplitude 的单位统一为百分数百分点。
- volume、amount、market_cap 的单位必须按数据字典转换。

### 4.4 财务报表

- 报告期范围按闭区间查询。
- 年份和季度必须成对提供；季度范围为 1–4。
- 报表必须标注 report_date、report_type、statement_type、currency、unit 和 period_basis。
- statement_type 必须区分合并报表和母公司报表。
- period_basis 必须区分累计值和单季度值。
- 如果 Provider 仅返回累计数，Adapter 可以保留累计原值；单季度数由统一计算模块推导，不能在无版本匹配时直接相减。
- 归母净利润、扣非归母净利润、净利润和非经常性损益是不同概念。
- 更正/重述版本必须保留，不允许静默覆盖旧记录。
- 公告日缺失时必须标记质量警告；不可用于严格 PIT 回测，除非有其他可验证 available_at。

## 5. 单位与数值转换

Adapter 必须负责转换为标准单位，并记录转换规则：

| 数据 | 标准单位 |
|---|---|
| 股票价格 | 元/股 |
| 成交量 | 股（如源为手，按市场/品种规则换算并留痕） |
| 成交额 | 元 |
| 市值 | 元 |
| 股本 | 股 |
| 财务报表金额 | 元 |
| EPS | 元/股 |
| 百分比 | %，按百分点存储 |
| 倍数 | 倍 |

转换规则：
- 原始值和原始单位应保留在 Raw 层。
- 不允许通过数值量级猜单位。
- 不允许对已经是元的数据重复乘以 10,000。
- 货币换算必须记录汇率来源、汇率日期和换算规则；默认不对不同币种自动合并。
- 浮点精度和舍入应在展示层处理；财务计算内部应尽量使用 Decimal 或明确精度策略。

## 6. 错误处理

目标错误类别：
- AuthenticationError：认证失败；
- ConnectionError：连接/网络失败；
- RateLimitError：供应商限流；
- UnsupportedCapabilityError：能力不支持；
- InvalidSymbolError：证券代码无效；
- InvalidParameterError：请求参数非法；
- DataUnavailableError：供应商暂时无数据；
- DataSchemaError：原始字段结构变化或缺失；
- DataQualityError：数据不满足标准质量规则。

当前可先沿用 Python 标准异常和 NotImplementedError，但必须保持错误语义明确。不能用空列表掩盖认证失败、网络失败或字段解析失败。批量请求允许单标的失败，但返回结构必须能区分成功记录和失败原因；当前 list/dict 接口未来可增加统一结果对象。

## 7. 原始数据、标准化和血缘契约

每次数据获取建议生成采集记录：
- provider_id；
- endpoint / dataset；
- request parameters（脱敏）；
- fetched_at；
- response status；
- raw payload location / checksum；
- adapter version；
- normalization version；
- quality result。

原始响应留存要求：
1. Raw 层保留供应商原始字段和值，不做覆盖性改写。
2. 凭据、token、个人隐私和不应留存的敏感字段必须剔除。
3. 标准化失败时仍应尽可能保留原始响应和失败原因。
4. 标准记录可定位到原始记录。
5. 同一原始记录经不同版本 Adapter 转换时，保留标准化版本信息。

## 8. PIT 与版本契约

财务、股本、行业分类、指数成分和 ETF 持仓等历史可变数据必须支持版本与生效时间。

PIT 查询的逻辑条件：
- available_at <= query_as_of；
- effective_date <= query_effective_date（适用时）；
- 在上述约束内选择 query_as_of 时点可见的最新有效版本。

如果数据只有 report_date 而没有 announcement_date / available_at，则只能作为非 PIT 历史数据使用，不得宣称可用于无未来函数回测。

## 9. Provider 契约测试

每个 Provider 至少执行以下公共测试：

### 生命周期
- login 成功后 health_check 为真；
- login 失败能够明确失败；
- logout 后资源释放；
- 重复 login/logout 不造成状态损坏。

### 结构
- 返回对象类型符合接口定义；
- symbol 与请求标的匹配；
- 必需字段非空；
- 日期、时间、枚举可解析；
- 无供应商 DataFrame 泄漏到标准接口之外。

### 数值与单位
- OHLC 关系合法；
- 成交量、成交额、价格和市值单位明确；
- 百分比使用统一百分点语义；
- 财务金额已标准化为元；
- 不存在把缺失值静默转换为 0 的情况。

### 财务
- 三大报表报告期匹配；
- 合并/母公司口径明确；
- 累计/单季度口径明确；
- 归母与扣非口径不混淆；
- 更正版本不会覆盖历史版本；
- 报告期查询边界符合闭区间规则。

### PIT / 血缘
- available_at 与 announcement_date、fetched_at 区分；
- 历史 as-of 查询不会返回未来披露数据；
- 标准字段可追溯到来源字段和转换规则。

### 能力
- 未支持能力返回明确的不支持结果；
- 不返回 Mock 或伪造金融数据；
- 可选能力缺失不应导致 Provider 无法装配，除非接口声明为必需能力。

## 10. AmazingData（银河）验收方案

AmazingData 是第一个真实 Provider 验收对象，但不是标准定义者。验收按领域逐项完成：

1. **证券主数据**：代码格式、交易所、上市状态、上市日期、名称字段映射。
2. **K 线**：周期、时间戳语义、OHLC、成交量/成交额单位、未复权/复权口径、缺失交易日。
3. **行情快照**：确认数据时间；严格区分实时行情、延迟行情、最近交易日快照。
4. **三大报表**：报表类型、报告期、合并/母公司、币种、金额单位、累计/单季、归母/扣非口径。
5. **公告时点**：公告日期、可用时间是否能从数据源获得；缺失时标记 PIT 限制。
6. **股本结构**：总股本、无限售流通股、限售股、自由流通股定义与变更日期。
7. **估值**：供应商 PE/PB/PS 字段口径与 Stock Lab 自算结果对比，差异必须可解释。
8. **ETF 持仓**：成分代码、报告日期、权重单位、持仓份额/市值、披露延迟。

验收结果必须包含：原始样本、字段映射表、单位转换表、异常案例、契约测试结果和未支持能力清单。不得只凭接口调用成功就判定通过。

## 11. 兼容迁移规则

- 保持 StockDataGateway 现有公开方法可用，除非有独立版本升级和调用方迁移计划。
- 新增模型字段优先使用 Optional / 默认值，避免破坏旧构造调用。
- Provider 内部可以重构，但对外标准模型语义不得改变。
- 银河链路的请求、登录、缓存和字段解析应保持原样，直到对应变更有测试覆盖。
- 每次改造限制在一个明确主题：模型元数据、契约测试、Raw 留存、PIT 等分开提交。
- 任何测试未执行必须明确标注，不得将“测试代码已添加”表述为“测试通过”。

## 12. 验收清单

一个 Provider 只有在以下条件满足后，才能标记为符合 Stock Lab 标准：

- [ ] Provider 生命周期契约通过。
- [ ] 能力范围声明完整。
- [ ] 标准证券代码映射正确。
- [ ] 标准模型字段和类型正确。
- [ ] 数值单位和百分比口径正确。
- [ ] 财务报告期、报表口径和累计/单季语义明确。
- [ ] 原始数据、字段映射和转换规则可追溯。
- [ ] 数据质量检查通过或所有警告已解释。
- [ ] PIT 限制明确；支持 PIT 的数据通过 as-of 测试。
- [ ] 不支持能力明确表达，无 Mock 数据污染。
- [ ] 现有银河链路回归测试通过（涉及银河改动时）。

**最终原则：AmazingData 必须适配 Stock Lab 标准，而不是让 Stock Lab 标准反过来依赖 AmazingData 的字段设计。**
