import HttpReply from "./HttpReply.js";

// /api/search?q=&mode=normal|expert[&uses=1]: the item a query means and its ranked recipes (or uses).
class SearchService {
    constructor(recipes) {
        this.recipes = recipes;
    }

    handle(req, res) {
        const params = HttpReply.params(req),
            query = params.get("q") ?? "";

        if (query.trim().length === 0) {
            return HttpReply.json(res, 400, { error: "q is required" });
        }

        const responses = this.recipes.responses(this.recipes.mode(params.get("mode")));
        return HttpReply.json(res, 200, responses.search(query, { uses: params.get("uses") === "1" }));
    }
}

export default SearchService;
