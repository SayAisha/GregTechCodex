import Services from "../lib/server/Services.js";

export default function handler(req, res) {
    return Services.get().search.handle(req, res);
}
