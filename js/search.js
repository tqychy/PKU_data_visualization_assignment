window.initSearch = function() {
    const searchInput = document.getElementById('museumSearchInput');
    const searchResults = document.getElementById('museumSearchResults');

    if (!searchInput || !searchResults) return;

    // Debounce function to limit search frequency
    function debounce(func, wait) {
        let timeout;
        return function(...args) {
            clearTimeout(timeout);
            timeout = setTimeout(() => func.apply(this, args), wait);
        };
    }

    const handleSearch = debounce(function() {
        const query = searchInput.value.trim().toLowerCase();
        
        if (query.length === 0) {
            searchResults.innerHTML = '';
            searchResults.classList.remove('active');
            return;
        }

        // Filter museums from window.rawData
        // Assuming window.rawData is available and has '博物馆名称'
        if (!window.rawData) return;

        const matches = window.rawData.filter(d => {
            const name = d['博物馆名称'] || '';
            return name.toLowerCase().includes(query);
        }).slice(0, 10); // Limit to 10 results

        if (matches.length === 0) {
            searchResults.innerHTML = '<div class="search-item">无匹配结果</div>';
            searchResults.classList.add('active');
            return;
        }

        const html = matches.map(d => {
            const name = d['博物馆名称'];
            const province = d['省份'] || '';
            return `
                <div class="search-item" data-id="${d['总序']}">
                    ${name} <span class="sub-text">${province}</span>
                </div>
            `;
        }).join('');

        searchResults.innerHTML = html;
        searchResults.classList.add('active');

        // Add click listeners to items
        const items = searchResults.querySelectorAll('.search-item');
        items.forEach((item, index) => {
            item.addEventListener('click', () => {
                const museumData = matches[index];
                if (museumData) {
                    // Select the museum
                    if (window.actions && typeof window.actions.setMuseum === 'function') {
                        window.actions.setMuseum(museumData);
                    }
                    
                    // Clear search
                    searchInput.value = museumData['博物馆名称'];
                    searchResults.innerHTML = '';
                    searchResults.classList.remove('active');
                }
            });
        });

    }, 300);

    searchInput.addEventListener('input', handleSearch);

    // Close results when clicking outside
    document.addEventListener('click', function(e) {
        if (!searchInput.contains(e.target) && !searchResults.contains(e.target)) {
            searchResults.classList.remove('active');
        }
    });
    
    // Show results again if input is focused and has text
    searchInput.addEventListener('focus', function() {
        if (searchInput.value.trim().length > 0) {
            handleSearch();
        }
    });
};
