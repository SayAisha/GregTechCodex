import { RecipeCard } from "./recipe-card.js";

import { formatNumber, formatDuration, escapeHtml } from "./format.js";

// an ordered list of recipe lines, each a representative recipe and its variants: the first lines
// as full cards, the rest as compact rows that open into cards, so long lists stay readable
// without changing their order; a line's variants open right after it on request
export class RecipeList {
    static cardLimit = 12;
    static leadCards = 6;
    static pageSize = 40;

    constructor(app, root, lines) {
        this.app = app;
        this.root = root;
        this.lines = lines;

        this.linesByPtr = new Map(lines.map(line => [line.recipe.objectOffset, line]));
        this.recipesByPtr = new Map(
            lines.flatMap(line => [line.recipe, ...line.variants]).map(recipe => [recipe.objectOffset, recipe])
        );

        this.machine = null;
        this.shown = RecipeList.pageSize;

        root.addEventListener("click", event => this._handleClick(event));
        root.addEventListener("toggle", event => this._handleToggle(event), true);
    }

    get filtered() {
        return this.machine === null
            ? this.lines
            : this.lines.filter(line => line.recipe.recipeType.objectOffset === this.machine);
    }

    render() {
        const lines = this.filtered;
        const cardCount = lines.length <= RecipeList.cardLimit ? lines.length : RecipeList.leadCards;

        const cards = lines.slice(0, cardCount),
            rows = lines.slice(cardCount, cardCount + this.shown);

        const remaining = lines.length - cardCount - rows.length;
        const more = Math.min(remaining, RecipeList.pageSize);

        this.root.innerHTML = `
            ${this._machines()}
            <div class="cards">${cards.map(line => this._card(line)).join("")}</div>
            ${rows.length > 0 ? `<ol class="rows">${rows.map(line => this._row(line)).join("")}</ol>` : ""}
            ${remaining > 0 ? `<button type="button" class="more" data-more>Show ${more} more of ${formatNumber(remaining)}</button>` : ""}`;
    }

    static _variantsLabel(line, open) {
        const count = line.variants.length;
        const noun = count === 1 ? "variant" : "variants";

        return open ? `Hide ${count} ${noun}` : `+${count} ${noun}`;
    }

    // machine filter, in order of each machine's first line in the list
    _machines() {
        const machines = new Map();

        for (const line of this.lines) {
            const type = line.recipe.recipeType;
            const machine = machines.get(type.objectOffset) ?? { type, count: 0 };

            machine.count++;
            machines.set(type.objectOffset, machine);
        }

        if (machines.size < 2) {
            return "";
        }

        const chips = [...machines].map(([key, { type, count }]) => {
            const pressed = this.machine === key;
            return `<button type="button" class="chip" data-machine="${key}" aria-pressed="${pressed}">${this.app.slots.machine(type)}<span>${escapeHtml(type.name)}</span><span class="count">${count}</span></button>`;
        });

        const all = `<button type="button" class="chip" data-machine="" aria-pressed="${this.machine === null}"><span>All machines</span><span class="count">${this.lines.length}</span></button>`;
        return `<div class="machines" role="group" aria-label="Filter by machine">${all}${chips.join("")}</div>`;
    }

    _card(line) {
        return new RecipeCard(this.app, line.recipe).html({ footer: this._variantsButton(line) });
    }

    // variantOf is the representative's pointer when the row shows one of its variants
    _row(line, variantOf = null) {
        const recipe = line.recipe;
        const card = new RecipeCard(this.app, recipe);
        const gt = recipe.gtRecipe;

        const usage = card.powered ? `${formatNumber(gt.voltage)} EU/t` : "",
            duration = gt?.durationTicks > 0 ? formatDuration(gt.durationTicks) : "";

        const variantAttr = variantOf === null ? "" : ` data-variant-of="${variantOf}"`;

        return `<li${variantAttr}><details data-row="${recipe.objectOffset}">
            <summary>
                <span class="row-machine">${this.app.slots.machine(recipe.recipeType)}<span>${escapeHtml(recipe.recipeType.name)}</span></span>
                <span class="row-io">${this._rowSlots(recipe, false)}<span class="row-arrow" aria-hidden="true"></span>${this._rowSlots(recipe, true)}</span>
                <span class="row-power">${card.powered ? RecipeCard.tierPlate(card.tier) : ""}<span>${usage}</span></span>
                <span class="row-time">${duration}</span>
                <span class="row-variants">${this._variantsButton(line)}</span>
            </summary>
        </details></li>`;
    }

    _rowSlots(recipe, output) {
        const entries = recipe.items.filter(e => e.type >= 3 === output);
        return `<span class="row-slots">${entries.map(e => this.app.slots.entry(e, output)).join("")}</span>`;
    }

    _variantsButton(line) {
        if (line.variants.length === 0) {
            return "";
        }

        const label = RecipeList._variantsLabel(line, false);
        return `<button type="button" class="variants" data-variants="${line.recipe.objectOffset}" aria-expanded="false">${label}</button>`;
    }

    _handleClick(event) {
        const chip = event.target.closest("[data-machine]");

        if (chip !== null) {
            this.machine = chip.dataset.machine === "" ? null : Number(chip.dataset.machine);
            this.shown = RecipeList.pageSize;
            this.render();
            return;
        }

        if (event.target.closest("[data-more]") !== null) {
            this.shown += RecipeList.pageSize;
            this.render();
            return;
        }

        const variants = event.target.closest("[data-variants]");

        if (variants !== null) {
            // inside a row's summary the button must not also open the row
            event.preventDefault();
            this._toggleVariants(variants);
            return;
        }

        const overclock = event.target.closest("[data-oc]");

        if (overclock !== null) {
            const recipe = this.recipesByPtr.get(Number(overclock.closest("[data-recipe]").dataset.recipe));
            this.app.overclock.open(new RecipeCard(this.app, recipe).overclockPrefill());
        }
    }

    // a card's variants open as cards beside it, a row's as rows under it
    _toggleVariants(button) {
        const ptr = Number(button.dataset.variants);
        const line = this.linesByPtr.get(ptr);
        const open = button.getAttribute("aria-expanded") !== "true";

        button.setAttribute("aria-expanded", String(open));
        button.textContent = RecipeList._variantsLabel(line, open);

        if (!open) {
            for (const shown of this.root.querySelectorAll(`[data-variant-of="${ptr}"]`)) {
                shown.remove();
            }

            return;
        }

        const anchor = button.closest(".rows li, .card");
        const asCards = anchor.matches(".card");

        const html = line.variants.map(recipe => {
            if (asCards) {
                return new RecipeCard(this.app, recipe).html({ variantOf: ptr });
            }

            return this._row({ recipe, variants: [] }, ptr);
        });

        anchor.insertAdjacentHTML("afterend", html.join(""));
    }

    // a row's card is only built the first time it opens
    _handleToggle(event) {
        const details = event.target;

        if (!(details instanceof HTMLDetailsElement) || !details.open || details.querySelector(".card") !== null) {
            return;
        }

        const recipe = this.recipesByPtr.get(Number(details.dataset.row));
        details.insertAdjacentHTML("beforeend", new RecipeCard(this.app, recipe).html());
    }
}
