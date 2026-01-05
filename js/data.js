// 数据加载与 percentiles 计算
window.loadData = function() {
    const p1 = new Promise((resolve, reject) => {
        Papa.parse('./datasets/museums_dedup.csv', {
            download: true,
            header: true,
            dynamicTyping: true,
            complete: results => resolve(results.data),
            error: err => reject(err)
        });
    });

    const p2 = new Promise((resolve, reject) => {
        Papa.parse('./datasets/province_population.csv', {
            download: true,
            header: true,
            dynamicTyping: true,
            complete: results => resolve(results.data),
            error: err => reject(err)
        });
    });

    const p3 = fetch('./datasets/中华人民共和国.geojson').then(res => res.json());

    Promise.all([p1, p2, p3]).then(([museums, population, geojson]) => {
        // 1. 处理博物馆数据
        window.rawData = museums.filter(row =>
            row['博物馆名称'] &&
            window.indicators.every(ind => !isNaN(row[ind.key]))
        );

        window.indicators.forEach(ind => {
            const values = window.rawData.map(r => r[ind.key]).sort((a, b) => a - b);
            window.percentiles[ind.key] = values;
        });

        // 2. 处理人口和地图数据
        window.geoJsonData = geojson;
        
        // 计算各省博物馆数量（从 rawData 中统计，确保一致性）
        const provinceCount = {};
        window.rawData.forEach(d => {
            const p = window.normalizeProvince(d['省份']);
            if (p) provinceCount[p] = (provinceCount[p] || 0) + 1;
        });

        // 整合人口数据
        const popMap = {};
        population.forEach(p => {
            const name = window.normalizeProvince(p['省份 '] || p['省份']);
            if (name) {
                // 如果已经有值了（比如新疆），则累加（虽然兵团没给人口，但逻辑上应该累加）
                const pop = parseFloat(p['人口数（万人）']) || 0;
                popMap[name] = (popMap[name] || 0) + pop;
            }
        });

        // 获取所有可能的省份名称（从地图数据中获取，确保地图上每个区域都有数据，即使是0）
        const allProvinces = geojson.features.map(f => f.properties.name);

        // 计算人均博物馆数量 (每百万人拥有博物馆数)
        window.provinceStats = allProvinces.map(p => {
            const count = provinceCount[p] || 0;
            const pop = popMap[p] || 0;
            const perCapita = pop > 0 ? (count / pop) * 100 : 0; // 每百万人博物馆数
            return { name: p, value: perCapita, count: count, population: pop };
        });

        // 注册地图
        echarts.registerMap('china', geojson);

        // initCharts / setupModeSwitch 在 charts.js 中定义
        if (typeof window.initCharts === 'function') window.initCharts();
        if (typeof window.setupModeSwitch === 'function') window.setupModeSwitch();
        if (typeof window.initTsneVis === 'function') window.initTsneVis();
        if (typeof window.initSearch === 'function') window.initSearch();
    }).catch(err => {
        console.error('数据加载失败:', err);
    });
};