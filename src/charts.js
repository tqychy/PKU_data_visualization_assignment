import { rawData, percentiles, indicators } from './dataLoader.js';
import { getPercentile, formatNumber, safeValue } from './utils.js';

let mainChart = null;
let radarChart = null;
let selectedIndicatorsBar = [];
let selectedIndicatorsScatterOrdered = [];
let radarIndicator = null;

// 并在文件作用域中有：let mainChart, radarChart, selectedIndicatorsBar, selectedIndicatorsScatterOrdered, radarIndicator, showRadar(..) 等）

export function updateBarChart() {
    // 若无选中则使用默认
    const sel = (selectedIndicatorsBar && selectedIndicatorsBar.length) ? selectedIndicatorsBar : [indicators[4]];
  
    // 为每行计算所选指标的分位数均值，用于排序
    const enriched = rawData.map(row => {
      const avgPercentile = sel.reduce((sum, ind) => sum + getPercentile(ind.key, row[ind.key]), 0) / sel.length;
      return Object.assign({}, row, { _avgPercentile: avgPercentile });
    });
  
    // 按分位数均值降序排序
    const sortedData = [...enriched].sort((a, b) => b._avgPercentile - a._avgPercentile);
    const names = sortedData.map(d => d['博物馆名称'] || '未知');
  
    // 判断是否需要归一化绘图（当选中超过 1 个指标时）
    const useNormalize = sel.length > 1;
  
    const series = indicators.map(ind => {
      // 获取该指标在全量数据的最小/最大（来自 percentiles 已排序数组）
      const arr = percentiles[ind.key] || [];
      const min = (arr.length ? arr[0] : 0);
      const max = (arr.length ? arr[arr.length - 1] : min);
  
      return {
        name: ind.name,
        type: 'bar',
        data: sortedData.map(d => {
          // 非选中指标仍然返回 null（不绘制）
          if (!sel.some(s => s.key === ind.key)) return null;
  
          const raw = d[ind.key];
          if (useNormalize) {
            let norm;
            if (!isFinite(min) || !isFinite(max) || max === min) {
              norm = 50; // 全部相等或异常时用中间值避免 0/0
            } else {
              norm = ((raw - min) / (max - min)) * 100;
            }
            return { value: norm, rawValue: raw }; // 绘图值为归一化，保留 rawValue 供 label/tooltip 使用
          } else {
            return { value: raw, rawValue: raw }; // 单指标时使用绝对值绘图
          }
        }),
        itemStyle: { color: ind.color },
        label: {
          show: sel.some(s => s.key === ind.key),
          position: 'right',
          // 标注始终显示绝对原始数值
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
          // params 为数组（按 axis trigger），逐项显示 seriesName 与绝对值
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
  
  export function updateOutlierScatter() {
    // 取散点图的最后两个被选中的指标（ordered array）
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
        legend: {
          data: indicators.map(ind => ind.name),
          selected: selMap,
          top: 10
        },
        grid: { left: '80px', right: '80px', top: '140px', bottom: '60px' },
        xAxis: { name: '指标 1', type: 'log', logBase: 10, min: 1 },
        yAxis: { name: '指标 2', type: 'log', logBase: 10, min: 1 },
        graphic: [
          { type: 'text', left: 'center', top: '45%', style: { text: '请在图例中选择至少两个指标进行离群值分析', fill: '#999', fontSize: 14 } }
        ],
        series: [
          ...indicatorLegendSeries,
          { name: '占位', type: 'scatter', data: [], itemStyle: { color: '#eee' }, symbolSize: 0, tooltip: { show: false } }
        ]
      };
  
      mainChart.setOption(placeholderOption, true);
      return;
    }
  
    const indA = selectedIndicatorsScatterOrdered[selectedIndicatorsScatterOrdered.length - 2];
    const indB = selectedIndicatorsScatterOrdered[selectedIndicatorsScatterOrdered.length - 1];
  
    // 计算绝对值范围（用于确定 log 轴的最小值，log 轴要求 > 0）
    const allA = rawData.map(r => r[indA.key]).filter(v => v !== null && v !== undefined && !isNaN(v));
    const allB = rawData.map(r => r[indB.key]).filter(v => v !== null && v !== undefined && !isNaN(v));
    const minApos = Math.min(...allA.filter(v => v > 0));
    const minBpos = Math.min(...allB.filter(v => v > 0));
    // 若没有大于0的值，设为 1e-3 以避免 log(0) 错误
    const minAForAxis = (isFinite(minApos) && minApos > 0) ? Math.max(minApos, 1e-6) : 1e-3;
    const minBForAxis = (isFinite(minBpos) && minBpos > 0) ? Math.max(minBpos, 1e-6) : 1e-3;
    const maxA = Math.max(...allA.map(v => (v > 0 ? v : minAForAxis)));
    const maxB = Math.max(...allB.map(v => (v > 0 ? v : minBForAxis)));
  
    const data = rawData.map(row => {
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
        // 使用绝对数值，x 对应 B，y 对应 A（ECharts 会按 log 轴渲染）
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
        // 对 log 轴使用数值范围作为 start/end 更稳健一些
        { type: 'inside', xAxisIndex: 0, startValue: minBForAxis, endValue: maxB, zoomOnMouseWheel: 'shift', moveOnMouseWheel: true },
        { type: 'inside', yAxisIndex: 0, startValue: minAForAxis, endValue: maxA, zoomOnMouseWheel: 'shift', moveOnMouseWheel: true }
      ],
      xAxis: {
        name: `${indB.name}`,
        type: 'log',
        logBase: 10,
        // 保证最小 > 0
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
  
    const values = indicators.map(ind =>
      Math.round(getPercentile(ind.key, row[ind.key]) * 10) / 10
    );
  
    const option = {
      title: {
        text: (row['博物馆名称'] || '未知'),
        left: 'center'
      },
      tooltip: {
        trigger: 'item',
        formatter: () => '分位数<br/>' +
          indicators.map((ind, i) => `${ind.name}: ${values[i]}%`).join('<br/>')
      },
      radar: {
        indicator: radarIndicator,
        name: { textStyle: { fontSize: 13 } }
      },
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