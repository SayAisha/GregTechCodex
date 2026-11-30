import { TIERS } from "./tiers.js";

import { RecipeCard } from "./recipe-card.js";
import { overclockRows, tierLabel } from "./overclock.js";

import { formatNumber } from "./format.js";

// the overclock calculator, opened empty from the header or filled in from a recipe card
export class OverclockDialog {
    static groups = Object.freeze([
        {
            legend: "Recipe",
            fields: [
                { name: "eu", label: "EU/t", value: 120 },
                { name: "duration", label: "Duration (s)", value: 20, step: "any" },
                { name: "amperage", label: "Amperage", placeholder: 1 },
                { name: "parallel", label: "Parallel", placeholder: 1 }
            ]
        },
        {
            legend: "Chanced output",
            fields: [
                { name: "chance", label: "Base chance (%)", placeholder: 0 },
                { name: "chanceBonus", label: "Bonus per tier (%)", placeholder: 0 }
            ]
        },
        {
            legend: "Coil heat",
            fields: [
                { name: "heat", label: "Heat overclocking (EBF)", check: true },
                { name: "recipeHeat", label: "Recipe heat (K)", placeholder: 3600 },
                { name: "coilHeat", label: "Coil heat (K)", placeholder: 2700 }
            ]
        },
        {
            legend: "Rules",
            fields: [
                { name: "perfect", label: "Perfect overclock (LCR)", check: true },
                { name: "subtick", label: "Subtick parallel", check: true },
                { name: "macerator", label: "Macerator chance", check: true },
                { name: "maintenance", label: "Configurable maintenance (0.9× time)", check: true },
                { name: "ce", label: "GTCE rules", check: true },
                { name: "rf", label: "Input is RF/t", check: true }
            ]
        },
        {
            legend: "Multiblock bonuses",
            fields: [
                { name: "volcanus", label: "Volcanus (with heat)", check: true },
                { name: "cryo", label: "Cryogenic Freezer", check: true },
                { name: "timeMultiplier", label: "Time ×", placeholder: 1, step: "any" },
                { name: "euMultiplier", label: "EU ×", placeholder: 1, step: "any" }
            ]
        },
        {
            legend: "Results",
            fields: [
                { name: "voltage", label: "Voltage", select: true },
                { name: "allTiers", label: "Tiers up to MAX", check: true },
                { name: "ticks", label: "Time in ticks", check: true },
                { name: "rates", label: "Rates per second", check: true },
                { name: "inputMultiplier", label: "Inputs per craft", placeholder: 1, step: "any" },
                { name: "outputMultiplier", label: "Outputs per craft", placeholder: 1, step: "any" }
            ]
        }
    ]);

    static heatedMachines = Object.freeze(["Blast Furnace", "Pyrolyse Oven", "Alloy Blast Smelting"]);
    static perfectMachines = Object.freeze(["Large Chemical Reactor"]);
    static maceratorMachines = Object.freeze(["Pulverization"]);

    constructor() {
        this.dialog = document.createElement("dialog");
        this.dialog.className = "oc";
        this.dialog.setAttribute("aria-labelledby", "oc-title");
        this.dialog.innerHTML = this._markup();
        document.body.append(this.dialog);

        this.form = this.dialog.querySelector("form");
        this.result = this.dialog.querySelector(".oc-result");

        this.form.addEventListener("input", () => this._update());
        this.form.addEventListener("submit", event => event.preventDefault());
        this.dialog.querySelector("[data-close]").addEventListener("click", () => this.dialog.close());
        this.dialog.addEventListener("click", event => {
            if (event.target === this.dialog) {
                this.dialog.close();
            }
        });
    }

    open(prefill = null) {
        this.form.reset();

        if (prefill !== null) {
            this._fill(prefill);
        }

        this._update();
        this.dialog.showModal();
    }

    static _field(field) {
        if (field.check) {
            return `<label class="oc-check"><input type="checkbox" name="${field.name}">${field.label}</label>`;
        }

        if (field.select) {
            const options = TIERS.map((tier, i) => `<option value="${i}">${tier.name}</option>`).join("");
            return `<label class="oc-field">${field.label}<select name="${field.name}"><option value="">Every tier</option>${options}</select></label>`;
        }

        const value = typeof field.value === "undefined" ? "" : ` value="${field.value}"`,
            placeholder = typeof field.placeholder === "undefined" ? "" : ` placeholder="${field.placeholder}"`;

        return `<label class="oc-field">${field.label}<input type="number" name="${field.name}" min="0" step="${field.step ?? 1}"${value}${placeholder}></label>`;
    }

    static _rate(row, multiplier) {
        const perSecond = (20 / row.time) * multiplier * (row.parallel ?? 1);

        if (perSecond < 1e-4) {
            return `${formatNumber(perSecond * 3600)}/h`;
        } else if (perSecond < 0.01) {
            return `${formatNumber(perSecond * 60)}/min`;
        } else {
            return `${formatNumber(perSecond)}/s`;
        }
    }

    _markup() {
        const groups = OverclockDialog.groups.map(group => {
            const fields = group.fields.map(field => OverclockDialog._field(field)).join("");
            return `<fieldset><legend>${group.legend}</legend>${fields}</fieldset>`;
        });

        return `<div class="oc-head">
                <h2 id="oc-title">Overclock calculator</h2>
                <button type="button" class="tool" data-close aria-label="Close">
                    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 2.4 4.5 4.5 4.5-4.5 1.1 1.1L9.1 8l4.5 4.5-1.1 1.1L8 9.1l-4.5 4.5-1.1-1.1L6.9 8 2.4 3.5Z"/></svg>
                </button>
            </div>
            <div class="oc-body">
                <form class="oc-form">${groups.join("")}</form>
                <div class="oc-result" aria-live="polite"></div>
            </div>`;
    }

    _fill(prefill) {
        const fields = this.form.elements;

        fields.eu.value = prefill.eu;
        fields.duration.value = prefill.duration / 20;
        fields.perfect.checked = OverclockDialog.perfectMachines.includes(prefill.type);
        fields.macerator.checked = OverclockDialog.maceratorMachines.includes(prefill.type);
        fields.heat.checked = OverclockDialog.heatedMachines.includes(prefill.type) || prefill.heat > 0;

        if (prefill.amperage > 1) {
            fields.amperage.value = prefill.amperage;
        }

        // the cheapest coil that reaches the recipe's heat
        if (prefill.heat > 0) {
            fields.recipeHeat.value = prefill.heat;
            fields.coilHeat.value = Math.max(2700, Math.ceil(prefill.heat / 900) * 900);
        }
    }

    _number(name, fallback) {
        const value = parseFloat(this.form.elements[name].value);
        return Number.isNaN(value) ? fallback : value;
    }

    _checked(name) {
        return this.form.elements[name].checked;
    }

    _args() {
        const heat = this._checked("heat"),
            subtick = this._checked("subtick");

        const volcanus = this._checked("volcanus") && heat,
            cryo = this._checked("cryo") && !heat;

        const parallel = volcanus ? 8 : cryo ? 4 : this._number("parallel", 1) || 1;
        const eu = Math.floor(this._number("eu", 0));
        const voltage = this.form.elements.voltage.value;

        return {
            eu: this._checked("rf") ? Math.floor(eu / 4) : eu,
            duration: Math.max(1, Math.floor(this._number("duration", 0) * 20)),
            amperage: this._number("amperage", 1) || 1,
            parallel,
            parallelize: parallel > 1 || subtick,
            chance: this._number("chance", 0),
            chanceBonus: this._number("chanceBonus", 0),
            heat,
            recipeHeat: heat ? this._number("recipeHeat", 0) : 0,
            coilHeat: heat ? this._number("coilHeat", 0) : 0,
            ce: this._checked("ce"),
            perfect: this._checked("perfect"),
            subtick,
            macerator: this._checked("macerator"),
            maintenance: this._checked("maintenance"),
            allTiers: this._checked("allTiers"),
            timeMultiplier: this._multiplier("timeMultiplier", volcanus ? 0.45454545 : cryo ? 0.5 : null),
            euMultiplier: this._multiplier("euMultiplier", volcanus ? 0.9 : null),
            voltage: voltage === "" ? null : Number(voltage)
        };
    }

    // a typed multiplier wins over the multiblock's own
    _multiplier(name, bonus) {
        const value = this._number(name, NaN);
        return Number.isNaN(value) || value === 1 ? bonus : value;
    }

    _update() {
        this.form.elements.recipeHeat.disabled = !this._checked("heat");
        this.form.elements.coilHeat.disabled = !this._checked("heat");

        try {
            const args = this._args();
            this.result.innerHTML = this._table(args, overclockRows(args));
        } catch (err) {
            if (!(err instanceof RangeError)) {
                throw err;
            }

            this.result.innerHTML = `<p class="oc-error">${err.message}</p>`;
        }
    }

    _table(args, rows) {
        const columns = [
            { head: "Tier", cell: row => RecipeCard.tierPlate(tierLabel(args, row.tier)) },
            { head: "EU/t", cell: row => formatNumber(row.eu) },
            { head: "Time", cell: row => this._time(row.time) }
        ];

        if (args.chance > 0) {
            columns.push({ head: "Chance", cell: row => `${Math.round(row.chance)}%` });
        }

        if (rows.some(row => row.parallel !== null)) {
            columns.push({ head: "Parallel", cell: row => `${row.parallel}×` });
        }

        if (this._checked("rates")) {
            const inputs = this._number("inputMultiplier", 1),
                outputs = this._number("outputMultiplier", 1);

            if (inputs !== 1) {
                columns.push({ head: "Inputs", cell: row => OverclockDialog._rate(row, inputs) });
            }

            columns.push({ head: "Outputs", cell: row => OverclockDialog._rate(row, outputs) });
        }

        const head = columns.map(column => `<th scope="col">${column.head}</th>`).join("");
        const body = rows
            .map(row => `<tr>${columns.map(column => `<td>${column.cell(row)}</td>`).join("")}</tr>`)
            .join("");

        return `<table class="oc-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
    }

    _time(ticks) {
        return this._checked("ticks") || ticks < 20 ? `${formatNumber(ticks)} t` : `${formatNumber(ticks / 20)} s`;
    }
}
