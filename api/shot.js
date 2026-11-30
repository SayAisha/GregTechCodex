import Services from "../lib/server/Services.js";

export default function handler(req, res) {
    return Services.get().shot.handle(req, res);
}
