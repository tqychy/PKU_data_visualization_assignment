// 数据加载与 percentiles 计算
window.loadData = function() {
    Papa.parse('./datasets/museums_dedup.csv', {
      download: true,
      header: true,
      dynamicTyping: true,
      complete: function(results) {
        window.rawData = results.data.filter(row =>
          row['博物馆名称'] &&
          window.indicators.every(ind => !isNaN(row[ind.key]))
        );
  
        window.indicators.forEach(ind => {
          const values = window.rawData.map(r => r[ind.key]).sort((a, b) => a - b);
          window.percentiles[ind.key] = values;
        });
  
        // initCharts / setupModeSwitch 在 charts.js 中定义
        if (typeof window.initCharts === 'function') window.initCharts();
        if (typeof window.setupModeSwitch === 'function') window.setupModeSwitch();
      },
      error: function(err) {
        console.error(err);
      }
    });
};