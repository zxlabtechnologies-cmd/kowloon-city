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
  page.setDefaultTimeout(90000);
  // Step the game loop explicitly. Playwright and the DOM keep their normal clocks.
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) => {
      if (callback.name !== "frame") return raf(callback);
      window.stepGame = callback;
      return 1;
    };
  });
  await page.goto("http://localhost:5173", { waitUntil: "networkidle" });
  await page.screenshot({ path: "/tmp/menu.jpg" });
  await page.click("#enter");
  await page.waitForFunction(() => !!window.stepGame);
  await page.evaluate(() => window.stepGame(performance.now()));
  await page.waitForSelector("canvas");
  await page.locator("main").waitFor({ state: "hidden", timeout: 45000 });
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
    walk(0, -6);
    walk(-9.98, -6);
    walk(-9.98, 6);
    walk(0, 6);
    walk(0, -8.55);
    walk(-4, -8.55);
    walk(0, -8.55);
    walk(0, -10.5);
    walk(4, -10.5);
    walk(0, -10.5);
    walk(0, 0);
    walk(1.18, 0);
    game.move(1.27, 0);
    if (p.x > 1.2) throw Error("Walked into noodle counter");
    walk(0, 0);
    walk(0, 17.5);
    walk(10.6, 17.5);
    walk(10.6, -6, 12);
    walk(-5.5, -6, 12);
    walk(-5.5, -14, 12);
    walk(-5.5, -6, 12);
    walk(-11, -6, 12);
    walk(-11, 17.5);
    walk(-11, -6, 12);
    walk(10.6, -6, 12);
    walk(10.6, -14, 15);
    walk(7, -14, 15);
    walk(7, 14, 15);
    walk(7, -14, 15);
    walk(10.6, -14, 15);
    walk(10.6, 17.5);
    walk(0, 17.5);
    walk(0, 7.12);
  });
  await page.keyboard.press("m");
  if ((await page.getAttribute("#sound", "aria-pressed")) !== "false")
    throw Error("Mute failed");
  await page.keyboard.press("m");
  await page.keyboard.press("f");
  await page.keyboard.down("Shift");
  await page.keyboard.down("w");
  await page.evaluate(async () => {
    const game = await import(document.querySelector("script[src*=main]").src);
    window.stepGame(performance.now() + 70);
    if (Math.abs(game.pos.z - (7.12 - 4.45 * 0.07)) > 0.001)
      throw Error("Running speed changed");
  });
  await page.keyboard.up("w");
  await page.keyboard.up("Shift");
  await page.keyboard.press("f");
  // Position the camera at both shop fronts and step the game clock through each order.
  if (await page.isVisible("#action"))
    throw Error("Order offered away from a shop");
  let yaw = 0;
  for (const [side, shopZ, order, collect] of [
    [1, 0, "Wonton noodles", "Eat noodles"],
    [-1, -12, "Milk tea", "Drink milk tea"],
  ]) {
    const next = (-side * Math.PI) / 2;
    await page.evaluate(
      async ({ side, shopZ, delta }) => {
        const game = await import(
          document.querySelector("script[src*=main]").src
        );
        game.move(side * 0.72, shopZ + 0.76);
        window.dispatchEvent(
          new MouseEvent("mousemove", {
            buttons: 1,
            movementX: delta,
            movementY: side === 1 ? 183 : 0,
          }),
        );
        window.shopTime = (window.shopTime ?? performance.now()) + 3000;
        window.stepGame(window.shopTime);
      },
      { side, shopZ, delta: (yaw - next) * 500 },
    );
    yaw = next;
    const action = page.locator("#action");
    if (!(await action.innerText()).toLowerCase().includes(order.toLowerCase()))
      throw Error("Missing " + order);
    await page.keyboard.press("e");
    await page.keyboard.press("e");
    if (!(await action.textContent()).includes("Preparing"))
      throw Error("Order skipped preparation");
    await page.evaluate(() => window.stepGame((window.shopTime += 3500)));
    if (!(await action.textContent()).includes(collect))
      throw Error("Order did not arrive");
    await page.screenshot({
      path: side === 1 ? "/tmp/noodles.jpg" : "/tmp/milktea.jpg",
      quality: 91,
    });
    await page.keyboard.press("e");
    if (!(await action.textContent()).includes("Thank you"))
      throw Error("Could not collect order");
    await page.evaluate(() => window.stepGame((window.shopTime += 2200)));
    if (!(await action.textContent()).includes("Order"))
      throw Error("Counter did not reset");
  }
  await page.keyboard.press("Escape");
  await page.getByText("Resume").waitFor({ timeout: 25000 });
  if (errors.length) throw Error(errors.join("\n"));
} finally {
  await browser.close();
}
