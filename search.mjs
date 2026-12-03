// Taobao search results. Class names on s.taobao.com carry build hashes
// (title--ASSt27UY), so selectors match their stable prefixes only.

const CARD = 'a[id^="item_id_"]';

/** Read every result card rendered in the page. Runs in the page. */
function readCards() {
  const text = (root, prefix) =>
    root.querySelector(`[class*="${prefix}"]`)?.textContent.trim() || null;
  return [...document.querySelectorAll('a[id^="item_id_"]')].map((card) => {
    const id = card.id.slice("item_id_".length);
    const ad = /click\.simba\.taobao\.com/.test(card.href);
    const tmall = /tmall\.com/.test(card.href);
    const price = Number(`${text(card, "priceInt--") || ""}${text(card, "priceFloat--") || ""}`);
    const location =
      [...card.querySelectorAll('[class*="procity--"], [class*="location--"]')]
        .map((node) => node.textContent.trim())
        .filter(Boolean)
        .join(" ") || null;
    return {
      id,
      title: text(card, "title--") || "",
      url: ad || !/^\d+$/.test(id)
        ? card.href
        : `https://${tmall ? "detail.tmall.com" : "item.taobao.com"}/item.htm?id=${id}`,
      price: Number.isFinite(price) && price > 0 ? price : -1,
      priceNote: text(card, "priceDesc--"),
      sales: text(card, "realSales--"),
      shop: text(card, "shopNameText--") || "",
      location,
      tmall,
      ad,
      image: card.querySelector('img[class*="mainPic--"]')?.src || null,
    };
  });
}

export default async function search(args, { page, fail }) {
  if (args.sort !== "default" && args.page !== 1) {
    fail("INVALID_ARGS", "sort works on page 1 only: Taobao keeps the sort order in the page, not in the URL");
  }
  const url = new URL("https://s.taobao.com/search");
  url.searchParams.set("q", args.query);
  url.searchParams.set("page", String(args.page));
  await page.goto(url.href, { waitUntil: "domcontentloaded", timeout: 30_000 });

  const state = await waitForResults(page);
  if (state === "login") fail("NOT_LOGGED_IN", "taobao.com asks to sign in");
  if (state === "captcha") fail("RATE_LIMITED", "taobao.com shows a slider verification; ask the user to complete it in the browser");
  if (state === "empty") return { query: args.query, page: args.page, items: [] };
  if (state !== "results") fail("SITE_CHANGED", "Taobao search shows no result cards the plugin recognizes");

  if (args.sort === "sales") await sortBySales(page, fail);

  const items = (await page.evaluate(readCards))
    .filter((item) => args.includeAds || !item.ad)
    .slice(0, args.limit);
  if (items.some((item) => !item.title || !item.shop || item.price < 0)) {
    fail("SITE_CHANGED", "Taobao result cards no longer show title, price and shop where expected");
  }
  return { query: args.query, page: args.page, items };
}

/** Wait until the page shows results, an empty result, sign-in or a captcha. */
async function waitForResults(page) {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    const state = await page.evaluate((card) => {
      if (/login\.taobao\.com|login\.tmall\.com/.test(location.host)) return "login";
      if (document.querySelector("#baxia-dialog-content, .baxia-dialog, #nc_1_n1z") || /punish|_____tmd_____/.test(location.href)) return "captcha";
      if (document.querySelector(card)) return "results";
      if (/没有找到|抱歉.*没有/.test(document.body?.innerText || "")) return "empty";
      return null;
    }, CARD);
    if (state) return state;
    await page.waitForTimeout(300);
  }
  return "timeout";
}

/** Click the 销量 tab; the page re-renders the cards without navigating. */
async function sortBySales(page, fail) {
  const order = () =>
    page.evaluate(
      (card) => [...document.querySelectorAll(card)].map((node) => node.id).join(","),
      CARD,
    );
  const before = await order();
  const clicked = await page.evaluate(() => {
    const tab = [...document.querySelectorAll('[class*="sortBarWrapInner--"] *')].find(
      (node) => node.children.length === 0 && node.textContent.trim() === "销量",
    );
    tab?.click();
    return Boolean(tab);
  });
  if (!clicked) fail("SITE_CHANGED", "Taobao search has no 销量 sort tab");
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    await page.waitForTimeout(300);
    const now = await order();
    if (now && now !== before) return;
  }
  fail("SITE_CHANGED", "Taobao results did not change after sorting by sales");
}
