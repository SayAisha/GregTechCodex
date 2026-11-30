import { GoodsList } from "../goods-list.js";

import { formatNumber } from "../format.js";

export class HomeView {
    // well-trodden lookups from the first steel to the circuit chain
    static starters = Object.freeze([
        "i:gregtech:meta_ingot:324",
        "i:gregtech:meta_ingot:323",
        "i:gregtech:meta_ingot:2",
        "i:gregtech:meta_ingot:113",
        "i:gregtech:meta_ingot:2013",
        "i:gregtech:meta_ingot:288",
        "i:gregtech:meta_item_1:621",
        "i:gregtech:meta_item_1:622",
        "i:gregtech:meta_plate:1068",
        "f:gregtech:sulfuric_acid",
        "i:gregtech:meta_dust:364",
        "i:minecraft:ender_pearl:0"
    ]);

    constructor(app) {
        this.app = app;
    }

    render(root) {
        const catalog = this.app.catalog;
        const list = new GoodsList(this.app);

        const recent = this._entries(this.app.recents.list()),
            starters = this._entries(HomeView.starters);

        root.innerHTML = `<div class="page home">
            <h1 class="home-title">Nomifactory CEu recipes</h1>
            <p class="home-lede">${formatNumber(catalog.entries.length)} items and fluids and ${formatNumber(catalog.recipeCount)} recipes in ${this.app.modeName} mode. Search for an item to see what makes it and what it goes into.</p>
            <p class="home-keys">Press <kbd>/</kbd> to search from any page. Point at a slot and press <kbd>R</kbd> for its recipes or <kbd>U</kbd> for its uses.</p>
            ${recent.length > 0 ? `<section class="home-section"><h2>Recently opened</h2>${list.html(recent)}</section>` : ""}
            <section class="home-section"><h2>Common lookups</h2>${list.html(starters)}</section>
        </div>`;
    }

    _entries(ids) {
        return ids.map(id => this.app.catalog.entriesById.get(id)).filter(entry => typeof entry !== "undefined");
    }
}
