const cartStorageKey = "restok-cart";
const inventory = new Map(products.filter((item) => item.available).map((item) => [item.id, item]));
const cartParams = new URLSearchParams(location.search);
const cartBody = document.querySelector("#cart-body");
const checkoutBody = document.querySelector("#checkout-body");
const addButtons = [...document.querySelectorAll("[data-add-product]")];
const cartFeedback = document.querySelector("#cart-feedback");
const cartBadge = document.querySelector("[data-cart-count]");
const cartHeaderLink = cartBadge.closest("a");
const instantId = cartParams.get("buy");
let cartIds = readCart();

function readStoredCart() {
  try {
    const saved = JSON.parse(localStorage.getItem(cartStorageKey) ?? "null");
    if (Array.isArray(saved)) return saved.filter((id) => inventory.has(id));
  } catch {
    // When storage is unavailable, the cart links can carry the selection.
  }
  return null;
}

function readCart() {
  const ids = cartParams.has("cart")
    ? cartParams.get("cart").split(",")
    : readStoredCart() ?? [];
  return [...new Set(ids.filter((id) => inventory.has(id)))];
}

function saveCart() {
  let stored = false;
  try {
    localStorage.setItem(cartStorageKey, JSON.stringify(cartIds));
    stored = true;
  } catch {
    // Carry the current selection on the header link if storage is disabled.
    cartHeaderLink.href = cartLink("cart.html");
  }
  if (cartBody || checkoutBody) {
    const url = new URL(location.href);
    url.searchParams.delete("add");
    url.searchParams.delete("item");
    if (!stored) {
      url.searchParams.set("cart", cartIds.join(","));
    } else {
      url.searchParams.delete("cart");
    }
    try {
      history.replaceState(null, "", url);
    } catch {
      // Some browsers restrict changing local file URLs.
    }
  }
}

function updateCartControls() {
  cartBadge.textContent = cartIds.length;
  cartBadge.hidden = !cartIds.length;
  for (const button of addButtons) {
    const id = button.dataset.addProduct;
    const added = cartIds.includes(id);
    button.disabled = !inventory.has(id);
    button.setAttribute("aria-disabled", String(added));
    button.textContent = added ? "В корзине" : "В корзину";
    button.setAttribute("aria-label", button.textContent + ": " + inventory.get(id)?.name);
  }
}

function cartLink(page) {
  const query = new URLSearchParams({ cart: cartIds.join(",") });
  return page + "?" + query;
}

const added = cartParams.get("add") ?? cartParams.get("item");
if ((cartBody || checkoutBody) && added && inventory.has(added)) {
  if (!cartIds.includes(added)) cartIds.push(added);
  saveCart();
}
updateCartControls();

for (const button of addButtons) {
  button.addEventListener("click", () => {
    const id = button.dataset.addProduct;
    const item = inventory.get(id);
    if (!item) return;
    cartIds = [...new Set(readStoredCart() ?? cartIds)];
    if (!cartIds.includes(id)) {
      cartIds.push(id);
      saveCart();
      cartFeedback.textContent = item.name + " добавлен в корзину.";
    }
    updateCartControls();
  });
}

if (addButtons.length) {
  function refreshAddButtons() {
    cartIds = [...new Set(readStoredCart() ?? cartIds)];
    updateCartControls();
  }
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) refreshAddButtons();
  });
  window.addEventListener("storage", (event) => {
    if (event.key === cartStorageKey) refreshAddButtons();
  });
}

function productEntries() {
  return cartIds.map((id) => inventory.get(id));
}

function orderTotal(items) {
  return items.reduce((sum, item) => sum + item.price, 0);
}

if (cartBody) {
  const cartEmpty = document.querySelector("#cart-empty");
  const cartCount = document.querySelector("#cart-count");
  const cartItems = document.querySelector("#cart-items");
  const subtotal = document.querySelector("#cart-subtotal");
  const checkoutLink = document.querySelector("#checkout-link");

  function renderCart() {
    const hasItems = cartIds.length > 0;
    cartCount.textContent = hasItems ? "Позиций: " + cartIds.length : "";
    cartBody.hidden = !hasItems;
    cartEmpty.hidden = hasItems;
    subtotal.textContent = formatPrice(orderTotal(productEntries()));
    checkoutLink.href = cartLink("order.html");

    const rows = productEntries().map((item) => {
      const row = document.createElement("li");
      row.className = "cart-row";
      const image = document.createElement("img");
      image.src = "images/" + item.id + "-320.webp";
      image.alt = "";
      image.width = 72;
      image.height = 72;
      const link = document.createElement("a");
      link.className = "under";
      link.href = "product.html?item=" + item.id;
      link.textContent = item.name;
      const price = document.createElement("strong");
      price.textContent = formatPrice(item.price);
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "text-button";
      remove.dataset.remove = item.id;
      remove.setAttribute("aria-label", "Удалить " + item.name);
      remove.textContent = "Удалить";
      row.append(image, link, price, remove);
      return row;
    });
    cartItems.replaceChildren(...rows);
    updateCartControls();
  }

  cartItems.addEventListener("click", (event) => {
    const remove = event.target.closest("[data-remove]");
    if (!remove) return;
    const previousIndex = cartIds.indexOf(remove.dataset.remove);
    cartIds = cartIds.filter((id) => id !== remove.dataset.remove);
    saveCart();
    renderCart();
    const remaining = cartItems.querySelectorAll("[data-remove]");
    const nextFocus = remaining[Math.min(previousIndex, remaining.length - 1)] ??
      cartEmpty.querySelector("a");
    nextFocus.focus();
  });
  renderCart();
  function refreshCartPage() {
    cartIds = [...new Set(readStoredCart() ?? cartIds)];
    renderCart();
  }
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) refreshCartPage();
  });
  window.addEventListener("storage", (event) => {
    if (event.key === cartStorageKey) refreshCartPage();
  });
}

const checkoutProducts = instantId === null
  ? productEntries()
  : inventory.has(instantId) ? [inventory.get(instantId)] : [];
if (checkoutBody && checkoutProducts.length) {
  const form = document.querySelector("#order");
  const subtotal = orderTotal(checkoutProducts);
  const address = form.elements.namedItem("address");
  const addressField = document.querySelector("#delivery-address");
  const submit = form.querySelector('button[type="submit"]');
  const confirmation = document.querySelector("#confirmation");
  const paymentNames = { card: "картой", sbp: "через СБП", cash: "наличными" };

  document.querySelector("#checkout-empty").hidden = true;
  checkoutBody.hidden = false;
  const backLink = document.querySelector("#back-to-cart");
  if (instantId !== null) {
    backLink.href = "product.html?item=" + instantId;
    backLink.textContent = "Вернуться к товару";
  } else {
    backLink.href = cartLink("cart.html");
  }
  document.querySelector("#checkout-subtotal").textContent = formatPrice(subtotal);
  const items = checkoutProducts.map((item) => {
    const row = document.createElement("li");
    const name = document.createElement("span");
    name.textContent = item.name;
    const price = document.createElement("strong");
    price.textContent = formatPrice(item.price);
    row.append(name, price);
    return row;
  });
  document.querySelector("#checkout-items").replaceChildren(...items);

  function updateDelivery() {
    const courier = form.elements.namedItem("delivery").value === "courier";
    const deliveryPrice = courier && subtotal < 5000 ? 300 : 0;
    addressField.hidden = !courier;
    address.disabled = !courier;
    address.required = courier;
    document.querySelector("#checkout-delivery").textContent =
      deliveryPrice ? formatPrice(deliveryPrice) : "Бесплатно";
    document.querySelector("#total").textContent = formatPrice(subtotal + deliveryPrice);
    submit.textContent = "Подтвердить заказ на " + formatPrice(subtotal + deliveryPrice);
  }

  form.addEventListener("change", (event) => {
    if (event.target.name === "delivery") updateDelivery();
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const payment = form.elements.namedItem("payment").value;
    const pickup = form.elements.namedItem("delivery").value === "pickup";
    const destination = pickup ? "Самовывоз" : "Доставка курьером";
    const amount = document.querySelector("#total").textContent;
    document.querySelector("#confirmation-details").textContent =
      destination + " · " + amount + " · оплата при получении " + paymentNames[payment] + ".";
    form.reset();
    checkoutBody.hidden = true;
    confirmation.hidden = false;
    confirmation.focus();
    if (instantId === null) {
      const purchased = new Set(checkoutProducts.map((item) => item.id));
      cartIds = (readStoredCart() ?? cartIds).filter((id) => !purchased.has(id));
      saveCart();
      updateCartControls();
    }
  });
  updateDelivery();
  submit.disabled = false;
}
