window.initTsneVis = function() {
    // Set dimensions
    const margin = {top: 20, right: 20, bottom: 50, left: 50};
    // Use container width if possible, or fixed
    const container = document.getElementById('tsne-chart');
    if (!container) return;
    
    const width = container.clientWidth - margin.left - margin.right;
    const height = 600 - margin.top - margin.bottom;

    // --- Global Interface Variables ---
    // Using window.appState

    // Create SVG
    d3.select("#tsne-chart").selectAll("*").remove(); // Clear if exists
    
    const svgRoot = d3.select("#tsne-chart")
        .append("svg")
        .attr("width", width + margin.left + margin.right)
        .attr("height", height + margin.top + margin.bottom);

    // Add a transparent rect for background clicks
    svgRoot.append("rect")
        .attr("width", width + margin.left + margin.right)
        .attr("height", height + margin.top + margin.bottom)
        .style("fill", "transparent")
        .on("click", function() {
            window.actions.setMuseum(null);
        });

    const svg = svgRoot.append("g")
        .attr("transform", `translate(${margin.left},${margin.top})`);

    // Tooltip removed per requirement

    // Load data
    // We assume window.rawData is already loaded by data.js
    d3.csv("./datasets/museums_tsne_result.csv").then(function(tsneData) {
        const metaData = window.rawData || [];

        // Create a map for metadata lookup by '总序'
        const metaMap = new Map();
        metaData.forEach(d => {
            metaMap.set(d['总序'], d);
        });

        // Merge data
        const data = tsneData.map(d => {
            // d['总序'] from d3.csv is string, metaData has numbers
            const meta = metaMap.get(Number(d['总序'])) || {};
            return {
                ...d,
                ...meta,
                tsne_x: +d.tsne_x,
                tsne_y: +d.tsne_y,
                cluster: d.cluster
            };
        });
        
        window.tsneData = data; // Expose for lookup

        // Scales
        const xExtent = d3.extent(data, d => d.tsne_x);
        const yExtent = d3.extent(data, d => d.tsne_y);

        const xPadding = (xExtent[1] - xExtent[0]) * 0.05;
        const yPadding = (yExtent[1] - yExtent[0]) * 0.05;

        const xScale = d3.scaleLinear()
            .domain([xExtent[0] - xPadding, xExtent[1] + xPadding])
            .range([0, width]);

        const yScale = d3.scaleLinear()
            .domain([yExtent[0] - yPadding, yExtent[1] + yPadding])
            .range([height, 0]);

        const colorScale = d3.scaleOrdinal(d3.schemeCategory10);

        // Draw Axes
        svg.append("g")
            .attr("class", "axis")
            .attr("transform", `translate(0,${height})`)
            .call(d3.axisBottom(xScale));

        svg.append("g")
            .attr("class", "axis")
            .call(d3.axisLeft(yScale));

        // Draw Points
        svg.selectAll(".dot")
            .data(data)
            .enter().append("circle")
            .attr("class", "dot")
            .attr("id", d => "museum-" + d['总序'])
            .attr("r", 3.5)
            .attr("cx", d => xScale(d.tsne_x))
            .attr("cy", d => yScale(d.tsne_y))
            .style("fill", d => colorScale(d['质量等级']))
            .style("opacity", 0.7)
            .style("cursor", "pointer")
            .on("click", function(event, d) {
                event.stopPropagation();
                
                // Check if province is selected and matches
                if (window.appState.selectedProvince) {
                    const dotProvince = window.normalizeProvince(d['省份']);
                    if (dotProvince !== window.appState.selectedProvince) {
                        return;
                    }
                }

                // If user clicks a dot, we select it. 
                // The global action will handle province switching if needed.
                window.actions.setMuseum(d);
            });

        // Add Legend
        const qualityLevels = [...new Set(data.map(d => d['质量等级']))].sort();
        
        const legend = svg.selectAll(".legend")
            .data(qualityLevels)
            .enter().append("g")
            .attr("class", "legend")
            .attr("transform", (d, i) => `translate(0,${i * 20})`);

        legend.append("rect")
            .attr("x", width - 18)
            .attr("width", 18)
            .attr("height", 18)
            .style("fill", colorScale);

        legend.append("text")
            .attr("x", width - 24)
            .attr("y", 9)
            .attr("dy", ".35em")
            .style("text-anchor", "end")
            .text(d => d);

        // Expose update function globally
        window.updateVisualization = function() {
            const selectedId = window.appState.selectedMuseum ? window.appState.selectedMuseum['总序'] : null;
            const selectedProv = window.appState.selectedProvince;

            svg.selectAll(".dot").each(function(d) {
                const isSelected = selectedId == d['总序'];
                const isInProvince = selectedProv && window.normalizeProvince(d['省份']) === selectedProv;
                
                if (isSelected) {
                    d3.select(this)
                        .transition()
                        .duration(200)
                        .attr("r", 8)
                        .style("opacity", 1)
                        .style("stroke", "#000")
                        .style("stroke-width", 3);
                } else if (isInProvince) {
                    d3.select(this)
                        .transition()
                        .duration(200)
                        .attr("r", 6)
                        .style("opacity", 1)
                        .style("stroke", "#333")
                        .style("stroke-width", 1);
                } else {
                    const opacity = selectedProv ? 0.1 : 0.7;
                    d3.select(this)
                        .transition()
                        .duration(200)
                        .attr("r", 3.5)
                        .style("opacity", opacity)
                        .style("stroke", "none");
                }
            });
        };
        
        window.updateTsneState = function() {
            window.updateVisualization();
        };
        
        // Initial update
        window.updateVisualization();

    }).catch(function(error) {
        console.error("Error loading t-SNE data:", error);
    });
};
