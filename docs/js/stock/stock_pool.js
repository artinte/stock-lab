(() => {
    const state = { category: "全部", query: "", offset: 0, limit: 40, total: 0, rows: [], categories: [], loading: false };
    const $ = id => document.getElementById(id);
    const number = (value, digits = 2) => value == null || !Number.isFinite(Number(value)) ? "—" : Number(value).toLocaleString("zh-CN", {minimumFractionDigits:digits, maximumFractionDigits:digits});
    const amount = value => {
        if (value == null || !Number.isFinite(Number(value))) return "—";
        const n = Number(value);
        if (Math.abs(n) >= 1e8) return (n / 1e8).toFixed(2) + "亿";
        if (Math.abs(n) >= 1e4) return (n / 1e4).toFixed(2) + "万";
        return n.toLocaleString("zh-CN", {maximumFractionDigits:0});
    };
    const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, ch => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[ch]));
    const setStatus = (message, error = false) => { $("poolStatus").textContent = message; $("poolStatus").classList.toggle("error", error); };
    const load = async () => {
        if (state.loading) return;
        state.loading = true;
        $("refreshButton").disabled = true;
        setStatus("正在通过银河数据接口批量获取行情…");
        $("poolTableBody").innerHTML = '<tr><td colspan="8" class="pool-empty">正在加载行情数据…</td></tr>';
        try {
            const params = new URLSearchParams({category:state.category,q:state.query,offset:String(state.offset),limit:String(state.limit)});
            const response = await fetch('/api/stocks/pool?' + params.toString(), {cache:"no-store"});
            if (!response.ok) throw new Error('HTTP ' + response.status);
            const result = await response.json();
            if (!result.success) throw new Error(result.message || "股票池加载失败");
            state.rows = Array.isArray(result.data) ? result.data : [];
            state.total = Number(result.total) || 0;
            state.categories = Array.isArray(result.categories) ? result.categories : [];
            render(result);
        } catch (error) {
            setStatus("股票池加载失败：" + error.message, true);
            $("poolTableBody").innerHTML = '<tr><td colspan="8" class="pool-empty">无法读取股票池或银河行情，请检查服务和数据源连接。</td></tr>';
        } finally {
            state.loading = false;
            $("refreshButton").disabled = false;
        }
    };
    const render = result => {
        const categorySelect = $("categorySelect");
        const selected = state.category;
        categorySelect.innerHTML = '<option value="全部">全部分类</option>' + state.categories.map(item => '<option value="' + escapeHtml(item.name) + '">' + escapeHtml(item.name) + ' (' + item.count + ')</option>').join("");
        categorySelect.value = selected;
        $("totalCount").textContent = Number(result.unique_count || 0).toLocaleString("zh-CN");
        $("categoryCount").textContent = state.categories.length;
        $("visibleCount").textContent = state.total.toLocaleString("zh-CN");
        $("selectedCategoryLabel").textContent = state.category;
        $("sourceLabel").textContent = result.quote_count ? "银河" : "暂无行情";
        $("updateTime").textContent = new Date().toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit"});
        let rows = [...state.rows];
        const sort = $("sortSelect").value;
        const value = row => Number(row.quote?.change_percent);
        if (sort === "change_desc") rows.sort((a,b)=>(value(b)||-Infinity)-(value(a)||-Infinity));
        if (sort === "change_asc") rows.sort((a,b)=>(value(a)||Infinity)-(value(b)||Infinity));
        if (sort === "market_cap_desc") rows.sort((a,b)=>(Number(b.quote?.market_cap)||-Infinity)-(Number(a.quote?.market_cap)||-Infinity));
        if (sort === "price_desc") rows.sort((a,b)=>(Number(b.quote?.last_price)||-Infinity)-(Number(a.quote?.last_price)||-Infinity));
        $("poolTableBody").innerHTML = rows.length ? rows.map(row => {
            const q = row.quote || {};
            const change = q.change_percent;
            const changeClass = change == null ? "pool-neutral" : Number(change)>0 ? "pool-positive" : Number(change)<0 ? "pool-negative" : "pool-neutral";
            const categories = (row.categories||[]).slice(0,2).map(item=>'<span class="pool-category">'+escapeHtml(item)+'</span>').join("");
            const time = q.timestamp ? String(q.timestamp).replace("T"," ").slice(0,16) : "—";
            return '<tr data-symbol="'+escapeHtml(row.symbol)+'"><td><a class="pool-stock-name" href="detail.html?symbol='+encodeURIComponent(row.symbol)+'">'+escapeHtml(q.name || row.name)+'</a></td><td class="pool-code">'+escapeHtml(row.symbol)+'</td><td>'+categories+'</td><td class="numeric">'+number(q.last_price)+'</td><td class="numeric '+changeClass+'">'+(change==null?"—":(Number(change)>0?"+":"")+number(change)+"%")+'</td><td class="numeric '+changeClass+'">'+(q.change==null?"—":(Number(q.change)>0?"+":"")+number(q.change))+'</td><td class="numeric">'+amount(q.market_cap)+'</td><td>'+escapeHtml(time)+'</td></tr>';
        }).join("") : '<tr><td colspan="8" class="pool-empty">当前分类没有匹配的股票。</td></tr>';
        const first = state.total ? state.offset + 1 : 0;
        const last = Math.min(state.offset + state.rows.length, state.total);
        $("pageSummary").textContent = '显示 ' + first + '–' + last + ' 条，共 ' + state.total + ' 只';
        $("prevPage").disabled = state.offset <= 0;
        $("nextPage").disabled = state.offset + state.limit >= state.total;
        if (!result.config_exists) setStatus("尚未找到本地观察池配置，请将 watchlists.json 放入项目根目录 data/ 文件夹。", true);
        else if (result.config_error) setStatus("本地观察池配置读取失败：" + result.config_error, true);
        else if (result.quote_error) setStatus("观察池已加载，但银河批量行情暂不可用：" + result.quote_error, true);
        else if (!result.quote_count) setStatus("观察池已加载，但银河接口未返回本页行情数据。", true);
        else setStatus("已加载 " + state.rows.length + " 只股票；行情字段来自银河接口，缺失数据保留为空。");
    };
    let searchTimer;
    $("poolSearch").addEventListener("input", event => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => { state.query = event.target.value.trim(); state.offset = 0; load(); }, 250);
    });
    $("categorySelect").addEventListener("change", event => { state.category = event.target.value; state.offset = 0; load(); });
    $("sortSelect").addEventListener("change", () => render({quote_error:null}));
    $("refreshButton").addEventListener("click", load);
    $("prevPage").addEventListener("click", () => { state.offset = Math.max(0,state.offset-state.limit); load(); });
    $("nextPage").addEventListener("click", () => { if(state.offset+state.limit<state.total){state.offset+=state.limit;load();} });
    loadComponent("#site-header", "../components/header.html", "stock");
    load();
})();