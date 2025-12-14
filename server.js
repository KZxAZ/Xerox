const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'data.json');
const JWT_SECRET = process.env.JWT_SECRET || 'replace_with_strong_secret';

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname)));

// --- Persistence helpers ---
function loadData() {
  if (fs.existsSync(DATA_FILE)) {
    try {
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      return JSON.parse(raw);
    } catch (e) {
      console.error('Failed to parse data.json, falling back to defaults', e);
    }
  }
  // defaults (keeps previous product set if you want to keep them here)
  return {
    products: [
      { id: 1, name: 'Xerox Blazer 1', price: 129.99, category: 'fashion', rating: 5, reviews: 24, badge: 'New', stock: 50, image: 'https://picsum.photos/seed/blazer1/600/400' },
      { id: 2, name: 'Xerox Blazer 2', price: 139.99, category: 'fashion', rating: 4, reviews: 18, badge: 'Sale', stock: 30, image: 'https://picsum.photos/seed/blazer2/600/400' },
      { id: 3, name: 'Xerox Blazer 3', price: 149.99, category: 'fashion', rating: 5, reviews: 42, badge: 'Popular', stock: 25, image: 'https://picsum.photos/seed/blazer3/600/400' },
      { id: 4, name: 'Xerox Blazer 4', price: 119.99, category: 'fashion', rating: 4, reviews: 15, badge: '', stock: 100, image: 'https://picsum.photos/seed/blazer4/600/400' },
      { id: 5, name: 'Xerox Blazer 5', price: 159.99, category: 'fashion', rating: 5, reviews: 8, badge: 'New', stock: 15, image: 'https://picsum.photos/seed/blazer5/600/400' },
      { id: 6, name: 'Xerox Blazer 6', price: 134.99, category: 'fashion', rating: 4, reviews: 31, badge: '', stock: 45, image: 'https://picsum.photos/seed/blazer6/600/400' },
    ],
    users: [
      // example admin (password: admin123) - change in production
      { id: 'admin', name: 'Admin', email: 'admin@xerox.local', passwordHash: bcrypt.hashSync('admin123', 8), isAdmin: true }
    ],
    carts: {},
    wishlists: {},
    orders: [],
    reservations: {},
    coupons: {
      'SAVE10': { discount: 0.10, type: 'percentage' },
      'SAVE20': { discount: 0.20, type: 'percentage' },
      'FLAT5': { discount: 5, type: 'fixed' }
    }
  };
}

function saveData(db) {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2), 'utf8');
  } catch (e) {
    console.error('Failed to write data.json', e);
  }
}

// load DB
const db = loadData();
let products = db.products;
let users = db.users;
let carts = db.carts;
let wishlists = db.wishlists;
let orders = db.orders;
let reservations = db.reservations;
let coupons = db.coupons;

// helper to persist in-memory structures back to file
function persistAll() {
  saveData({ products, users, carts, wishlists, orders, reservations, coupons });
}

// --- Auth middleware ---
function authenticate(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth) return next(); // allow anonymous paths to still work if userId param used
  const parts = auth.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') return res.status(401).json({ message: 'Invalid auth format' });
  try {
    const payload = jwt.verify(parts[1], JWT_SECRET);
    req.user = { id: payload.userId, isAdmin: payload.isAdmin };
    return next();
  } catch (e) {
    return res.status(401).json({ message: 'Invalid token' });
  }
}

// small admin-check
function requireAdmin(req, res, next) {
  if (!req.user || !req.user.isAdmin) return res.status(403).json({ message: 'Admin required' });
  next();
}

// --- AUTH ROUTES ---
app.post('/api/auth/register', async (req, res) => {
  const { email, password, name } = req.body;
  if (!email || !password) return res.status(400).json({ message: 'Email and password required' });
  if (users.find(u => u.email === email)) return res.status(400).json({ message: 'Email already registered' });
  const id = 'u_' + Date.now();
  const hash = await bcrypt.hash(password, 8);
  const user = { id, name: name || '', email, passwordHash: hash, isAdmin: false };
  users.push(user);
  persistAll();
  const token = jwt.sign({ userId: id, isAdmin: user.isAdmin }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ user: { id: user.id, name: user.name, email: user.email }, token });
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ message: 'Email and password required' });
  const user = users.find(u => u.email === email);
  if (!user) return res.status(400).json({ message: 'Invalid credentials' });
  const match = await bcrypt.compare(password, user.passwordHash);
  if (!match) return res.status(400).json({ message: 'Invalid credentials' });
  const token = jwt.sign({ userId: user.id, isAdmin: user.isAdmin }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ user: { id: user.id, name: user.name, email: user.email }, token });
});

// --- PRODUCT ROUTES (improved) ---
app.get('/api/products', (req, res) => {
  const { search, category, sort, page = 1, limit = 12 } = req.query;
  let filtered = [...products];

  if (search) filtered = filtered.filter(p => p.name.toLowerCase().includes(search.toLowerCase()));
  if (category) filtered = filtered.filter(p => p.category === category);

  if (sort === 'price-low') filtered.sort((a, b) => a.price - b.price);
  else if (sort === 'price-high') filtered.sort((a, b) => b.price - a.price);
  else if (sort === 'rating') filtered.sort((a, b) => b.rating - a.rating);

  const total = filtered.length;
  const p = Math.max(1, parseInt(page));
  const lim = Math.max(1, Math.min(100, parseInt(limit)));
  const start = (p - 1) * lim;
  const paged = filtered.slice(start, start + lim);

  res.json({ meta: { total, page: p, limit: lim }, data: paged });
});

// single product (unchanged)
app.get('/api/products/:id', (req, res) => {
  const product = products.find(p => p.id === parseInt(req.params.id));
  if (!product) return res.status(404).json({ message: 'Product not found' });
  res.json(product);
});

// Admin: create product
app.post('/api/products', authenticate, requireAdmin, (req, res) => {
  const { name, price, category, rating = 0, reviews = 0, badge = '', stock = 0, image = '' } = req.body;
  if (!name || price == null) return res.status(400).json({ message: 'Name and price required' });
  const id = (products.length ? Math.max(...products.map(p => p.id)) + 1 : 1);
  const product = { id, name, price: +price, category, rating, reviews, badge, stock: +stock, image };
  products.push(product);
  persistAll();
  res.status(201).json(product);
});

// Admin: update product
app.put('/api/products/:id', authenticate, requireAdmin, (req, res) => {
  const p = products.find(pr => pr.id === parseInt(req.params.id));
  if (!p) return res.status(404).json({ message: 'Product not found' });
  Object.assign(p, req.body);
  persistAll();
  res.json(p);
});

// Admin: delete product
app.delete('/api/products/:id', authenticate, requireAdmin, (req, res) => {
  products = products.filter(pr => pr.id !== parseInt(req.params.id));
  persistAll();
  res.json({ success: true });
});

// --- CART / WISHLIST / ORDER routes ---
// For backward compatibility, many routes accept userId param OR Authorization token.
// Use authenticate middleware to populate req.user when token present.
app.use(authenticate);

// Example: get cart uses token user or param
app.get('/api/cart/:userId', (req, res) => {
  const uid = req.user?.id || req.params.userId;
  if (!uid) return res.status(400).json({ message: 'userId required' });
  if (!carts[uid]) carts[uid] = { items: [], total: 0, tax: 0, subtotal: 0, discount: 0 };
  res.json(carts[uid]);
});

// Add to cart (persist)
app.post('/api/cart/:userId/add', (req, res) => {
  const uid = req.user?.id || req.params.userId;
  const { productId, productName, price, quantity = 1 } = req.body;
  if (!uid) return res.status(400).json({ message: 'userId required' });
  if (!carts[uid]) carts[uid] = { items: [], total: 0, tax: 0, subtotal: 0, discount: 0 };

  const prod = products.find(p => p.id === productId);
  if (!prod || prod.stock < quantity) return res.status(400).json({ message: 'Product not available' });

  const existing = carts[uid].items.find(i => i.productId === productId);
  if (existing) existing.quantity += quantity;
  else carts[uid].items.push({ productId, productName, price, quantity });

  // recalc (simple)
  carts[uid].subtotal = carts[uid].items.reduce((s, it) => s + it.price * it.quantity, 0);
  carts[uid].tax = +(carts[uid].subtotal * 0.10).toFixed(2);
  carts[uid].total = +(carts[uid].subtotal + carts[uid].tax - (carts[uid].discount || 0)).toFixed(2);

  persistAll();
  res.json(carts[uid]);
});

// Update quantity
app.put('/api/cart/:userId/item/:productId', (req, res) => {
  const uid = req.user?.id || req.params.userId;
  const quantity = parseInt(req.body.quantity);
  if (!uid) return res.status(400).json({ message: 'userId required' });
  if (!carts[uid]) return res.status(404).json({ message: 'Cart not found' });

  carts[uid].items = carts[uid].items.map(i => i.productId === parseInt(req.params.productId) ? { ...i, quantity } : i)
    .filter(i => i.quantity > 0);

  carts[uid].subtotal = carts[uid].items.reduce((s, it) => s + it.price * it.quantity, 0);
  carts[uid].tax = +(carts[uid].subtotal * 0.10).toFixed(2);
  carts[uid].total = +(carts[uid].subtotal + carts[uid].tax - (carts[uid].discount || 0)).toFixed(2);

  persistAll();
  res.json(carts[uid]);
});

// Remove item
app.delete('/api/cart/:userId/item/:productId', (req, res) => {
  const uid = req.user?.id || req.params.userId;
  if (!uid) return res.status(400).json({ message: 'userId required' });
  if (!carts[uid]) return res.status(404).json({ message: 'Cart not found' });

  carts[uid].items = carts[uid].items.filter(it => it.productId !== parseInt(req.params.productId));
  carts[uid].subtotal = carts[uid].items.reduce((s, it) => s + it.price * it.quantity, 0);
  carts[uid].tax = +(carts[uid].subtotal * 0.10).toFixed(2);
  carts[uid].total = +(carts[uid].subtotal + carts[uid].tax - (carts[uid].discount || 0)).toFixed(2);

  persistAll();
  res.json(carts[uid]);
});

// Clear cart
app.delete('/api/cart/:userId', (req, res) => {
  const uid = req.user?.id || req.params.userId;
  carts[uid] = { items: [], total: 0, tax: 0, subtotal: 0, discount: 0 };
  persistAll();
  res.json(carts[uid]);
});

// Apply coupon (persist discount)
app.post('/api/cart/:userId/coupon', (req, res) => {
  const uid = req.user?.id || req.params.userId;
  const { code } = req.body;
  if (!uid) return res.status(400).json({ message: 'userId required' });
  if (!carts[uid]) return res.status(404).json({ message: 'Cart not found' });

  const coupon = coupons[code];
  if (!coupon) return res.status(400).json({ message: 'Invalid coupon code' });

  const subtotal = carts[uid].items.reduce((s, item) => s + item.price * item.quantity, 0);
  carts[uid].discount = coupon.type === 'percentage' ? +(subtotal * coupon.discount).toFixed(2) : coupon.discount;

  carts[uid].subtotal = subtotal;
  carts[uid].tax = +(subtotal * 0.10).toFixed(2);
  carts[uid].total = +(subtotal + carts[uid].tax - carts[uid].discount).toFixed(2);

  persistAll();
  res.json(carts[uid]);
});

// Wishlist endpoints (persist)
app.post('/api/wishlist/:userId/add', (req, res) => {
  const uid = req.user?.id || req.params.userId;
  const { productId, productName, price } = req.body;
  if (!uid) return res.status(400).json({ message: 'userId required' });
  if (!wishlists[uid]) wishlists[uid] = { items: [] };
  if (!wishlists[uid].items.find(i => i.productId === productId)) {
    wishlists[uid].items.push({ productId, productName, price });
    persistAll();
  }
  res.json(wishlists[uid]);
});

app.get('/api/wishlist/:userId', (req, res) => {
  const uid = req.user?.id || req.params.userId;
  if (!uid) return res.status(400).json({ message: 'userId required' });
  if (!wishlists[uid]) wishlists[uid] = { items: [] };
  res.json(wishlists[uid]);
});

app.delete('/api/wishlist/:userId/item/:productId', (req, res) => {
  const uid = req.user?.id || req.params.userId;
  if (wishlists[uid]) {
    wishlists[uid].items = wishlists[uid].items.filter(item => item.productId !== parseInt(req.params.productId));
    persistAll();
  }
  res.json(wishlists[uid] || { items: [] });
});

// --- Reservations & Checkout (unchanged logic mostly) ---
// Reserve cart items for a short period (e.g., 5 minutes)
app.post('/api/cart/:userId/reserve', (req, res) => {
	const { userId } = req.params;
	const { items } = req.body;
	if (!items || !Array.isArray(items) || items.length === 0) {
		return res.status(400).json({ message: 'No items to reserve' });
	}

	// check availability against availableStock
	const insufficient = [];
	for (const it of items) {
		const prod = products.find(p => p.id === it.productId);
		if (!prod) {
			insufficient.push({ productId: it.productId, available: 0, requested: it.quantity });
			continue;
		}
		const avail = availableStock(it.productId);
		if (avail < it.quantity) {
			insufficient.push({ productId: it.productId, name: prod.name, available: avail, requested: it.quantity });
		}
	}

	if (insufficient.length) {
		return res.status(400).json({ message: 'Insufficient stock for reservation', insufficient });
	}

	// create reservations for user (expires in 5 minutes)
	const expiresAt = Date.now() + 5 * 60 * 1000;
	reservations[userId] = items.map(it => ({ productId: it.productId, quantity: it.quantity, expiresAt }));

	// schedule cleanup when expired
	setTimeout(() => {
		const r = reservations[userId];
		if (!r) return;
		if (r[0] && r[0].expiresAt <= Date.now()) {
			delete reservations[userId];
		}
	}, 5 * 60 * 1000 + 1000);

	res.json({ success: true, expiresAt });
});

// Robust checkout (use previous logic but persist orders, deduct stock, clear cart/reservations)
app.post('/api/orders', (req, res) => {
  const { userId: bodyUserId, items, shippingInfo, paymentMethod } = req.body;
  const uid = req.user?.id || bodyUserId;
  if (!uid) return res.status(400).json({ message: 'userId required' });
  if (!items || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ message: 'Cart is empty' });
  }

  // check reservation if present
  const userRes = reservations[uid] || [];
  const insufficient = [];
  for (const it of items) {
    const prod = products.find(p => p.id === it.productId);
    if (!prod) return res.status(400).json({ message: `Product ${it.productId} not found` });
    const reserved = userRes.reduce((s, r) => r.productId === it.productId ? s + r.quantity : s, 0);
    if (reserved < it.quantity && prod.stock < it.quantity) {
      insufficient.push({ productId: it.productId, name: prod.name, available: prod.stock, reserved });
    }
  }
  if (insufficient.length) return res.status(400).json({ message: 'Insufficient stock', insufficient });

  // calculate totals
  let subtotal = 0;
  for (const it of items) {
    const prod = products.find(p => p.id === it.productId);
    subtotal += prod.price * it.quantity;
  }
  const tax = +(subtotal * 0.10).toFixed(2);
  const discount = 0;
  const total = Math.max(0, +(subtotal + tax - discount).toFixed(2));

  // decrement stock
  for (const it of items) {
    const prod = products.find(p => p.id === it.productId);
    prod.stock = Math.max(0, prod.stock - it.quantity);
  }

  // create order
  const orderId = 'ORD-' + Date.now();
  const order = {
    orderId,
    userId: uid,
    items,
    subtotal: +subtotal.toFixed(2),
    tax,
    discount,
    total,
    shippingInfo: shippingInfo || null,
    paymentMethod: paymentMethod || 'unknown',
    status: 'processing',
    createdAt: new Date(),
    estimatedDelivery: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000)
  };
  orders.push(order);

  // clear cart and reservations
  carts[uid] = { items: [], total: 0, tax: 0, subtotal: 0, discount: 0 };
  delete reservations[uid];

  persistAll();
  res.json({ success: true, order });
});

// Admin: list all orders
app.get('/api/admin/orders', authenticate, requireAdmin, (req, res) => {
  res.json({ orders });
});

// Payment processing simulator: triggers status updates asynchronously
app.post('/api/payment/process', (req, res) => {
	const { orderId, simulateFail } = req.body;
	const order = orders.find(o => o.orderId === orderId);
	if (!order) return res.status(404).json({ message: 'Order not found' });

	// start simulated payment flow
	order.status = 'payment_pending';
	persistAll();

	// simulate async payment result
	setTimeout(() => {
		if (simulateFail) {
			order.status = 'payment_failed';
		} else {
			order.status = 'paid';
			// schedule shipping update
			setTimeout(() => {
				order.status = 'shipped';
				persistAll();
			}, 3000);
		}
		persistAll();
	}, 2000);

	return res.json({ success: true, status: order.status });
});

app.get('/api/order/:orderId/status', (req, res) => {
	const order = orders.find(o => o.orderId === req.params.orderId);
	if (!order) return res.status(404).json({ message: 'Order not found' });
	res.json({ orderId: order.orderId, status: order.status });
});

// Graceful shutdown: persist on exit
process.on('SIGINT', () => {
  console.log('Persisting data and shutting down...');
  persistAll();
  process.exit();
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  // ensure initial persist to create data file if missing
  persistAll();
});
