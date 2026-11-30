import assert from "node:assert/strict";
import http from "node:http";
import { after, before, describe, test } from "node:test";

import IndexFiles from "../lib/nomi/IndexFiles.js";
import NomiConfig from "../lib/nomi/NomiConfig.js";
import RecipeService from "../lib/server/RecipeService.js";
import SearchService from "../lib/server/SearchService.js";
import ShotService from "../lib/server/ShotService.js";

// The API over the built indexes (npm run index), as El Levert's recipe client calls it. Only the browser is
// replaced: it records which card pages it was asked to screenshot.
describe("API", () => {
    const shots = [];

    let failNext = false;

    const shooter = {
        shoot: async url => {
            shots.push(url);

            if (failNext) {
                failNext = false;
                throw new Error("browser crashed");
            }

            return Buffer.from("png");
        }
    };

    const config = NomiConfig.load(),
        recipes = new RecipeService(config, new IndexFiles(config));

    const search = new SearchService(recipes),
        shot = new ShotService(recipes, shooter, "https://site.example/");

    let server, base;

    const get = path => fetch(`${base}${path}`);
    const getJson = async path => await (await get(path)).json();

    before(async () => {
        server = http.createServer((req, res) =>
            req.url.startsWith("/api/search") ? search.handle(req, res) : shot.handle(req, res)
        );

        await new Promise(resolve => server.listen(0, resolve));
        base = `http://localhost:${server.address().port}`;
    });

    after(() => server.close());

    test("answers a search with the item, its ranked recipes and the fields the bot reads", async () => {
        const res = await get("/api/search?q=steel%20ingot&mode=normal");
        const out = await res.json();

        assert.equal(res.headers.get("access-control-allow-origin"), "*");
        assert.equal(out.mode, "normal");
        assert.match(out.release, /^nomi-normal-/);
        assert.deepEqual(Object.keys(out.item), ["id", "name", "tier", "types"]);
        assert.equal(out.item.id, "i:gregtech:meta_ingot:324");
        assert.equal(out.machineFilter, null);
        assert.equal(out.hotChain, false);

        const [first] = out.recipes;

        for (const key of ["idx", "type", "eu", "dur", "tier", "heat", "clean", "ins", "outs", "role", "variants"]) {
            assert.ok(key in first, `recipes carry ${key}`);
        }

        assert.equal(first.idx, 0);
        assert.equal(first.role, "make");
    });

    test("shows the hot ingot's EBF step for an ingot cooled from it", async () => {
        const out = await getJson("/api/search?q=titanium%20ingot%20ebf");

        assert.equal(out.machineFilter, "blast furnace");
        assert.equal(out.hotChain, true);
        assert.equal(out.recipes[0].type, "Blast Furnace");
        assert.equal(out.recipes[0].itemName, "Hot Titanium Ingot");
    });

    test("lists uses on request and searches expert mode separately", async () => {
        const uses = await getJson("/api/search?q=steel%20ingot&uses=1");
        assert.ok(uses.uses.length > 0);
        assert.deepEqual(Object.keys(uses.uses[0]), ["recipe", "id", "n", "t", "e", "d", "i"]);

        const expert = await getJson("/api/search?q=steel%20ingot&mode=expert");
        assert.equal(expert.mode, "expert");
        assert.match(expert.release, /^nomi-expert-/);
    });

    test("reports unknown items and empty queries", async () => {
        const missing = await getJson("/api/search?q=zzzqqq%20casng");
        assert.equal(missing.error, "not found");
        assert.ok(missing.alternatives.length > 0);

        assert.equal((await get("/api/search?q=%20")).status, 400);
    });

    test("renders a recipe's card from the site's card page and answers with a cacheable link", async () => {
        const out = await getJson("/api/shot?item=i%3Agregtech%3Ameta_ingot%3A324&mode=normal&r=1&format=json&wait=1");
        const {
            recipes: [first]
        } = await getJson("/api/search?q=steel%20ingot");

        assert.equal(out.ok, true);
        assert.equal(out.abs, `${base}${out.url}`);
        assert.equal(shots.at(-1), `https://site.example/?card=${first.id}&mode=normal`);

        const png = await get(out.url);
        assert.equal(png.headers.get("content-type"), "image/png");
        assert.match(png.headers.get("cache-control"), /immutable/);
        assert.equal(shots.filter(url => url === shots.at(-1)).length, 1, "the probe's render is reused");
    });

    test("renders uses and light cards", async () => {
        const { uses } = await getJson("/api/search?q=steel%20ingot&uses=1"),
            use = uses[0];

        const params = new URLSearchParams({
            item: "i:gregtech:meta_ingot:324",
            view: "uses",
            type: use.t,
            out: use.n,
            eu: use.e,
            dur: use.d,
            theme: "light",
            format: "json"
        });

        const out = await getJson(`/api/shot?${params}`);

        assert.equal(out.ok, true);
        assert.match(out.url, /theme=light/);
        assert.equal(shots.at(-1), `https://site.example/?card=${use.id}&mode=normal&theme=light`);
    });

    test("refuses cards it can't find and reports failed renders", async () => {
        assert.equal((await get("/api/shot?item=i%3Anope&r=1&format=json")).status, 404);
        assert.equal((await get("/api/shot?card=1&mode=normal&release=old")).status, 404);

        failNext = true;
        const failed = await get("/api/shot?item=i%3Agregtech%3Ameta_ingot%3A324&r=2");

        assert.equal(failed.status, 502);
        assert.equal((await failed.json()).ok, false);
    });
});
