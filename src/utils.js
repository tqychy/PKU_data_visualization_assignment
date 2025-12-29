export const formatNumber = n => {
    if (n === null || n === undefined || isNaN(n)) return '无';
    const v = Math.round(n * 100) / 100;
    return v.toLocaleString();
};