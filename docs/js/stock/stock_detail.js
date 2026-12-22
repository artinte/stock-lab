/* =========================================================
   STOCK LAB
   股票详情页
========================================================= */


let currentSymbol = null;
let researchQualityRecords = [];
let currentPreviousClose = null;
let currentFinancialData = null;
let financialPeriodMode = "annual";
let financialTrendChart = null;
let industryRankingRows = [];

/* =========================================================
   页面初始化
========================================================= */

document.addEventListener("DOMContentLoaded", () => {
    currentSymbol = getStockSymbol();

    if (!currentSymbol) {

        showPageError("没有指定股票代码");

        return;
    }

    // 设置 K 线详情页链接
    updateKlineDetailLink();


    // 先显示当前股票代码
    setText("stockSymbol", currentSymbol);


    // 页面基础功能
    bindResearchTabs();
    bindPeriodButtons();
    bindFinancialPeriodButtons();
    renderFavoriteButton();


    // 第一阶段只加载真实基础数据：股票信息、银河行情和 K 线。
    loadStock();
    loadQuote();
    loadKline();
    loadIntradayVolume();
    loadIndustry();
    loadValuation();
    loadFinancial();

    // 财务报表、技术指标、资讯、公告和 AI 研究暂缓请求。
    // 估值使用银河行情与财务数据，由后端 ValuationAnalyzer 计算。

});



/* =========================================================
   获取当前股票代码
========================================================= */

function getStockSymbol() {

    const params = new URLSearchParams(
        window.location.search
    );

    let symbol = params.get("symbol");

    if (!symbol) {
        return null;
    }

    return symbol.trim().toUpperCase();

}



/* =========================================================
   API 请求
========================================================= */

async function requestAPI(path) {

    const response = await fetch(path);

    if (!response.ok) {

        throw new Error(
            `HTTP ${response.status}`
        );

    }

    const result = await response.json();

    return result;

}



/* =========================================================
   行情
========================================================= */

async function loadStock() {
    try {
        const result = await requestAPI(
            `/api/stock/${encodeURIComponent(currentSymbol)}`
        );

        if (!result || result.success === false) {
            throw new Error(
                result?.message || "股票数据不可用"
            );
        }
        console.log("股票数据:", result);
        const stock = result.data ?? result;

        setText(
            "stockName",
            stock.name
        );

        setText(
            "stockSymbol",
            stock.symbol || currentSymbol
        );

        setText(
            "stockMarket",
            stock.market || "A股"
        );

    } catch (error) {

        console.warn(
            "股票加载失败:",
            error
        );

    }
}

async function loadIndustryCategory() {
    try {
        const result = await requestAPI(
            `/api/industry_category/${encodeURIComponent(currentSymbol)}`
        );
        if (!result || result.success === false) {
            throw new Error(
                result?.message || "行业数据不可用"
            );
        }
        console.log("行业数据:", result);
        const industry = result.data ?? result;

        setText(
            "stockIndustry",
            [
                industry.level_1,
                industry.level_2,
                industry.level_3,
                industry.level_4
            ]
                .filter(Boolean)
                .join(" - ") || "未知行业"
        );

    } catch (error) {

        console.warn(
            "行业加载失败:",
            error
        );

    }
}


function updatePrice(price, change, changePercent) {

    const currentPrice =
        document.getElementById("currentPrice");

    const priceChange =
        document.getElementById("priceChange");

    const priceChangePercent =
        document.getElementById("priceChangePercent");

    const priceChangeBlock =
        document.querySelector(".price-change");


    // =========================================================
    // 最新价
    // =========================================================

    if (
        price !== null &&
        price !== undefined &&
        Number.isFinite(Number(price))
    ) {

        currentPrice.textContent =
            Number(price).toFixed(2);

    } else {

        currentPrice.textContent = "—";

    }


    // =========================================================
    // 涨跌额
    // =========================================================

    if (
        change !== null &&
        change !== undefined &&
        Number.isFinite(Number(change))
    ) {

        const changeValue = Number(change);

        priceChange.textContent =
            changeValue > 0
                ? `+${changeValue.toFixed(2)}`
                : changeValue.toFixed(2);

    } else {

        priceChange.textContent = "—";

    }


    // =========================================================
    // 涨跌幅
    // =========================================================

    if (
        changePercent !== null &&
        changePercent !== undefined &&
        Number.isFinite(Number(changePercent))
    ) {

        const percentValue = Number(changePercent);

        priceChangePercent.textContent =
            percentValue > 0
                ? `+${percentValue.toFixed(2)}%`
                : `${percentValue.toFixed(2)}%`;

    } else {

        priceChangePercent.textContent = "—";

    }


    // =========================================================
    // 涨跌状态
    // =========================================================

    const changeValue = Number(change);

    const elements = [
        currentPrice,
        priceChangeBlock
    ];

    elements.forEach(element => {

        if (!element) {
            return;
        }

        element.classList.remove(
            "positive",
            "negative",
            "flat"
        );

    });


    if (!Number.isFinite(changeValue)) {

        elements.forEach(element => {

            if (element) {
                element.classList.add("flat");
            }

        });

    } else if (changeValue > 0) {

        elements.forEach(element => {

            if (element) {
                element.classList.add("positive");
            }

        });

    } else if (changeValue < 0) {

        elements.forEach(element => {

            if (element) {
                element.classList.add("negative");
            }

        });

    } else {

        elements.forEach(element => {

            if (element) {
                element.classList.add("flat");
            }

        });

    }

}

async function loadQuote() {
    try {
        const result = await requestAPI(
            `/api/quote/${encodeURIComponent(currentSymbol)}`
        );

        if (!result || result.success === false) {
            throw new Error(
                result?.message || "行情数据不可用"
            );
        }

        console.log("行情数据:", result);

        const quote = result.data ?? result;
        recordDataQuality(
            "行情",
            quote.source || "行情数据源未提供",
            quote.timestamp || quote.trade_date || "—",
            formatDateTime(quote.fetched_at),
            quote.last_price == null ? "未返回最新价" : "行情快照已返回"
        );
        renderDataQuality();

        // ============================================================
        // 顶部行情
        // ============================================================

        updatePrice(
            quote.last_price,
            quote.change,
            quote.change_percent
        );

        setText(
            "quoteOpen",
            formatNumber(quote.open_price)
        );

        setText(
            "quoteHigh",
            formatNumber(quote.high_price)
        );

        setText(
            "quoteLow",
            formatNumber(quote.low_price)
        );

        setText(
            "quotePrevClose",
            formatNumber(quote.previous_close)
        );
        currentPreviousClose = Number.isFinite(Number(quote.previous_close))
            ? Number(quote.previous_close)
            : null;

        setText(
            "quoteAmount",
            formatAmount(quote.amount)
        );

        setText(
            "turnover",
            formatPercent(quote.turnover, false)
        );

        setText(
            "marketCap",
            formatAmount(quote.market_cap)
        );

        setText(
            "floatMarketCap",
            formatAmount(quote.float_market_cap)
        );


        // ============================================================
        // 详情页行情
        // ============================================================

        setText(
            "detailPrice",
            formatNumber(quote.last_price)
        );

        setText(
            "detailChange",
            formatSignedNumber(quote.change)
        );

        setText(
            "detailChangePercent",
            formatPercent(quote.change_percent)
        );

        setText(
            "detailVolume",
            formatVolume(quote.volume)
        );

        setText(
            "detailAmount",
            formatAmount(quote.amount)
        );

        setText(
            "detailTurnover",
            formatPercent(quote.turnover)
        );

        setText(
            "detailVolumeRatio",
            formatNumber(quote.volume_ratio)
        )

        setText(
            "detailAmplitude",
            formatPercent(quote.amplitude)
        )


        // ============================================================
        // 数据时间
        // ============================================================

        if (quote.timestamp) {

            setText(
                "dataTime",
                `数据：${quote.timestamp}`
            );

        } else {

            setText(
                "dataTime",
                "数据时间未提供"
            );

        }


        // ============================================================
        // 行情状态
        // ============================================================

        setText(
            "stockStatus",
            "行情正常"
        );


        // ============================================================
        // 52 周区间
        // ============================================================

        // 52 周区间从银河日 K 线计算，避免依赖行情接口未必返回的 year_low/year_high。
        loadYearRange(quote.last_price);

    } catch (error) {

        console.warn(
            "行情加载失败:",
            error
        );

        setText(
            "stockStatus",
            "行情暂不可用"
        );
        recordDataQuality("行情", "—", "—", "—", `加载失败：${error.message}`);
        renderDataQuality();

    }
}



/* =========================================================
   分时成交量数据
========================================================= */

async function loadIntradayVolume() {
    try {
        const endTime = new Date();
        const startTime = new Date(endTime.getTime() - 7 * 24 * 60 * 60 * 1000);
        const toLocalDateTime = date => {
            const pad = value => String(value).padStart(2, "0");
            return (
                `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T` +
                `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
            );
        };

        const query = new URLSearchParams({
            interval: "1m",
            start_time: toLocalDateTime(startTime),
            end_time: toLocalDateTime(endTime),
            limit: "5000"
        });
        const result = await requestAPI(
            `/api/kline/${encodeURIComponent(currentSymbol)}?${query.toString()}`
        );

        if (!result || result.success === false) {
            throw new Error(result?.message || "分钟 K 线数据不可用");
        }

        const klines = Array.isArray(result.data) ? result.data : [];
        if (!klines.length) {
            renderIntradayVolume([]);
            return;
        }

        // 只展示返回数据中最新交易日，避免把多个交易日的成交量混在一起。
        const latestTimestamp = klines
            .map(item => String(item.timestamp || ""))
            .filter(Boolean)
            .sort()
            .pop();
        const latestTradeDate = latestTimestamp ? latestTimestamp.slice(0, 10) : "";
        const latestDayKlines = klines.filter(
            item => String(item.timestamp || "").slice(0, 10) === latestTradeDate
        );

        renderIntradayVolumeFromKlines(latestDayKlines);
    } catch (error) {
        console.warn("分时成交量加载失败:", error);
        renderIntradayVolume([]);
    }
}


/* =========================================================
   K线
========================================================= */

async function loadKline(
    period = "day"
) {

    const chart = document.getElementById("chartContainer");
    const isIntraday = period === "minute";
    const intervalMap = {
        day: "1d",
        week: "1w",
        month: "1M",
        minute: "1m"
    };
    const interval = intervalMap[period] || period;
    const limit = isIntraday ? 5000 : 120;

    const endTime = new Date();
    const startTime = new Date(endTime.getTime());

    if (isIntraday) {
        startTime.setDate(startTime.getDate() - 10);
    } else if (period === "day") {
        startTime.setFullYear(startTime.getFullYear() - 1);
    } else if (period === "week") {
        startTime.setFullYear(startTime.getFullYear() - 3);
    } else if (period === "month") {
        startTime.setFullYear(startTime.getFullYear() - 10);
    }

    const toLocalDateTime = date => {
        const pad = value => String(value).padStart(2, "0");
        return (
            `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T` +
            `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
        );
    };

    const query = new URLSearchParams({
        interval,
        limit: String(limit),
        start_time: toLocalDateTime(startTime),
        end_time: toLocalDateTime(endTime)
    });

    try {
        chart.innerHTML = `<div class="data-loading">正在加载行情数据...</div>`;

        const result = await requestAPI(
            `/api/kline/${encodeURIComponent(currentSymbol)}?${query.toString()}`
        );

        if (!result || result.success === false) {
            throw new Error(result?.message || "K线数据不可用");
        }

        let data = Array.isArray(result.data) ? result.data : [];
        if (isIntraday && data.length) {
            const latestTimestamp = data
                .map(item => String(item.timestamp || item.datetime || item.time || ""))
                .filter(Boolean)
                .sort()
                .pop();
            const latestTradeDate = latestTimestamp.slice(0, 10);
            data = data.filter(item =>
                String(item.timestamp || item.datetime || item.time || "").slice(0, 10) === latestTradeDate
            );
        }

        if (!data.length) {
            throw new Error("暂无K线数据");
        }

        renderKline(data, { intraday: isIntraday });
    } catch (error) {
        console.warn("K线加载失败:", error);
        chart.innerHTML = `<div class="empty-state">暂无行情数据：${escapeHTML(error.message)}</div>`;
    }
}



/* =========================================================
   K线显示
========================================================= */

function renderKline(data, options = {}) {

    const chartContainer =
        document.getElementById(
            "chartContainer"
        );
    const technicalSummary =
        document.getElementById("technicalSummary");

    if (technicalSummary) {
        technicalSummary.style.display =
            options.intraday ? "none" : "";
    }

    if (
        !Array.isArray(data) ||
        data.length === 0
    ) {

        chartContainer.innerHTML =
            `<div class="empty-state">
                暂无K线数据
             </div>`;

        return;
    }


    /*
     * 创建图表容器
     */

    chartContainer.innerHTML =
        `<div
            id="klineChart"
            style="
                width: 100%;
                height: 100%;
            "
        ></div>`;


    const chart =
        echarts.init(
            document.getElementById(
                "klineChart"
            )
        );


    /*
     * 按时间排序
     */

    const getKlineTimestamp = item =>
        item.timestamp || item.datetime || item.time || "";

    const sortedData =
        [...data].sort((a, b) => {
            const timeA = new Date(getKlineTimestamp(a)).getTime();
            const timeB = new Date(getKlineTimestamp(b)).getTime();
            if (Number.isFinite(timeA) && Number.isFinite(timeB)) {
                return timeA - timeB;
            }
            return String(getKlineTimestamp(a)).localeCompare(
                String(getKlineTimestamp(b))
            );
        });


    /*
     * X轴时间
     */

    const dates =
        sortedData.map(
            item =>
                options.intraday
                    ? formatIntradayAxisTime(item.timestamp || item.datetime || item.time)
                    : formatKlineTime(item.timestamp)
        );


    /*
     * K线数据
     *
     * ECharts 顺序：
     *
     * [open, close, low, high]
     */

    const candles =
        sortedData.map(
            item => [
                Number(item.open),
                Number(item.close),
                Number(item.low),
                Number(item.high)
            ]
        );


    /*
     * 移动平均线：基于当前图表周期的收盘价计算。
     * 日 K 图中即为 MA5（5日线）和 MA20（20日线）。
     */
    const closes = sortedData.map(item => {
        const close = Number(item.close);
        return Number.isFinite(close) ? close : null;
    });

    const movingAverage = period => closes.map((_, index) => {
        if (index + 1 < period) return null;
        const window = closes.slice(index - period + 1, index + 1);
        if (window.some(value => value === null)) return null;
        return Number((window.reduce((sum, value) => sum + value, 0) / period).toFixed(4));
    });

    const ma5Data = movingAverage(5);
    const ma10Data = movingAverage(10);
    const ma20Data = movingAverage(20);
    const ma60Data = movingAverage(60);

    /*
     * 成交量
     */

    const volumes =
        sortedData.map(
            item =>
                Number(item.volume) || 0
        );

    /*
     * 分时均价：累计成交额 / 累计成交量。
     * 与普通移动平均线不同，它会随着当天交易持续重新计算。
     */
    let cumulativeVolume = 0;
    let cumulativeAmount = 0;
    const intradayAverageData = sortedData.map(item => {
        const volume = Number(item.volume) || 0;
        const amount = Number(item.amount);
        cumulativeVolume += volume;
        cumulativeAmount += Number.isFinite(amount)
            ? amount
            : volume * (Number(item.close) || 0);
        return cumulativeVolume > 0
            ? Number((cumulativeAmount / cumulativeVolume).toFixed(4))
            : null;
    });


    /*
     * 成交量颜色
     */

    const volumeData =
        sortedData.map(
            item => {

                const open =
                    Number(item.open);

                const close =
                    Number(item.close);

                return {
                    value:
                        Number(item.volume) || 0,

                    itemStyle: {
                        color:
                            close >= open
                                ? "#ef4444"
                                : "#22c55e"
                    }
                };

            }
        );

    const lowestPrice = options.intraday
        ? Math.min(...closes.filter(Number.isFinite))
        : Math.min(...sortedData.map(item => Number(item.low)).filter(Number.isFinite));
    const latestPrice = options.intraday
        ? (closes.length ? closes[closes.length - 1] : null)
        : Number(sortedData[sortedData.length - 1]?.close);

    const priceMarkLine = {
        silent: true,
        symbol: ["none", "none"],
        label: {
            position: "end",
            distance: [4, 0],
            fontSize: 10,
            backgroundColor: "rgba(255,255,255,.78)",
            borderRadius: 3,
            padding: [2, 4],
            overflow: "break"
        },
        data: []
    };

    if (Number.isFinite(latestPrice)) {
        priceMarkLine.data.push({
            yAxis: latestPrice,
            name: `现价 ${latestPrice.toFixed(2)}`,
            lineStyle: {
                color: "rgba(239,68,68,.38)",
                width: 1,
                type: "dashed"
            },
            label: {
                color: "rgba(185,28,28,.55)",
                formatter: () => `现价 ${latestPrice.toFixed(2)}`
            }
        });
    }

    const lowestIndex = options.intraday
        ? closes.findIndex(value => value === lowestPrice)
        : sortedData.findIndex(item => Number(item.low) === lowestPrice);
    const lowestMarkPoint = Number.isFinite(lowestPrice) && lowestIndex >= 0
        ? {
            silent: true,
            symbol: "triangle",
            symbolSize: [10, 8],
            symbolOffset: [0, 18],
            itemStyle: {
                color: "#2563eb"
            },
            label: {
                show: true,
                position: "left",
                distance: 8,
                formatter: () => `最低 ${lowestPrice.toFixed(2)}`,
                color: "#2563eb",
                backgroundColor: "rgba(255,255,255,.94)",
                borderColor: "#bfdbfe",
                borderWidth: 1,
                borderRadius: 3,
                padding: [2, 4],
                fontSize: 10
            },
            data: [{
                coord: [
                    lowestIndex,
                    lowestPrice
                ]
            }]
        }
        : undefined;


    /*
     * 配置
     */

    const option = {

        animation: false,

        legend: {
            show: !options.intraday,
            top: 2,
            left: 8,
            itemWidth: 14,
            itemHeight: 2,
            itemGap: 14,
            textStyle: {
                color: "#6b7280",
                fontSize: 11
            }
        },

        tooltip: {

            trigger: "axis",

            axisPointer: {
                type: "cross",
                crossStyle: {
                    color: "#94a3b8",
                    width: 1,
                    type: "dashed"
                },
                label: {
                    backgroundColor: "#334155",
                    color: "#fff",
                    fontSize: 11
                }
            },
            backgroundColor: "rgba(255,255,255,.96)",
            borderColor: "#dfe3e8",
            borderWidth: 1,
            padding: [10, 12],
            textStyle: {
                color: "#334155",
                fontSize: 12,
                lineHeight: 18
            },
            extraCssText: "box-shadow:0 8px 24px rgba(15,23,42,.12);border-radius:6px;",

            formatter: function (params) {

                const index =
                    params[0].dataIndex;

                const item =
                    sortedData[index];

                if (!item) {
                    return "";
                }

                if (options.intraday) {
                    return `
                        <div>
                            <strong>${formatKlineTooltipTime(item.timestamp)}</strong>
                            <div>最新价：${formatNumber(item.close)}</div>
                            <div>均价：${formatNumber(intradayAverageData[index])}</div>
                            <div>成交量：${formatVolume(item.volume)}</div>
                            <div>成交额：${formatAmount(item.amount)}</div>
                        </div>
                    `;
                }

                return `
                    <div>
                        <strong>
                            ${formatKlineTooltipTime(
                    item.timestamp
                )}
                        </strong>

                        <div>
                            开盘：
                            ${formatNumber(item.open)}
                        </div>

                        <div>
                            最高：
                            ${formatNumber(item.high)}
                        </div>

                        <div>
                            最低：
                            ${formatNumber(item.low)}
                        </div>

                        <div>
                            收盘：
                            ${formatNumber(item.close)}
                        </div>

                        <div>
                            MA5：
                            ${formatNumber(ma5Data[index])}
                        </div>

                        <div>
                            MA10：
                            ${formatNumber(ma10Data[index])}
                        </div>

                        <div>
                            MA20：
                            ${formatNumber(ma20Data[index])}
                        </div>

                        <div>
                            MA60：
                            ${formatNumber(ma60Data[index])}
                        </div>

                        <div>
                            成交量：
                            ${formatVolume(item.volume)}
                        </div>

                        <div>
                            成交额：
                            ${formatAmount(item.amount)}
                        </div>
                    </div>
                `;
            }
        },


        grid: options.intraday
            ? [
                {
                    left: 8,
                    right: 64,
                    top: 28,
                    height: "58%"
                },
                {
                    left: 8,
                    right: 64,
                    top: "72%",
                    height: "14%"
                }
            ]
            : [
                {
                    left: 8,
                    right: 64,
                    top: 38,
                    height: "58%"
                },
                {
                    left: 8,
                    right: 64,
                    top: "70%",
                    height: "17%"
                }
            ],


        xAxis: options.intraday
            ? [
                {
                    type: "category",
                    data: dates,
                    boundaryGap: false,
                    axisTick: { alignWithLabel: true },
                    axisLine: { lineStyle: { color: "#d1d5db" } },
                    axisLabel: { show: false }
                },
                {
                    type: "category",
                    gridIndex: 1,
                    data: dates,
                    boundaryGap: false,
                    axisTick: { alignWithLabel: true },
                    axisLine: { lineStyle: { color: "#d1d5db" } },
                    axisLabel: {
                        color: "#6b7280",
                        fontSize: 11,
                        margin: 8,
                        interval: 0,
                        formatter: (value, index) => {
                            if (value === "09:30" || value === "11:30" || value === "15:00") return value;
                            if (value === "10:30" || value === "14:00") return value;
                            if (index === dates.length - 1) return value;
                            return "";
                        }
                    }
                }
            ]
            : [
                {
                    type: "category",
                    data: dates,
                    boundaryGap: true,
                    axisLine: { lineStyle: { color: "#d1d5db" } },
                    axisLabel: {
                        color: "#6b7280",
                        fontSize: 11,
                        hideOverlap: true,
                        margin: 10
                    }
                },
                {
                    type: "category",
                    gridIndex: 1,
                    data: dates,
                    boundaryGap: true,
                    axisLabel: { show: false },
                    axisLine: { show: false }
                }
            ],


        yAxis: options.intraday
            ? [
                (currentPreviousClose
                    ? (() => {
                    const baseline = currentPreviousClose;
                    return {
                        scale: true,
                        position: "right",
                        min: value => value.min - Math.max((value.max - value.min) * 0.35, baseline * 0.002),
                        max: value => value.max + Math.max((value.max - value.min) * 0.35, baseline * 0.002),
                        splitNumber: 4,
                        axisLabel: {
                            color: "#6b7280",
                            fontSize: 11,
                            margin: 8,
                            formatter: value => Number(value).toFixed(2)
                        },
                        splitLine: {
                            lineStyle: { color: "#e9edf2" }
                        }
                    };
                    })()
                    : {
                    scale: true,
                    position: "right",
                    splitNumber: 4,
                    axisLabel: {
                        color: "#6b7280",
                        fontSize: 11,
                        margin: 8,
                        formatter: value => Number(value).toFixed(2)
                    },
                    splitLine: {
                        lineStyle: { color: "#e9edf2" }
                    }
                    }),
                {
                    scale: true,
                    gridIndex: 1,
                    position: "right",
                    splitNumber: 2,
                    axisLabel: {
                        color: "#9ca3af",
                        fontSize: 10,
                        margin: 6,
                        formatter: value => {
                            if (value >= 100000000) {
                                return `${(value / 100000000).toFixed(value % 100000000 === 0 ? 0 : 1)}亿`;
                            }
                            if (value >= 10000) {
                                return `${(value / 10000).toFixed(0)}万`;
                            }
                            return "";
                        }
                    },
                    splitLine: { show: false },
                    axisLine: { show: false },
                    axisTick: { show: false }
                }
            ]
            : [
                {
                    scale: true,
                    position: "right",
                    splitArea: { show: false },
                    interval: (() => {
                        const candleValues = sortedData.flatMap(item => [
                            Number(item.low),
                            Number(item.high)
                        ]).filter(Number.isFinite);
                        const range = candleValues.length
                            ? Math.max(...candleValues) - Math.min(...candleValues)
                            : 1;
                        const rough = range / 4;
                        if (rough <= 0.1) return 0.1;
                        if (rough <= 0.2) return 0.2;
                        if (rough <= 0.5) return 0.5;
                        if (rough <= 1) return 1;
                        return Math.ceil(rough);
                    })(),
                    axisLabel: {
                        color: "#6b7280",
                        fontSize: 11,
                        margin: 8,
                        formatter: value => Number(value).toFixed(2)
                    },
                    splitLine: {
                        lineStyle: { color: "#f0f0f0" }
                    }
                },
                {
                    scale: true,
                    gridIndex: 1,
                    position: "right",
                    min: 0,
                    max: (() => {
                        const max = Math.max(...volumes, 0);
                        if (max <= 0) return 1;
                        const unit = max >= 100000000 ? 100000000 : 10000000;
                        return Math.ceil(max / unit) * unit;
                    })(),
                    interval: (() => {
                        const max = Math.max(...volumes, 0);
                        if (max <= 0) return 1;
                        const unit = max >= 100000000 ? 100000000 : 10000000;
                        const roundedMax = Math.ceil(max / unit) * unit;
                        return Math.max(unit, Math.ceil(roundedMax / 3 / unit) * unit);
                    })(),
                    axisLabel: {
                        color: "#9ca3af",
                        fontSize: 10,
                        margin: 6,
                        formatter: value => {
                            if (value >= 100000000) {
                                return `${(value / 100000000).toFixed(value % 100000000 === 0 ? 0 : 1)}亿`;
                            }
                            if (value >= 10000) return `${(value / 10000).toFixed(0)}万`;
                            return "";
                        }
                    },
                    splitLine: { show: false }
                }
            ],


        dataZoom: options.intraday
            ? []
            : [
                {
                    type: "inside",
                    xAxisIndex: [0, 1],
                    start: sortedData.length > 60
                        ? Math.round(((sortedData.length - 60) / sortedData.length) * 100)
                        : 0,
                    end: 100
                },
                {
                    type: "slider",
                    xAxisIndex: [0, 1],
                    bottom: 0,
                    height: 14,
                    borderColor: "#e5e7eb",
                    backgroundColor: "#fafafa",
                    fillerColor: "rgba(37,99,235,.10)",
                    handleStyle: {
                        color: "#94a3b8",
                        borderColor: "#94a3b8"
                    },
                    moveHandleStyle: {
                        color: "#94a3b8"
                    },
                    textStyle: {
                        color: "#94a3b8",
                        fontSize: 10
                    },
                    dataBackground: {
                        lineStyle: { color: "#cbd5e1", width: 1 },
                        areaStyle: { color: "#f1f5f9" }
                    },
                    start: sortedData.length > 60
                        ? Math.round(((sortedData.length - 60) / sortedData.length) * 100)
                        : 0,
                    end: 100
                }
            ],


        series: [

            ...(options.intraday
                ? [
                    {
                        name: "分时",
                        type: "line",
                        data: closes,
                        smooth: false,
                        symbol: "none",
                        lineStyle: { width: 1.8, color: "#f59e0b" },
                        itemStyle: { color: "#f59e0b" },
                        markLine: priceMarkLine,
                        markPoint: lowestMarkPoint,
                        z: 4
                    },
                    {
                        name: "均价",
                        type: "line",
                        data: intradayAverageData,
                        smooth: false,
                        symbol: "none",
                        lineStyle: { width: 1.4, color: "#8b5cf6" },
                        itemStyle: { color: "#8b5cf6" },
                        z: 3
                    },
                    {
                        name: "成交量",
                        type: "bar",
                        xAxisIndex: 1,
                        yAxisIndex: 1,
                        barMaxWidth: 3,
                        data: volumeData,
                        itemStyle: {
                            borderWidth: 0
                        }
                    }
                ]
                : [{
                    name: "K线",
                    type: "candlestick",
                    data: candles,
                    barWidth: sortedData.length > 100 ? "55%" : "62%",
                    itemStyle: {
                        color: "#ef4444",
                        color0: "#22c55e",
                        borderColor: "#ef4444",
                        borderColor0: "#22c55e"
                    },
                    markLine: priceMarkLine,
                    markPoint: lowestMarkPoint
                }]),

            ...(options.intraday ? [] : [
                {
                    name: "MA5",
                    type: "line",
                    data: ma5Data,
                    smooth: false,
                    showSymbol: false,
                    connectNulls: false,
                    lineStyle: { width: 1.8, color: "#f59e0b" },
                    itemStyle: { color: "#f59e0b" },
                    z: 3
                },
                {
                    name: "MA10",
                    type: "line",
                    data: ma10Data,
                    smooth: false,
                    showSymbol: false,
                    connectNulls: false,
                    lineStyle: { width: 1.8, color: "#0f9d8a" },
                    itemStyle: { color: "#0f9d8a" },
                    z: 3
                },
                {
                    name: "MA20",
                    type: "line",
                    data: ma20Data,
                    smooth: false,
                    showSymbol: false,
                    connectNulls: false,
                    lineStyle: { width: 1.8, color: "#2563eb" },
                    itemStyle: { color: "#2563eb" },
                    z: 3
                },
                {
                    name: "MA60",
                    type: "line",
                    data: ma60Data,
                    smooth: false,
                    showSymbol: false,
                    connectNulls: false,
                    lineStyle: { width: 1.8, color: "#8b5cf6" },
                    itemStyle: { color: "#8b5cf6" },
                    z: 3
                },
                {
                    name: "成交量",
                    type: "bar",
                    xAxisIndex: 1,
                    yAxisIndex: 1,
                    data: volumeData
                }
            ])

        ]

    };


    chart.setOption(
        option
    );


    /*
     * 自适应
     */

    window.addEventListener(
        "resize",
        () => {
            chart.resize();
        }
    );


    /*
     * 更新最新指标
     */

    const latest =
        sortedData[
        sortedData.length - 1
        ];

    if (latest) {

        const latestIndex = sortedData.length - 1;
        setText("ma5", ma5Data[latestIndex] == null ? "—" : Number(ma5Data[latestIndex]).toFixed(2));
        setText("ma10", ma10Data[latestIndex] == null ? "—" : Number(ma10Data[latestIndex]).toFixed(2));
        setText("ma20", ma20Data[latestIndex] == null ? "—" : Number(ma20Data[latestIndex]).toFixed(2));
        setText("ma60", ma60Data[latestIndex] == null ? "—" : Number(ma60Data[latestIndex]).toFixed(2));

    }

}

function formatKlineTime(timestamp) {
    if (!timestamp) return "";

    // 坐标轴只显示月-日；完整年份保留在悬浮提示中。
    const raw = String(timestamp);
    const match = raw.match(/^\d{4}[-/](\d{2})[-/](\d{2})/);
    if (match) return `${match[1]}-${match[2]}`;

    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) return "";
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${month}-${day}`;
}


function formatIntradayAxisTime(timestamp) {
    if (!timestamp) return "";
    const raw = String(timestamp);
    const match = raw.match(/[T ](\d{2}:\d{2})/);
    if (match) return match[1];
    const date = new Date(timestamp);
    return Number.isNaN(date.getTime())
        ? raw
        : date.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false });
}


function formatKlineTooltipTime(timestamp) {

    if (!timestamp) {
        return "-";
    }

    const date =
        new Date(timestamp);

    if (Number.isNaN(date.getTime())) {
        return "-";
    }

    const year =
        date.getFullYear();

    const month =
        String(
            date.getMonth() + 1
        ).padStart(2, "0");

    const day =
        String(
            date.getDate()
        ).padStart(2, "0");

    const hour =
        String(
            date.getHours()
        ).padStart(2, "0");

    const minute =
        String(
            date.getMinutes()
        ).padStart(2, "0");

    return (
        `${year}-${month}-${day} ` +
        `${hour}:${minute}`
    );
}


function formatVolume(value) {

    const number =
        Number(value);

    if (!Number.isFinite(number)) {
        return "-";
    }

    if (number >= 100000000) {
        return (
            (number / 100000000)
                .toFixed(2) +
            "亿"
        );
    }

    if (number >= 10000) {
        return (
            (number / 10000)
                .toFixed(2) +
            "万"
        );
    }

    return number.toLocaleString();
}


function formatAmount(value) {

    const number =
        Number(value);

    if (!Number.isFinite(number)) {
        return "-";
    }

    if (number >= 100000000) {
        return (
            (number / 100000000)
                .toFixed(2) +
            "亿"
        );
    }

    if (number >= 10000) {
        return (
            (number / 10000)
                .toFixed(2) +
            "万"
        );
    }

    return number.toLocaleString();
}



/* =========================================================
   财务
========================================================= */

async function loadFinancial() {
    try {
        const result = await requestAPI(
            `/api/financial/${encodeURIComponent(currentSymbol)}`
        );
        if (!result || result.success === false) {
            throw new Error(result?.message || "财务数据不可用");
        }
        renderFinancial(result.data ?? result);
    } catch (error) {
        console.warn("财务加载失败:", error);
        recordDataQuality("财务报表", "—", "—", "—", `加载失败：${error.message}`);
        setText("financialQualityNote", "财务数据加载失败：" + error.message);
        renderDataQuality();
    }
}

function bindFinancialPeriodButtons() {
    document.querySelectorAll("[data-financial-period]").forEach(button => {
        button.addEventListener("click", () => {
            document.querySelectorAll("[data-financial-period]").forEach(item => {
                item.classList.toggle("active", item === button);
            });
            financialPeriodMode = button.dataset.financialPeriod || "annual";
            if (currentFinancialData) {
                renderFinancial(currentFinancialData);
            }
        });
    });
}

function getRecentFinancialRows(rows, mode) {
    const datedRows = rows
        .map(row => ({ ...row }))
        .filter(row => /^\d{8}$/.test(String(row.report_date || "")))
        .sort((a, b) => String(b.report_date).localeCompare(String(a.report_date)));

    if (!datedRows.length) return [];

    const latestYear = Number(String(datedRows[0].report_date).slice(0, 4));
    const earliestYear = latestYear - 9;
    let recentRows = datedRows.filter(row => {
        const year = Number(String(row.report_date).slice(0, 4));
        return year >= earliestYear && year <= latestYear;
    });

    if (mode === "annual") {
        recentRows = recentRows.filter(row =>
            String(row.report_date).slice(4, 8) === "1231"
        );
    }

    return recentRows;
}

function renderFinancialTrendChart(rows) {
    const element = document.getElementById("financialTrendChart");
    if (!element) return;

    if (typeof echarts === "undefined") return;

    if (!financialTrendChart) {
        financialTrendChart = echarts.init(element);
        window.addEventListener("resize", () => {
            if (financialTrendChart) financialTrendChart.resize();
        });
    }
    requestAnimationFrame(() => {
        if (financialTrendChart) financialTrendChart.resize();
    });

    const chartRows = rows
        .slice()
        .sort((a, b) =>
            String(a.report_date || "").localeCompare(
                String(b.report_date || "")
            )
        );

    const visibleChartRows = financialPeriodMode === "quarter"
        ? chartRows.slice(-16)
        : chartRows;

    if (!visibleChartRows.length) {
        financialTrendChart.clear();
        return;
    }

    const labels = visibleChartRows.map(row =>
        financialPeriodMode === "annual"
            ? String(row.report_date || "").slice(0, 4)
            : (row.period || String(row.report_date || ""))
    );
    const revenue = visibleChartRows.map(row =>
        row.revenue == null ? null : Number((Number(row.revenue) / 100000000).toFixed(2))
    );
    const profit = visibleChartRows.map(row =>
        row.profit == null ? null : Number((Number(row.profit) / 100000000).toFixed(2))
    );
    const netMargin = visibleChartRows.map(row =>
        row.net_margin == null ? null : Number(row.net_margin)
    );

    financialTrendChart.setOption({
        animation: false,
        color: ["#2563eb", "#ef4444", "#16a34a"],
        tooltip: {
            trigger: "axis",
            axisPointer: { type: "shadow" },
            backgroundColor: "rgba(255,255,255,.96)",
            borderColor: "#dfe3e8",
            borderWidth: 1,
            padding: [10, 12],
            textStyle: { color: "#334155", fontSize: 12 }
        },
        legend: {
            show: false
        },
        grid: {
            left: 58,
            right: 64,
            top: 24,
            bottom: financialPeriodMode === "quarter" ? 48 : 36
        },
        xAxis: {
            type: "category",
            boundaryGap: true,
            data: labels,
            axisTick: { alignWithLabel: true },
            axisLine: { lineStyle: { color: "#d1d5db" } },
            axisLabel: {
                color: "#6b7280",
                fontSize: 11,
                hideOverlap: true,
                interval: financialPeriodMode === "quarter" ? 3 : 0
            }
        },
        yAxis: [
            {
                type: "value",
                position: "right",
                splitNumber: 4,
                axisLabel: {
                    color: "#6b7280",
                    fontSize: 10,
                    formatter: value => `${Number(value).toLocaleString()}亿`
                },
                splitLine: { lineStyle: { color: "#eef0f3" } }
            },
            {
                type: "value",
                position: "left",
                min: value => Math.max(0, Math.floor(value.min - 5)),
                max: value => Math.ceil(value.max + 5),
                splitNumber: 4,
                axisLabel: {
                    color: "#6b7280",
                    fontSize: 10,
                    formatter: value => `${value}%`
                },
                splitLine: { show: false }
            }
        ],
        dataZoom: [],
        series: [
            {
                name: "营业收入",
                type: financialPeriodMode === "annual" ? "bar" : "line",
                yAxisIndex: 0,
                barMaxWidth: financialPeriodMode === "annual" ? 28 : 10,
                symbol: "circle",
                symbolSize: financialPeriodMode === "annual" ? 0 : 3,
                smooth: false,
                lineStyle: {
                    width: 2,
                    color: "#2563eb"
                },
                itemStyle: {
                    color: "#2563eb",
                    borderRadius: financialPeriodMode === "annual"
                        ? [3, 3, 0, 0]
                        : 0
                },
                data: revenue
            },
            {
                name: "归母净利润",
                type: financialPeriodMode === "annual" ? "bar" : "line",
                yAxisIndex: 0,
                barMaxWidth: financialPeriodMode === "annual" ? 28 : 10,
                symbol: "circle",
                symbolSize: financialPeriodMode === "annual" ? 0 : 3,
                smooth: false,
                lineStyle: {
                    width: 2,
                    color: "#ef4444"
                },
                itemStyle: {
                    color: "#ef4444",
                    borderRadius: financialPeriodMode === "annual"
                        ? [3, 3, 0, 0]
                        : 0
                },
                data: profit
            },
            {
                name: "净利率",
                type: "line",
                yAxisIndex: 1,
                symbol: "circle",
                symbolSize: 5,
                smooth: false,
                lineStyle: { width: 2, color: "#16a34a" },
                itemStyle: { color: "#16a34a" },
                data: netMargin
            }
        ]
    }, true);
}

/* =========================================================
   财务显示：匹配 StockFinancialService 的真实返回结构
========================================================= */

function renderFinancial(data) {
    if (!data) return;
    currentFinancialData = data;

    const summary = data.summary || {};
    const rows = Array.isArray(data.trend) ? data.trend : [];
    const metadata = data.metadata || {};
    const reportDate = summary.report_date || metadata.report_date || "—";
    const source = metadata.source || "数据源未提供标识";
    const fetchedAt = formatDateTime(metadata.fetched_at);

    setText("financialRevenue", formatAmount(summary.revenue));
    setText("financialRevenueGrowth", "同比 " + formatPercent(summary.revenue_growth));
    setText("financialProfit", formatAmount(summary.net_profit));
    setText("financialProfitGrowth", "同比 " + formatPercent(summary.net_profit_growth));
    setText("financialAdjustedProfit", formatAmount(summary.net_profit_attributable_ex_non_recurring));
    setText("operatingCashFlow", formatAmount(summary.operating_cash_flow));
    setText("netAssets", formatAmount(summary.net_assets));
    setText("financialROE", formatPercent(summary.roe));
    setText("financialDebtRatio", formatPercent(summary.debt_ratio, false));
    setText("overviewDebtRatio", formatPercent(summary.debt_ratio, false));
    setText("financialGrossMargin", formatPercent(summary.gross_margin, false));
    setText("grossMargin", formatPercent(summary.gross_margin, false));
    setText("netMargin", formatPercent(summary.net_margin, false));
    setText("revenueGrowth", formatPercent(summary.revenue_growth));
    setText("profitGrowth", formatPercent(summary.net_profit_growth));
    setText("roe", formatPercent(summary.roe));
    setText("roeDesc", summary.roe == null ? "尚未接入披露口径的加权 ROE" : "数据源披露值");
    setText("grossMarginDesc", summary.gross_margin == null ? "暂无数据" : "毛利 / 营业收入");
    setText("dividendYield", "—");
    setText("cashFlowStatus",
        summary.operating_cash_flow == null ? "暂无数据" :
        Number(summary.operating_cash_flow) > 0 ? "经营现金流为正" :
        Number(summary.operating_cash_flow) < 0 ? "经营现金流为负" : "经营现金流为零"
    );
    setText("financialReportMeta", `报告期：${reportDate} · 来源：${source}`);
    setText("financialQualityNote",
        (metadata.limitations || []).length
            ? "数据限制：" + metadata.limitations.join("；")
            : "当前返回字段未报告额外限制。"
    );

    const tenYearRows = rows.length
        ? getRecentFinancialRows(rows, financialPeriodMode)
        : [];
    renderFinancialTrendChart(tenYearRows);

    const tbody = document.getElementById("financialTableBody");
    if (tbody) {
        if (!rows.length) {
            tbody.innerHTML = '<tr><td colspan="12">暂无财务历史记录</td></tr>';
        } else {
            if (!tenYearRows.length) {
                tbody.innerHTML = '<tr><td colspan="12">最近 10 年暂无财务历史记录</td></tr>';
            } else {
                tbody.innerHTML = tenYearRows.map(row => `
                <tr>
                    <td>${escapeHTML(row.period || row.report_date || "—")}</td>
                    <td>${escapeHTML(row.announcement_date || "—")}</td>
                    <td>${formatAmount(row.revenue)}</td>
                    <td>${formatPercent(row.revenue_growth)}</td>
                    <td>${formatAmount(row.profit)}</td>
                    <td>${formatPercent(row.net_profit_growth)}</td>
                    <td>${formatAmount(row.net_profit_attributable_ex_non_recurring)}</td>
                    <td>${formatAmount(row.operating_cash_flow)}</td>
                    <td>${formatAmount(row.net_assets)}</td>
                    <td>${formatPercent(row.gross_margin, false)} / ${formatPercent(row.net_margin, false)}</td>
                    <td>${formatPercent(row.debt_ratio, false)}</td>
                    <td>${formatPercent(row.roe, false)}</td>
                </tr>
                `).join("");
            }
        }
    }

    const totalCount =
        Number(metadata.income_report_count || 0) +
        Number(metadata.balance_report_count || 0) +
        Number(metadata.cash_flow_report_count || 0);
    setText("overviewReportDate", reportDate);
    setText("overviewDataSource", source);
    setText("overviewFetchedAt", fetchedAt);
    setText("overviewFinancialCount", totalCount ? String(totalCount) : "暂无记录");
    setText("overviewDataStatus",
        (metadata.limitations || []).length ? "部分字段未接入" : "已获取"
    );
    setText("overviewDataNote",
        (metadata.limitations || []).join("；") || "财务报表已返回。请结合报告期和来源使用。"
    );

    recordDataQuality(
        "财务报表",
        source,
        reportDate,
        fetchedAt,
        rows.length ? `财报原始字段 + 服务端派生指标；${rows.length} 个报告期` : "未返回历史记录"
    );
    renderDataQuality();
}

/* =========================================================
   估值
========================================================= */


async function loadValuation() {
    try {
        const result = await requestAPI(
            `/api/valuation/${encodeURIComponent(currentSymbol)}`
        );

        if (!result || result.success === false) {
            throw new Error(
                result?.message || "估值数据不可用"
            );
        }
        console.log("估值数据:", result);

        const data =
            result.data ??
            result;

        renderValuation(data);

    }
    catch (error) {
        console.warn("估值加载失败:", error);
        recordDataQuality("估值", "—", "—", "—", `加载失败：${error.message}`);
        renderDataQuality();
    }

}



/* =========================================================
   估值显示
========================================================= */

function renderValuation(data) {
    if (!data) return;

    setText("peTtm", formatNumber(data.pe_ttm));
    setText("summaryPE", formatMultiple(data.pe_ttm));
    setText("summaryPB", formatMultiple(data.pb));
    setText("summaryPEG", formatNumber(data.peg));
    setText("valuationPE", formatMultiple(data.pe_ttm));
    setText("valuationPB", formatMultiple(data.pb));
    setText("valuationPS", formatMultiple(data.ps_ttm));
    setText("valuationDividend", formatPercent(data.dividend_yield, false));

    const source = data.source || "数据源未提供标识";
    const reportDate = data.report_date || "—";
    const timestamp = formatDateTime(data.timestamp);
    setText("valuationMeta", `来源：${source} · 财务报告期：${reportDate} · 估值时点：${timestamp}`);
    setText("valuationCurrent", formatMultiple(data.pe_ttm));
    setText("valuationHistoryStatus", "当前接口仅返回单期估值结果，未提供历史 PE/PB 序列，无法计算历史分位。");
    setText("valuationNote", "当前 PE-TTM、PB、PS-TTM 为本次估值结果；历史低位、中位数、高位及分位数尚未接入。");
    setText("valuationPeersStatus", "暂无经过验证的同行样本、预测盈利和可比估值数据，暂不计算合理估值区间。");

    recordDataQuality(
        "估值",
        source,
        reportDate,
        timestamp,
        data.pe_ttm != null || data.pb != null ? `已返回估值字段（${data.data_type || "类型未标注"}）` : "估值字段不完整"
    );
    renderDataQuality();
}

/* =========================================================
   行业
========================================================= */

async function loadIndustry() {

    try {

        const result = await requestAPI(
            `/api/industry/${encodeURIComponent(currentSymbol)}`
        );


        if (!result || result.success === false) {

            throw new Error(
                result?.message || "行业数据不可用"
            );

        }


        const data =
            result.data ??
            result;


        renderIndustry(data);
        await loadIndustryPeers();
        await loadIndustryRanking();

    }
    catch (error) {
        console.warn("行业加载失败:", error);
        recordDataQuality("行业分类", "—", "—", "—", `加载失败：${error.message}`);
        renderDataQuality();
    }

}



async function loadIndustryPeers() {
    const container = document.getElementById("competitorGrid");
    if (!container) return;

    try {
        const result = await requestAPI(
            `/api/industry/peers/${encodeURIComponent(currentSymbol)}`
        );
        if (!result || result.success === false) {
            throw new Error(result?.detail || result?.message || "同行候选数据不可用");
        }

        const peers = Array.isArray(result.data) ? result.data : [];
        const path = Array.isArray(result.classification_path)
            ? result.classification_path.join(" / ")
            : "";

        if (!peers.length) {
            container.textContent = path
                ? `四级分类：${path}。当前分类下暂无其他上市公司。`
                : "暂无完整四级行业分类，无法匹配同行候选。";
            return;
        }

        container.className = "industry-peer-chips";
        const visiblePeers = peers.slice(0, 12);
        container.innerHTML =
            `<div class="industry-peer-summary">同分类同行候选（${peers.length} 家）</div>` +
            `<div class="industry-peer-list">` +
            visiblePeers.map(peer =>
                `<a href="detail.html?symbol=${encodeURIComponent(peer.symbol)}">${escapeHTML(peer.name)}<small>${escapeHTML(peer.symbol)}</small></a>`
            ).join("") +
            (peers.length > visiblePeers.length
                ? `<span class="industry-peer-more">+${peers.length - visiblePeers.length}</span>`
                : "") +
            `</div>`;
    } catch (error) {
        console.warn("同行候选加载失败:", error);
        container.textContent = `同行候选加载失败：${error.message}`;
    }
}

async function loadIndustryRanking() {
    const tabs = document.getElementById("industryRankingDimension");
    const tbody = document.getElementById("industryRankingBody");
    const meta = document.getElementById("industryRankingMeta");
    if (!tbody) return;

    try {
        const result = await requestAPI(
            `/api/industry/ranking/${encodeURIComponent(currentSymbol)}`
        );
        if (!result || result.success === false) {
            throw new Error(result?.detail || result?.message || "行业排名数据不可用");
        }

        industryRankingRows = Array.isArray(result.data) ? result.data : [];
        const path = Array.isArray(result.classification_path)
            ? result.classification_path.join(" / ")
            : "";
        setText(
            "industryRankingMeta",
            `${path ? path + " · " : ""}共 ${industryRankingRows.length} 家同行候选`
        );

        if (tabs) {
            tabs.querySelectorAll("[data-industry-dimension]").forEach(button => {
                button.onclick = () => {
                    tabs.querySelectorAll("[data-industry-dimension]").forEach(item => {
                        item.classList.toggle("active", item === button);
                        item.setAttribute("aria-selected", item === button ? "true" : "false");
                    });
                    renderIndustryRanking(button.dataset.industryDimension);
                };
            });
        }
        renderIndustryRanking("revenue");
    } catch (error) {
        console.warn("行业排名加载失败:", error);
        tbody.innerHTML = `<tr><td colspan="6">行业排名加载失败：${escapeHTML(error.message)}</td></tr>`;
        setText("industryRankingMeta", "暂无可用排名数据");
    }
}

function renderIndustryRanking(dimension) {
    const tbody = document.getElementById("industryRankingBody");
    if (!tbody) return;

    document.querySelectorAll("[data-industry-column]").forEach(header => {
        header.classList.toggle(
            "is-selected",
            header.dataset.industryColumn === dimension
        );
    });

    const ascending = dimension === "pe_ttm";
    const ranked = industryRankingRows
        .filter(row => {
            const value = Number(row[dimension]);
            return Number.isFinite(value);
        })
        .sort((a, b) => {
            const valueA = Number(a[dimension]);
            const valueB = Number(b[dimension]);
            return ascending ? valueA - valueB : valueB - valueA;
        });

    if (!ranked.length) {
        tbody.innerHTML = '<tr><td colspan="6">该维度暂无可用数据</td></tr>';
        return;
    }

    const currentCode = String(currentSymbol || "").replace(/\..*$/, "");
    tbody.innerHTML = ranked.map((row, index) => {
        const code = String(row.symbol || "").replace(/\..*$/, "");
        const isCurrent = code === currentCode;
        const displayName = isCurrent
            ? (document.getElementById("stockName")?.textContent?.trim() || row.name || code)
            : (row.name || code);

        return `
            <tr class="${isCurrent ? "is-current" : ""}">
                <td><span class="industry-rank-number${index < 3 ? " top" : ""}">${index + 1}</span></td>
                <td>
                    <a href="detail.html?symbol=${encodeURIComponent(code)}">${escapeHTML(displayName)}</a>
                    <small>${escapeHTML(code)}</small>
                </td>
                <td class="${dimension === "revenue" ? "is-selected" : ""}">${formatAmount(row.revenue)}</td>
                <td class="${dimension === "net_profit" ? "is-selected" : ""}">${formatAmount(row.net_profit)}</td>
                <td class="${dimension === "net_margin" ? "is-selected" : ""}">${formatPercent(row.net_margin, false)}</td>
                <td class="${dimension === "debt_ratio" ? "is-selected" : ""}">${formatPercent(row.debt_ratio, false)}</td>
            </tr>
        `;
    }).join("");

    const currentRankIndex = ranked.findIndex(row =>
        String(row.symbol || "").replace(/\..*$/, "") === currentCode
    );
    const currentRankText = currentRankIndex >= 0
        ? `行业第${currentRankIndex + 1}名`
        : "暂无排名";
    setText("industryRank", currentRankText);
    setText("industryResearchRank", currentRankText);
}

/* =========================================================
   行业显示
========================================================= */

function renderIndustry(data) {
    if (!data) return;

    const levels = [
        data.level_1,
        data.level_2,
        data.level_3,
        data.level_4
    ].filter(Boolean);
    const path = levels.join(" / ") || "暂无行业分类";
    setText("stockIndustry", levels.join(" - ") || "未知行业");
    setText("industryName", levels[levels.length - 1] || "暂无行业分类");
    setText("detailIndustry", levels[levels.length - 1] || "暂无行业分类");
    setText("industryPath", path);
    setText("industryDescription", levels.length
        ? "以上为已获取的行业分类信息。行业排名支持按营业收入、净利润、净利率和资产负债率切换。"
        : "暂无可用行业分类数据。");
    setText("industryRank", "暂无数据");
    setText("industryResearchRank", "暂无数据");
    setText("industryPosition", "暂无数据");
    setText("industryResearchPosition", "暂无数据");
    setText("industryProfitability", "暂无数据");
    setText("industryResearchProfitability", "暂无数据");
    setText("industryMoat", "暂无数据");
    setText("industryResearchMoat", "暂无数据");
    setText("competitorGrid", "尚未接入经过验证的同行公司名单及可比数据。");

    const metadata = data.metadata || {};
    recordDataQuality(
        "行业分类",
        data.source || "中证指数行业分类",
        metadata.effective_date || "生效日期未提供",
        formatDateTime(metadata.fetched_at),
        levels.length ? "分类数据已获取" : "暂无分类数据"
    );
    renderDataQuality();
}

/* =========================================================
   技术指标
========================================================= */

async function loadTechnical() {

    try {

        const result = await requestAPI(
            `/api/technical/${encodeURIComponent(currentSymbol)}`
        );


        if (!result || result.success === false) {

            throw new Error(
                result?.message || "技术指标不可用"
            );

        }


        const data =
            result.data ??
            result;


        renderTechnical(data);

    }
    catch (error) {

        console.warn(
            "技术指标加载失败:",
            error
        );

    }

}



/* =========================================================
   技术指标显示
========================================================= */

function renderTechnical(data) {

    if (!data) {
        return;
    }


    setText(
        "technicalMA5",
        formatNumber(data.ma5)
    );

    setText(
        "technicalMA5Status",
        data.ma5_status || "—"
    );


    setText(
        "technicalMA20",
        formatNumber(data.ma20)
    );

    setText(
        "technicalMA20Status",
        data.ma20_status || "—"
    );


    setText(
        "technicalRSI",
        formatNumber(data.rsi)
    );

    setText(
        "technicalRSIStatus",
        data.rsi_status || "—"
    );


    setText(
        "technicalMACD",
        formatNumber(data.macd)
    );

    setText(
        "technicalMACDStatus",
        data.macd_status || "—"
    );


    setText(
        "technicalKDJ",
        formatNumber(data.kdj)
    );

    setText(
        "technicalKDJStatus",
        data.kdj_status || "—"
    );


    setText(
        "technicalATR",
        formatNumber(data.atr)
    );

    setText(
        "technicalATRStatus",
        data.atr_status || "—"
    );


    // 总览技术指标
    setText(
        "ma5",
        formatNumber(data.ma5)
    );

    setText(
        "ma20",
        formatNumber(data.ma20)
    );

    setText(
        "ma60",
        formatNumber(data.ma60)
    );

    setText(
        "rsi",
        formatNumber(data.rsi)
    );

}



/* =========================================================
   资讯
========================================================= */

async function loadNews() {

    try {

        const result = await requestAPI(
            `/api/news/${encodeURIComponent(currentSymbol)}`
        );


        if (!result || result.success === false) {

            throw new Error(
                result?.message || "资讯不可用"
            );

        }


        const data =
            result.data ??
            result;


        renderNews(data);

    }
    catch (error) {

        console.warn(
            "资讯加载失败:",
            error
        );

    }

}



/* =========================================================
   资讯显示
========================================================= */

function renderNews(data) {

    const container =
        document.getElementById(
            "newsList"
        );


    if (!Array.isArray(data) || !data.length) {

        container.innerHTML =
            `<div class="empty-state">
                暂无资讯数据
             </div>`;

        return;
    }


    container.innerHTML =
        data.map(
            item => `

                <article>

                    <span>
                        ${escapeHTML(
                item.category ?? "资讯"
            )}
                    </span>

                    <div>

                        <h3>
                            ${escapeHTML(
                item.title ?? "—"
            )}
                        </h3>

                        <p>
                            ${escapeHTML(
                item.summary ?? ""
            )}
                        </p>

                    </div>

                    <time>
                        ${escapeHTML(
                item.date ?? "—"
            )}
                    </time>

                </article>

            `
        ).join("");

}



/* =========================================================
   公告
========================================================= */

async function loadAnnouncement() {

    try {

        const result = await requestAPI(
            `/api/announcement/${encodeURIComponent(currentSymbol)}`
        );


        if (!result || result.success === false) {

            throw new Error(
                result?.message || "公告不可用"
            );

        }


        const data =
            result.data ??
            result;


        renderAnnouncement(data);

    }
    catch (error) {

        console.warn(
            "公告加载失败:",
            error
        );

    }

}



/* =========================================================
   公告显示
========================================================= */

function renderAnnouncement(data) {

    const container =
        document.getElementById(
            "announcementList"
        );


    if (!Array.isArray(data) || !data.length) {

        container.innerHTML =
            `<div class="empty-state">
                暂无公告数据
             </div>`;

        return;
    }


    container.innerHTML =
        data.map(
            item => `

                <div>

                    <span>
                        ${escapeHTML(
                item.date ?? "—"
            )}
                    </span>

                    <strong>
                        ${escapeHTML(
                item.title ?? "—"
            )}
                    </strong>

                    ${item.url
                    ?
                    `<button
                            onclick="window.open('${escapeAttribute(item.url)}', '_blank')">
                            查看
                         </button>`
                    :
                    `<button disabled>
                            暂无
                         </button>`
                }

                </div>

            `
        ).join("");

}



/* =========================================================
   AI研究
========================================================= */

async function loadAI() {

    try {

        const result = await requestAPI(
            `/api/ai/${encodeURIComponent(currentSymbol)}`
        );


        if (!result || result.success === false) {

            throw new Error(
                result?.message || "AI研究不可用"
            );

        }


        const data =
            result.data ??
            result;


        renderAI(data);

    }
    catch (error) {
        console.warn("AI研究加载失败:", error);
        renderAIUnavailable(error.message);
        recordDataQuality("AI 研究", "未接入", "—", "—", "未生成预测；" + error.message);
        renderDataQuality();
    }

}



/* =========================================================
   AI显示
========================================================= */

function renderAI(data) {
    if (!data) {
        renderAIUnavailable("AI 研究服务尚未接入，未生成三年盈利预测或估值情景。");
        return;
    }

    setText("aiConclusion", data.conclusion || "暂无 AI 研究结论");
    setText("aiSummary", data.summary || "暂无 AI 分析摘要。");
    setText("aiFundamental", data.fundamental);
    setText("aiFundamentalDesc", data.fundamental_description);
    setText("aiGrowth", data.growth);
    setText("aiGrowthDesc", data.growth_description);
    setText("aiValuation", data.valuation);
    setText("aiValuationDesc", data.valuation_description);
    setText("aiTechnical", data.technical);
    setText("aiTechnicalDesc", data.technical_description);
    setText("aiFundamentalAnalysis", data.fundamental_analysis || "暂无数据。");
    setText("aiValuationAnalysis", data.valuation_analysis || "暂无数据。");
    setText("aiTechnicalAnalysis", data.technical_analysis || "暂无数据。");

    const risks = Array.isArray(data.risks) ? data.risks : [];
    const riskList = document.getElementById("aiRiskList");
    if (riskList) {
        riskList.innerHTML = risks.length
            ? risks.map(risk => `<li>${escapeHTML(risk)}</li>`).join("")
            : "<li>暂无经过验证的风险数据</li>";
    }
}

function renderAIUnavailable(message) {
    setText("aiConclusion", "AI 研究服务未接入");
    setText("aiSummary", message || "暂无模型生成的研究结果。");
    setText("aiFundamental", "—");
    setText("aiFundamentalDesc", "暂无模型输出");
    setText("aiGrowth", "—");
    setText("aiGrowthDesc", "暂无模型输出");
    setText("aiValuation", "—");
    setText("aiValuationDesc", "暂无模型输出");
    setText("aiTechnical", "—");
    setText("aiTechnicalDesc", "暂无模型输出");
    setText("aiFundamentalAnalysis", "暂无基于真实数据生成的基本面研究。");
    setText("aiValuationAnalysis", "暂无基于可验证预测生成的估值分析。");
    setText("aiTechnicalAnalysis", "暂无模型生成的技术分析。");
    setText("aiForecastStatus", "模型服务未接入");
    const risks = document.getElementById("aiRiskList");
    if (risks) risks.innerHTML = "<li>尚无模型输出；不将空白风险列表解释为没有风险。</li>";
}

/* =========================================================
   研究评分
========================================================= */

function updateScore(data) {

    if (!data) {
        return;
    }


    setText(
        "overallScore",
        data.overall
    );


    setText(
        "scoreLabel",
        data.label
    );


    setText(
        "scoreDescription",
        data.description
    );


    updateScoreBar(
        "fundamentalScore",
        "fundamentalScoreBar",
        data.fundamental
    );


    updateScoreBar(
        "growthScore",
        "growthScoreBar",
        data.growth
    );


    updateScoreBar(
        "valuationScore",
        "valuationScoreBar",
        data.valuation
    );


    updateScoreBar(
        "technicalScore",
        "technicalScoreBar",
        data.technical
    );

}



function updateScoreBar(
    textId,
    barId,
    value
) {

    if (
        value === undefined ||
        value === null
    ) {

        setText(
            textId,
            "—"
        );

        return;
    }


    setText(
        textId,
        value
    );


    const bar =
        document.getElementById(barId);


    if (bar) {

        bar.style.width =
            `${Math.max(
                0,
                Math.min(100, Number(value))
            )}%`;

    }

}



/* =========================================================
   数据来源与质量记录
========================================================= */

function formatDateTime(value) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return date.toLocaleString("zh-CN", { hour12: false });
}

function recordDataQuality(domain, source, reportDate, fetchedAt, status) {
    researchQualityRecords = researchQualityRecords.filter(item => item.domain !== domain);
    researchQualityRecords.push({
        domain,
        source: source || "未提供",
        reportDate: reportDate || "—",
        fetchedAt: fetchedAt || "—",
        status: status || "状态未知"
    });
}

function renderDataQuality() {
    const tbody = document.getElementById("dataQualityTableBody");
    if (!tbody) return;

    if (!researchQualityRecords.length) {
        tbody.innerHTML = '<tr><td colspan="5">等待数据加载</td></tr>';
        return;
    }

    tbody.innerHTML = researchQualityRecords.map(item => `
        <tr>
            <td>${escapeHTML(item.domain)}</td>
            <td>${escapeHTML(item.source)}</td>
            <td>${escapeHTML(item.reportDate)}</td>
            <td>${escapeHTML(item.fetchedAt)}</td>
            <td>${escapeHTML(item.status)}</td>
        </tr>
    `).join("");

    const available = researchQualityRecords.filter(
        item => !item.status.includes("失败") && !item.status.includes("未接入")
    ).length;
    setText("dataQualitySummary",
        `已记录 ${researchQualityRecords.length} 个数据域，其中 ${available} 个数据域已返回数据。数据采集时间不等于供应商原始发布时间。`
    );
}

/* =========================================================
   研究 Tab
========================================================= */

function bindResearchTabs() {

    const tabs =
        document.querySelectorAll(
            "#researchTabs button"
        );


    tabs.forEach(button => {

        button.addEventListener(
            "click",
            () => {

                const target =
                    button.dataset.target;

                switchSection(target);

            }
        );

    });

}



function switchSection(target) {

    document
        .querySelectorAll(
            ".research-tabs button"
        )
        .forEach(button => {

            button.classList.toggle(
                "active",
                button.dataset.target === target
            );

        });


    document
        .querySelectorAll(
            ".research-section"
        )
        .forEach(section => {

            section.classList.toggle(
                "active",
                section.id === target
            );

        });

    if (target === "financial" && financialTrendChart) {
        requestAnimationFrame(() => {
            financialTrendChart.resize();
        });
    }

}



/* =========================================================
   K线周期
========================================================= */

function bindPeriodButtons() {

    document
        .querySelectorAll(
            ".period-buttons button"
        )
        .forEach(button => {

            button.addEventListener(
                "click",
                () => {

                    document
                        .querySelectorAll(
                            ".period-buttons button"
                        )
                        .forEach(item => {

                            item.classList.remove(
                                "active"
                            );

                        });


                    button.classList.add(
                        "active"
                    );


                    const period =
                        button.dataset.period;


                    loadKline(period);

                }
            );

        });

}



/* =========================================================
   52周区间
========================================================= */

async function loadYearRange(currentPrice) {
    try {
        const result = await requestAPI(
            `/api/kline/${encodeURIComponent(currentSymbol)}?interval=1d&limit=400`
        );

        if (!result || result.success === false) {
            throw new Error(result?.message || "日K线数据不可用");
        }

        const data = result.data ?? [];
        if (!Array.isArray(data) || data.length === 0) {
            throw new Error("暂无日K线数据");
        }

        const cutoff = new Date();
        cutoff.setDate(cutoff.getDate() - 365);

        const rangeData = data.filter(item => {
            const date = new Date(item.timestamp);
            return !Number.isNaN(date.getTime()) &&
                date >= cutoff &&
                Number.isFinite(Number(item.low)) &&
                Number.isFinite(Number(item.high));
        });

        if (rangeData.length === 0) {
            throw new Error("最近52周没有有效日K线");
        }

        const low = Math.min(...rangeData.map(item => Number(item.low)));
        const high = Math.max(...rangeData.map(item => Number(item.high)));

        updateYearRange(low, high, currentPrice);

        const description = document.getElementById("yearRangeDescription");
        if (description) {
            const oldest = new Date(rangeData[0].timestamp);
            const coverage = oldest.toLocaleDateString("zh-CN");
            description.textContent = rangeData.length < 200
                ? `区间按可用日K线计算（覆盖自 ${coverage}），上市不足或数据不完整时不代表完整52周`
                : `基于银河日K线最近约52周计算`;
        }
    } catch (error) {
        console.warn("52周区间加载失败:", error);
        setText("yearLow", "—");
        setText("yearHigh", "—");
        setText("yearCurrent", `当前 ${formatNumber(currentPrice)}`);
        setText("yearRangeDescription", "52周区间数据暂不可用");
        const progress = document.getElementById("yearRangeProgress");
        if (progress) progress.style.width = "0%";
    }
}

function updateYearRange(
    low,
    high,
    current
) {

    if (
        low === undefined ||
        high === undefined ||
        current === undefined
    ) {
        return;
    }


    setText(
        "yearLow",
        formatNumber(low)
    );


    setText(
        "yearHigh",
        formatNumber(high)
    );


    setText(
        "yearCurrent",
        `当前 ${formatNumber(current)}`
    );


    const range =
        Number(high) - Number(low);


    if (range <= 0) {
        return;
    }


    const percentage =
        (
            (Number(current) - Number(low))
            / range
        ) * 100;


    const progress =
        document.getElementById(
            "yearRangeProgress"
        );


    if (progress) {

        progress.style.width =
            `${Math.max(
                0,
                Math.min(100, percentage)
            )}%`;

    }


    setText(
        "yearRangeDescription",
        `当前价格位于52周区间约 ${percentage.toFixed(1)}%`
    );

}



/* =========================================================
   工具函数
========================================================= */

function setText(
    id,
    value
) {

    const element =
        document.getElementById(id);


    if (!element) {
        return;
    }


    if (
        value === undefined ||
        value === null ||
        value === ""
    ) {

        element.textContent = "—";

        return;
    }


    element.textContent =
        String(value);

}



function formatNumber(value) {

    if (
        value === undefined ||
        value === null ||
        value === ""
    ) {
        return "—";
    }


    const number =
        Number(value);


    if (Number.isNaN(number)) {
        return "—";
    }


    return number.toLocaleString(
        "zh-CN",
        {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }
    );

}



function formatSignedNumber(value) {

    if (
        value === undefined ||
        value === null ||
        value === ""
    ) {
        return "—";
    }


    const number =
        Number(value);


    if (Number.isNaN(number)) {
        return "—";
    }


    const prefix =
        number > 0
            ? "+"
            : "";


    return prefix +
        number.toLocaleString(
            "zh-CN",
            {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
            }
        );

}



function formatPercent(value, showPlus = true) {

    if (
        value === undefined ||
        value === null ||
        value === ""
    ) {
        return "—";
    }

    const number = Number(value);

    if (Number.isNaN(number)) {
        return "—";
    }

    if (number > 0) {

        return (
            (showPlus ? "+" : "") +
            number.toFixed(2) +
            "%"
        );

    }

    if (number < 0) {

        return (
            number.toFixed(2) +
            "%"
        );

    }

    return "0%";
}



function formatMultiple(value) {

    if (
        value === undefined ||
        value === null ||
        value === ""
    ) {
        return "—";
    }


    const number =
        Number(value);


    if (Number.isNaN(number)) {
        return "—";
    }


    return number.toFixed(2) + "x";

}



function formatAmount(value) {

    if (
        value === undefined ||
        value === null ||
        value === ""
    ) {
        return "—";
    }


    const number =
        Number(value);


    if (Number.isNaN(number)) {
        return "—";
    }


    const abs =
        Math.abs(number);


    if (abs >= 1000000000000) {
        return (
            number / 1000000000000
        ).toFixed(2) + "万亿";
    }

    if (abs >= 100000000) {
        return (
            number / 100000000
        ).toFixed(2) + "亿";
    }

    if (abs >= 10000) {
        return (
            number / 10000
        ).toFixed(2) + "万";

    }


    return number.toLocaleString(
        "zh-CN",
        {
            maximumFractionDigits: 2
        }
    );

}



function formatVolume(value) {

    if (
        value === undefined ||
        value === null ||
        value === ""
    ) {
        return "—";
    }


    const number =
        Number(value);


    if (Number.isNaN(number)) {
        return "—";
    }


    if (number >= 10000) {

        return (
            number / 10000
        ).toFixed(2) + "万";

    }


    return number.toLocaleString(
        "zh-CN"
    );

}



function formatRank(value) {

    if (
        value === undefined ||
        value === null ||
        value === ""
    ) {
        return "—";
    }


    return "#" + value;

}



function applyChangeClass(
    elementId,
    value
) {

    const element =
        document.getElementById(
            elementId
        );


    if (!element) {
        return;
    }


    element.classList.remove(
        "positive",
        "negative"
    );


    const number =
        Number(value);


    if (number > 0) {

        element.classList.add(
            "positive"
        );

    }
    else if (number < 0) {

        element.classList.add(
            "negative"
        );

    }

}



function escapeHTML(value) {

    if (
        value === undefined ||
        value === null
    ) {
        return "";
    }


    return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");

}



function escapeAttribute(value) {

    return escapeHTML(value);

}



/* =========================================================
   页面错误
========================================================= */

function showPageError(message) {

    const page =
        document.querySelector(
            ".stock-detail-page"
        );


    if (!page) {
        return;
    }


    page.innerHTML =
        `
        <div class="panel"
             style="
                margin-top:40px;
                padding:60px;
                text-align:center;
             ">

            <h2>
                股票详情无法加载
            </h2>

            <p>
                ${escapeHTML(message)}
            </p>

            <button
                class="primary-button"
                onclick="goBackStock()">

                返回股票列表

            </button>

        </div>
        `;

}



/* =========================================================
   页面导航
========================================================= */

function goBackStock() {

    window.history.back();

}



function goHome() {

    window.location.href =
        "../";

}



/* =========================================================
   自选
========================================================= */

function isFavorite() {
    try {
        const favorites = JSON.parse(
            localStorage.getItem("stockLabFavorites") || "[]"
        );
        return Array.isArray(favorites) &&
            favorites.includes(currentSymbol);
    } catch (error) {
        console.warn("读取自选股失败:", error);
        return false;
    }
}

function renderFavoriteButton() {
    const button = document.getElementById("favoriteButton");
    if (!button) return;

    const active = isFavorite();
    button.classList.toggle("active", active);
    button.textContent = active ? "★ 已自选" : "☆ 自选";
}

function toggleFavorite() {
    const button = document.getElementById("favoriteButton");
    if (!button || !currentSymbol) return;

    try {
        const stored = JSON.parse(
            localStorage.getItem("stockLabFavorites") || "[]"
        );
        const favorites = Array.isArray(stored) ? stored : [];
        const index = favorites.indexOf(currentSymbol);

        if (index >= 0) {
            favorites.splice(index, 1);
        } else {
            favorites.push(currentSymbol);
        }

        localStorage.setItem(
            "stockLabFavorites",
            JSON.stringify(favorites)
        );
        renderFavoriteButton();
    } catch (error) {
        console.error("保存自选股失败:", error);
        button.title = "浏览器未能保存自选状态";
    }
}



/* =========================================================
   AI
========================================================= */

function scrollToAI() {

    switchSection("ai");


    const element =
        document.getElementById("ai");


    if (element) {

        element.scrollIntoView({
            behavior: "smooth"
        });

    }

}

function updateKlineDetailLink() {

    const link =
        document.getElementById(
            "klineDetailLink"
        );

    if (!link || !currentSymbol) {
        return;
    }

    link.href =
        `kline.html?symbol=${encodeURIComponent(
            currentSymbol
        )}`;
}

/* =========================================================
   分时成交量
========================================================= */

/**
 * 格式化成交量。
 *
 * @param {number} value
 * @returns {string}
 */
function formatVolume(value) {

    value = Number(value) || 0;


    if (value >= 100000000) {

        return (
            value / 100000000
        ).toFixed(2) + "亿";

    }


    if (value >= 10000) {

        return (
            value / 10000
        ).toFixed(2) + "万";

    }


    return Math.round(
        value
    ).toLocaleString();

}


/**
 * 渲染分时成交量。
 *
 * 数据格式：
 *
 * [
 *     {
 *         time: "09:31",
 *         volume: 125800
 *     },
 *     {
 *         time: "09:32",
 *         volume: 182600
 *     }
 * ]
 *
 * @param {Array} data
 */
function renderIntradayVolume(data) {

    const container =
        document.getElementById(
            "intradayVolumeBars"
        );


    const totalElement =
        document.getElementById(
            "intradayVolume"
        );


    if (!container) {
        return;
    }


    container.innerHTML = "";


    /*
     * 没有分时数据。
     */

    if (
        !Array.isArray(data) ||
        data.length === 0
    ) {

        if (totalElement) {

            totalElement.textContent =
                "—";

        }

        return;
    }


    /*
     * 提取成交量。
     */

    const volumes =
        data.map(item =>
            Number(item.volume) || 0
        );


    /*
     * 找到最高成交量。
     */

    const maxVolume =
        Math.max(...volumes);


    /*
     * 计算累计成交量。
     */

    const totalVolume =
        volumes.reduce(
            (sum, value) =>
                sum + value,
            0
        );


    if (totalElement) {

        totalElement.textContent =
            formatVolume(
                totalVolume
            );

    }


    /*
     * 创建成交量柱。
     */

    data.forEach(item => {

        const volume =
            Number(item.volume) || 0;


        const bar =
            document.createElement(
                "i"
            );


        bar.className =
            "volume-bar";


        /*
         * 根据成交量计算柱高。
         *
         * 最低保持 4%，避免极小成交量
         * 完全看不见。
         */

        const height =
            maxVolume > 0
                ? Math.max(
                    4,
                    volume / maxVolume * 100
                )
                : 4;


        bar.style.height =
            `${height}%`;


        /*
         * 鼠标悬停显示时间和成交量。
         */

        const time =
            item.time || "";


        bar.title =
            `${time}  ${formatVolume(volume)}`;


        container.appendChild(
            bar
        );

    });

}


/* =========================================================
   K 线数据 → 分时成交量
========================================================= */

/**
 * 从分钟 K 线数据生成分时成交量。
 *
 * 支持统一 Kline 模型的 timestamp 字段，以及兼容字段。
 *
 * @param {Array} klines
 */
function renderIntradayVolumeFromKlines(
    klines
) {

    if (
        !Array.isArray(klines) ||
        klines.length === 0
    ) {

        renderIntradayVolume([]);

        return;
    }


    const data =
        klines.map(item => {

            const datetime =
                item.timestamp ||
                item.datetime ||
                item.time;

            let time = "";

            if (datetime) {
                const rawTime = String(datetime);
                const timeMatch = rawTime.match(/[T ](\d{2}:\d{2})/);

                if (timeMatch) {
                    time = timeMatch[1];
                } else {
                    const date = new Date(datetime);
                    if (!Number.isNaN(date.getTime())) {
                        time = date.toLocaleTimeString("zh-CN", {
                            hour: "2-digit",
                            minute: "2-digit",
                            hour12: false
                        });
                    }
                }
            }


            return {

                time,

                volume:
                    Number(
                        item.volume
                    ) || 0

            };

        });


    renderIntradayVolume(
        data
    );

}