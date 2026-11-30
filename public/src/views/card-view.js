import { RecipeCard } from "../recipe-card.js";

import { escapeHtml } from "../format.js";

// one recipe card alone on the page, for screenshots; body.dataset.ready turns "1" once its
// fonts and icons are drawn
export class CardView {
    constructor(app) {
        this.app = app;
    }

    async render(root, idx) {
        const recipe = this.app.catalog.recipe(idx);

        if (recipe === null) {
            root.innerHTML = `<p id="card" class="card-missing">No recipe ${escapeHtml(idx)} in ${this.app.modeName} mode.</p>`;
        } else {
            root.innerHTML = new RecipeCard(this.app, recipe).html({ id: "card", actions: false });
        }

        const images = [...root.querySelectorAll("img")];

        for (const img of images) {
            img.loading = "eager";
        }

        await Promise.all([document.fonts.ready, ...images.map(img => img.decode().catch(() => {}))]);
        requestAnimationFrame(() => (document.body.dataset.ready = "1"));
    }
}
