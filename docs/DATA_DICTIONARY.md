# Stock Lab 标准数据字典

> 状态：基础设计规范（Draft 1.0）  
> 本文定义领域字段的标准含义、类型、单位和口径。具体 Provider 可以有额外字段，但必须映射到本字典或明确标记为扩展字段。

## 1. 通用约定

### 1.1 类型与格式

- 日期：ISO 8601 日期，YYYY-MM-DD。
- 时间：ISO 8601 时间戳；存储时统一时区策略，A 股市场时间使用 Asia/Shanghai。
- 证券代码：Stock Lab 内部统一格式，例如 600519.SH、000001.SZ；供应商代码在 Adapter 内转换。
- 币种：ISO 4217，例如 CNY、HKD、USD。
- 布尔值：true / false；未知使用 null。
- 缺失值：使用 null 并保留缺失原因；不得把缺失统一转换为 0、空字符串或 -。
- 百分比：标准存储使用百分点数值，例如 5.25 表示 5.25%，不是 0.0525；若供应商返回比例值，Adapter 必须转换并记录规则。
- 金额：标准金额单位为元；股本数量单位为股；价格单位为元/股。其他币种保留币种代码。

### 1.2 元数据字段

下列元数据是标准数据记录的目标公共字段。当前模型尚未全部具备，后续以兼容方式逐步增加。

| 字段 | 类型 | 单位/格式 | 定义 |
|---|---|---|---|
| source | string | Provider ID | 数据供应商标识 |
| source_endpoint | string | 接口名 | 来源接口或数据集 |
| source_field | string | 字段名 | 主要原始字段映射 |
| fetched_at | datetime | 时间戳 | 实际抓取时间 |
| ingested_at | datetime | 时间戳 | 写入 Stock Lab 时间 |
| available_at | datetime | 时间戳 | 数据可用于市场研究的时间 |
| effective_date | date | 日期 | 业务事实生效日期 |
| currency | string | ISO 4217 | 金额币种 |
| unit | string | 规范单位 | 原始/标准单位说明 |
| version | string | 版本 | 来源或标准化版本 |
| quality_status | enum | pass/warning/fail/not_applicable | 质量检查状态 |
| lineage_id | string | ID | 原始数据及转换记录关联标识 |

## 2. Security：证券主数据

| 字段 | 类型 | 单位 | 定义 |
|---|---|---|---|
| symbol | string | - | Stock Lab 标准证券代码，主键组成部分 |
| name | string? | - | 证券简称 |
| company_name | string? | - | 公司全称 |
| exchange | enum/string | - | 交易所，例如 SSE、SZSE、BSE |
| market | string? | - | 上市板块，例如主板、创业板、科创板 |
| listing_date | date? | - | 上市日期 |
| delisting_date | date? | - | 退市日期 |
| listed_status | bool? | - | 是否上市；未知为 null |
| currency | string? | - | 交易/报价币种 |
| source | string? | - | 数据来源 |

当前对应模型：core/models/stock/basic_info.py 的 BasicInfo。当前模型已有 symbol、name、company_name、exchange、market、listing_date、delisting_date、listed_status、source；currency 等字段属于后续补充项。

## 3. Market：行情快照 Quote

| 字段 | 类型 | 单位 | 定义 |
|---|---|---|---|
| symbol | string | - | 标准证券代码 |
| timestamp | datetime? | 市场时间 | 行情对应时间，不等于抓取时间 |
| name | string? | - | 证券名称 |
| currency | string? | ISO 4217 | 报价币种 |
| last_price | decimal? | 元/股 | 最新价 |
| previous_close | decimal? | 元/股 | 前收盘价 |
| open_price | decimal? | 元/股 | 开盘价 |
| high_price | decimal? | 元/股 | 最高价 |
| low_price | decimal? | 元/股 | 最低价 |
| change | decimal? | 元/股 | 涨跌额 |
| change_percent | decimal? | % | 涨跌幅，按百分点存储 |
| amplitude | decimal? | % | 振幅，按百分点存储 |
| volume | decimal? | 股或手，必须显式声明 | 成交量 |
| amount | decimal? | 元 | 成交额 |
| average_price | decimal? | 元/股 | 成交均价 |
| turnover | decimal? | % | 换手率，按百分点存储 |
| volume_ratio | decimal? | 倍 | 量比 |
| market_cap | decimal? | 元 | 总市值 |
| float_market_cap | decimal? | 元 | 流通市值；必须注明流通股本口径 |
| limit_up | decimal? | 元/股 | 涨停价 |
| limit_down | decimal? | 元/股 | 跌停价 |
| status | string? | 标准枚举 | trading、suspended、closed 等 |

当前对应模型：core/models/quote.py 的 Quote。特别注意：Quote.volume 当前类型为 float，但单位需要 Provider 映射明确，不能默认所有源都是股。

## 4. Market：Kline

唯一键建议为 symbol + interval + timestamp。

| 字段 | 类型 | 单位 | 定义 |
|---|---|---|---|
| symbol | string | - | 标准证券代码 |
| interval | enum | - | K 线周期 |
| timestamp | datetime | 市场时间 | 当前模型定义为周期开始时间 |
| open | decimal | 元/股 | 开盘价 |
| high | decimal | 元/股 | 最高价 |
| low | decimal | 元/股 | 最低价 |
| close | decimal | 元/股 | 收盘价 |
| volume | decimal? | 股或手 | 成交量，必须显式声明 |
| amount | decimal? | 元 | 成交额 |
| adjustment | enum | - | none、forward、backward；目标扩展字段 |
| adjustment_factor | decimal? | - | 复权因子；建议独立数据集管理 |
| source | string? | - | Provider ID |
| fetched_at | datetime? | 时间戳 | 抓取时间 |

当前对应模型：core/models/stock/kline.py 的 Kline。当前模型没有复权标记和成交量单位字段，Provider 必须在契约/元数据中明确这些语义，后续再向模型补充。

## 5. Corporate Action：公司行动

目标数据集应至少支持：
- symbol：证券代码；
- action_type：cash_dividend、bonus_share、transfer_share、rights_issue、split、reverse_split 等；
- announcement_date：公告日期；
- record_date：股权登记日；
- ex_date：除权除息日；
- payment_date：派息日；
- cash_amount_per_share：每股现金分红，元/股；
- bonus_ratio：送股比例；
- transfer_ratio：转增比例；
- rights_ratio：配股比例；
- rights_price：配股价格，元/股；
- effective_date：生效日期；
- source / version / fetched_at。

当前仓库模型有 announcement、event 等相关领域对象，但本字典定义的是目标标准，不代表公司行动完整数据集已经实现。

## 6. Financial Statement：三大报表

### 6.1 财务公共字段

| 字段 | 类型 | 单位 | 定义 |
|---|---|---|---|
| symbol | string | - | 证券代码 |
| report_date | date | 日期 | 报告期截止日 |
| report_type | enum/string | - | annual、interim、quarterly 等报告类型 |
| statement_type | enum/string | - | consolidated 或 parent，合并/母公司口径 |
| period_basis | enum | - | cumulative 或 single_quarter，累计/单季度 |
| announcement_date | date? | 日期 | 公告日期 |
| available_at | datetime? | 时间戳 | 可用时点 |
| currency | string? | ISO 4217 | 币种 |
| unit | string? | - | 元、千元、万元等；标准化后金额统一为元 |
| is_restated | bool? | - | 是否更正/重述版本 |
| version | string? | - | 披露版本标识 |
| source | string? | - | 来源 |

当前三大报表模型包含 symbol、report_date、report_type、statement_type、announcement_date、currency 等字段；period_basis、unit、available_at、is_restated 等需逐步补齐。

### 6.2 Balance Sheet：资产负债表

当前模型字段与标准含义：

| 字段 | 标准单位 | 定义 |
|---|---|---|
| total_assets | 元 | 资产总计 |
| current_assets | 元 | 流动资产合计 |
| non_current_assets | 元 | 非流动资产合计 |
| cash | 元 | 货币资金/现金类科目，映射时须核对供应商定义 |
| cash_equivalent | 元 | 现金及现金等价物 |
| accounts_receivable | 元 | 应收账款 |
| inventory | 元 | 存货 |
| fixed_assets | 元 | 固定资产 |
| construction_in_progress | 元 | 在建工程 |
| intangible_assets | 元 | 无形资产 |
| goodwill | 元 | 商誉 |
| total_liabilities | 元 | 负债合计 |
| current_liabilities | 元 | 流动负债合计 |
| non_current_liabilities | 元 | 非流动负债合计 |
| short_term_debt | 元 | 短期借款/短期债务，具体映射口径须记录 |
| long_term_debt | 元 | 长期借款/长期债务，具体映射口径须记录 |
| accounts_payable | 元 | 应付账款 |
| bonds_payable | 元 | 应付债券 |
| lease_liability | 元 | 租赁负债 |
| total_equity | 元 | 所有者权益合计 |
| shareholders_equity | 元 | 归属于母公司股东权益 |
| minority_interest | 元 | 少数股东权益 |
| share_capital | 元 | 股本/实收资本，报表金额口径 |
| capital_reserve | 元 | 资本公积 |
| surplus_reserve | 元 | 盈余公积 |
| undistributed_profit | 元 | 未分配利润 |
| treasury_stock | 元 | 库存股 |

### 6.3 Income Statement：利润表

| 字段 | 标准单位 | 定义 |
|---|---|---|
| revenue | 元 | 营业收入 |
| total_operating_income | 元 | 营业总收入 |
| operating_cost | 元 | 营业成本 |
| total_operating_cost | 元 | 营业总成本 |
| selling_expense | 元 | 销售费用 |
| administrative_expense | 元 | 管理费用 |
| financial_expense | 元 | 财务费用 |
| rd_expense | 元 | 研发费用 |
| asset_impairment_loss | 元 | 资产减值损失 |
| credit_impairment_loss | 元 | 信用减值损失 |
| investment_income | 元 | 投资收益 |
| fair_value_change_income | 元 | 公允价值变动收益 |
| operating_profit | 元 | 营业利润 |
| total_profit | 元 | 利润总额 |
| income_tax | 元 | 所得税费用 |
| net_profit | 元 | 净利润 |
| net_profit_attributable | 元 | 归属于母公司股东的净利润 |
| non_recurring_net_profit | 元 | 非经常性损益净额；需与扣非净利润区分 |
| ebit | 元 | 息税前利润 |
| ebitda | 元 | EBITDA，需明确计算/披露口径 |
| eps | 元/股 | 基本每股收益 |
| diluted_eps | 元/股 | 稀释每股收益 |

扣非归母净利润是重要独立指标。当前字段 non_recurring_net_profit 的字面含义是非经常性损益净额，不能误映射成扣非归母净利润。后续应增加明确字段，例如 net_profit_attributable_ex_non_recurring。

### 6.4 Cash Flow：现金流量表

| 字段 | 标准单位 | 定义 |
|---|---|---|
| operating_cash_flow | 元 | 经营活动现金流量净额（需统一定义） |
| investing_cash_flow | 元 | 投资活动现金流量净额 |
| financing_cash_flow | 元 | 筹资活动现金流量净额 |
| operating_cash_inflow | 元 | 经营活动现金流入 |
| operating_cash_outflow | 元 | 经营活动现金流出 |
| investing_cash_inflow | 元 | 投资活动现金流入 |
| investing_cash_outflow | 元 | 投资活动现金流出 |
| financing_cash_inflow | 元 | 筹资活动现金流入 |
| financing_cash_outflow | 元 | 筹资活动现金流出 |
| capital_expenditure | 元 | 资本开支，需定义取值规则 |
| cash_received_from_sales | 元 | 销售商品、提供劳务收到的现金 |
| cash_paid_for_goods | 元 | 购买商品、接受劳务支付的现金 |
| cash_paid_to_employees | 元 | 支付给职工以及为职工支付的现金 |
| cash_received_from_borrowings | 元 | 取得借款收到的现金 |
| cash_paid_for_debt | 元 | 偿还债务支付的现金 |
| beginning_cash_balance | 元 | 期初现金及现金等价物余额 |
| ending_cash_balance | 元 | 期末现金及现金等价物余额 |
| net_change_in_cash | 元 | 现金及现金等价物净增加额 |
| free_cash_flow | 元 | 自由现金流，需明确计算公式 |
| fcff | 元 | 企业自由现金流 |
| fcfe | 元 | 股权自由现金流 |

现金流量表中的净额字段必须明确是报表披露值还是 Stock Lab 计算值。不得把 operating_cash_inflow 与 operating_cash_flow 混为一谈。

## 7. Equity Structure：股本结构

| 字段 | 类型 | 单位 | 定义 |
|---|---|---|---|
| symbol | string | - | 证券代码 |
| total_shares | decimal? | 股 | 总股本 |
| float_shares | decimal? | 股 | 无限售流通股本，须核对来源定义 |
| float_a_shares | decimal? | 股 | A 股流通股本 |
| float_b_shares | decimal? | 股 | B 股流通股本 |
| restricted_shares | decimal? | 股 | 限售股本 |
| free_float_shares | decimal? | 股 | 自由流通股本，目标扩展字段 |
| announcement_date | date? | 日期 | 股本变化公告日 |
| change_date | date? | 日期 | 股本变化日期 |
| ex_change_date | date? | 日期 | 除权/变更生效日期，须统一语义 |
| change_reason | string? | - | 变更原因 |
| source | string? | - | 数据来源 |

当前对应模型：core/models/equity_structure.py。自由流通股本必须与无限售流通股本分开，指数自由流通权重不得直接用 float_shares 替代。

## 8. Valuation：估值

| 字段 | 类型 | 单位 | 定义 |
|---|---|---|---|
| symbol | string | - | 证券代码 |
| timestamp | datetime? | 时间戳 | 估值价格时点 |
| report_date | date? | 日期 | 使用的财务报告期 |
| source | string? | - | 来源 |
| data_type | string? | - | provider 或 calculated |
| market_cap | decimal? | 元 | 总市值 |
| float_market_cap | decimal? | 元 | 流通市值 |
| pe_static | decimal? | 倍 | 静态市盈率 |
| pe_dynamic | decimal? | 倍 | 动态市盈率；必须标注预测口径 |
| pe_ttm | decimal? | 倍 | 滚动市盈率 |
| pb | decimal? | 倍 | 市净率 |
| ps_static | decimal? | 倍 | 静态市销率 |
| ps_ttm | decimal? | 倍 | 滚动市销率 |
| peg | decimal? | 倍 | PEG，必须定义增长率期间 |
| enterprise_value | decimal? | 元 | 企业价值 |
| ev_ebitda | decimal? | 倍 | 企业价值/EBITDA |
| earnings_yield | decimal? | % | 盈利收益率 |
| dividend_yield | decimal? | % | 股息率 |

估值记录还应逐步增加 price_timestamp、financial_version、formula_version、available_at、calculated_at、currency 等元数据。

## 9. Classification、Index、ETF 与 Estimate（目标领域）

这些领域属于标准数据架构范围，当前模型和接口可能尚不完整。

- Classification：provider、classification_system、industry_code、industry_name、level、effective_date、available_at。
- Index Constituents：index_symbol、constituent_symbol、weight、effective_date、announcement_date、available_at、weight_method、source。
- ETF Composition：fund_symbol、constituent_symbol、shares、market_value、weight、trade_date、report_date、available_at、source。
- Estimate：symbol、metric、period、value、currency、unit、analyst/source、published_at、available_at、version。
- Trading Calendar：exchange、trade_date、is_trading_day、session_open、session_close、session_type。

## 10. 需要优先补齐的语义缺口

1. 财务金额模型缺少统一 unit 字段，必须确认银河及其他源的金额单位后再统一换算。
2. 财务数据需要明确 cumulative / single_quarter，避免累计值误当单季值。
3. 扣非归母净利润必须独立字段，不得混淆 non_recurring_net_profit。
4. 公告时间、可用时间、抓取时间需要分开。
5. Kline 和 Quote 的成交量单位必须明确是股还是手。
6. Kline 复权类型和复权因子需要明确管理。
7. EquityStructure 需要明确 float_shares 的来源定义，并补充自由流通股本标准。
8. Valuation 需要记录财务版本和公式版本。
9. 所有数值字段要定义零值、负值、缺失值的处理规则。

以上缺口作为后续模型演进和 AmazingData 验收清单，不要求本次一次性修改模型。
