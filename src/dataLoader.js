export const indicators = [
    { key: '藏品数（件/套）', name: '藏品数', color: '#5470c6' },
    { key: '珍贵文物（件/套）', name: '珍贵文物', color: '#91cc75' },
    { key: '展览（个）', name: '展览', color: '#fac858' },
    { key: '教育活动（次）', name: '教育活动', color: '#ee6666' },
    { key: '参观人数（万人次）', name: '参观人数', color: '#73c0de' }
  ];
  
  export let rawData = [];
  export let percentiles = {}; // key -> sorted array
  
  export function getPercentile(key, value) {
    const sorted = percentiles[key];
    if (!sorted || sorted.length === 0) return 0;
    let i = 0;
    while (i < sorted.length && sorted[i] < value) i++;
    return (i / sorted.length) * 100;
  }
  
  export function loadData(csvPath = './datasets/museums_dedup.csv') {
    return new Promise((resolve, reject) => {
      Papa.parse(csvPath, {
        download: true,
        header: true,
        dynamicTyping: true,
        complete: function(results) {
          rawData = results.data.filter(row =>
            row['博物馆名称'] &&
            indicators.every(ind => !isNaN(row[ind.key]))
          );
  
          indicators.forEach(ind => {
            const values = rawData.map(r => r[ind.key]).sort((a, b) => a - b);
            percentiles[ind.key] = values;
          });
  
          resolve({ rawData, percentiles });
        },
        error: function(err) {
          reject(err);
        }
      });
    });
  }