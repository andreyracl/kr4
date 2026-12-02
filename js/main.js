const money = new Intl.NumberFormat("ru-RU", {
  style: "currency",
  currency: "RUB",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  trailingZeroDisplay: "stripIfInteger",
});

function formatPrice(value) {
  return money.format(value);
}
function discount(item) {
  return item.oldPrice > 0 && item.oldPrice > item.price ? item.oldPrice - item.price : 0;
}
function statusOf(item) {
  return item.available && item.price > 0 ? "В наличии" : "Нет в наличии";
}
function describe(item) {
  return item.name + " · " + item.specification + " · " + item.condition + " · " + formatPrice(item.price);
}

console.table(
  products.map((item) => ({
    Описание: describe(item),
    Цена: formatPrice(item.price),
    Скидка: formatPrice(discount(item)),
    Наличие: statusOf(item),
  })),
);

const productsById = new Map(products.map((item) => [item.id, item]));
for (const section of document.querySelectorAll("[data-pricing]")) {
  const item = productsById.get(section.dataset.pricing);
  for (const price of section.querySelectorAll("[data-price]")) {
    price.textContent = formatPrice(item[price.dataset.price]);
  }
}

const pageParams = new URLSearchParams(location.search);
const requestedId = pageParams.get("item");
const selectedItem = products.find((item) => item.id === requestedId) ?? products[0];
document.querySelectorAll("[data-product]").forEach((section) => {
  section.hidden = section.dataset.product !== selectedItem.id;
  if (!section.hidden) document.title = selectedItem.name + " — Ресток";
});

const searchTerm = pageParams.get("q")?.trim().slice(0, 100) ?? "";
const searchField = document.querySelector("#store-search");
if (searchField) searchField.value = searchTerm;

const motionAllowed = matchMedia("(prefers-reduced-motion: no-preference)");
const catalogFilters = document.querySelector("#catalog-filters");
if (catalogFilters) {
  const toolbar = document.querySelector(".catalog-toolbar");
  const results = document.querySelector("#results");
  const sort = document.querySelector("#sort-products");
  const grid = document.querySelector(".catalog-grid");
  const cards = [...grid.querySelectorAll("[data-item]")];
  const query = searchTerm.toLocaleLowerCase("ru");
  toolbar.querySelector("#clear-search").hidden = !query;

  const catalogMotionSupported = typeof grid.animate === "function" && typeof grid.getAnimations === "function";
  let firstUpdate = true;

  function updateCatalog() {
    let visibilityChanged = false;
    const { category, condition, maxPrice, stock } = catalogFilters.elements;
    const visible = cards.filter((card) => {
      const item = productsById.get(card.dataset.item);
      const searchable = (item.name + " " + item.specification + " " + item.category).toLocaleLowerCase("ru");
      const match = (!query || searchable.includes(query)) &&
        (!category.value || item.category === category.value) &&
        (!condition.value || item.condition === condition.value) &&
        (!Number.isFinite(maxPrice.valueAsNumber) || item.price <= maxPrice.valueAsNumber) &&
        (!stock.checked || item.available);
      visibilityChanged ||= card.hidden === match;
      card.hidden = !match;
      return match;
    });

    const list = [...cards];
    if (sort.value) {
      const direction = sort.value === "desc" ? -1 : 1;
      list.sort((a, b) => direction * (productsById.get(a.dataset.item).price - productsById.get(b.dataset.item).price));
    }
    const currentOrder = [...grid.children];
    const orderChanged = list.some((card, index) => card !== currentOrder[index]);
    if (orderChanged) grid.append(...list);

    if (catalogMotionSupported && motionAllowed.matches && (firstUpdate || visibilityChanged || orderChanged)) {
      let delay = 0;
      for (const card of list) {
        for (const animation of card.getAnimations()) {
          if (animation.id === "catalog-entry") animation.cancel();
        }
        if (card.hidden || card.matches(":focus-within")) continue;
        const bounds = card.getBoundingClientRect();
        if (bounds.top >= window.innerHeight || bounds.bottom <= 0) continue;
        const animation = card.animate(
          [{ opacity: 0.82, transform: "translateY(8px)" }, { opacity: 1, transform: "translateY(0)" }],
          { duration: 310, delay, easing: "ease-out", fill: "backwards" },
        );
        animation.id = "catalog-entry";
        delay = Math.min(delay + 30, 120);
      }
    }
    firstUpdate = false;

    const message = visible.length ? "Найдено позиций: " + visible.length : "Товары не найдены.";
    results.textContent = query ? "По запросу «" + searchTerm + "». " + message : message;
  }

  catalogFilters.addEventListener("input", updateCatalog);
  catalogFilters.addEventListener("submit", (event) => event.preventDefault());
  catalogFilters.addEventListener("reset", () => {
    sort.value = "";
    requestAnimationFrame(updateCatalog);
  });
  sort.addEventListener("change", updateCatalog);
  motionAllowed.addEventListener?.("change", () => {
    if (motionAllowed.matches || !catalogMotionSupported) return;
    for (const card of cards) {
      for (const animation of card.getAnimations()) {
        if (animation.id === "catalog-entry") animation.cancel();
      }
    }
  });
  updateCatalog();
}

if ("IntersectionObserver" in window && motionAllowed.matches) {
  const observer = new IntersectionObserver((entries) => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      observer.unobserve(target);
      if (!motionAllowed.matches || target.matches(":focus-within") ||
          target.getAnimations?.().some((animation) => animation.id === "catalog-entry")) continue;
      const cleanUp = () => target.classList.remove("reveal-play");
      target.addEventListener("animationend", cleanUp, { once: true });
      target.addEventListener("animationcancel", cleanUp, { once: true });
      target.classList.add("reveal-play");
    }
  }, { rootMargin: "0px 0px -24px" });

  for (const block of document.querySelectorAll("[data-reveal]")) {
    if (block.getBoundingClientRect().top >= window.innerHeight) observer.observe(block);
  }
}
