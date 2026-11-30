import ApiError from "./ApiError.js";

// Screenshots the site's single-card page (/?card=<recipe>&mode=) in one shared headless Chrome per function
// instance. Launches run one at a time: parallel launches race @sparticuz/chromium's binary extraction and fail
// with ETXTBSY, so that error gets a few delayed retries. A crashed browser is dropped and relaunched once.
class CardShooter {
    static viewport = Object.freeze({ width: 1400, height: 1000, deviceScaleFactor: 2 });
    static cardSelector = "#card";

    static launchAttempts = 5;
    static launchBackoff = 1500;

    static busyRegex = /ETXTBSY/;
    static crashRegex =
        /Connection closed|Target closed|Browser (?:has )?(?:disconnected|closed)|Session closed|Protocol error/i;

    static _sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    constructor(options) {
        this.navigationTimeout = options.navigationTimeout;
        this.readyTimeout = options.readyTimeout;

        this._browser = null;
        this._launches = Promise.resolve();
    }

    async shoot(url) {
        try {
            return await this._shoot(url);
        } catch (err) {
            if (!CardShooter.crashRegex.test(err.message)) {
                throw err;
            }

            this._browser = null;
            return await this._shoot(url);
        }
    }

    async _shoot(url) {
        const browser = await this._getBrowser(),
            page = await browser.newPage();

        try {
            await page.setViewport(CardShooter.viewport);
            await page.goto(url, { waitUntil: "domcontentloaded", timeout: this.navigationTimeout });

            if (!(await this._waitReady(page))) {
                await page.reload({ waitUntil: "domcontentloaded", timeout: this.navigationTimeout });

                if (!(await this._waitReady(page))) {
                    throw new ApiError(502, "the recipe card page never finished loading");
                }
            }

            const card = await page.$(CardShooter.cardSelector);

            if (card === null) {
                throw new ApiError(502, "the recipe card page has no card");
            }

            return Buffer.from(await card.screenshot({ type: "png" }));
        } finally {
            await page.close().catch(() => {});
        }
    }

    async _waitReady(page) {
        try {
            await page.waitForFunction(() => document.body.dataset.ready === "1", { timeout: this.readyTimeout });
            await page.evaluate(
                () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
            );

            return true;
        } catch {
            return false;
        }
    }

    _getBrowser() {
        this._browser ??= this._queueLaunch().catch(err => {
            this._browser = null;
            throw err;
        });

        return this._browser;
    }

    _queueLaunch() {
        const launch = this._launches.then(
            () => this._launch(),
            () => this._launch()
        );

        this._launches = launch.catch(() => {});
        return launch;
    }

    async _launch() {
        const [{ default: puppeteer }, options] = await Promise.all([
            import("puppeteer-core"),
            CardShooter._launchOptions()
        ]);

        for (let attempt = 1; ; attempt++) {
            try {
                return await puppeteer.launch(options);
            } catch (err) {
                if (!CardShooter.busyRegex.test(err.message) || attempt === CardShooter.launchAttempts) {
                    throw err;
                }

                await CardShooter._sleep(CardShooter.launchBackoff * attempt);
            }
        }
    }

    // CHROME_PATH runs a local Chrome; otherwise @sparticuz/chromium's bundled build (Vercel).
    static async _launchOptions() {
        if (typeof process.env.CHROME_PATH === "string") {
            return { executablePath: process.env.CHROME_PATH, args: ["--no-sandbox", "--disable-gpu"] };
        }

        CardShooter._hintLambdaRuntime();
        const { default: chromium } = await import("@sparticuz/chromium");

        return {
            executablePath: await chromium.executablePath(),
            args: [...chromium.args, "--disable-gpu"],
            headless: chromium.headless
        };
    }

    // Vercel runs on Amazon Linux 2023 without the variables @sparticuz/chromium detects it by; without them it
    // doesn't unpack the shared libraries (libnss3, libnspr4...) Chrome needs.
    static _hintLambdaRuntime() {
        const env = process.env;

        if (typeof env.VERCEL === "string" && !env.AWS_LAMBDA_JS_RUNTIME && !env.AWS_EXECUTION_ENV) {
            env.AWS_LAMBDA_JS_RUNTIME = `nodejs${process.versions.node.split(".")[0]}.x`;
        }
    }
}

export default CardShooter;
