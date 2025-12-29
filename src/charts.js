import { indicators, rawData as _raw, percentiles as _p, getPercentile } from './dataLoader.js';
import { formatNumber } from './utils.js';

let mainChart = null;
let radarChart = null;

// 本文件内部管理选择状态（与原逻辑一致）
export let selectedIndicatorsBar = [indicators[4]];
export let selectedIndicatorsScatterOrdered = [indicators[3], indicators[4]];
export let currentMode = 'bar';

export function initCharts() {
  if (!mainChart) mainChart = echarts.init(document.getElementById('mainChart'));
  if (!radarChart) radarChart = echarts.init(document.getElementById('radarChart'));

  updateMainChart();

  mainChart.on('legendselectchanged', function(params) {
    if (currentMode === 'bar') {
      const selectedNames = Object.keys(params.selected).filter(name => params.selected[name]);
      selectedIndicatorsBar = selectedNames.map(name => indicators.find(ind => ind.name === name)).filter(Boolean);
      if (selectedIndicatorsBar.length === 0) {
        selectedIndicatorsBar = [indicators[4]];
        mainChart.dispatchAction({ type: 'legendSelect', name: indicators[4].name });
      }
      updateMainChart();
    } else {
      const clickedName = params.name;
      const isNowSelected = params.selected[clickedName];
      if (isNowSelected) {
        const ind = indicators.find(i => i.name === clickedName);
        if (ind) {
          selectedIndicatorsScatterOrdered = selectedIndicatorsScatterOrdered.filter(x => x.name !== clickedName);
          selectedIndicatorsScatterOrdered.push(ind);
        }
        if (selectedIndicatorsScatterOrdered.length > 2) {
          const toRemove = selectedIndicatorsScatterOrdered.shift();
          mainChart.dispatchAction({ type: 'legendUnSelect', name: toRemove.name });
        }
      } else {
        selectedIndicatorsScatterOrdered = selectedIndicatorsScatterOrdered.filter(x => x.name !== clickedName);
      }
      updateMainChart();
    }
  });
}

export function updateMainChart() {
  if (currentMode === 'bar') updateBarChart();
  else updateOutlierScatter();
}

// 以下两个函数保留原始实现要点，使用 getPercentile 与 formatNumber
function updateBarChart() {
  const sel = (selectedIndicatorsBar && selectedIndicatorsBar.length) ? selectedIndicatorsBar : [indicators[4]];
  const enriched = _raw.map(row => {
    const avgPercentile = sel.reduce((sum, ind) => sum + getPercentile(ind.key, row[ind.key]), 0) / sel.length;
    return Object.assign({}, row, { _avgPercentile: avgPercentile });
  });
  const sortedData = [...enriched].sort((a, b) => b._avgPercentile - a._avgPercentile);
  const names = sortedData.map(d => d['博物馆名称'] || '未知');

  const useNormalize = sel.length > 1;

  const series = indicators.map(ind => {
    const arr = _p[ind.key] || [];
    const min = (arr.length ? arr[0] : 0);
    const max = (arr.length ? arr[arr.length - 1] : min);
    return {
      name: ind.name,
      type: 'bar',
      data: sortedData.map(d => {
        if (!sel.some(s => s.key === ind.key)) return null;
        const raw = d[ind.key];
        if (useNormalize) {
          let norm;
          if (!isFinite(min) || !isFinite(max) || max === min) {
            norm = 50;
          } else {
            norm = ((raw - min) / (max - min)) * 100;
          }
          return { value: norm, rawValue: raw };
        } else {
          return { value: raw, rawValue: raw };
        }
      }),
      itemStyle: { color: ind.color },
      label: {
        show: sel.some(s => s.key === ind.key),
        position: 'right',
        formatter: function(params) {
          const raw = params.data && params.data.rawValue !== undefined ? params.data.rawValue : params.value;
          return formatNumber(raw);
        }
      }
    };
  });

  const option = {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: function(params) {
        const name = (params && params.length && params[0].axisValue) ? params[0].axisValue : (params && params.name) || '';
        const lines = [name];
        params.forEach(p => {
          if (p && p.seriesName) {
            const raw = p.data && p.data.rawValue !== undefined ? p.data.rawValue : p.value;
            lines.push(`${p.seriesName}: ${formatNumber(raw)}`);
          }
        });
        return lines.join('<br/>');
      }
    },
    legend: {
      data: indicators.map(ind => ind.name),
      selected: indicators.reduce((obj, ind) => {
        obj[ind.name] = sel.some(s => s.key === ind.key);
        return obj;
      }, {}),
      top: 10
    },
    grid: { left: '140px', right: '100px', top: '80px', bottom: '80px' },
    dataZoom: [
      { type: 'slider', yAxisIndex: 0, startValue: 0, endValue: 9, width: 20, right: 20, zoomLock: true, handleSize: 10, showDetail: false },
      { type: 'inside', yAxisIndex: 0, startValue: 0, endValue: 9, zoomOnMouseWheel: 'shift', moveOnMouseWheel: true }
    ],
    yAxis: { type: 'category', data: names, inverse: true, axisLabel: { interval: 0, fontSize: 12 } },
    xAxis: { type: 'value', name: useNormalize ? '值（归一化）' : '值' },
    series: series
  };

  mainChart.setOption(option, true);

  mainChart.off('click');
  mainChart.on('click', function(params) {
    if (params.dataIndex !== undefined && params.value !== null) {
      const row = sortedData[params.dataIndex];
      showRadar(row);
    }
  });

  if (sortedData.length > 0) showRadar(sortedData[0]);
}

function updateOutlierScatter() {
  if (selectedIndicatorsScatterOrdered.length < 2) {
    const selMap = indicators.reduce((m, ind) => { m[ind.name] = false; return m; }, {});
    selectedIndicatorsScatterOrdered.forEach(ind => { selMap[ind.name] = true; });

    const indicatorLegendSeries = indicators.map(ind => ({
      name: ind.name,
      type: 'scatter',
      data: [],
      itemStyle: { color: ind.color },
      symbolSize: 8,
      tooltip: { show: false },
      emphasis: { focus: 'none' }
    }));

    const placeholderOption = {
      tooltip: { trigger: 'item' },
      legend: { data: indicators.map(ind => ind.name), selected: selMap, top: 10 },
      grid: { left: '80px', right: '80px', top: '140px', bottom: '60px' },
      xAxis: { name: '指标 1', type: 'log', logBase: 10, min: 1 },
      yAxis: { name: '指标 2', type: 'log', logBase: 10, min: 1 },
      graphic: [{ type: 'text', left: 'center', top: '45%', style: { text: '请在图例中选择至少两个指标进行离群值分析', fill: '#999', fontSize: 14 } }],
      series: [...indicatorLegendSeries, { name: '占位', type: 'scatter', data: [], itemStyle: { color: '#eee' }, symbolSize: 0, tooltip: { show: false } }]
    };

    mainChart.setOption(placeholderOption, true);
    return;
  }

  const indA = selectedIndicatorsScatterOrdered[selectedIndicatorsScatterOrdered.length - 2];
  const indB = selectedIndicatorsScatterOrdered[selectedIndicatorsScatterOrdered.length - 1];

  const allA = _raw.map(r => r[indA.key]).filter(v => v !== null && v !== undefined && !isNaN(v));
  const allB = _raw.map(r => r[indB.key]).filter(v => v !== null && v !== undefined && !isNaN(v));
  const minApos = Math.min(...allA.filter(v => v > 0));
  const minBpos = Math.min(...allB.filter(v => v > 0));
  const minAForAxis = (isFinite(minApos) && minApos > 0) ? Math.max(minApos, 1e-6) : 1e-3;
  const minBForAxis = (isFinite(minBpos) && minBpos > 0) ? Math.max(minBpos, 1e-6) : 1e-3;
  const maxA = Math.max(...allA.map(v => (v > 0 ? v : minAForAxis)));
  const maxB = Math.max(...allB.map(v => (v > 0 ? v : minBForAxis)));

  const safeValue = (v, minForAxis) => {
    if (v === null || v === undefined || isNaN(v)) return null;
    if (v <= 0) return minForAxis;
    return v;
  };

  const data = _raw.map(row => {
    const rawA = row[indA.key];
    const rawB = row[indB.key];
    const pA = getPercentile(indA.key, rawA);
    const pB = getPercentile(indB.key, rawB);
    const plotA = safeValue(rawA, minAForAxis);
    const plotB = safeValue(rawB, minBForAxis);

    let color = '#bbb';
    let symbolSize = 6;
    let group = '';

    if (pA > 75 && pB < 25) {
      color = '#ee6666';
      symbolSize = 12;
      group = 'A高B低';
    } else if (pB > 75 && pA < 25) {
      color = '#5470c6';
      symbolSize = 12;
      group = 'B高A低';
    }

    return {
      value: [plotB, plotA],
      name: row['博物馆名称'],
      itemStyle: { color },
      symbolSize,
      group,
      row,
      meta: { rawA, rawB, pA, pB, plotA, plotB }
    };
  });

  const indicatorLegendSeries = indicators.map(ind => ({
    name: ind.name,
    type: 'scatter',
    data: [],
    itemStyle: { color: ind.color },
    symbolSize: 0,
    tooltip: { show: false },
    emphasis: { focus: 'none' }
  }));

  const option = {
    tooltip: {
      trigger: 'item',
      formatter: params => {
        const m = params.data && params.data.meta ? params.data.meta : null;
        if (m) {
          return `${params.data.name}<br/>${indB.name}: ${formatNumber(m.rawB)} （分位 ${m.pB.toFixed(1)}%）<br/>${indA.name}: ${formatNumber(m.rawA)} （分位 ${m.pA.toFixed(1)}%）`;
        }
        return `${params.data.name}<br/>${indB.name}: ${params.value[0]}<br/>${indA.name}: ${params.value[1]}`;
      }
    },
    legend: {
      data: indicators.map(ind => ind.name),
      selected: indicators.reduce((obj, ind) => {
        obj[ind.name] = selectedIndicatorsScatterOrdered.some(s => s.key === ind.key);
        return obj;
      }, {}),
      top: 10
    },
    grid: { left: '80px', right: '80px', top: '110px', bottom: '60px' },
    dataZoom: [
      { type: 'inside', xAxisIndex: 0, startValue: minBForAxis, endValue: maxB, zoomOnMouseWheel: 'shift', moveOnMouseWheel: true },
      { type: 'inside', yAxisIndex: 0, startValue: minAForAxis, endValue: maxA, zoomOnMouseWheel: 'shift', moveOnMouseWheel: true }
    ],
    xAxis: {
      name: `${indB.name}`,
      type: 'log',
      logBase: 10,
      min: minBForAxis,
      max: maxB,
      axisLabel: { formatter: val => formatNumber(Number(val)) }
    },
    yAxis: {
      name: `${indA.name}`,
      type: 'log',
      logBase: 10,
      min: minAForAxis,
      max: maxA,
      axisLabel: { formatter: val => formatNumber(Number(val)) }
    },
    series: [
      ...indicatorLegendSeries,
      { name: '普通博物馆', type: 'scatter', data: data.filter(d => d.group === ''), itemStyle: { color: '#bbb' } },
      { name: `${indA.name}高-${indB.name}低`, type: 'scatter', data: data.filter(d => d.group === 'A高B低'), itemStyle: { color: '#ee6666' }, symbolSize: 12 },
      { name: `${indB.name}高-${indA.name}低`, type: 'scatter', data: data.filter(d => d.group === 'B高A低'), itemStyle: { color: '#5470c6' }, symbolSize: 12 }
    ]
  };

  mainChart.setOption(option, true);

  mainChart.off('click');
  mainChart.on('click', function(params) {
    if (params.data && params.data.row) {
      showRadar(params.data.row);
    }
  });

  const outlier = data.find(d => d.group !== '');
  if (outlier) {
    showRadar(outlier.row);
  } else if (data.length > 0) {
    showRadar(data[0].row);
  }
}

export function showRadar(row) {
  if (!radarChart) return;

  const values = indicators.map(ind => Math.round(getPercentile(ind.key, row[ind.key]) * 10) / 10);

  const radarIndicator = indicators.map(ind => ({ name: ind.name, max: 100 }));

  const option = {
    title: { text: (row['博物馆名称'] || '未知'), left: 'center' },
    tooltip: {
      trigger: 'item',
      formatter: () => '分位数<br/>' + indicators.map((ind, i) => `${ind.name}: ${values[i]}%`).join('<br/>')
    },
    radar: { indicator: radarIndicator, name: { textStyle: { fontSize: 13 } } },
    series: [{
      type: 'radar',
      data: [{ value: values, name: '分位数' }],
      areaStyle: { opacity: 0.3 },
      itemStyle: { color: '#5470c6' },
      lineStyle: { width: 3 }
    }]
  };

  radarChart.setOption(option, true);

  // 更新右侧原始数值面板
  (function updateRadarValues() {
    const container = document.getElementById('radarValues');
    if (!container) return;

    const basicFields = [
      { label: '省份', key: '省份' },
      { label: '博物馆名称', key: '博物馆名称' },
      { label: '性质', key: '性质' },
      { label: '质量等级', key: '质量等级' },
      { label: '是否免费开放', key: '是否免费开放' }
    ];

    const basicHtml = basicFields.map(f => {
      const val = (row[f.key] === undefined || row[f.key] === null || row[f.key] === '') ? '无' : String(row[f.key]);
      return `<li><span style="color:#666;">${f.label}</span><strong style="margin-left:8px;">${val}</strong></li>`;
    }).join('');

    const indicatorHtml = indicators.map((ind, i) => {
      const m = ind.key.match(/（(.+?)）/);
      const unit = m ? m[1] : '';
      const raw = row[ind.key];
      return `<li><span>${ind.name}${unit ? '（' + unit + '）' : ''}</span><strong>${formatNumber(raw)}</strong></li>`;
    }).join('');

    container.innerHTML = `
      <ul style="padding:0;margin:0 0 8px 0;list-style:none;">
        ${basicHtml}
      </ul>
      <ul style="padding:0;margin:0;list-style:none;border-top:1px dashed #f0f0f0;padding-top:8px;">
        ${indicatorHtml}
      </ul>
    `;
  })();
}