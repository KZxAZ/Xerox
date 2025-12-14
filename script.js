const API_URL = 'http://localhost:3000/api';
const userId = 'user_' + Math.random().toString(36).substr(2, 9);

let allProducts = [];
let currentCart = { items: [], total: 0, tax: 0, subtotal: 0, discount: 0 };
let currentWishlist = { items: [] };

const modeToggle = document.getElementById('modeToggle');
const body = document.body;

// ===== THEME TOGGLE =====
modeToggle.addEventListener('click', () => {
  body.classList.toggle('dark');
  modeToggle.textContent = body.classList.contains('dark') ? '☀️' : '🌙';
  localStorage.setItem('theme', body.classList.contains('dark') ? 'dark' : 'light');
});

const savedTheme = localStorage.getItem('theme') || 'light';
if (savedTheme === 'dark') {
  body.classList.add('dark');
  modeToggle.textContent = '☀️';
}

// ===== PRODUCT LOADING & FILTERING =====
async function loadProducts(search = '', category = '', sort = '') {
  try {
    let url = `${API_URL}/products?`;
    if (search) url += `search=${search}&`;
    if (category) url += `category=${category}&`;
    if (sort) url += `sort=${sort}`;

    const response = await fetch(url);
    allProducts = await response.json();
    displayProducts(allProducts);
  } catch (error) {
    console.error('Error loading products:', error);
  }
}

function displayProducts(products) {
  const grid = document.getElementById('productsGrid');
  grid.innerHTML = products.map(product => `
    <div class="product-card">
      ${product.badge ? `<div class="product-badge ${product.badge.toLowerCase()}">${product.badge}</div>` : ''}
      <div class="product-image" style="background-image: url('${product.image || ''}'); background-size: cover; background-position: center;"></div>
      <h3>${product.name}</h3>
      <div class="rating">⭐${product.rating} (${product.reviews})</div>
      <p class="price">$${product.price.toFixed(2)}</p>
      <p class="stock">Stock: ${product.stock}</p>
      <div class="product-actions">
        <button class="btn-primary" onclick="addToCart(${product.id}, '${product.name}', ${product.price})">Add to Cart</button>
        <button class="btn-wishlist" onclick="addToWishlist(${product.id}, '${product.name}', ${product.price})">❤️</button>
      </div>
    </div>
  `).join('');
}

// Filter event listeners
document.getElementById('searchInput')?.addEventListener('input', (e) => {
  const category = document.getElementById('categoryFilter').value;
  const sort = document.getElementById('sortBy').value;
  loadProducts(e.target.value, category, sort);
});

document.getElementById('categoryFilter')?.addEventListener('change', (e) => {
  const search = document.getElementById('searchInput').value;
  const sort = document.getElementById('sortBy').value;
  loadProducts(search, e.target.value, sort);
});

document.getElementById('sortBy')?.addEventListener('change', (e) => {
  const search = document.getElementById('searchInput').value;
  const category = document.getElementById('categoryFilter').value;
  loadProducts(search, category, e.target.value);
});

// ===== CART OPERATIONS =====
async function addToCart(productId, productName, price) {
  try {
    const response = await fetch(`${API_URL}/cart/${userId}/add`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId, productName, price, quantity: 1 })
    });
    const cart = await response.json();
    updateCart(cart);
    showNotification(`${productName} added to cart!`);
  } catch (error) {
    console.error('Error adding to cart:', error);
  }
}

async function updateItemQuantity(productId, quantity) {
  try {
    const response = await fetch(`${API_URL}/cart/${userId}/item/${productId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quantity: parseInt(quantity) })
    });
    const cart = await response.json();
    updateCart(cart);
  } catch (error) {
    console.error('Error updating quantity:', error);
  }
}

async function removeFromCart(productId) {
  try {
    const response = await fetch(`${API_URL}/cart/${userId}/item/${productId}`, {
      method: 'DELETE'
    });
    const cart = await response.json();
    updateCart(cart);
    showNotification('Item removed from cart');
  } catch (error) {
    console.error('Error removing item:', error);
  }
}

async function clearCart() {
  if (confirm('Clear your cart?')) {
    try {
      const response = await fetch(`${API_URL}/cart/${userId}`, { method: 'DELETE' });
      const cart = await response.json();
      updateCart(cart);
      showNotification('Cart cleared');
    } catch (error) {
      console.error('Error clearing cart:', error);
    }
  }
}

function updateCart(cart) {
  currentCart = cart;
  document.getElementById('cartBadge').textContent = cart.items.length;
  document.getElementById('subtotal').textContent = cart.subtotal.toFixed(2);
  document.getElementById('tax').textContent = cart.tax.toFixed(2);
  document.getElementById('discount').textContent = (cart.discount || 0).toFixed(2);
  document.getElementById('total').textContent = cart.total.toFixed(2);
  document.getElementById('itemCount').textContent = cart.items.length;
  document.getElementById('modalTotal').textContent = cart.total.toFixed(2);

  const cartList = document.getElementById('cartList');
  if (!cart.items.length) {
    cartList.innerHTML = '<p class="empty-cart">Your cart is empty</p>';
  } else {
    cartList.innerHTML = cart.items.map(item => `
      <div class="cart-item">
        <div class="item-details">
          <p class="item-name">${item.productName}</p>
          <p class="item-price">$${item.price.toFixed(2)}</p>
        </div>
        <div class="item-quantity">
          <button onclick="updateItemQuantity(${item.productId}, ${item.quantity - 1})">−</button>
          <input type="number" value="${item.quantity}" onchange="updateItemQuantity(${item.productId}, this.value)">
          <button onclick="updateItemQuantity(${item.productId}, ${item.quantity + 1})">+</button>
        </div>
        <p class="item-subtotal">$${(item.price * item.quantity).toFixed(2)}</p>
        <button class="btn-remove" onclick="removeFromCart(${item.productId})">✕</button>
      </div>
    `).join('');
  }
}

// ===== WISHLIST OPERATIONS =====
async function addToWishlist(productId, productName, price) {
  try {
    const response = await fetch(`${API_URL}/wishlist/${userId}/add`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId, productName, price })
    });
    const wishlist = await response.json();
    updateWishlistBadge(wishlist);
    showNotification(`${productName} added to wishlist!`);
  } catch (error) {
    console.error('Error adding to wishlist:', error);
  }
}

async function removeFromWishlist(productId) {
  try {
    const response = await fetch(`${API_URL}/wishlist/${userId}/item/${productId}`, {
      method: 'DELETE'
    });
    const wishlist = await response.json();
    updateWishlistBadge(wishlist);
    loadWishlist();
  } catch (error) {
    console.error('Error removing from wishlist:', error);
  }
}

async function loadWishlist() {
  try {
    const response = await fetch(`${API_URL}/wishlist/${userId}`);
    const wishlist = await response.json();
    currentWishlist = wishlist;
    
    const wishlistList = document.getElementById('wishlistList');
    if (!wishlist.items.length) {
      wishlistList.innerHTML = '<p class="empty-cart">Your wishlist is empty</p>';
    } else {
      wishlistList.innerHTML = wishlist.items.map(item => `
        <div class="wishlist-item">
          <div class="wishlist-image"></div>
          <h4>${item.productName}</h4>
          <p class="price">$${item.price.toFixed(2)}</p>
          <button class="btn-primary" onclick="addToCart(${item.productId}, '${item.productName}', ${item.price})">Add to Cart</button>
          <button class="btn-remove" onclick="removeFromWishlist(${item.productId})">Remove</button>
        </div>
      `).join('');
    }
  } catch (error) {
    console.error('Error loading wishlist:', error);
  }
}

function updateWishlistBadge(wishlist) {
  document.getElementById('wishlistBadge').textContent = wishlist.items.length;
}

// ===== COUPON & CHECKOUT =====
async function applyCoupon() {
  const code = document.getElementById('couponCode').value;
  if (!code) {
    showNotification('Enter a coupon code');
    return;
  }

  try {
    const response = await fetch(`${API_URL}/cart/${userId}/coupon`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code })
    });
    const cart = await response.json();
    updateCart(cart);
    showNotification('Coupon applied!');
  } catch (error) {
    showNotification('Invalid coupon code');
  }
}

// Reserve current cart items server-side before checkout
async function reserveCart() {
  if (!currentCart.items || currentCart.items.length === 0) {
    showNotification('Cart is empty');
    return false;
  }
  try {
    const resp = await fetch(`${API_URL}/cart/${userId}/reserve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: currentCart.items })
    });
    if (!resp.ok) {
      const err = await resp.json();
      console.error('Reserve failed', err);
      showNotification(err.message || 'Unable to reserve items');
      return false;
    }
    const data = await resp.json();
    showNotification('Items reserved for checkout');
    return true;
  } catch (e) {
    console.error('Reserve error', e);
    showNotification('Reservation failed');
    return false;
  }
}

async function proceedCheckout() {
  if (currentCart.items.length === 0) {
    showNotification('Add items to cart first');
    return;
  }
  // try to reserve first
  const ok = await reserveCart();
  if (!ok) return;
  // set modal total and show modal
  document.getElementById('modalTotal').textContent = currentCart.total.toFixed(2);
  document.getElementById('orderStatus').textContent = 'Ready to place order';
  document.getElementById('checkoutModal').style.display = 'block';
}

function closeModal() {
  document.getElementById('checkoutModal').style.display = 'none';
}

async function submitOrder(event) {
  event.preventDefault();
  if (!currentCart.items.length) {
    showNotification('Cart empty');
    return;
  }
  const formData = new FormData(event.target);
  const paymentMethod = formData.get('payment');

  // disable submit UI
  const placeBtn = event.target.querySelector('button[type="submit"]');
  placeBtn.disabled = true;
  placeBtn.textContent = 'Processing...';
  document.getElementById('orderStatus').innerHTML = 'Placing order <span class="spinner"></span>';

  try {
    const orderResp = await fetch(`${API_URL}/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId,
        items: currentCart.items,
        shippingInfo: {
          name: event.target.querySelector('input[type="text"]').value || ''
        },
        paymentMethod
      })
    });
    if (!orderResp.ok) {
      const err = await orderResp.json();
      showNotification(err.message || 'Order creation failed');
      placeBtn.disabled = false;
      placeBtn.textContent = 'Place Order';
      document.getElementById('orderStatus').textContent = 'Order failed';
      return;
    }
    const { order } = await orderResp.json();
    document.getElementById('orderStatus').textContent = `Order ${order.orderId} created — processing payment`;
    document.getElementById('modalTotal').textContent = order.total.toFixed(2);

    // trigger payment simulation
    await fetch(`${API_URL}/payment/process`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId: order.orderId })
    });

    // poll status until paid or timeout
    const final = await pollOrderStatus(order.orderId, 2000, 30000);
    if (final === 'paid' || final === 'shipped') {
      showNotification(`Payment successful — ${final}`);
      document.getElementById('orderStatus').textContent = `Order ${order.orderId} status: ${final}`;
      closeModal();
      loadCart();
      loadWishlist();
    } else {
      showNotification('Payment not completed: ' + final);
      document.getElementById('orderStatus').textContent = `Order ${order.orderId} status: ${final}`;
    }
  } catch (err) {
    console.error(err);
    showNotification('Checkout failed');
    document.getElementById('orderStatus').textContent = 'Checkout failed';
  } finally {
    placeBtn.disabled = false;
    placeBtn.textContent = 'Place Order';
  }
}

// poll order status until final or timeout
async function pollOrderStatus(orderId, interval = 2000, timeout = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try {
      const res = await fetch(`${API_URL}/order/${orderId}/status`);
      if (!res.ok) break;
      const data = await res.json();
      if (data.status === 'paid' || data.status === 'shipped' || data.status === 'payment_failed') {
        return data.status;
      }
      // update modal UI with current status
      document.getElementById('orderStatus').textContent = `Order ${orderId} status: ${data.status}`;
    } catch (e) {
      console.error('Poll error', e);
    }
    await new Promise(r => setTimeout(r, interval));
  }
  return 'timeout';
}

// ===== TAB SWITCHING =====
function switchTab(tab) {
  document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach(el => el.classList.remove('active'));
  
  document.getElementById(tab + 'View').classList.add('active');
  event.target.classList.add('active');
  
  if (tab === 'wishlist') {
    loadWishlist();
  }
}

function continueShopping() {
  document.getElementById('products').scrollIntoView({ behavior: 'smooth' });
}

// ===== NOTIFICATIONS =====
function showNotification(message) {
  const notification = document.createElement('div');
  notification.className = 'notification';
  notification.textContent = message;
  document.body.appendChild(notification);
  
  setTimeout(() => notification.classList.add('show'), 10);
  setTimeout(() => notification.remove(), 3000);
}

// ===== NAVIGATION =====
// Set this to your public shop URL (e.g. "https://shop.example.com") or "/" to keep SPA behavior
const SHOP_URL = '/';

function goHome(event) {
  // Prevent default anchor navigation so we can handle SPA vs full navigation
  if (event) event.preventDefault();

  // If SHOP_URL is an external URL or different origin, navigate there
  try {
    const target = new URL(SHOP_URL, location.href).toString();
    const sameOrigin = new URL(target).origin === location.origin;

    if (!sameOrigin || SHOP_URL !== '/') {
      // full navigation to configured shop homepage
      window.location.href = target;
      return;
    }
  } catch (e) {
    // if malformed URL, fallback to SPA behavior
  }

  // SPA behavior: scroll to top/home section and close modal if open
  const homeEl = document.getElementById('home');
  if (homeEl) homeEl.scrollIntoView({ behavior: 'smooth' });
  // close checkout modal if open
  const modal = document.getElementById('checkoutModal');
  if (modal && modal.style.display === 'block') modal.style.display = 'none';
}

// ===== INITIALIZE =====
loadProducts();
document.dispatchEvent(new Event('cartLoaded'));

// NAVBAR interactions
function navSearchAction() {
  // forward nav search to main search input and trigger filtering
  const q = document.getElementById('navSearch')?.value || '';
  const mainSearch = document.getElementById('searchInput');
  if (mainSearch) {
    mainSearch.value = q;
    mainSearch.dispatchEvent(new Event('input'));
    // scroll to products
    document.getElementById('products')?.scrollIntoView({ behavior: 'smooth' });
  }
}

function toggleMobileMenu() {
  const menu = document.getElementById('mobileMenu');
  if (!menu) return;
  menu.classList.toggle('show');
  menu.setAttribute('aria-hidden', menu.classList.contains('show') ? 'false' : 'true');
}
document.getElementById('mobileToggle')?.addEventListener('click', toggleMobileMenu);

// user menu toggle
function toggleUserMenu() {
  const menu = document.getElementById('userMenu');
  const btn = document.getElementById('userBtn');
  if (!menu || !btn) return;
  const show = !menu.classList.contains('show');
  menu.classList.toggle('show', show);
  menu.setAttribute('aria-hidden', !show);
  btn.setAttribute('aria-expanded', show ? 'true' : 'false');
}
document.getElementById('userBtn')?.addEventListener('click', (e) => {
  e.stopPropagation();
  toggleUserMenu();
});
// close user menu on outside click
document.addEventListener('click', () => {
  const menu = document.getElementById('userMenu');
  if (menu && menu.classList.contains('show')) {
    menu.classList.remove('show');
    menu.setAttribute('aria-hidden', 'true');
    document.getElementById('userBtn')?.setAttribute('aria-expanded', 'false');
  }
});

// small accessibility: close mobile menu when link clicked
document.getElementById('mobileMenu')?.addEventListener('click', (e) => {
  if (e.target.tagName === 'A') toggleMobileMenu();
});
