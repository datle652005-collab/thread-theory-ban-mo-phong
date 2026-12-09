
export const isText = (v) =>
    typeof v === "string" && v.trim().length > 0;
  
  export const isEmail = (v) =>
    typeof v === "string" &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
  
  export const money = (n) =>
    Math.round(Number(n) * 100) / 100;
  
  export const userView = (u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    addresses: u.addresses || []
  });
  
  export const productView = (p) => ({
    id: p.id,
    name: p.name,
    description: p.description,
    price: Number(p.price),
    stock: p.stock,
    lowStockThreshold: p.low_stock_threshold,
    image: p.image,
    category: p.category,
    featured: p.is_featured,
    variants: p.variants || [],
    createdAt: p.created_at
  });
  
  export const orderView = (o) => ({
    id: o.id,
    userId: o.user_id,
    items: o.items,
    total: Number(o.total_amount),
    status: o.status,
    paymentStatus: o.payment_status,
    shippingAddress: o.shipping_address,
    trackingNumber: o.tracking_number,
    carrier: o.carrier,
    createdAt: o.created_at
  });
  
  export function validAddress(a) {
    return a &&
      ["name", "line1", "city", "state", "postalCode", "country"]
        .every((k) => isText(a[k]));
  }
  