import { Catalog } from "./catalog.js";
import { SearchIndex } from "./search-index.js";
import { Router } from "./router.js";
import { Slots } from "./slots.js";
import { Tooltip } from "./tooltip.js";
import { SearchBox } from "./search-box.js";
import { Recents } from "./recents.js";
import { OverclockDialog } from "./overclock-dialog.js";

import { HomeView } from "./views/home-view.js";
import { SearchView } from "./views/search-view.js";
import { ItemView } from "./views/item-view.js";
import { CardView } from "./views/card-view.js";

import { escapeHtml } from "./format.js";

class App {
    static modeKey = "nomi-mode";
    static themeKey = "nomi-theme";

    constructor() {
        this.view = document.getElementById("view");
        this.router = new Router(() => this.render());
        this.slots = new Slots(this);
        this.recents = new Recents();

        // set while a mode's database loads
        this.catalog = null;
        this.index = null;
    }

    get modeName() {
        return this.router.mode === "expert" ? "Expert" : "Normal";
    }

    async start() {
        const params = this.router.params;
        const card = params.get("card");

        // the card page takes its mode from the link alone, never from this browser's choice
        this.router.mode = App._mode(params.get("mode") ?? (card === null ? App._stored(App.modeKey) : null));

        if (card !== null) {
            document.body.classList.add("card-page");
            await this._load();
            await new CardView(this).render(this.view, Number(card));
            return;
        }

        this.tooltip = new Tooltip(this);
        this.search = new SearchBox(this, document.getElementById("q"), document.getElementById("q-results"));
        this.overclock = new OverclockDialog();

        this._bindControls();
        await this._load();
        this.render();
    }

    render() {
        if (this.catalog === null) {
            return;
        }

        const state = this.router.state;

        this.tooltip.hide();
        this.search.close();
        document.title = "NomiCodex";

        if (state.item !== null) {
            new ItemView(this).render(this.view, state.item, state.uses);
        } else if (state.query !== null) {
            new SearchView(this).render(this.view, state.query);
        } else {
            new HomeView(this).render(this.view);
        }

        window.scrollTo(0, 0);
    }

    async setMode(mode) {
        App._store(App.modeKey, mode);
        this.router.setMode(mode);
        this._showMode();

        await this._load();
        this.render();
    }

    static _mode(value) {
        return Catalog.modes.includes(value) ? value : Catalog.modes[0];
    }

    static _stored(key) {
        try {
            return localStorage.getItem(key);
        } catch {
            return null;
        }
    }

    static _store(key, value) {
        try {
            localStorage.setItem(key, value);
        } catch {}
    }

    async _load() {
        this.catalog = null;
        this.index = null;

        this.view.innerHTML = `<div class="page state" role="status">
            <p class="state-title">Loading ${this.modeName} mode recipes</p>
            <div class="loading-bar" aria-hidden="true"></div>
        </div>`;

        try {
            this.catalog = await Catalog.load(this.router.mode);
            this.index = new SearchIndex(this.catalog.entries);
        } catch (err) {
            this._showError(err);
            throw err;
        }
    }

    _showError(err) {
        this.view.innerHTML = `<div class="page state" role="alert">
            <p class="state-title">The recipe database didn't load</p>
            <p class="page-note">${escapeHtml(err.message)} Check your connection, then try again.</p>
            <button type="button" class="more" data-retry>Try again</button>
        </div>`;

        this.view.querySelector("[data-retry]").addEventListener("click", () => location.reload());
    }

    _bindControls() {
        this._showMode();

        for (const button of document.querySelectorAll("[data-mode]")) {
            button.addEventListener("click", () => {
                if (button.dataset.mode !== this.router.mode) {
                    this.setMode(button.dataset.mode);
                }
            });
        }

        document.getElementById("theme").addEventListener("click", () => {
            const theme = document.documentElement.dataset.theme === "light" ? "dark" : "light";

            document.documentElement.dataset.theme = theme;
            App._store(App.themeKey, theme);
        });

        document.getElementById("oc-open").addEventListener("click", () => this.overclock.open());
    }

    _showMode() {
        for (const button of document.querySelectorAll("[data-mode]")) {
            button.setAttribute("aria-pressed", String(button.dataset.mode === this.router.mode));
        }
    }
}

new App().start();
