CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE IF NOT EXISTS schema_migrations(version TEXT PRIMARY KEY,applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
CREATE TABLE IF NOT EXISTS users(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),name TEXT NOT NULL,email TEXT NOT NULL UNIQUE,
 password_hash TEXT NOT NULL,role TEXT NOT NULL DEFAULT 'customer' CHECK(role IN ('customer','admin')),
 addresses JSONB NOT NULL DEFAULT '[]'::jsonb,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS products(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),name TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',
 price NUMERIC(12,2) NOT NULL CHECK(price>=0),stock INTEGER NOT NULL DEFAULT 0 CHECK(stock>=0),
 low_stock_threshold INTEGER NOT NULL DEFAULT 0 CHECK(low_stock_threshold>=0),image TEXT NOT NULL DEFAULT '',
 category TEXT NOT NULL,is_featured BOOLEAN NOT NULL DEFAULT FALSE,
 variants JSONB NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(variants)='array'),created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS products_category_price_idx ON products(category,price);
CREATE INDEX IF NOT EXISTS products_featured_idx ON products(is_featured,created_at DESC);
CREATE TABLE IF NOT EXISTS cart_items(
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
 variant_id TEXT NOT NULL DEFAULT '',quantity INTEGER NOT NULL CHECK(quantity>0),created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 PRIMARY KEY(user_id,product_id,variant_id)
);
CREATE TABLE IF NOT EXISTS wishlist(
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),PRIMARY KEY(user_id,product_id)
);
CREATE TABLE IF NOT EXISTS coupons(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),code TEXT NOT NULL UNIQUE,discount_percentage INTEGER NOT NULL CHECK(discount_percentage BETWEEN 1 AND 100),
 expires_at TIMESTAMPTZ NOT NULL,is_active BOOLEAN NOT NULL DEFAULT TRUE,user_id UUID REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS orders(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),user_id UUID NOT NULL REFERENCES users(id),items JSONB NOT NULL,
 total_amount NUMERIC(12,2) NOT NULL CHECK(total_amount>=0),status TEXT NOT NULL DEFAULT 'processing'
 CHECK(status IN ('processing','shipped','delivered','cancelled','refunded')),payment_status TEXT NOT NULL DEFAULT 'simulated',
 shipping_address JSONB NOT NULL,tracking_number TEXT,carrier TEXT,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS orders_user_created_idx ON orders(user_id,created_at DESC);
CREATE TABLE IF NOT EXISTS checkout_sessions(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 items JSONB NOT NULL,total_amount NUMERIC(12,2) NOT NULL,shipping_address JSONB NOT NULL,coupon_code TEXT,
 order_id UUID UNIQUE REFERENCES orders(id),status TEXT NOT NULL DEFAULT 'pending',created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS revoked_tokens(jti TEXT PRIMARY KEY,expires_at TIMESTAMPTZ NOT NULL,revoked_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
CREATE TABLE IF NOT EXISTS reviews(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
 title TEXT NOT NULL DEFAULT '',comment TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending'
 CHECK(status IN ('pending','approved','rejected')),created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),UNIQUE(product_id,user_id)
);
CREATE TABLE IF NOT EXISTS questions(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,question TEXT NOT NULL,answer TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),answered_at TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS contacts(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),name TEXT NOT NULL,email TEXT NOT NULL,subject TEXT NOT NULL,message TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','in_progress','resolved')),created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS subscribers(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),email TEXT NOT NULL UNIQUE,
 status TEXT NOT NULL DEFAULT 'subscribed' CHECK(status IN ('subscribed','unsubscribed')),created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS newsletters(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),subject TEXT NOT NULL,html TEXT NOT NULL,recipient_count INTEGER NOT NULL DEFAULT 0,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS notifications(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 title TEXT NOT NULL,message TEXT NOT NULL,read BOOLEAN NOT NULL DEFAULT FALSE,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
INSERT INTO products(id,name,description,price,stock,low_stock_threshold,image,category,is_featured,variants) VALUES
('11111111-1111-4111-8111-111111111111','Essential Cotton Tee','Áo thun cotton định lượng cao, phom relaxed dễ phối đồ.',390000,45,5,'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=900&q=85','t-shirts',TRUE,'[{"id":"size-s","name":"S","stock":8,"price":390000},{"id":"size-m","name":"M","stock":16,"price":390000},{"id":"size-l","name":"L","stock":14,"price":390000},{"id":"size-xl","name":"XL","stock":7,"price":390000}]'),
('22222222-2222-4222-8222-222222222222','Heavyweight Boxy Tee','Áo thun boxy fit với chất vải dày dặn và đường may chắc chắn.',490000,32,5,'https://images.unsplash.com/photo-1523381210434-271e8be1f52b?auto=format&fit=crop&w=900&q=85','t-shirts',TRUE,'[]'),
('33333333-3333-4333-8333-333333333333','Everyday Denim','Denim xanh wash nhẹ, phom straight cổ điển.',890000,20,4,'https://images.unsplash.com/photo-1542272604-787c3835535d?auto=format&fit=crop&w=900&q=85','jeans',TRUE,'[]'),
('44444444-4444-4444-8444-444444444444','Studio Overshirt','Áo khoác sơ mi nhẹ cho những ngày giao mùa.',1190000,14,3,'https://images.unsplash.com/photo-1591047139829-d91aecb6caea?auto=format&fit=crop&w=900&q=85','jackets',TRUE,'[]'),
('55555555-5555-4555-8555-555555555555','Minimal Hoodie','Hoodie nỉ mềm, form rộng vừa phải.',990000,18,4,'https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&w=900&q=85','hoodies',FALSE,'[]'),
('66666666-6666-4666-8666-666666666666','Everyday Tote','Túi tote canvas tối giản cho nhịp sống hằng ngày.',320000,28,5,'https://images.unsplash.com/photo-1590874103328-eac38a683ce7?auto=format&fit=crop&w=900&q=85','bags',FALSE,'[]'),
('77777777-7777-4777-8777-777777777777','Court Sneakers','Sneaker tối giản, đế êm và dễ phối.',1290000,12,3,'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=900&q=85','shoes',TRUE,'[]'),
('88888888-8888-4888-8888-888888888888','Weekend Cap','Mũ lưỡi trai cotton với logo thêu tinh tế.',290000,24,4,'https://images.unsplash.com/photo-1588850561407-ed78c282e89b?auto=format&fit=crop&w=900&q=85','accessories',FALSE,'[]')
ON CONFLICT(id) DO NOTHING;
