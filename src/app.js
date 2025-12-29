import { loadData } from './dataLoader.js';
import { initCharts, updateMainChart, currentMode as _mode } from './charts.js';

function setupModeSwitch() {
  document.querySelectorAll('input[name="viewMode"]').forEach(radio => {
    radio.addEventListener('change', function() {
      // charts.js 中的 currentMode 是导出绑定的变量（按引用更新）
      // 这里直接设置后调用 updateMainChart
      // 为简单起见，重复设置一个小桥接
      import('./charts.js').then(mod => {
        mod.currentMode = this.value;
        document.getElementById('mainChartTitle').textContent =
          this.value === 'bar'
            ? '博物馆实力派——博物馆按指标排名'
            : '那些奇奇怪怪的博物馆——离群博物馆一览';
        mod.updateMainChart();
      });
    });
  });
}

async function start() {
  try {
    await loadData();
    initCharts();
    setupModeSwitch();
  } catch (err) {
    console.error('加载数据失败', err);
    const container = document.getElementById('radarValues');
    if (container) container.innerHTML = '<p style="color:red;">数据加载失败，请检查 datasets/museums_dedup.csv 是否存在。</p>';
  }
}

window.addEventListener('DOMContentLoaded', start);