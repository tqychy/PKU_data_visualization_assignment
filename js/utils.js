// 工具函数：getPercentile / formatNumber / safeValue
window.getPercentile = function(key, value) {
    const sorted = window.percentiles[key];
    if (!sorted || sorted.length === 0) return 0;
    let i = 0;
    while (i < sorted.length && sorted[i] < value) i++;
    return (i / sorted.length) * 100;
  };
  
  window.formatNumber = function(n) {
    if (n === null || n === undefined || isNaN(n)) return '无';
    const v = Math.round(n * 100) / 100;
    return v.toLocaleString();
  };
  
  window.safeValue = function(v, minForAxis) {
    if (v === null || v === undefined || isNaN(v)) return null;
    if (v <= 0) return minForAxis;
    return v;
};

window.normalizeProvince = function(name) {
    if (!name) return '';
    name = name.trim();
    if (name.includes('新疆')) return '新疆维吾尔自治区';
    if (name.includes('内蒙古')) return '内蒙古自治区';
    if (name.includes('西藏')) return '西藏自治区';
    if (name.includes('宁夏')) return '宁夏回族自治区';
    if (name.includes('广西')) return '广西壮族自治区';
    if (name.includes('香港')) return '香港特别行政区';
    if (name.includes('澳门')) return '澳门特别行政区';
    // 补全省份后缀
    const provinces = ['北京', '天津', '上海', '重庆', '河北', '山西', '辽宁', '吉林', '黑龙江', '江苏', '浙江', '安徽', '福建', '江西', '山东', '河南', '湖北', '湖南', '广东', '海南', '四川', '贵州', '云南', '陕西', '甘肃', '青海', '台湾'];
    for (let p of provinces) {
        if (name === p) return p + (['北京', '天津', '上海', '重庆'].includes(p) ? '市' : '省');
    }
    return name;
};

// --- Global State Management ---
window.appState = {
    selectedProvince: null,
    selectedMuseum: null
};

window.actions = {
    // Set Province
    setProvince: function(provinceName) {
        // Toggle logic: if clicking same province, deselect
        if (window.appState.selectedProvince === provinceName) {
            window.appState.selectedProvince = null;
        } else {
            window.appState.selectedProvince = provinceName;
        }
        
        // If we deselect province, we might want to keep museum or not? 
        // Usually if we switch province, the old museum might not be in it.
        // Let's check if current museum belongs to new province.
        if (window.appState.selectedProvince && window.appState.selectedMuseum) {
            const museumProv = window.normalizeProvince(window.appState.selectedMuseum['省份']);
            if (museumProv !== window.appState.selectedProvince) {
                window.appState.selectedMuseum = null;
            }
        }

        window.actions.syncAll();
    },

    // Set Museum
    setMuseum: function(museumData) {
        // Toggle logic
        if (window.appState.selectedMuseum && museumData && window.appState.selectedMuseum['总序'] === museumData['总序']) {
            window.appState.selectedMuseum = null;
        } else {
            window.appState.selectedMuseum = museumData;
            
            // User requirement: Do NOT change selected province when selecting a museum
            // if (museumData && museumData['省份']) {
            //     const prov = window.normalizeProvince(museumData['省份']);
            //     if (window.appState.selectedProvince !== prov) {
            //         window.appState.selectedProvince = prov;
            //     }
            // }
        }
        window.actions.syncAll();
    },

    // Sync all views
    syncAll: function() {
        console.log("Syncing State:", window.appState);
        
        // 1. Update Map (Highlight Province)
        if (typeof window.updateChinaMapState === 'function') {
            window.updateChinaMapState();
        }

        // 2. Update Main Chart (Filter by Province, Highlight Museum?)
        if (typeof window.updateMainChartState === 'function') {
            window.updateMainChartState();
        }

        // 3. Update t-SNE (Filter/Highlight)
        if (typeof window.updateTsneState === 'function') {
            window.updateTsneState();
        }

        // 4. Update Radar (Show Museum Details)
        if (typeof window.updateRadarState === 'function') {
            window.updateRadarState();
        }
    }
};