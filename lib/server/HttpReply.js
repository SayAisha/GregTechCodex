class HttpReply {
    static jsonHeaders = Object.freeze({
        "content-type": "application/json; charset=utf-8",
        "access-control-allow-origin": "*",
        "cache-control": "no-store"
    });

    static cardHeaders = Object.freeze({
        "content-type": "image/png",
        "cache-control": "public, max-age=86400, s-maxage=31536000, immutable"
    });

    static params(req) {
        return new URL(req.url, "http://localhost").searchParams;
    }

    static json(res, status, body) {
        res.writeHead(status, HttpReply.jsonHeaders);
        res.end(JSON.stringify(body));
    }

    static png(res, png) {
        res.writeHead(200, HttpReply.cardHeaders);
        res.end(png);
    }
}

export default HttpReply;
