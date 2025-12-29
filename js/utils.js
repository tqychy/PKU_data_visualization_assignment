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