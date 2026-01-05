// 全局配置与初始状态
window.rawData = [];
window.percentiles = {};
window.mainChart = null;
window.radarChart = null;
window.chinaMap = null;
window.selectedProvince = null; // 当前选中的省份过滤条件

window.indicators = [
  { key: '藏品数（件/套）', name: '藏品数', color: '#5470c6' },
  { key: '珍贵文物（件/套）', name: '珍贵文物', color: '#91cc75' },
  { key: '展览（个）', name: '展览', color: '#fac858' },
  { key: '教育活动（次）', name: '教育活动', color: '#ee6666' },
  { key: '参观人数（万人次）', name: '参观人数', color: '#73c0de' }
];

// 各自独立的选择状态
window.selectedIndicatorsBar = [...window.indicators];
window.selectedIndicatorsScatterOrdered = [window.indicators[0], window.indicators[4]];
window.currentMode = 'bar';

window.radarIndicator = window.indicators.map(ind => ({
  name: ind.name,
  max: 100
}));