import HttpReply from "../lib/server/HttpReply.js";

export default function handler(req, res) {
    HttpReply.json(res, 200, { ok: true });
}
