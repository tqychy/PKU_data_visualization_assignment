// initCharts / setupModeSwitch / updateMainChart / updateBarChart / updateOutlierScatter
/**
 * 绑定容器自适应：当容器尺寸变化时回调
 * - echartsInstance: ECharts 实例（可为空）
 * - onResize: 自定义回调（可选）
 */
window.bindAutoResize = function(domOrId, echartsInstance, onResize) {
  const dom = (typeof domOrId === 'string') ? document.getElementById(domOrId) : domOrId;
  if (!dom) return;

  // 避免重复绑定
  if (dom.__autoResizeObserver) return;

  const rafThrottle = (fn) => {
    let scheduled = false;
    return () => {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => {
        scheduled = false;
        fn();
      });
    };
  };

  const doResize = rafThrottle(() => {
    const w = dom.clientWidth;
    const h = dom.clientHeight;
    // 容器不可见/尺寸为0时跳过，避免 ECharts 报错或抖动
    if (!w || !h) return;

    if (echartsInstance && typeof echartsInstance.resize === 'function') {
      echartsInstance.resize();
    }
    if (typeof onResize === 'function') {
      onResize({ width: w, height: h, dom });
    }
  });

  const ro = new ResizeObserver(() => doResize());
  ro.observe(dom);
  dom.__autoResizeObserver = ro;

  // init 后立即对齐一次
  doResize();
};

// 地图指标（默认人均）
window.mapMetric = window.mapMetric || 'perCapita';

// 绑定地图指标切换
window.setupMapMetricSwitch = function() {
  const radios = document.querySelectorAll('input[name="mapMetric"]');
  if (!radios || !radios.length) return;

  radios.forEach(r => {
    r.addEventListener('change', function() {
      window.mapMetric = this.value; // 'perCapita' | 'count'
      window.updateChinaMap();
      if (typeof window.updateChinaMapState === 'function') window.updateChinaMapState();
    });
  });
};

window.initCharts = function() {
    if (!window.mainChart) {
      window.mainChart = echarts.init(document.getElementById('mainChart'));
    }
    if (!window.radarChart) {
      window.radarChart = echarts.init(document.getElementById('radarChart'));
    }
    if (!window.chinaMap) {
      window.chinaMap = echarts.init(document.getElementById('chinaMap'));
    }

    // 关键：监听各自容器尺寸变化，自动 resize
    window.bindAutoResize('mainChart', window.mainChart);
    window.bindAutoResize('radarChart', window.radarChart);
    window.bindAutoResize('chinaMap', window.chinaMap);

    // t-SNE：容器变化时重绘（由 tsne_vis.js 提供 window.resizeTsne）
    window.bindAutoResize('tsne-chart', null, () => {
      if (typeof window.resizeTsne === 'function') window.resizeTsne();
    });

    window.updateMainChart();
    window.updateChinaMap();
    window.setupMapMetricSwitch();
  
    window.mainChart.on('legendselectchanged', function(params) {
      if (window.currentMode === 'bar') {
        const selectedNames = Object.keys(params.selected).filter(name => params.selected[name]);
        window.selectedIndicatorsBar = selectedNames.map(name => window.indicators.find(ind => ind.name === name)).filter(Boolean);
  
        if (window.selectedIndicatorsBar.length === 0) {
          window.selectedIndicatorsBar = [window.indicators[4]];
          window.mainChart.dispatchAction({ type: 'legendSelect', name: window.indicators[4].name });
        }
        window.updateMainChart();
      } else {
        const clickedName = params.name;
        const isNowSelected = params.selected[clickedName];
  
        if (isNowSelected) {
          const ind = window.indicators.find(i => i.name === clickedName);
          if (ind) {
            window.selectedIndicatorsScatterOrdered = window.selectedIndicatorsScatterOrdered.filter(x => x.name !== clickedName);
            window.selectedIndicatorsScatterOrdered.push(ind);
          }
          if (window.selectedIndicatorsScatterOrdered.length > 2) {
            const toRemove = window.selectedIndicatorsScatterOrdered.shift();
            window.mainChart.dispatchAction({ type: 'legendUnSelect', name: toRemove.name });
          }
        } else {
          window.selectedIndicatorsScatterOrdered = window.selectedIndicatorsScatterOrdered.filter(x => x.name !== clickedName);
        }
  
        window.updateMainChart();
      }
    });
  };
  
  window.setupModeSwitch = function() {
    document.querySelectorAll('input[name="viewMode"]').forEach(radio => {
      radio.addEventListener('change', function() {
        window.currentMode = this.value;
        document.getElementById('mainChartTitle').textContent =
          window.currentMode === 'bar'
            ? '博物馆实力派——博物馆按指标排名'
            : '那些奇奇怪怪的博物馆——离群博物馆一览';
        window.updateMainChart();
      });
    });
  };
  
  window.updateMainChart = function() {
    if (window.currentMode === 'bar') {
      window.updateBarChart();
    } else {
      window.updateOutlierScatter();
    }
  };

  // ==================== 中国地图 ====================
  window.updateChinaMap = function() {
    // 防御：provinceStats 未准备好时不画
    if (!window.provinceStats || !window.provinceStats.length) return;
  
    const metric = window.mapMetric || 'perCapita';
    const isPerCapita = metric === 'perCapita';
  
    // 根据选择生成实际用于绘制的数据：
    // - 人均：沿用原先 value（每百万人拥有博物馆）
    // - 总数：用 count 作为 value
    const mapData = window.provinceStats.map(s => ({
      name: s.name,
      value: isPerCapita ? s.value : (s.count ?? 0),
      count: s.count,
      population: s.population
    }));
  
    const maxVal = Math.max(...mapData.map(s => (isFinite(s.value) ? s.value : 0)), 0);
  
    const option = {
      tooltip: {
        trigger: 'item',
        formatter: function(params) {
          if (!params.data) return params.name;
  
          const d = params.data;
          const perCapitaText = (typeof window.provinceStats?.[0]?.value === 'number')
            ? `每百万人拥有博物馆: ${Number(window.provinceStats.find(x => x.name === d.name)?.value ?? d.value).toFixed(2)}`
            : `人均博物馆数量: ${Number(d.value).toFixed(2)}`;
  
          const mainLine = isPerCapita
            ? `每百万人拥有博物馆: ${Number(d.value).toFixed(2)}`
            : `博物馆总数: ${Number(d.value).toFixed(0)}`;
  
          // 统一补充信息
          const lines = [
            `${params.name}`,
            mainLine,
            `博物馆总数: ${d.count ?? '-'}`,
            `人口: ${d.population ?? '-'}万人`
          ];
  
          // 若你希望在人均模式额外显示一行“总数”，上面已包含
          // 若你希望总数模式也显示人均，可取消注释下一行（需要 value 人均可得）
          // if (!isPerCapita) lines.splice(2, 0, perCapitaText);
  
          return lines.join('<br/>');
        }
      },
      visualMap: {
        min: 0,
        max: maxVal,
        left: 'left',
        top: 'bottom',
        text: ['高', '低'],
        calculable: true,
        inRange: {
          color: ["#e6f2ff", "#b3d9ff", "#66b3ff", "#1f78ff", "#003d99"]
        }
      },
      series: [
        {
          name: isPerCapita ? '人均博物馆数量' : '博物馆数量',
          type: 'map',
          map: 'china',
          roam: true,
          emphasis: {
            label: { show: true },
            itemStyle: { areaColor: '#f2d643' }
          },
          data: mapData,
          selectedMode: 'single',
          select: {
            itemStyle: { areaColor: '#f2d643' }
          }
        }
      ]
    };
  
    window.chinaMap.setOption(option);
  
    window.chinaMap.off('click');
    window.chinaMap.on('click', function(params) {
      const province = params.name;
      window.actions.setProvince(province);
    });

    // Button event listener for clearing province selection
    const clearBtn = document.getElementById('clearProvinceBtn');
    if (clearBtn) {
        // Clone to remove old listeners
        const newBtn = clearBtn.cloneNode(true);
        clearBtn.parentNode.replaceChild(newBtn, clearBtn);
        
        newBtn.addEventListener('click', function() {
            window.actions.setProvince(null);
        });
    }
  };

  // ==================== 状态同步函数 ====================
  window.updateChinaMapState = function() {
      const province = window.appState.selectedProvince;
      
      // First, unselect everything to be safe
      // We can use 'unSelect' on all, or just rely on 'single' mode for selection.
      // But for clearing, we must unselect.
      if (window.provinceStats) {
          window.provinceStats.forEach(p => {
              window.chinaMap.dispatchAction({ type: 'unSelect', name: p.name });
          });
      }

      if (province) {
          // Then select the target
          window.chinaMap.dispatchAction({ type: 'select', name: province });
      }
  };

  window.updateMainChartState = function() {
      window.updateMainChart();
  };
  
  // ==================== 条形图模式 ====================
  window.updateBarChart = function() {
    const sel = (window.selectedIndicatorsBar && window.selectedIndicatorsBar.length) ? window.selectedIndicatorsBar : [window.indicators[4]];
  
    const filteredData = window.appState.selectedProvince 
      ? window.rawData.filter(d => window.normalizeProvince(d['省份']) === window.appState.selectedProvince)
      : window.rawData;

    const enriched = filteredData.map(row => {
      const avgPercentile = sel.reduce((sum, ind) => sum + window.getPercentile(ind.key, row[ind.key]), 0) / sel.length;
      return Object.assign({}, row, { _avgPercentile: avgPercentile });
    });
  
    const sortedData = [...enriched].sort((a, b) => b._avgPercentile - a._avgPercentile);
    const names = sortedData.map(d => d['博物馆名称'] || '未知');
  
    const formatNumber = window.formatNumber;
    const useNormalize = sel.length > 1;
  
    const series = window.indicators.map(ind => {
      const arr = window.percentiles[ind.key] || [];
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
      title: {
        text: window.appState.selectedProvince ? `当前省份：${window.appState.selectedProvince}` : '',
        left: 'center',
        textStyle: { fontSize: 14, color: '#666' }
      },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: function(params) {
          const name = (params && params.length && params[0].axisValue) ? params[0].axisValue : (params && params.name) || '';
          const lines = [name];
          params.forEach(p => {
            if (p && p.seriesName) {
              const raw = p.data && p.data.rawValue !== undefined ? p.data.rawValue : p.value;
              lines.push(`${p.seriesName}: ${window.formatNumber(raw)}`);
            }
          });
          return lines.join('<br/>');
        }
      },
      legend: {
        data: window.indicators.map(ind => ind.name),
        selected: window.indicators.reduce((obj, ind) => {
          obj[ind.name] = sel.some(s => s.key === ind.key);
          return obj;
        }, {}),
        top: 30
      },
      grid: { left: '140px', right: '100px', top: '100px', bottom: '80px' },
      dataZoom: [
        { type: 'slider', yAxisIndex: 0, startValue: 0, endValue: 9, width: 20, right: 20, zoomLock: true, handleSize: 10, showDetail: false },
        { type: 'inside', yAxisIndex: 0, startValue: 0, endValue: 9, zoomOnMouseWheel: 'shift', moveOnMouseWheel: true }
      ],
      yAxis: { type: 'category', data: names, inverse: true, axisLabel: { interval: 0, fontSize: 12 } },
      xAxis: { type: 'value', name: useNormalize ? '值（归一化）' : '值' },
      series: series
    };
  
    window.mainChart.setOption(option, true);
  
    window.mainChart.off('click');
    window.mainChart.on('click', function(params) {
      if (params.dataIndex !== undefined && params.value !== null) {
        const row = sortedData[params.dataIndex];
        window.actions.setMuseum(row);
      }
    });
  
    // If we have a selected museum, we might want to highlight it or ensure it's visible?
    // For now, just showing the radar is handled by syncAll -> updateRadarState
  };
  
  // ==================== 散点图模式 ====================
  window.updateOutlierScatter = function() {
    const filteredData = window.appState.selectedProvince 
      ? window.rawData.filter(d => window.normalizeProvince(d['省份']) === window.appState.selectedProvince)
      : window.rawData;

    if (window.selectedIndicatorsScatterOrdered.length < 2) {
      const selMap = window.indicators.reduce((m, ind) => { m[ind.name] = false; return m; }, {});
      window.selectedIndicatorsScatterOrdered.forEach(ind => { selMap[ind.name] = true; });
  
      const indicatorLegendSeries = window.indicators.map(ind => ({
        name: ind.name,
        type: 'scatter',
        data: [],
        itemStyle: { color: ind.color },
        symbolSize: 8,
        tooltip: { show: false },
        emphasis: { focus: 'none' }
      }));
  
      const placeholderOption = {
        title: {
          text: window.appState.selectedProvince ? `当前省份：${window.appState.selectedProvince}` : '',
          left: 'center',
          textStyle: { fontSize: 14, color: '#666' }
        },
        tooltip: { trigger: 'item' },
        legend: {
          data: window.indicators.map(ind => ind.name),
          selected: selMap,
          top: 30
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
  
      window.mainChart.setOption(placeholderOption, true);
      return;
    }
  
    const indA = window.selectedIndicatorsScatterOrdered[window.selectedIndicatorsScatterOrdered.length - 2];
    const indB = window.selectedIndicatorsScatterOrdered[window.selectedIndicatorsScatterOrdered.length - 1];
  
    const allA = filteredData.map(r => r[indA.key]).filter(v => v !== null && v !== undefined && !isNaN(v));
    const allB = filteredData.map(r => r[indB.key]).filter(v => v !== null && v !== undefined && !isNaN(v));
    const minApos = Math.min(...allA.filter(v => v > 0));
    const minBpos = Math.min(...allB.filter(v => v > 0));
    const minAForAxis = (isFinite(minApos) && minApos > 0) ? Math.max(minApos, 1e-6) : 1e-3;
    const minBForAxis = (isFinite(minBpos) && minBpos > 0) ? Math.max(minBpos, 1e-6) : 1e-3;
    const maxA = Math.max(...allA.map(v => (v > 0 ? v : minAForAxis)));
    const maxB = Math.max(...allB.map(v => (v > 0 ? v : minBForAxis)));
  
    const formatNumber = window.formatNumber;
    const safeValue = window.safeValue;
  
    const data = filteredData.map(row => {
      const rawA = row[indA.key];
      const rawB = row[indB.key];
      const pA = window.getPercentile(indA.key, rawA);
      const pB = window.getPercentile(indB.key, rawB);
  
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
  
    const indicatorLegendSeries = window.indicators.map(ind => ({
      name: ind.name,
      type: 'scatter',
      data: [],
      itemStyle: { color: ind.color },
      symbolSize: 0,
      tooltip: { show: false },
      emphasis: { focus: 'none' }
    }));
  
    const option = {
      title: {
        text: window.appState.selectedProvince ? `当前省份：${window.appState.selectedProvince}` : '',
        left: 'center',
        textStyle: { fontSize: 14, color: '#666' }
      },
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
        data: window.indicators.map(ind => ind.name),
        selected: window.indicators.reduce((obj, ind) => {
          obj[ind.name] = window.selectedIndicatorsScatterOrdered.some(s => s.key === ind.key);
          return obj;
        }, {}),
        top: 30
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
  
    window.mainChart.setOption(option, true);
  
    window.mainChart.off('click');
    window.mainChart.on('click', function(params) {
      if (params.data && params.data.row) {
        window.actions.setMuseum(params.data.row);
      }
    });
  
    const outlier = data.find(d => d.group !== '');
    // if (outlier) {
    //   window.showRadar(outlier.row);
    // } else if (data.length > 0) {
    //   window.showRadar(data[0].row);
    // }
};