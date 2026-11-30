import { GoodsList } from "../goods-list.js";

import { formatNumber, escapeHtml } from "../format.js";

export class SearchView {
    static limit = 200;

    constructor(app) {
        this.app = app;
    }

    render(root, query) {
        const hits = this.app.index.search(query);
        const shown = hits.slice(0, SearchView.limit);

        root.innerHTML = `<div class="page">
            <h1 class="page-title">${SearchView._heading(hits.length, query)}</h1>
            ${hits.length === 0 ? SearchView._empty() : new GoodsList(this.app).html(shown)}
            ${hits.length > shown.length ? `<p class="page-note">Showing the first ${SearchView.limit}. Add another word to narrow the list.</p>` : ""}
        </div>`;

        this.app.search.input.value = query;
    }

    static _heading(count, query) {
        const noun = count === 1 ? "result" : "results";
        return `${formatNumber(count)} ${noun} for “${escapeHtml(query)}”`;
    }

    static _empty() {
        return `<p class="page-note">No item or fluid name has all of those words. Try fewer words, or the material alone, like “steel”.</p>`;
    }
}
