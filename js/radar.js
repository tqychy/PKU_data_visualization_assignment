// 雷达图与右侧原始值面板
window.showRadar = function(row) {
    if (!window.radarChart) return;
  
    const values = window.indicators.map(ind => 
      Math.round(window.getPercentile(ind.key, row[ind.key]) * 10) / 10
    );
  
    const option = {
      title: { text: (row['博物馆名称'] || '未知'), left: 'center' },
      tooltip: {
        trigger: 'item',
        formatter: () => '分位数<br/>' +
          window.indicators.map((ind, i) => `${ind.name}: ${values[i]}%`).join('<br/>')
      },
      radar: {
        indicator: window.radarIndicator,
        name: { textStyle: { fontSize: 13 } },
        center: ['50%', '60%']
      },
      series: [{
        type: 'radar',
        data: [{ value: values, name: '分位数' }],
        areaStyle: { opacity: 0.3 },
        itemStyle: { color: '#5470c6' },
        lineStyle: { width: 3 }
      }]
    };
  
    window.radarChart.setOption(option, true);
  
    // 更新右侧原始数值面板
    (function updateRadarValues() {
      const container = document.getElementById('radarValues');
      if (!container) return;
    
      const formatNumber = window.formatNumber;
    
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
    
      // 右栏：取 indicatorHtml 的“后五行” => 从指标里取前 5 条展示
      const indicatorTop5Html = window.indicators.slice(0, 5).map((ind) => {
        const m = ind.key.match(/（(.+?)）/);
        const unit = m ? m[1] : '';
        const raw = row[ind.key];
        return `<li><span>${ind.name}${unit ? '（' + unit + '）' : ''}</span><strong>${formatNumber(raw)}</strong></li>`;
      }).join('');
    
      container.innerHTML = `
        <div class="rv-two-col">
          <div class="rv-col">
            <ul class="rv-list">
              ${basicHtml}
            </ul>
          </div>
    
          <div class="rv-col">
            <ul class="rv-list">
              ${indicatorTop5Html}
            </ul>
          </div>
        </div>
      `;
    })();
};

window.updateRadarState = function() {
    if (window.appState.selectedMuseum) {
        window.showRadar(window.appState.selectedMuseum);
    } else {
        if (window.radarChart) {
            window.radarChart.clear();
        }
        const container = document.getElementById('radarValues');
        if (container) {
            container.innerHTML = '<div style="color:#999;text-align:center;padding:20px;">请选择博物馆查看详情</div>';
        }
    }
};