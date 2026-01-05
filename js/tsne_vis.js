window.initTsneVis = function() {
    const margin = {top: 20, right: 20, bottom: 50, left: 50};
    const container = document.getElementById('tsne-chart');
    if (!container) return;

    // 统一管理 t-SNE 状态，便于 resize 时复用数据
    window.__tsneState = window.__tsneState || {
        margin,
        data: null,
        svgRoot: null,
        svg: null,
        xScale: null,
        yScale: null,
        colorScale: d3.scaleOrdinal(d3.schemeCategory10),
        colorAttribute: '质量等级'
    };

    // Add event listeners for radio buttons
    d3.selectAll('input[name="tsneColor"]').on("change", function() {
        window.__tsneState.colorAttribute = this.value;
        render();
    });

    /**
     * 根据容器大小绘制/重绘
     */
    function render() {
        const m = window.__tsneState.margin;
        const colorAttribute = window.__tsneState.colorAttribute;

        // 取当前容器尺寸
        const containerWidth = container.clientWidth;
        // 高度：优先用容器高度（如果你给了 #tsne-chart min-height/height），否则用 600
        const containerHeight = container.clientHeight || 600;

        const width = Math.max(10, containerWidth - m.left - m.right);
        const height = Math.max(10, containerHeight - m.top - m.bottom);

        const data = window.__tsneState.data;
        if (!data || !data.length) {
            // 还没加载数据，先清空并退出
            d3.select("#tsne-chart").selectAll("*").remove();
            return;
        }

        // 清空重画（最稳妥：轴/图例/点位置都依赖 width）
        d3.select("#tsne-chart").selectAll("*").remove();

        const svgRoot = d3.select("#tsne-chart")
            .append("svg")
            .attr("width", width + m.left + m.right)
            .attr("height", height + m.top + m.bottom);

        // Scales
        const xExtent = d3.extent(data, d => d.tsne_x);
        const yExtent = d3.extent(data, d => d.tsne_y);

        const xPadding = (xExtent[1] - xExtent[0]) * 0.05;
        const yPadding = (yExtent[1] - yExtent[0]) * 0.05;

        const xScale = d3.scaleLinear()
            .domain([xExtent[0] - xPadding, xExtent[1] + xPadding])
            .range([0, width]);

        const yScale = d3.scaleLinear()
            .domain([yExtent[0] - yPadding, yExtent[1] + yPadding])
            .range([height, 0]);

        const uniqueValues = [...new Set(data.map(d => d[colorAttribute]))].filter(d => d !== undefined && d !== null && d !== "").sort();
        
        // 自定义颜色映射逻辑
        let colorScale;
        if (colorAttribute === '质量等级') {
            const colorMap = {
                '一级': '#d62728', // 红色
                '二级': '#ff7f0e', // 橙色
                '三级': '#2ca02c', // 绿色
                '未定级': '#1f77b4' // 蓝色
            };
            colorScale = d3.scaleOrdinal()
                .domain(uniqueValues)
                .range(uniqueValues.map(v => colorMap[v] || '#999'));
        } else if (colorAttribute === '性质') {
            const colorMap = {
                '非国有博物馆': '#1f77b4', // 蓝色
                '其他行业国有博物馆': '#2ca02c', // 绿色
                '文物行政部门所属博物馆': '#d62728' // 红色
            };
            colorScale = d3.scaleOrdinal()
                .domain(uniqueValues)
                .range(uniqueValues.map(v => colorMap[v] || '#999'));
        } else if (colorAttribute === '是否免费开放') {
            const colorMap = {
                '是': '#1f77b4', // 蓝色
                '否': '#d62728'  // 红色
            };
            colorScale = d3.scaleOrdinal()
                .domain(uniqueValues)
                .range(uniqueValues.map(v => colorMap[v] || '#999'));
        } else {
            colorScale = window.__tsneState.colorScale.domain(uniqueValues);
        }

        // Zoom behavior
        const zoom = d3.zoom()
            .scaleExtent([0.5, 20])
            .extent([[0, 0], [width, height]])
            .on("zoom", zoomed);

        svgRoot.call(zoom)
               .on("dblclick.zoom", null);

        // Clip path
        svgRoot.append("defs").append("clipPath")
            .attr("id", "tsne-clip")
            .append("rect")
            .attr("width", width)
            .attr("height", height);

        const mainGroup = svgRoot.append("g")
            .attr("transform", `translate(${m.left},${m.top})`);

        // 背景点击清空选择
        mainGroup.append("rect")
            .attr("width", width)
            .attr("height", height)
            .style("fill", "transparent")
            .on("click", function() {
                window.actions.setMuseum(null);
            });

        // Axes
        const xAxisG = mainGroup.append("g")
            .attr("class", "axis")
            .attr("transform", `translate(0,${height})`)
            .call(d3.axisBottom(xScale));

        const yAxisG = mainGroup.append("g")
            .attr("class", "axis")
            .call(d3.axisLeft(yScale));

        // Points Group (clipped)
        const pointsG = mainGroup.append("g")
            .attr("clip-path", "url(#tsne-clip)");

        // Points
        const circles = pointsG.selectAll(".dot")
            .data(data, d => d['总序'])
            .enter().append("circle")
            .attr("class", "dot")
            .attr("id", d => "museum-" + d['总序'])
            .attr("r", 3.5)
            .attr("cx", d => xScale(d.tsne_x))
            .attr("cy", d => yScale(d.tsne_y))
            .style("fill", d => colorScale(d[colorAttribute]))
            .style("opacity", 0.7)
            .style("cursor", "pointer")
            .on("click", function(event, d) {
                event.stopPropagation();

                // 若省份已选且不匹配，则不响应
                if (window.appState.selectedProvince) {
                    const dotProvince = window.normalizeProvince(d['省份']);
                    if (dotProvince !== window.appState.selectedProvince) return;
                }
                window.actions.setMuseum(d);
            });

        // Legend（位置依赖 width，resize 必须重算）
        const legend = mainGroup.selectAll(".legend")
            .data(uniqueValues)
            .enter().append("g")
            .attr("class", "legend")
            .attr("transform", (d, i) => `translate(0,${i * 20})`);

        legend.append("rect")
            .attr("x", width - 18)
            .attr("width", 18)
            .attr("height", 18)
            .style("fill", colorScale);

        legend.append("text")
            .attr("x", width - 24)
            .attr("y", 9)
            .attr("dy", ".35em")
            .style("text-anchor", "end")
            .text(d => d);

        function zoomed({transform}) {
            const newX = transform.rescaleX(xScale);
            const newY = transform.rescaleY(yScale);

            xAxisG.call(d3.axisBottom(newX));
            yAxisG.call(d3.axisLeft(newY));

            circles
                .attr("cx", d => newX(d.tsne_x))
                .attr("cy", d => newY(d.tsne_y));
        }

        // 把最新的引用和比例尺存回 state（供 updateVisualization 使用）
        window.__tsneState.svgRoot = svgRoot;
        window.__tsneState.svg = pointsG; // Note: updateVisualization selects .dot from this
        window.__tsneState.xScale = xScale;
        window.__tsneState.yScale = yScale;

        // 重建 updateVisualization：每次 render 后都要能拿到新的 svg selection
        window.updateVisualization = function() {
            const selectedId = window.appState.selectedMuseum ? window.appState.selectedMuseum['总序'] : null;
            const selectedProv = window.appState.selectedProvince;

            pointsG.selectAll(".dot").each(function(d) {
                const isSelected = selectedId == d['总序'];
                const isInProvince = selectedProv && window.normalizeProvince(d['省份']) === selectedProv;

                if (isSelected) {
                    d3.select(this)
                        .interrupt()
                        .transition()
                        .duration(200)
                        .attr("r", 8)
                        .style("opacity", 1)
                        .style("stroke", "#000")
                        .style("stroke-width", 3);
                } else if (isInProvince) {
                    d3.select(this)
                        .interrupt()
                        .transition()
                        .duration(200)
                        .attr("r", 6)
                        .style("opacity", 1)
                        .style("stroke", "#333")
                        .style("stroke-width", 1);
                } else {
                    const opacity = selectedProv ? 0.1 : 0.7;
                    d3.select(this)
                        .interrupt()
                        .transition()
                        .duration(200)
                        .attr("r", 3.5)
                        .style("opacity", opacity)
                        .style("stroke", "none");
                }
            });
        };

        window.updateTsneState = function() {
            if (typeof window.updateVisualization === 'function') window.updateVisualization();
        };

        // 初次同步一次状态
        window.updateVisualization();
    }

    /**
     * 暴露 resize API：供 charts.js 的 ResizeObserver 调用
     * 注意：这里不会重新加载 csv，只会用缓存数据 render
     */
    window.resizeTsne = function() {
        // 没加载数据时不做事（避免频繁清空）
        if (!window.__tsneState || !window.__tsneState.data) return;
        render();
    };

    // Load data (只加载一次)
    // We assume window.rawData is already loaded by data.js
    d3.csv("./datasets/museums_tsne_result.csv").then(function(tsneData) {
        const metaData = window.rawData || [];

        // Create a map for metadata lookup by '总序'
        const metaMap = new Map();
        metaData.forEach(d => {
            metaMap.set(d['总序'], d);
        });

        // Merge data
        const data = tsneData.map(d => {
            const meta = metaMap.get(Number(d['总序'])) || {};
            return {
                ...d,
                ...meta,
                tsne_x: +d.tsne_x,
                tsne_y: +d.tsne_y,
                cluster: d.cluster
            };
        });

        window.tsneData = data;              // 兼容你原来的暴露
        window.__tsneState.data = data;      // 缓存给 resize 复用

        // 首次渲染
        render();

    }).catch(function(error) {
        console.error("Error loading t-SNE data:", error);
    });
};