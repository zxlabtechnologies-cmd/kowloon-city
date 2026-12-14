import { chromium } from "playwright";
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({ viewport: { width: 864, height: 540 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
    console.log(msg.text().slice(0, 500));
  });
  await page.goto("http://localhost:5173", { waitUntil: "networkidle" });
  await page.screenshot({ path: "/tmp/menu.jpg" });
  await page.click("#enter");
  await page.waitForSelector("canvas", { timeout: 15000 });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: "/tmp/street.jpg", timeout: 60000 });
  await page.evaluate(async () => {
    const game = await import(document.querySelector("script[src*=main]").src);
    const p = game.pos;
    function walk(x, z, level = 0) {
      const start = p.clone(),
        n = Math.ceil(Math.hypot(x - p.x, z - p.z) * 20);
      for (let j = 1; j <= n; j++) {
        game.move(
          start.x + ((x - start.x) * j) / n,
          start.z + ((z - start.z) * j) / n,
        );
        if (
          Math.abs(p.x - start.x - ((x - start.x) * j) / n) > 0.001 ||
          Math.abs(p.z - start.z - ((z - start.z) * j) / n) > 0.001
        )
          throw Error("Blocked at " + [p.x, p.z, game.height]);
      }
      if (Math.abs(game.height - level) > 0.01) throw Error("Wrong level");
    }
    walk(0, 3.5);
    walk(4, 3.5);
    walk(0, 3.5);
    walk(0, 1.5);
    walk(-4, 1.5);
    walk(0, 1.5);
    walk(0, 17.5);
    walk(10.6, 17.5);
    walk(10.6, -14, 15);
    walk(7, -14, 15);
    walk(7, 14, 15);
    walk(7, -14, 15);
    walk(10.6, -14, 15);
    walk(10.6, 17.5);
    walk(0, 17.5);
    walk(0, 7.12);
  });
  await page.keyboard.press("f");
  await page.keyboard.down("w");
  await page.waitForTimeout(850);
  await page.keyboard.up("w");
  await page.keyboard.press("Escape");
  await page.getByText("Resume").waitFor({ timeout: 25000 });
  if (errors.length) throw Error(errors.join("\n"));
} finally {
  await browser.close();
}
