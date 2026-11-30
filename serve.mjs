// Local copy of the Vercel deployment: the site from public/ and the API routes, on http://localhost:8799/.
// Cards render from this server with a local Chrome:
//   CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" npm start
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

import health from "./api/health.js";
import search from "./api/search.js";
import shot from "./api/shot.js";

const port = Number(process.env.PORT ?? 8799),
    publicDir = path.resolve("public");

process.env.BASE_URL ??= `http://localhost:${port}`;

const routes = new Map([
    ["/api/health", health],
    ["/api/search", search],
    ["/api/shot", shot]
]);

const contentTypes = new Map([
    [".html", "text/html; charset=utf-8"],
    [".js", "text/javascript"],
    [".css", "text/css"],
    [".json", "application/json"],
    [".png", "image/png"],
    [".webp", "image/webp"],
    [".gif", "image/gif"],
    [".svg", "image/svg+xml"],
    [".woff", "font/woff"],
    [".woff2", "font/woff2"],
    [".ttf", "font/ttf"]
]);

function serveStatic(pathname, res) {
    const file = path.join(publicDir, pathname.endsWith("/") ? `${pathname}index.html` : pathname);

    if (!file.startsWith(publicDir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404);
        return res.end("not found");
    }

    res.writeHead(200, { "content-type": contentTypes.get(path.extname(file)) ?? "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
}

http.createServer(async (req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname),
        route = routes.get(pathname);

    try {
        if (typeof route === "undefined") {
            serveStatic(pathname, res);
        } else {
            await route(req, res);
        }
    } catch (err) {
        console.error(err);
        res.writeHead(500);
        res.end(String(err.message));
    }
}).listen(port, () => console.log(`NomiCodex on http://localhost:${port}/`));
