import { Fluid } from "../repository.js";

import { RecipeList } from "../recipe-list.js";

import { formatNumber, escapeHtml, stripTags } from "../format.js";

export class ItemView {
    constructor(app) {
        this.app = app;
    }

    render(root, id, uses) {
        const goods = this.app.catalog.goods(id);

        if (goods === null) {
            root.innerHTML = ItemView._missing(id, this.app.modeName);
            return;
        }

        this.app.recents.add(goods.id);

        const madeBy = this.app.catalog.madeBy(goods),
            usedIn = this.app.catalog.usedIn(goods);

        // something nothing makes opens on its uses
        const showUses = uses || (madeBy.length === 0 && usedIn.length > 0);
        const kind = goods instanceof Fluid ? "fluid" : "item";

        root.innerHTML = `<div class="page">
            <header class="item-head">
                ${this.app.slots.large(goods, kind)}
                <div class="item-title">
                    <h1>${goods.name}</h1>
                    <p class="item-meta"><span>${escapeHtml(goods.mod)}</span><code>${escapeHtml(goods.id)}</code><button type="button" class="link-button" data-copy>Copy link</button></p>
                </div>
            </header>
            <nav class="tabs" aria-label="Recipes">
                ${this._tab(goods, false, "Made by", madeBy.length, !showUses)}
                ${this._tab(goods, true, "Used in", usedIn.length, showUses)}
            </nav>
            <div class="recipes"></div>
        </div>`;

        const lines = showUses ? usedIn : madeBy;
        const container = root.querySelector(".recipes");

        if (lines.length === 0) {
            container.innerHTML = `<p class="page-note">${showUses ? "No recipe uses this." : "No recipe in the pack makes this."}</p>`;
        } else {
            new RecipeList(this.app, container, lines).render();
        }

        root.querySelector("[data-copy]").addEventListener("click", event => this._copyLink(event.currentTarget));
        document.title = `${stripTags(goods.name)} - NomiCodex`;
    }

    static _missing(id, modeName) {
        return `<div class="page">
            <h1 class="page-title">Nothing with this id in ${modeName} mode</h1>
            <p class="page-note"><code>${escapeHtml(id)}</code> may only exist in the other mode, or the link is from an older pack version. Search for the item by name instead.</p>
        </div>`;
    }

    _tab(goods, uses, label, count, current) {
        const href = this.app.router.href({ item: goods.id, uses });
        const currentAttr = current ? ` aria-current="page"` : "";

        return `<a class="tab" href="${escapeHtml(href)}"${currentAttr}>${label}<span class="count">${formatNumber(count)}</span></a>`;
    }

    async _copyLink(button) {
        await navigator.clipboard.writeText(location.href);

        button.textContent = "Link copied";
        setTimeout(() => (button.textContent = "Copy link"), 1500);
    }
}
