const ticksPerSecond = 20;
const compactUnits = [
    { size: 1e9, suffix: "G" },
    { size: 1e6, suffix: "M" },
    { size: 1e3, suffix: "k" }
];

export function formatNumber(n) {
    return n.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

// short enough for a slot label: 144, 1.5k, 16k, 2.1M
export function formatCompact(n) {
    const unit = compactUnits.find(unit => n >= unit.size);

    if (typeof unit === "undefined") {
        return formatNumber(n);
    }

    const scaled = n / unit.size;
    return (scaled < 10 ? Math.round(scaled * 10) / 10 : Math.round(scaled)) + unit.suffix;
}

export function formatDuration(ticks) {
    const seconds = ticks / ticksPerSecond;

    if (seconds < 100) {
        return `${formatNumber(seconds)} s`;
    }

    const minutes = Math.floor(seconds / 60);
    const rest = Math.round(seconds - minutes * 60);
    return rest === 0 ? `${minutes} min` : `${minutes} min ${rest} s`;
}

export function formatChance(probability) {
    return `${formatNumber(probability * 100)}%`;
}

export function stripTags(html) {
    return html.replace(/<[^>]*>/g, "");
}

export function escapeHtml(value) {
    return String(value).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
}
