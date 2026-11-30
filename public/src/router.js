// the page state lives in the query string: ?item=<goods id>[&uses=1], ?q=<search>,
// ?card=<recipe index>, each with an optional &mode=expert
export class Router {
    constructor(onChange) {
        this.onChange = onChange;
        this.mode = "normal";

        window.addEventListener("popstate", () => this.onChange());
        document.addEventListener("click", event => this._handleClick(event));
    }

    get params() {
        return new URLSearchParams(location.search);
    }

    get state() {
        const params = this.params;

        return {
            item: params.get("item"),
            uses: params.get("uses") === "1",
            query: params.get("q")
        };
    }

    href(state = {}) {
        const params = new URLSearchParams();

        if (state.item) {
            params.set("item", state.item);
        }

        if (state.uses) {
            params.set("uses", "1");
        }

        if (state.query) {
            params.set("q", state.query);
        }

        if (this.mode !== "normal") {
            params.set("mode", this.mode);
        }

        const search = params.toString();
        return search ? `?${search}` : "./";
    }

    go(href) {
        history.pushState(null, "", href);
        this.onChange();
    }

    // keeps the current page and only rewrites its mode
    setMode(mode) {
        this.mode = mode;

        const params = this.params;

        if (mode === "normal") {
            params.delete("mode");
        } else {
            params.set("mode", mode);
        }

        const search = params.toString();
        history.replaceState(null, "", search ? `?${search}` : location.pathname);
    }

    _handleClick(event) {
        if (
            event.defaultPrevented ||
            event.button !== 0 ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey
        ) {
            return;
        }

        const link = event.target.closest("a[href]");

        if (link === null || link.target || link.origin !== location.origin || link.pathname !== location.pathname) {
            return;
        }

        event.preventDefault();
        this.go(link.href);
    }
}
