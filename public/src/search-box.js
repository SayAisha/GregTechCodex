import { formatNumber, escapeHtml } from "./format.js";

// the header search: suggestions while typing, arrow keys to move, Enter to open, and a last
// option that opens the full result list; "/" focuses it from anywhere
export class SearchBox {
    static suggestionLimit = 8;

    constructor(app, input, list) {
        this.app = app;
        this.input = input;
        this.list = list;

        this.options = [];
        this.active = 0;

        input.addEventListener("input", () => this._update());
        input.addEventListener("focus", () => this._update());
        input.addEventListener("blur", () => this.close());
        input.addEventListener("keydown", event => this._handleKey(event));
        list.addEventListener("pointerdown", event => this._handlePick(event));
        document.addEventListener("keydown", event => this._handleSlash(event));
    }

    close() {
        this.options = [];
        this.list.hidden = true;
        this.input.setAttribute("aria-expanded", "false");
        this.input.removeAttribute("aria-activedescendant");
    }

    _update() {
        const query = this.input.value.trim();

        if (query === "" || this.app.index === null) {
            this.close();
            return;
        }

        const hits = this.app.index.search(query);

        this.options = hits.slice(0, SearchBox.suggestionLimit).map(entry => ({
            href: this.app.router.href({ item: entry.id }),
            html: this._entryHtml(entry)
        }));

        if (hits.length > SearchBox.suggestionLimit) {
            this.options.push({
                href: this.app.router.href({ query }),
                html: `<span class="suggest-all">Show all ${formatNumber(hits.length)} results</span>`
            });
        } else if (hits.length === 0) {
            this.options.push({
                href: this.app.router.href({ query }),
                html: `<span class="suggest-all">No names match “${escapeHtml(query)}”</span>`
            });
        }

        this.active = 0;
        this._render();
    }

    _entryHtml(entry) {
        return `${this.app.slots.frame(entry.iconId)}<span class="suggest-name">${entry.name}</span><span class="suggest-mod">${escapeHtml(entry.mod)}</span>`;
    }

    _render() {
        this.list.innerHTML = this.options
            .map(
                (option, i) =>
                    `<li id="q-option-${i}" role="option" aria-selected="${i === this.active}" data-i="${i}">${option.html}</li>`
            )
            .join("");

        this.list.hidden = false;
        this.input.setAttribute("aria-expanded", "true");
        this.input.setAttribute("aria-activedescendant", `q-option-${this.active}`);
    }

    _move(step) {
        this.active = (this.active + step + this.options.length) % this.options.length;
        this._render();
        this.list.children[this.active].scrollIntoView({ block: "nearest" });
    }

    _open(i) {
        const option = this.options[i];

        this.close();
        this.input.blur();
        this.app.router.go(option.href);
    }

    _handleKey(event) {
        if (event.key === "Escape") {
            this.close();
            this.input.blur();
            return;
        }

        if (this.options.length === 0) {
            return;
        }

        if (event.key === "ArrowDown") {
            event.preventDefault();
            this._move(1);
        } else if (event.key === "ArrowUp") {
            event.preventDefault();
            this._move(-1);
        } else if (event.key === "Enter") {
            event.preventDefault();
            this._open(this.active);
        }
    }

    // pointerdown so the pick lands before the input's blur closes the list
    _handlePick(event) {
        const option = event.target.closest("[data-i]");

        if (option !== null) {
            event.preventDefault();
            this._open(Number(option.dataset.i));
        }
    }

    _handleSlash(event) {
        const typing = event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement;

        if (event.key === "/" && !typing) {
            event.preventDefault();
            this.input.focus();
            this.input.select();
        }
    }
}
