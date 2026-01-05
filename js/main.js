// 启动脚本：按顺序动态加载模块（保证老 HTML 不变）
(function() {
    const base = './js/';
    const scripts = [
      base + 'config.js',
      base + 'utils.js',
      base + 'radar.js',
      base + 'charts.js',
      base + 'tsne_vis.js',
      base + 'search.js',
      base + 'data.js'
    ];
  
    function loadScriptsSequential(list, cb) {
      if (!list.length) return cb && cb();
      const s = document.createElement('script');
      s.src = list[0];
      s.onload = () => loadScriptsSequential(list.slice(1), cb);
      s.onerror = (e) => { console.error('加载脚本失败:', list[0], e); loadScriptsSequential(list.slice(1), cb); };
      document.head.appendChild(s);
    }
  
    // 在页面 load 后再触发 loadData（原逻辑为 window.onload = loadData）
    loadScriptsSequential(scripts, function() {
      window.addEventListener('load', function() {
        if (typeof window.loadData === 'function') window.loadData();
      });
      // 若脚本加载完成且页面已经 ready，则立即调用
      if (document.readyState === 'complete' && typeof window.loadData === 'function') {
        window.loadData();
      }
    });
})();