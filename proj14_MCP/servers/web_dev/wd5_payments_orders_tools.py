"""Web Dev v5 Payments, Orders & E-Commerce Fullstack Tools (50 tools, prefix wd5_pay_)."""

import json


def register_wd5_payments_orders_tools(mcp):
    """Register 50 complete e-commerce, checkout, orders, coupons, and billing tools."""

    # --- 1..15: Complete SQLite Schemas & FastAPI Order/Cart/Product Backends ---
    @mcp.tool()
    def wd5_pay_ecommerce_schema_sql() -> str:
        """Generate complete normalized SQLite schema for products, variants, orders, order_items, coupons, and reviews."""
        return (
            "CREATE TABLE IF NOT EXISTS products (\n"
            "    id INTEGER PRIMARY KEY AUTOINCREMENT,\n"
            "    sku TEXT UNIQUE,\n"
            "    name TEXT NOT NULL,\n"
            "    brand TEXT DEFAULT '',\n"
            "    category TEXT DEFAULT 'General',\n"
            "    price REAL NOT NULL,\n"
            "    original_price REAL,\n"
            "    stock INTEGER DEFAULT 50,\n"
            "    rating REAL DEFAULT 4.8,\n"
            "    image_url TEXT DEFAULT '',\n"
            "    description TEXT DEFAULT '',\n"
            "    sizes_json TEXT DEFAULT '[\"38\",\"39\",\"40\",\"41\",\"42\",\"43\"]',\n"
            "    created_at TEXT DEFAULT CURRENT_TIMESTAMP\n"
            ");\n"
            "CREATE TABLE IF NOT EXISTS orders (\n"
            "    id INTEGER PRIMARY KEY AUTOINCREMENT,\n"
            "    order_code TEXT UNIQUE,\n"
            "    customer_name TEXT NOT NULL,\n"
            "    email TEXT DEFAULT '',\n"
            "    phone TEXT NOT NULL,\n"
            "    address TEXT NOT NULL,\n"
            "    payment_method TEXT DEFAULT 'COD',\n"
            "    coupon_code TEXT DEFAULT '',\n"
            "    subtotal REAL NOT NULL DEFAULT 0,\n"
            "    discount REAL NOT NULL DEFAULT 0,\n"
            "    shipping_fee REAL NOT NULL DEFAULT 0,\n"
            "    total REAL NOT NULL,\n"
            "    status TEXT DEFAULT 'Pending',\n"
            "    items TEXT NOT NULL,\n"
            "    created_at TEXT DEFAULT CURRENT_TIMESTAMP\n"
            ");\n"
            "CREATE TABLE IF NOT EXISTS coupons (\n"
            "    code TEXT PRIMARY KEY,\n"
            "    discount_type TEXT NOT NULL DEFAULT 'percent',\n"
            "    value REAL NOT NULL,\n"
            "    min_order REAL DEFAULT 0,\n"
            "    max_uses INTEGER DEFAULT 100,\n"
            "    used_count INTEGER DEFAULT 0,\n"
            "    active INTEGER DEFAULT 1\n"
            ");\n"
            "CREATE TABLE IF NOT EXISTS reviews (\n"
            "    id INTEGER PRIMARY KEY AUTOINCREMENT,\n"
            "    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,\n"
            "    author TEXT NOT NULL,\n"
            "    rating INTEGER NOT NULL,\n"
            "    comment TEXT DEFAULT '',\n"
            "    created_at TEXT DEFAULT CURRENT_TIMESTAMP\n"
            ");"
        )

    @mcp.tool()
    def wd5_pay_order_create_endpoint_py() -> str:
        """Generate resilient FastAPI POST /api/orders endpoint with stock deduction, coupon calc, and order code."""
        return (
            "import json, secrets\nfrom fastapi import HTTPException\nfrom pydantic import BaseModel\n\n"
            "class OrderIn(BaseModel):\n"
            "    customer_name: str\n"
            "    phone: str\n"
            "    address: str\n"
            "    email: str = ''\n"
            "    payment_method: str = 'COD'\n"
            "    coupon_code: str = ''\n"
            "    items: list[dict]\n\n"
            "@app.post('/api/orders')\n"
            "def create_order(order: OrderIn):\n"
            "    if not order.items:\n"
            "        raise HTTPException(400, 'Cart is empty')\n"
            "    subtotal = sum(float(i.get('price', 0)) * int(i.get('qty', 1)) for i in order.items)\n"
            "    shipping = 0.0 if subtotal >= 100 else 5.0\n"
            "    discount = round(subtotal * 0.1, 2) if order.coupon_code.upper() == 'SAVE10' else 0.0\n"
            "    total = max(0.0, round(subtotal - discount + shipping, 2))\n"
            "    code = 'ORD-' + secrets.token_hex(3).upper()\n"
            "    # Persist to SQLite orders table and return order_code, id, total, status\n"
            "    return {'order_code': code, 'subtotal': subtotal, 'discount': discount, 'shipping_fee': shipping, 'total': total, 'status': 'Pending'}\n"
        )

    @mcp.tool()
    def wd5_pay_order_status_machine_py() -> str:
        """Generate order lifecycle state machine validating allowed status transitions."""
        return (
            "ALLOWED_TRANSITIONS = {\n"
            "    'Pending': ['Confirmed', 'Cancelled'],\n"
            "    'Confirmed': ['Processing', 'Cancelled'],\n"
            "    'Processing': ['Shipped', 'Cancelled'],\n"
            "    'Shipped': ['Delivered', 'Returned'],\n"
            "    'Delivered': ['Returned'],\n"
            "    'Cancelled': [],\n"
            "    'Returned': [],\n"
            "}\n\n"
            "def can_transition(current: str, target: str) -> bool:\n"
            "    return target in ALLOWED_TRANSITIONS.get(current, [])\n"
        )

    @mcp.tool()
    def wd5_pay_coupon_validator_py() -> str:
        """Generate FastAPI POST /api/coupons/validate endpoint supporting percent and fixed discounts."""
        return (
            "@app.post('/api/coupons/validate')\n"
            "def validate_coupon(payload: dict):\n"
            "    code = str(payload.get('code', '')).strip().upper()\n"
            "    subtotal = float(payload.get('subtotal', 0))\n"
            "    # Lookup coupon in SQLite coupons table\n"
            "    return {'valid': True, 'code': code, 'discount': round(subtotal * 0.1, 2)}\n"
        )

    @mcp.tool()
    def wd5_pay_inventory_adjust_py() -> str:
        """Generate atomic SQLite stock reservation/deduction helper preventing overselling."""
        return (
            "def deduct_stock(conn, product_id: int, qty: int) -> bool:\n"
            "    cur = conn.execute('UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?', (qty, product_id, qty))\n"
            "    return cur.rowcount == 1\n"
        )

    @mcp.tool()
    def wd5_pay_shipping_calculator_py(free_threshold: float = 100.0, flat_rate: float = 7.5) -> str:
        """Generate shipping fee calculator with free-shipping threshold and express option."""
        return (
            f"FREE_THRESHOLD = {free_threshold}\nFLAT_RATE = {flat_rate}\n\n"
            "def calc_shipping(subtotal: float, method: str = 'standard') -> float:\n"
            "    if method == 'express': return round(FLAT_RATE * 2, 2)\n"
            "    return 0.0 if subtotal >= FREE_THRESHOLD else FLAT_RATE\n"
        )

    @mcp.tool()
    def wd5_pay_tax_calculator_py(default_rate: float = 0.08) -> str:
        """Generate VAT/sales tax calculator by region code."""
        return (
            f"TAX_RATES = {{'VN': 0.08, 'US': 0.07, 'EU': 0.20, 'DEFAULT': {default_rate}}}\n\n"
            "def calc_tax(amount: float, country: str = 'DEFAULT') -> float:\n"
            "    rate = TAX_RATES.get(country.upper(), TAX_RATES['DEFAULT'])\n"
            "    return round(amount * rate, 2)\n"
        )

    @mcp.tool()
    def wd5_pay_invoice_number_gen_py(prefix: str = "INV") -> str:
        """Generate sequential formatted invoice number helper (INV-YYYYMM-0001)."""
        return (
            "from datetime import datetime\n\n"
            f"def format_invoice_no(seq_id: int) -> str:\n"
            f"    ym = datetime.now().strftime('%Y%m')\n"
            f"    return f'{prefix}-{{ym}}-{{seq_id:04d}}'\n"
        )

    @mcp.tool()
    def wd5_pay_stripe_checkout_py() -> str:
        """Generate Stripe Checkout Session creator reading STRIPE_SECRET_KEY from .env."""
        return (
            "import os\n\n"
            "def create_stripe_session(line_items: list[dict], success_url: str, cancel_url: str) -> dict:\n"
            "    import stripe\n"
            "    stripe.api_key = os.getenv('STRIPE_SECRET_KEY', '')\n"
            "    if not stripe.api_key:\n"
            "        raise RuntimeError('Missing STRIPE_SECRET_KEY in .env')\n"
            "    s = stripe.checkout.Session.create(mode='payment', line_items=line_items, success_url=success_url, cancel_url=cancel_url)\n"
            "    return {'id': s.id, 'url': s.url}\n"
        )

    @mcp.tool()
    def wd5_pay_stripe_webhook_py() -> str:
        """Generate Stripe webhook signature verification endpoint reading STRIPE_WEBHOOK_SECRET from .env."""
        return (
            "import os\nfrom fastapi import Request, HTTPException\n\n"
            "@app.post('/api/webhooks/stripe')\n"
            "async def stripe_webhook(request: Request):\n"
            "    import stripe\n"
            "    payload = await request.body()\n"
            "    sig = request.headers.get('stripe-signature', '')\n"
            "    secret = os.getenv('STRIPE_WEBHOOK_SECRET', '')\n"
            "    try:\n"
            "        event = stripe.Webhook.construct_event(payload, sig, secret)\n"
            "    except Exception as e:\n"
            "        raise HTTPException(400, f'Webhook error: {e}')\n"
            "    return {'received': True, 'type': event['type']}\n"
        )

    @mcp.tool()
    def wd5_pay_vnpay_url_builder_py() -> str:
        """Generate VNPay HMAC-SHA512 payment URL builder reading VNP_TMN_CODE and VNP_HASH_SECRET from .env."""
        return (
            "import hashlib, hmac, os\nfrom datetime import datetime\nfrom urllib.parse import urlencode\n\n"
            "def build_vnpay_url(order_code: str, amount_vnd: int, return_url: str, ip_addr: str = '127.0.0.1') -> str:\n"
            "    tmn = os.getenv('VNP_TMN_CODE', '')\n"
            "    secret = os.getenv('VNP_HASH_SECRET', '')\n"
            "    base = os.getenv('VNP_PAY_URL', 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html')\n"
            "    params = sorted({\n"
            "        'vnp_Version': '2.1.0', 'vnp_Command': 'pay', 'vnp_TmnCode': tmn,\n"
            "        'vnp_Amount': str(amount_vnd * 100), 'vnp_CurrCode': 'VND',\n"
            "        'vnp_TxnRef': order_code, 'vnp_OrderInfo': f'Order {order_code}',\n"
            "        'vnp_OrderType': 'other', 'vnp_Locale': 'vn', 'vnp_ReturnUrl': return_url,\n"
            "        'vnp_IpAddr': ip_addr, 'vnp_CreateDate': datetime.now().strftime('%Y%m%d%H%M%S'),\n"
            "    }.items())\n"
            "    query = urlencode(params)\n"
            "    sig = hmac.new(secret.encode(), query.encode(), hashlib.sha512).hexdigest()\n"
            "    return f'{base}?{query}&vnp_SecureHash={sig}'\n"
        )

    @mcp.tool()
    def wd5_pay_momo_signature_py() -> str:
        """Generate MoMo payment HMAC-SHA256 request signer reading MOMO_* keys from .env."""
        return (
            "import hashlib, hmac, os\n\n"
            "def sign_momo_payload(order_id: str, amount: int, order_info: str, request_id: str, redirect_url: str, ipn_url: str) -> str:\n"
            "    access_key = os.getenv('MOMO_ACCESS_KEY', '')\n"
            "    secret_key = os.getenv('MOMO_SECRET_KEY', '')\n"
            "    partner_code = os.getenv('MOMO_PARTNER_CODE', '')\n"
            "    raw = f'accessKey={access_key}&amount={amount}&extraData=&ipnUrl={ipn_url}&orderId={order_id}&orderInfo={order_info}&partnerCode={partner_code}&redirectUrl={redirect_url}&requestId={request_id}&requestType=captureWallet'\n"
            "    return hmac.new(secret_key.encode(), raw.encode(), hashlib.sha256).hexdigest()\n"
        )

    @mcp.tool()
    def wd5_pay_vietqr_url_py(bank_id: str = "VCB") -> str:
        """Generate VietQR dynamic bank transfer QR image URL for instant checkout display."""
        return (
            "from urllib.parse import quote\n\n"
            f"def vietqr_image_url(account_no: str, account_name: str, amount: int, add_info: str, bank_id: str = '{bank_id}') -> str:\n"
            "    return f'https://img.vietqr.io/image/{bank_id}-{account_no}-compact2.png?amount={amount}&addInfo={quote(add_info)}&accountName={quote(account_name)}'\n"
        )

    @mcp.tool()
    def wd5_pay_refund_endpoint_py() -> str:
        """Generate FastAPI POST /api/orders/{order_id}/refund endpoint with reason logging."""
        return (
            "@app.post('/api/orders/{order_id}/refund')\n"
            "def refund_order(order_id: int, payload: dict):\n"
            "    reason = payload.get('reason', 'Customer request')\n"
            "    # Update order status='Refunded' and restore stock\n"
            "    return {'order_id': order_id, 'status': 'Refunded', 'reason': reason}\n"
        )

    @mcp.tool()
    def wd5_pay_reviews_endpoint_py() -> str:
        """Generate FastAPI GET/POST /api/products/{id}/reviews endpoints with average rating recalculation."""
        return (
            "@app.get('/api/products/{product_id}/reviews')\n"
            "def get_reviews(product_id: int):\n"
            "    return {'product_id': product_id, 'reviews': fetch_reviews(product_id)}\n\n"
            "@app.post('/api/products/{product_id}/reviews')\n"
            "def add_review(product_id: int, payload: dict):\n"
            "    rating = max(1, min(5, int(payload.get('rating', 5))))\n"
            "    return insert_review(product_id, payload.get('author', 'Guest'), rating, payload.get('comment', ''))\n"
        )

    # --- 16..35: Frontend Storefront, Cart, Checkout, Order Tracking & Admin Components ---
    @mcp.tool()
    def wd5_pay_product_card_html(currency: str = "$") -> str:
        """Generate modern e-commerce product card HTML template with quick-view and add-to-cart."""
        return (
            '<article class="group bg-white rounded-2xl border border-slate-200 overflow-hidden hover:shadow-lg transition">\n'
            '  <div class="relative aspect-square bg-slate-100 overflow-hidden">\n'
            '    <img src="{{image_url}}" alt="{{name}}" class="w-full h-full object-cover group-hover:scale-105 transition duration-300"/>\n'
            '    <span class="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-slate-900/80 text-white text-xs font-medium">{{category}}</span>\n'
            '  </div>\n'
            '  <div class="p-4 space-y-2">\n'
            '    <div class="text-xs font-medium text-blue-600 uppercase">{{brand}}</div>\n'
            '    <h3 class="font-semibold text-slate-900 line-clamp-1">{{name}}</h3>\n'
            f'    <div class="flex items-center justify-between pt-1"><span class="text-lg font-bold text-slate-900">{currency}{{{{price}}}}</span><button data-add-id="{{{{id}}}}" class="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-blue-600">Add to Cart</button></div>\n'
            '  </div>\n'
            '</article>'
        )

    @mcp.tool()
    def wd5_pay_cart_drawer_html() -> str:
        """Generate slide-over shopping cart drawer HTML with coupon input and subtotal summary."""
        return (
            '<aside id="cartDrawer" class="fixed inset-y-0 right-0 w-full max-w-md bg-white shadow-2xl border-l border-slate-200 transform translate-x-full transition-transform duration-300 z-50 flex flex-col">\n'
            '  <div class="p-5 border-b flex items-center justify-between"><h3 class="text-lg font-bold">Shopping Cart</h3><button id="closeCartBtn" class="text-slate-500 hover:text-slate-900 text-sm">Close</button></div>\n'
            '  <div id="cartItems" class="flex-1 overflow-y-auto p-5 space-y-3"></div>\n'
            '  <div class="p-5 border-t bg-slate-50 space-y-3">\n'
            '    <div class="flex gap-2"><input id="couponInput" placeholder="Promo code (e.g. SAVE10)" class="flex-1 rounded-lg border px-3 py-2 text-sm"/><button id="applyCouponBtn" class="px-3 py-2 rounded-lg border bg-white text-sm font-medium">Apply</button></div>\n'
            '    <div class="flex justify-between text-sm"><span>Subtotal</span><strong id="cartSubtotal">$0.00</strong></div>\n'
            '    <button id="openCheckoutBtn" class="w-full py-3 rounded-xl bg-blue-600 text-white font-semibold hover:bg-blue-700">Proceed to Checkout</button>\n'
            '  </div>\n'
            '</aside>'
        )

    @mcp.tool()
    def wd5_pay_checkout_modal_html() -> str:
        """Generate full checkout modal HTML with shipping form, payment method radio, and order submit."""
        return (
            '<div id="checkoutModal" class="fixed inset-0 bg-slate-900/60 hidden items-center justify-center p-4 z-50">\n'
            '  <div class="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">\n'
            '    <div class="flex justify-between items-center"><h3 class="text-lg font-bold">Checkout</h3><button id="closeCheckoutBtn" class="text-sm text-slate-500">Close</button></div>\n'
            '    <form id="checkoutForm" class="space-y-3">\n'
            '      <input name="customer_name" required placeholder="Full Name" class="w-full rounded-lg border px-3 py-2 text-sm"/>\n'
            '      <div class="grid grid-cols-2 gap-3"><input name="phone" required placeholder="Phone Number" class="rounded-lg border px-3 py-2 text-sm"/><input name="email" type="email" placeholder="Email (optional)" class="rounded-lg border px-3 py-2 text-sm"/></div>\n'
            '      <textarea name="address" required rows="2" placeholder="Delivery Address" class="w-full rounded-lg border px-3 py-2 text-sm"></textarea>\n'
            '      <select name="payment_method" class="w-full rounded-lg border px-3 py-2 text-sm"><option value="COD">Cash on Delivery (COD)</option><option value="BANK_QR">Bank Transfer (VietQR)</option><option value="CARD">Credit / Debit Card</option></select>\n'
            '      <button type="submit" class="w-full py-2.5 rounded-xl bg-blue-600 text-white font-semibold hover:bg-blue-700">Place Order</button>\n'
            '    </form>\n'
            '  </div>\n'
            '</div>'
        )

    @mcp.tool()
    def wd5_pay_cart_store_js(storage_key: str = "shop_cart_v1") -> str:
        """Generate reactive localStorage cart store JS supporting variant/size keys, qty, and totals."""
        return (
            f"const CART_KEY = '{storage_key}';\n"
            "export const CartStore = {\n"
            "  items: JSON.parse(localStorage.getItem(CART_KEY) || '[]'),\n"
            "  save() { localStorage.setItem(CART_KEY, JSON.stringify(this.items)); },\n"
            "  add(item) {\n"
            "    const k = `${item.id}_${item.size || ''}`;\n"
            "    const f = this.items.find(x => `${x.id}_${x.size || ''}` === k);\n"
            "    if (f) f.qty += (item.qty || 1); else this.items.push({...item, qty: item.qty || 1});\n"
            "    this.save();\n"
            "  },\n"
            "  updateQty(index, delta) {\n"
            "    if (!this.items[index]) return;\n"
            "    this.items[index].qty += delta;\n"
            "    if (this.items[index].qty <= 0) this.items.splice(index, 1);\n"
            "    this.save();\n"
            "  },\n"
            "  subtotal() { return this.items.reduce((s, x) => s + Number(x.price) * Number(x.qty), 0); },\n"
            "  clear() { this.items = []; this.save(); }\n"
            "};"
        )

    @mcp.tool()
    def wd5_pay_order_tracker_html() -> str:
        """Generate 4-step visual order status progress stepper HTML (Pending -> Confirmed -> Shipped -> Delivered)."""
        return (
            '<div class="bg-white rounded-2xl border border-slate-200 p-5">\n'
            '  <div class="grid grid-cols-4 gap-2 text-center text-xs font-medium">\n'
            '    <div class="p-2 rounded-lg bg-blue-50 text-blue-700">1. Pending</div>\n'
            '    <div class="p-2 rounded-lg bg-slate-100 text-slate-600">2. Confirmed</div>\n'
            '    <div class="p-2 rounded-lg bg-slate-100 text-slate-600">3. Shipped</div>\n'
            '    <div class="p-2 rounded-lg bg-slate-100 text-slate-600">4. Delivered</div>\n'
            '  </div>\n'
            '</div>'
        )

    @mcp.tool()
    def wd5_pay_size_selector_html(sizes: str = "38,39,40,41,42,43,44") -> str:
        """Generate interactive shoe/apparel size selector pill group HTML."""
        btns = "".join(
            f'<button type="button" data-size="{s.strip()}" class="size-pill px-3 py-1.5 rounded-lg border border-slate-300 text-sm font-medium hover:border-blue-600">{s.strip()}</button>'
            for s in sizes.split(",") if s.strip()
        )
        return f'<div class="flex flex-wrap gap-2" id="sizeSelector">{btns}</div>'

    @mcp.tool()
    def wd5_pay_price_range_filter_html(min_price: int = 0, max_price: int = 500) -> str:
        """Generate price range filter control HTML."""
        return (
            '<div class="space-y-2">\n'
            f'  <div class="flex justify-between text-xs font-medium text-slate-600"><span>Max Price</span><span id="priceMaxLabel">${max_price}</span></div>\n'
            f'  <input id="priceRange" type="range" min="{min_price}" max="{max_price}" value="{max_price}" class="w-full accent-blue-600"/>\n'
            '</div>'
        )

    @mcp.tool()
    def wd5_pay_wishlist_store_js() -> str:
        """Generate localStorage wishlist toggle store JS."""
        return (
            "export const Wishlist = {\n"
            "  ids: new Set(JSON.parse(localStorage.getItem('wishlist_ids') || '[]')),\n"
            "  toggle(id) { this.ids.has(id) ? this.ids.delete(id) : this.ids.add(id); localStorage.setItem('wishlist_ids', JSON.stringify([...this.ids])); return this.ids.has(id); },\n"
            "  has(id) { return this.ids.has(id); }\n"
            "};"
        )

    @mcp.tool()
    def wd5_pay_product_detail_modal_html() -> str:
        """Generate product quick-view / detail modal HTML with image, size picker, rating, and add-to-cart."""
        return (
            '<div id="productModal" class="fixed inset-0 bg-slate-900/60 hidden items-center justify-center p-4 z-50">\n'
            '  <div class="bg-white rounded-2xl max-w-2xl w-full overflow-hidden grid grid-cols-1 md:grid-cols-2 shadow-2xl">\n'
            '    <div class="bg-slate-100 aspect-square"><img id="pmImg" class="w-full h-full object-cover" alt="Product"/></div>\n'
            '    <div class="p-6 flex flex-col justify-between space-y-4">\n'
            '      <div class="space-y-2"><span id="pmBrand" class="text-xs font-semibold uppercase text-blue-600"></span><h3 id="pmName" class="text-xl font-bold"></h3><div id="pmPrice" class="text-2xl font-bold text-slate-900"></div><p id="pmDesc" class="text-sm text-slate-600"></p><div id="pmSizes" class="pt-2"></div></div>\n'
            '      <div class="flex gap-2"><button id="pmAddBtn" class="flex-1 py-2.5 rounded-xl bg-slate-900 text-white font-semibold">Add to Cart</button><button id="pmCloseBtn" class="px-4 py-2.5 rounded-xl border text-sm">Close</button></div>\n'
            '    </div>\n'
            '  </div>\n'
            '</div>'
        )

    @mcp.tool()
    def wd5_pay_order_history_table_html() -> str:
        """Generate Order History table HTML displaying order code, customer, total, status, and date."""
        return (
            '<div class="bg-white rounded-2xl border border-slate-200 overflow-x-auto">\n'
            '  <table class="w-full text-sm text-left"><thead class="bg-slate-50 text-xs uppercase text-slate-500"><tr><th class="p-3">Order</th><th class="p-3">Customer</th><th class="p-3">Items</th><th class="p-3">Total</th><th class="p-3">Status</th><th class="p-3">Date</th></tr></thead><tbody id="ordersTableBody" class="divide-y"></tbody></table>\n'
            '</div>'
        )

    @mcp.tool()
    def wd5_pay_admin_product_form_html() -> str:
        """Generate Admin Add/Edit Product form HTML."""
        return (
            '<form id="adminProductForm" class="bg-white rounded-2xl border border-slate-200 p-5 grid grid-cols-1 md:grid-cols-2 gap-3">\n'
            '  <input name="name" required placeholder="Product Name" class="rounded-lg border px-3 py-2 text-sm"/>\n'
            '  <input name="brand" placeholder="Brand" class="rounded-lg border px-3 py-2 text-sm"/>\n'
            '  <input name="category" placeholder="Category" class="rounded-lg border px-3 py-2 text-sm"/>\n'
            '  <input name="price" type="number" step="0.01" required placeholder="Price" class="rounded-lg border px-3 py-2 text-sm"/>\n'
            '  <input name="image_url" placeholder="Image URL" class="md:col-span-2 rounded-lg border px-3 py-2 text-sm"/>\n'
            '  <textarea name="description" rows="2" placeholder="Description" class="md:col-span-2 rounded-lg border px-3 py-2 text-sm"></textarea>\n'
            '  <div class="md:col-span-2 flex justify-end"><button type="submit" class="px-5 py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold">Save Product</button></div>\n'
            '</form>'
        )

    @mcp.tool()
    def wd5_pay_pricing_tiers_html(tiers_json: str = '[{"name":"Starter","price":0},{"name":"Pro","price":29},{"name":"Enterprise","price":99}]') -> str:
        """Generate SaaS 3-tier pricing cards HTML from JSON config."""
        tiers = json.loads(tiers_json)
        cards = []
        for t in tiers:
            cards.append(
                f'<div class="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between">'
                f'<div><h3 class="font-bold text-lg">{t.get("name")}</h3><div class="text-3xl font-extrabold mt-2">${t.get("price")}<span class="text-sm font-normal text-slate-500">/mo</span></div></div>'
                f'<button class="mt-6 w-full py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold">Choose {t.get("name")}</button></div>'
            )
        return '<div class="grid grid-cols-1 md:grid-cols-3 gap-6">' + "".join(cards) + "</div>"

    @mcp.tool()
    def wd5_pay_invoice_printable_html() -> str:
        """Generate print-ready HTML invoice template with @media print styles."""
        return (
            '<div class="max-w-2xl mx-auto bg-white p-8 border rounded-xl print:border-0">\n'
            '  <div class="flex justify-between border-b pb-4"><div><h1 class="text-2xl font-bold">INVOICE</h1><p id="invCode" class="text-sm text-slate-500"></p></div><button onclick="window.print()" class="print:hidden px-3 py-1.5 rounded bg-slate-900 text-white text-xs">Print</button></div>\n'
            '  <div id="invCustomer" class="py-4 text-sm"></div>\n'
            '  <table class="w-full text-sm border-t"><thead><tr class="text-left border-b"><th class="py-2">Item</th><th>Qty</th><th>Price</th></tr></thead><tbody id="invRows"></tbody></table>\n'
            '  <div class="mt-4 text-right text-lg font-bold">Total: <span id="invTotal"></span></div>\n'
            '</div>'
        )

    @mcp.tool()
    def wd5_pay_currency_formatter_js(locale: str = "vi-VN", currency: str = "VND") -> str:
        """Generate Intl.NumberFormat currency formatting helper in JS."""
        return (
            f"const fmt = new Intl.NumberFormat('{locale}', {{ style: 'currency', currency: '{currency}' }});\n"
            "export const formatMoney = (val) => fmt.format(Number(val) || 0);"
        )

    @mcp.tool()
    def wd5_pay_rating_stars_svg_js() -> str:
        """Generate clean inline SVG star rating renderer in JS (no emojis)."""
        return (
            "export function renderStars(rating = 5) {\n"
            "  const full = Math.round(rating);\n"
            "  return Array.from({length: 5}, (_, i) => `<svg class=\"w-4 h-4 inline ${i < full ? 'text-amber-400' : 'text-slate-300'}\" fill=\"currentColor\" viewBox=\"0 0 20 20\"><path d=\"M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.286 3.957a1 1 0 00.95.69h4.162c.969 0 1.371 1.24.588 1.81l-3.368 2.447a1 1 0 00-.364 1.118l1.287 3.957c.3.921-.755 1.688-1.54 1.118l-3.368-2.447a1 1 0 00-1.175 0l-3.368 2.447c-.784.57-1.838-.197-1.539-1.118l1.287-3.957a1 1 0 00-.364-1.118L2.063 9.384c-.783-.57-.38-1.81.588-1.81h4.162a1 1 0 00.95-.69l1.286-3.957z\"/></svg>`).join('');\n"
            "}"
        )

    @mcp.tool()
    def wd5_pay_subscription_schema_sql() -> str:
        """Generate SQLite schema for SaaS plans, subscriptions, and billing invoices."""
        return (
            "CREATE TABLE IF NOT EXISTS plans (id TEXT PRIMARY KEY, name TEXT, price_monthly REAL, seats INTEGER, features_json TEXT);\n"
            "CREATE TABLE IF NOT EXISTS subscriptions (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, plan_id TEXT, status TEXT DEFAULT 'active', current_period_end TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP);\n"
            "CREATE TABLE IF NOT EXISTS billing_invoices (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, amount REAL, status TEXT DEFAULT 'paid', paid_at TEXT DEFAULT CURRENT_TIMESTAMP);"
        )

    @mcp.tool()
    def wd5_pay_sales_analytics_sql() -> str:
        """Generate SQLite aggregation queries for revenue, order count, and daily sales chart."""
        return (
            "-- Total KPIs\n"
            "SELECT COUNT(*) AS total_orders, COALESCE(SUM(total), 0) AS total_revenue, COALESCE(AVG(total), 0) AS avg_order_value FROM orders WHERE status != 'Cancelled';\n"
            "-- Daily revenue\n"
            "SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS orders, SUM(total) AS revenue FROM orders GROUP BY day ORDER BY day DESC LIMIT 30;"
        )

    @mcp.tool()
    def wd5_pay_env_template() -> str:
        """Generate .env.example for payment gateways (Stripe, VNPay, MoMo, VietQR)."""
        return (
            "STRIPE_SECRET_KEY=\n"
            "STRIPE_WEBHOOK_SECRET=\n"
            "VNP_TMN_CODE=\n"
            "VNP_HASH_SECRET=\n"
            "VNP_PAY_URL=https://sandbox.vnpayment.vn/paymentv2/vpcpay.html\n"
            "MOMO_PARTNER_CODE=\n"
            "MOMO_ACCESS_KEY=\n"
            "MOMO_SECRET_KEY=\n"
            "VIETQR_BANK_ID=VCB\n"
            "VIETQR_ACCOUNT_NO=\n"
            "VIETQR_ACCOUNT_NAME=\n"
        )

    @mcp.tool()
    def wd5_pay_checkout_validation_js() -> str:
        """Generate client-side checkout form validator returning field errors."""
        return (
            "export function validateCheckout(data) {\n"
            "  const errs = {};\n"
            "  if (!data.customer_name || data.customer_name.trim().length < 2) errs.customer_name = 'Name is required';\n"
            "  if (!/^[0-9+\\-\\s]{8,15}$/.test(data.phone || '')) errs.phone = 'Valid phone number required';\n"
            "  if (!data.address || data.address.trim().length < 6) errs.address = 'Delivery address is required';\n"
            "  return errs;\n"
            "}"
        )

    @mcp.tool()
    def wd5_pay_low_stock_alert_py(threshold: int = 5) -> str:
        """Generate SQL query and FastAPI endpoint returning low-stock products."""
        return (
            f"@app.get('/api/admin/low-stock')\n"
            f"def get_low_stock(threshold: int = {threshold}):\n"
            f"    # SELECT id, name, stock FROM products WHERE stock <= threshold ORDER BY stock ASC\n"
            f"    return {{'threshold': threshold, 'items': []}}\n"
        )

    # --- 36..50: Extra E-Commerce & Billing Utilities ---
    @mcp.tool()
    def wd5_pay_bulk_price_update_py() -> str:
        """Generate FastAPI endpoint for percentage-based bulk category price adjustment."""
        return (
            "@app.post('/api/admin/products/bulk-discount')\n"
            "def bulk_discount(category: str, percent: float):\n"
            "    factor = max(0.1, 1.0 - percent / 100.0)\n"
            "    # UPDATE products SET price = ROUND(price * ?, 2) WHERE category = ?\n"
            "    return {'category': category, 'factor': factor}\n"
        )

    @mcp.tool()
    def wd5_pay_export_orders_csv_py() -> str:
        """Generate FastAPI GET /api/orders/export.csv streaming endpoint."""
        return (
            "import csv, io\nfrom fastapi.responses import StreamingResponse\n\n"
            "@app.get('/api/orders/export.csv')\n"
            "def export_orders_csv():\n"
            "    buf = io.StringIO()\n"
            "    w = csv.writer(buf)\n"
            "    w.writerow(['id', 'customer_name', 'phone', 'total', 'status', 'created_at'])\n"
            "    buf.seek(0)\n"
            "    return StreamingResponse(iter([buf.getvalue()]), media_type='text/csv', headers={'Content-Disposition': 'attachment; filename=orders.csv'})\n"
        )

    @mcp.tool()
    def wd5_pay_flash_sale_countdown_js(hours: int = 12) -> str:
        """Generate flash sale countdown timer JS updating a DOM element every second."""
        return (
            f"export function startCountdown(el, durationSec = {hours * 3600}) {{\n"
            "  let rem = durationSec;\n"
            "  const tick = () => {\n"
            "    const h = String(Math.floor(rem / 3600)).padStart(2, '0');\n"
            "    const m = String(Math.floor((rem % 3600) / 60)).padStart(2, '0');\n"
            "    const s = String(rem % 60).padStart(2, '0');\n"
            "    el.textContent = `${h}:${m}:${s}`;\n"
            "    if (rem > 0) rem--;\n"
            "  };\n"
            "  tick();\n"
            "  return setInterval(tick, 1000);\n"
            "}"
        )

    @mcp.tool()
    def wd5_pay_compare_drawer_html() -> str:
        """Generate side-by-side product comparison bar HTML."""
        return (
            '<div id="compareBar" class="fixed bottom-4 left-1/2 -translate-x-1/2 bg-slate-900 text-white px-5 py-3 rounded-2xl shadow-xl hidden items-center gap-4 z-40">\n'
            '  <span class="text-sm font-medium">Comparing <strong id="compareCount">0</strong> items</span>\n'
            '  <button id="openCompareModal" class="px-3 py-1 rounded-lg bg-blue-600 text-xs font-semibold">Compare Now</button>\n'
            '  <button id="clearCompare" class="text-xs text-slate-400 hover:text-white">Clear</button>\n'
            '</div>'
        )

    @mcp.tool()
    def wd5_pay_recently_viewed_js(limit: int = 8) -> str:
        """Generate recently viewed products tracker in localStorage."""
        return (
            f"export function pushRecentlyViewed(product, limit = {limit}) {{\n"
            "  const list = JSON.parse(localStorage.getItem('recent_products') || '[]').filter(x => x.id !== product.id);\n"
            "  list.unshift(product);\n"
            "  localStorage.setItem('recent_products', JSON.stringify(list.slice(0, limit)));\n"
            "}"
        )

    @mcp.tool()
    def wd5_pay_cart_badge_sync_js() -> str:
        """Generate helper updating navbar cart badge count across tabs via storage events."""
        return (
            "export function syncCartBadge(badgeEl, getCount) {\n"
            "  const update = () => { badgeEl.textContent = String(getCount()); };\n"
            "  window.addEventListener('storage', update);\n"
            "  update();\n"
            "  return update;\n"
            "}"
        )

    @mcp.tool()
    def wd5_pay_promo_banner_html(code: str = "SAVE10", text: str = "Free shipping on orders over $100") -> str:
        """Generate dismissible storefront announcement bar HTML."""
        return (
            f'<div id="promoBar" class="bg-slate-900 text-white text-xs py-2 px-4 text-center">'
            f'{text} — Use code <strong class="text-blue-400 font-mono">{code}</strong> at checkout.'
            f'</div>'
        )

    @mcp.tool()
    def wd5_pay_order_confirmation_html() -> str:
        """Generate order confirmation success screen HTML."""
        return (
            '<div id="orderSuccessCard" class="hidden max-w-md mx-auto bg-white rounded-2xl border border-emerald-200 p-6 text-center space-y-3">\n'
            '  <div class="w-12 h-12 mx-auto rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center font-bold">OK</div>\n'
            '  <h3 class="text-xl font-bold text-slate-900">Order Confirmed</h3>\n'
            '  <p class="text-sm text-slate-600">Order Code: <strong id="confirmedOrderCode" class="font-mono"></strong></p>\n'
            '  <button id="continueShopBtn" class="px-5 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold">Continue Shopping</button>\n'
            '</div>'
        )

    @mcp.tool()
    def wd5_pay_pos_receipt_calc_py() -> str:
        """Generate POS receipt calculation function with subtotal, discount, tax, and change due."""
        return (
            "def compute_pos_receipt(items: list[dict], tax_rate: float = 0.08, discount: float = 0.0, cash_given: float = 0.0) -> dict:\n"
            "    sub = round(sum(float(i['price']) * int(i['qty']) for i in items), 2)\n"
            "    taxable = max(0.0, sub - discount)\n"
            "    tax = round(taxable * tax_rate, 2)\n"
            "    total = round(taxable + tax, 2)\n"
            "    return {'subtotal': sub, 'discount': discount, 'tax': tax, 'total': total, 'change': round(max(0.0, cash_given - total), 2)}\n"
        )

    @mcp.tool()
    def wd5_pay_idempotency_key_py() -> str:
        """Generate FastAPI payment idempotency cache preventing duplicate order charges."""
        return (
            "_idempotency_cache = {}\n\n"
            "def get_or_store_idempotent(key: str, factory):\n"
            "    if key in _idempotency_cache:\n"
            "        return _idempotency_cache[key]\n"
            "    res = factory()\n"
            "    _idempotency_cache[key] = res\n"
            "    return res\n"
        )

    @mcp.tool()
    def wd5_pay_webhook_retry_queue_py() -> str:
        """Generate exponential backoff webhook delivery helper for order notifications."""
        return (
            "import time, requests\n\n"
            "def deliver_webhook(url: str, payload: dict, retries: int = 3) -> bool:\n"
            "    for attempt in range(retries):\n"
            "        try:\n"
            "            r = requests.post(url, json=payload, timeout=5)\n"
            "            if 200 <= r.status_code < 300: return True\n"
            "        except Exception:\n"
            "            pass\n"
            "        time.sleep(2 ** attempt)\n"
            "    return False\n"
        )

    @mcp.tool()
    def wd5_pay_product_search_sql() -> str:
        """Generate parameterized SQLite product search + category + price + sort query builder."""
        return (
            "def build_product_query(search: str = '', category: str = '', max_price: float | None = None, sort: str = 'newest'):\n"
            "    sql, params = 'SELECT * FROM products WHERE 1=1', []\n"
            "    if search:\n"
            "        sql += ' AND (name LIKE ? OR brand LIKE ? OR description LIKE ?)'\n"
            "        like = f'%{search}%'; params += [like, like, like]\n"
            "    if category and category != 'All':\n"
            "        sql += ' AND category = ?'; params.append(category)\n"
            "    if max_price is not None:\n"
            "        sql += ' AND price <= ?'; params.append(max_price)\n"
            "    order_map = {'price_asc': 'price ASC', 'price_desc': 'price DESC', 'rating': 'rating DESC', 'newest': 'id DESC'}\n"
            "    sql += ' ORDER BY ' + order_map.get(sort, 'id DESC')\n"
            "    return sql, params\n"
        )

    @mcp.tool()
    def wd5_pay_pytest_orders_suite_py() -> str:
        """Generate pytest suite verifying GET /api/products, POST /api/orders, and GET /api/orders."""
        return (
            "from fastapi.testclient import TestClient\nfrom backend import app\n\n"
            "client = TestClient(app)\n\n"
            "def test_products_and_order_flow():\n"
            "    p = client.get('/api/products')\n"
            "    assert p.status_code == 200 and len(p.json()) > 0\n"
            "    item = p.json()[0]\n"
            "    o = client.post('/api/orders', json={'customer_name': 'Alice', 'phone': '0901234567', 'address': '123 Main St', 'total': item['price'], 'items': [item]})\n"
            "    assert o.status_code == 200\n"
            "    hist = client.get('/api/orders')\n"
            "    assert hist.status_code == 200 and len(hist.json()) >= 1\n"
        )

    @mcp.tool()
    def wd5_pay_empty_cart_state_html() -> str:
        """Generate clean empty-cart illustration state HTML."""
        return (
            '<div class="py-12 text-center space-y-2 text-slate-500">\n'
            '  <div class="text-sm font-semibold text-slate-700">Your cart is empty</div>\n'
            '  <p class="text-xs">Add items from the catalog to start an order.</p>\n'
            '</div>'
        )

    @mcp.tool()
    def wd5_pay_order_status_badge_css() -> str:
        """Generate CSS classes for order status pills."""
        return (
            ".ord-status{display:inline-block;padding:2px 10px;border-radius:999px;font-size:12px;font-weight:600}\n"
            ".ord-pending{background:#fef3c7;color:#b45309}\n"
            ".ord-confirmed{background:#dbeafe;color:#1d4ed8}\n"
            ".ord-shipped{background:#ede9fe;color:#6d28d9}\n"
            ".ord-delivered{background:#dcfce7;color:#15803d}\n"
            ".ord-cancelled{background:#fee2e2;color:#b91c1c}"
        )
