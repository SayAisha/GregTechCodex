import { TIERS, tierOf } from "./tiers.js";

import { formatNumber, formatCompact, formatDuration, escapeHtml } from "./format.js";

// a recipe drawn like the machine's JEI page: inputs, progress arrow, outputs, then the numbers
export class RecipeCard {
    static metadata = Object.freeze({
        coil_heat: value => ({ label: "Heat", value: `${formatNumber(value)} K` }),
        cleanroom: value => (value === 1 ? { label: "Cleanroom", value: "Required" } : null),
        programmed_circuit: value => ({ label: "Circuit", value: formatNumber(value) }),
        fusion_threshold: value => ({ label: "To start", value: `${formatCompact(value)} EU` }),
        computation_per_tick: value => ({ label: "Computation", value: `${formatNumber(value)} CWU/t` }),
        total_computation: value => ({ label: "Total CWU", value: formatNumber(value) }),
        ender_time: value => ({ label: "Ender time", value: `${formatNumber(value)} s` }),
        combination_cost: value => ({ label: "Power", value: `${formatCompact(value)} FE` }),
        power_cost: value => ({ label: "Power", value: `${formatCompact(value)} FE` }),
        eio_energy: value => ({ label: "Energy", value: `${formatCompact(value)} µI` }),
        de_energy: value => ({ label: "Energy", value: `${formatCompact(value)} RF` }),
        xu2_energy: value => ({ label: "Energy", value: `${formatCompact(value)} RF` }),
        de_tier: value => ({ label: "Tier", value: formatNumber(value) })
    });

    // the furnace progress arrow, pixel for pixel
    static arrow = `<svg class="card-arrow" viewBox="0 0 22 15" aria-hidden="true" shape-rendering="crispEdges">
        <path d="M0 6h14V0h1v1h1v1h1v1h1v1h1v1h1v1h1v1h1v1h-1v1h-1v1h-1v1h-1v1h-1v1h-1v1h-1v1h-1V9H0Z"/>
    </svg>`;

    static overclockButton = `<button type="button" class="card-oc" data-oc title="Overclock this recipe" aria-label="Overclock this recipe">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M9.5 1 3 9h4.5L6 15l7-8.5H8.5L9.5 1Z"/></svg>
    </button>`;

    static tierPlate(name) {
        return `<span class="tier" data-tier="${name}">${name}</span>`;
    }

    constructor(app, recipe) {
        this.app = app;
        this.recipe = recipe;
    }

    get type() {
        return this.recipe.recipeType;
    }

    get gt() {
        return this.recipe.gtRecipe;
    }

    get powered() {
        return this.gt?.voltage > 0;
    }

    get tier() {
        return TIERS[tierOf(this.gt.voltage)].name;
    }

    // variantOf marks the card as a variant of the line whose representative has that pointer
    html({ id = "", actions = true, variantOf = null, footer = "" } = {}) {
        const idAttr = id && ` id="${id}"`,
            variantAttr = variantOf === null ? "" : ` data-variant-of="${variantOf}"`;
        const overclock = actions && this.powered;

        return `<article class="card"${idAttr}${variantAttr} data-recipe="${this.recipe.objectOffset}">
            <header class="card-head">
                ${this.app.slots.machine(this.type)}
                <h3 class="card-title">${escapeHtml(this.type.name)}</h3>
                ${this.powered ? RecipeCard.tierPlate(this.tier) : ""}
                ${overclock ? RecipeCard.overclockButton : ""}
            </header>
            <div class="card-io">
                <div class="card-side">${this._inputs()}</div>
                ${RecipeCard.arrow}
                <div class="card-side">${this._outputs()}</div>
            </div>
            ${this._stats()}
            ${footer}
        </article>`;
    }

    // the overclock calculator's starting values for this recipe
    overclockPrefill() {
        return {
            type: this.type.name,
            eu: this.gt.voltage,
            duration: this.gt.durationTicks,
            amperage: this.gt.amperage,
            heat: this.gt.MetadataByKey("coil_heat")
        };
    }

    _stats() {
        const gt = this.gt;

        if (gt === null) {
            return "";
        }

        const rows = [];

        if (this.powered) {
            rows.push({ label: "Usage", value: `${formatNumber(gt.voltage)} EU/t` });

            if (gt.amperage !== 1) {
                rows.push({ label: "Amperage", value: `${gt.amperage} A` });
            }
        }

        if (gt.durationTicks > 0) {
            rows.push({ label: "Duration", value: formatDuration(gt.durationTicks) });
        }

        if (this.powered) {
            rows.push({ label: "Total", value: `${formatCompact(gt.voltage * gt.amperage * gt.durationTicks)} EU` });
        }

        for (const meta of gt.metadata) {
            const row = RecipeCard.metadata[meta.key]?.(meta.value);

            if (row) {
                rows.push(row);
            }
        }

        if (gt.circuitConflicts !== 0) {
            rows.push({ label: "Warning", value: "Circuit conflicts" });
        }

        if (rows.length === 0) {
            return "";
        }

        const items = rows.map(row => `<div><dt>${row.label}</dt><dd>${row.value}</dd></div>`).join("");
        return `<dl class="card-stats">${items}</dl>`;
    }

    _inputs() {
        const dims = this.type.dimensions;
        const io = this.recipe.items;

        const items = io.filter(e => e.type === 0 || e.type === 1),
            fluids = io.filter(e => e.type === 2);

        return this._grid(items, dims[0], dims[1], false) + this._grid(fluids, dims[2], dims[3], false);
    }

    _outputs() {
        const dims = this.type.dimensions;
        const io = this.recipe.items;

        const items = io.filter(e => e.type === 3),
            fluids = io.filter(e => e.type === 4);

        return this._grid(items, dims[4], dims[5], true) + this._grid(fluids, dims[6], dims[7], true);
    }

    // inputs keep the machine's full grid so shaped recipes show their gaps; outputs shrink to
    // the slots they use
    _grid(entries, cols, rows, output) {
        if (entries.length === 0) {
            return "";
        }

        let width = cols,
            height = rows;

        if (output) {
            width = Math.max(...entries.map(e => (e.slot % cols) + 1));
            height = Math.max(...entries.map(e => Math.floor(e.slot / cols) + 1));
        }

        const bySlot = new Map(entries.map(e => [e.slot, e]));
        const cells = [];

        for (let row = 0; row < height; row++) {
            for (let col = 0; col < width; col++) {
                const entry = bySlot.get(row * cols + col);
                cells.push(typeof entry === "undefined" ? this.app.slots.empty() : this.app.slots.entry(entry, output));
            }
        }

        return `<div class="grid" style="--cols: ${width}">${cells.join("")}</div>`;
    }
}
