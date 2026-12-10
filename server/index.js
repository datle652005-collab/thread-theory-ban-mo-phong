import {
    isText,
    isEmail,
    money,
    userView,
    productView,
    orderView,
    validAddress
  } from "./utils.js";
import "dotenv/config";
import express from "express";
import cors from "cors";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "node:crypto";
import pg from "pg";
import { runMigrations } from "./migrate.js";

const app=express();
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL});
const PORT=Number(process.env.PORT||5001);
const SECRET=process.env.JWT_SECRET||"thread-theory-local-secret";
const q=(sql,params=[])=>pool.query(sql,params);
const uid=()=>crypto.randomUUID();


const wrap=fn=>(req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next);
function issueToken(u){return jwt.sign({sub:u.id,jti:uid()},SECRET,{expiresIn:"8h"});}
const auth=wrap(async(req,res,next)=>{
 const m=(req.get("authorization")||"").match(/^Bearer\s+(.+)$/i);
 if(!m)return res.status(401).json({message:"Authentication required"});
 try{
  const d=jwt.verify(m[1],SECRET);
  const revoked=await q("SELECT 1 FROM revoked_tokens WHERE jti=$1 AND expires_at>NOW()",[d.jti]);
  if(revoked.rowCount)return res.status(401).json({message:"Token revoked"});
  const r=await q("SELECT * FROM users WHERE id=$1",[d.sub]);
  if(!r.rowCount)return res.status(401).json({message:"Account not found"});
  req.user=r.rows[0];req.tokenJti=d.jti;req.tokenExpiry=d.exp;next();
 }catch{return res.status(401).json({message:"Invalid or expired token"});}
});
const adminOnly=(req,res,next)=>req.user.role==="admin"?next():res.status(403).json({message:"Admin permission required"});
async function getInventory(productId,variantId){
 const r=await q("SELECT * FROM products WHERE id=$1",[productId]);
 if(!r.rowCount)return null;
 const p=r.rows[0],v=variantId?(p.variants||[]).find(x=>x.id===variantId):null;
 if(variantId&&!v)return {missingVariant:true};
 return {product:p,variant:v,stock:v?Number(v.stock):p.stock,price:Number(v?.price??p.price)};
}
async function getCart(userId){
 const r=await q("SELECT c.product_id,c.variant_id,c.quantity,p.name,p.image,p.price,p.stock,p.variants FROM cart_items c JOIN products p ON p.id=c.product_id WHERE c.user_id=$1 ORDER BY c.created_at",[userId]);
 return r.rows.map(x=>{
  const v=x.variant_id?(x.variants||[]).find(z=>z.id===x.variant_id):null;
  const price=Number(v?.price??x.price);
  return {productId:x.product_id,variantId:x.variant_id||null,quantity:x.quantity,unitPrice:price,lineTotal:money(price*x.quantity),product:{id:x.product_id,name:x.name,image:x.image,stock:v?Number(v.stock):x.stock}};
 });
}
app.use(cors());app.use(express.json({limit:"10mb"}));app.use("/uploads",express.static(process.env.UPLOAD_DIR||"uploads"));

app.get("/api/health",wrap(async(_req,res)=>{await q("SELECT 1");res.json({status:"ok",database:"postgresql"});}));
app.post("/api/auth/signup",wrap(async(req,res)=>{
 const b=req.body||{};
 if(!isText(b.name)||!isEmail(b.email)||typeof b.password!=="string"||b.password.length<6)return res.status(400).json({message:"Name, valid email and password (6+ characters) are required"});
 const r=await q("INSERT INTO users(name,email,password_hash,role) VALUES($1,$2,$3,'customer') RETURNING *",[b.name.trim(),b.email.trim().toLowerCase(),await bcrypt.hash(b.password,12)]);
 res.status(201).json({user:userView(r.rows[0]),token:issueToken(r.rows[0])});
}));
app.post("/api/auth/login",wrap(async(req,res)=>{
 const r=await q("SELECT * FROM users WHERE email=$1",[String(req.body.email||"").trim().toLowerCase()]);
 if(!r.rowCount||!(await bcrypt.compare(req.body.password||"",r.rows[0].password_hash)))return res.status(401).json({message:"Email or password is incorrect"});
 res.json({user:userView(r.rows[0]),token:issueToken(r.rows[0])});
}));
app.post("/api/auth/logout",auth,wrap(async(req,res)=>{
 await q("INSERT INTO revoked_tokens(jti,expires_at) VALUES($1,to_timestamp($2)) ON CONFLICT DO NOTHING",[req.tokenJti,req.tokenExpiry]);res.json({message:"Logged out"});
}));
app.post("/api/auth/refresh-token",auth,wrap(async(req,res)=>{
 await q("INSERT INTO revoked_tokens(jti,expires_at) VALUES($1,to_timestamp($2)) ON CONFLICT DO NOTHING",[req.tokenJti,req.tokenExpiry]);res.json({token:issueToken(req.user)});
}));
app.get("/api/auth/profile",auth,(req,res)=>res.json({user:userView(req.user)}));

app.get("/api/products",wrap(async(req,res)=>{
 const where=[],params=[];
 if(req.query.category){params.push(String(req.query.category).toLowerCase());where.push("category=$"+params.length);}
 if(req.query.search){params.push("%"+req.query.search+"%");where.push("(name ILIKE $"+params.length+" OR description ILIKE $"+params.length+")");}
 if(req.query.minPrice!==undefined&&req.query.minPrice!==""){const n=Number(req.query.minPrice);if(Number.isFinite(n)){params.push(n);where.push("price >= $"+params.length);}}
 if(req.query.maxPrice!==undefined&&req.query.maxPrice!==""){const n=Number(req.query.maxPrice);if(Number.isFinite(n)){params.push(n);where.push("price <= $"+params.length);}}
 if(req.query.inStock==="true")where.push("stock>0");
 const clause=where.length?" WHERE "+where.join(" AND "):"";
 const total=Number((await q("SELECT COUNT(*) FROM products"+clause,params)).rows[0].count);
 const sortMap={featured:"is_featured DESC,created_at DESC",price_asc:"price ASC",price_desc:"price DESC",name_asc:"LOWER(name) ASC",newest:"created_at DESC"};
 const sort=sortMap[req.query.sort]||sortMap.featured;
 const page=Math.max(1,parseInt(req.query.page||"1",10)||1),pageSize=Math.min(40,Math.max(1,parseInt(req.query.pageSize||"24",10)||24));
 params.push(pageSize,(page-1)*pageSize);
 const r=await q("SELECT * FROM products"+clause+" ORDER BY "+sort+" LIMIT $"+(params.length-1)+" OFFSET $"+params.length,params);
 res.json({products:r.rows.map(productView),pagination:{page,pageSize,total,totalPages:Math.ceil(total/pageSize)}});
}));
app.get("/api/products/featured",wrap(async(_req,res)=>{const r=await q("SELECT * FROM products WHERE is_featured=true ORDER BY created_at DESC LIMIT 8");res.json({products:r.rows.map(productView)});}));
app.get("/api/products/recommendations",wrap(async(_req,res)=>{const r=await q("SELECT * FROM products ORDER BY is_featured DESC,created_at DESC LIMIT 4");res.json({products:r.rows.map(productView)});}));
app.get("/api/products/category/:category",wrap(async(req,res)=>{const r=await q("SELECT * FROM products WHERE LOWER(category)=LOWER($1) ORDER BY created_at DESC",[req.params.category]);res.json({products:r.rows.map(productView)});}));
app.get("/api/products/:id",wrap(async(req,res)=>{const r=await q("SELECT * FROM products WHERE id=$1",[req.params.id]);if(!r.rowCount)return res.status(404).json({message:"Product not found"});res.json({product:productView(r.rows[0])});}));

app.post("/api/products",auth,adminOnly,wrap(async(req,res)=>{
 const p=req.body||{};
 if(!isText(p.name)||!isText(p.description)||!isText(p.category)||!isText(p.image)||!Number.isFinite(Number(p.price))||Number(p.price)<0||!Number.isInteger(Number(p.stock))||Number(p.stock)<0||!Array.isArray(p.variants||[]))return res.status(400).json({message:"Invalid product data"});
 const r=await q("INSERT INTO products(name,description,price,stock,low_stock_threshold,image,category,variants) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *",[p.name.trim(),p.description.trim(),Number(p.price),Number(p.stock),Number(p.lowStockThreshold||0),p.image,p.category.toLowerCase(),JSON.stringify(p.variants||[])]);
 res.status(201).json({product:productView(r.rows[0])});
}));
app.put("/api/products/:id",auth,adminOnly,wrap(async(req,res)=>{
 const p=req.body||{};if(!isText(p.name)||!Number.isFinite(Number(p.price))||Number(p.price)<0||!Number.isInteger(Number(p.stock))||Number(p.stock)<0)return res.status(400).json({message:"Invalid product data"});
 const r=await q("UPDATE products SET name=$2,description=COALESCE($3,description),price=$4,stock=$5,low_stock_threshold=COALESCE($6,low_stock_threshold),image=COALESCE($7,image),category=COALESCE($8,category),variants=COALESCE($9::jsonb,variants) WHERE id=$1 RETURNING *",[req.params.id,p.name.trim(),p.description,Number(p.price),Number(p.stock),p.lowStockThreshold,p.image,p.category,Array.isArray(p.variants)?JSON.stringify(p.variants):null]);
 if(!r.rowCount)return res.status(404).json({message:"Product not found"});res.json({product:productView(r.rows[0])});
}));
app.patch("/api/products/:id/feature",auth,adminOnly,wrap(async(req,res)=>{
 const r=await q("UPDATE products SET is_featured=$2 WHERE id=$1 RETURNING *",[req.params.id,!!req.body.featured]);
 if(!r.rowCount)return res.status(404).json({message:"Product not found"});res.json({product:productView(r.rows[0])});
}));
app.delete("/api/products/:id",auth,adminOnly,wrap(async(req,res)=>{const r=await q("DELETE FROM products WHERE id=$1 RETURNING id",[req.params.id]);if(!r.rowCount)return res.status(404).json({message:"Product not found"});res.status(204).end();}));

app.get("/api/cart",auth,wrap(async(req,res)=>res.json({items:await getCart(req.user.id)})));
app.post("/api/cart",auth,wrap(async(req,res)=>{
 const b=req.body||{},quantity=Number(b.quantity??1),variantId=b.variantId||"";
 if(!Number.isInteger(quantity)||quantity<1)return res.status(400).json({message:"Quantity must be a positive integer"});
 const inv=await getInventory(b.productId,variantId);if(!inv)return res.status(404).json({message:"Product not found"});if(inv.missingVariant)return res.status(404).json({message:"Variant not found"});
 const old=await q("SELECT quantity FROM cart_items WHERE user_id=$1 AND product_id=$2 AND variant_id=$3",[req.user.id,b.productId,variantId]);
 const next=quantity+Number(old.rows[0]?.quantity||0);if(next>inv.stock)return res.status(400).json({message:"Requested quantity exceeds stock"});
 await q("INSERT INTO cart_items(user_id,product_id,variant_id,quantity) VALUES($1,$2,$3,$4) ON CONFLICT(user_id,product_id,variant_id) DO UPDATE SET quantity=EXCLUDED.quantity",[req.user.id,b.productId,variantId,next]);
 res.status(201).json({items:await getCart(req.user.id)});
}));
app.put("/api/cart",auth,wrap(async(req,res)=>{
 const b=req.body||{},quantity=Number(b.quantity),variantId=b.variantId||"";
 if(!Number.isInteger(quantity)||quantity<1)return res.status(400).json({message:"Quantity must be a positive integer"});
 const inv=await getInventory(b.productId,variantId);if(!inv)return res.status(404).json({message:"Product not found"});if(quantity>inv.stock)return res.status(400).json({message:"Requested quantity exceeds stock"});
 const r=await q("UPDATE cart_items SET quantity=$4 WHERE user_id=$1 AND product_id=$2 AND variant_id=$3 RETURNING product_id",[req.user.id,b.productId,variantId,quantity]);
 if(!r.rowCount)return res.status(404).json({message:"Cart item not found"});res.json({items:await getCart(req.user.id)});
}));
app.delete("/api/cart/:productId",auth,wrap(async(req,res)=>{await q("DELETE FROM cart_items WHERE user_id=$1 AND product_id=$2",[req.user.id,req.params.productId]);res.json({items:await getCart(req.user.id)});}));

app.get("/api/account/profile",auth,(req,res)=>res.json({user:userView(req.user)}));
app.put("/api/account/profile",auth,wrap(async(req,res)=>{if(!isText(req.body.name))return res.status(400).json({message:"Name is required"});const r=await q("UPDATE users SET name=$2 WHERE id=$1 RETURNING *",[req.user.id,req.body.name.trim()]);res.json({user:userView(r.rows[0])});}));
app.patch("/api/account/profile",auth,wrap(async(req,res)=>{if(!isText(req.body.name))return res.status(400).json({message:"Name is required"});const r=await q("UPDATE users SET name=$2 WHERE id=$1 RETURNING *",[req.user.id,req.body.name.trim()]);res.json({user:userView(r.rows[0])});}));
app.get("/api/account/addresses",auth,(req,res)=>res.json({addresses:req.user.addresses||[]}));
app.post("/api/account/addresses",auth,wrap(async(req,res)=>{
 const a=req.body||{};if(!validAddress(a))return res.status(400).json({message:"Address fields are incomplete"});
 const address={id:uid(),...a,isDefault:!(req.user.addresses||[]).length},next=[...(req.user.addresses||[]),address];
 const r=await q("UPDATE users SET addresses=$2 WHERE id=$1 RETURNING addresses",[req.user.id,JSON.stringify(next)]);res.status(201).json({addresses:r.rows[0].addresses});
}));
app.delete("/api/account/addresses/:id",auth,wrap(async(req,res)=>{
 const next=(req.user.addresses||[]).filter(a=>a.id!==req.params.id);if(next.length===(req.user.addresses||[]).length)return res.status(404).json({message:"Address not found"});
 const r=await q("UPDATE users SET addresses=$2 WHERE id=$1 RETURNING addresses",[req.user.id,JSON.stringify(next)]);res.json({addresses:r.rows[0].addresses});
}));
app.get("/api/account/wishlist",auth,wrap(async(req,res)=>{const r=await q("SELECT p.* FROM wishlist w JOIN products p ON p.id=w.product_id WHERE w.user_id=$1 ORDER BY w.created_at DESC",[req.user.id]);res.json({products:r.rows.map(productView)});}));
app.patch("/api/account/wishlist/:productId",auth,wrap(async(req,res)=>{
 const p=await q("SELECT id FROM products WHERE id=$1",[req.params.productId]);if(!p.rowCount)return res.status(404).json({message:"Product not found"});
 const old=await q("SELECT 1 FROM wishlist WHERE user_id=$1 AND product_id=$2",[req.user.id,req.params.productId]);
 if(old.rowCount)await q("DELETE FROM wishlist WHERE user_id=$1 AND product_id=$2",[req.user.id,req.params.productId]);
 else await q("INSERT INTO wishlist(user_id,product_id) VALUES($1,$2)",[req.user.id,req.params.productId]);
 res.json({wishlisted:!old.rowCount});
}));
app.post("/api/coupons/validate",auth,wrap(async(req,res)=>{
 const code=String(req.body.code||"").trim().toUpperCase();
 const r=await q("SELECT code,discount_percentage FROM coupons WHERE code=$1 AND is_active=true AND expires_at>NOW() AND (user_id=$2 OR user_id IS NULL)",[code,req.user.id]);
 if(!r.rowCount)return res.status(400).json({message:"Coupon is invalid or not assigned to this account"});
 res.json({valid:true,code:r.rows[0].code,discountPercentage:r.rows[0].discount_percentage});
}));

app.post("/api/payments/create-checkout-session",auth,wrap(async(req,res)=>{
 const items=await getCart(req.user.id);
 if(!items.length)return res.status(400).json({message:"Cart is empty"});
 if(!validAddress(req.body.shippingAddress))return res.status(400).json({message:"A complete shipping address is required"});

 let subtotal=items.reduce((sum,item)=>sum+item.lineTotal,0),discount=0,coupon=null;
 if(req.body.couponCode){
  const c=await q("SELECT code,discount_percentage FROM coupons WHERE code=$1 AND is_active=true AND expires_at>NOW() AND (user_id=$2 OR user_id IS NULL)",[String(req.body.couponCode).toUpperCase(),req.user.id]);
  if(!c.rowCount)return res.status(400).json({message:"Coupon invalid for this account"});
  discount=c.rows[0].discount_percentage;
  coupon=c.rows[0].code;
 }

 const total=money(subtotal*(100-discount)/100);
 const orderId=uid();
 const client=await pool.connect();

 try{
  await client.query("BEGIN");

  await client.query(
   "INSERT INTO orders(id,user_id,items,total_amount,status,payment_status,shipping_address) VALUES($1,$2,$3,$4,'processing','pending',$5)",
   [orderId,req.user.id,JSON.stringify(items),total,JSON.stringify(req.body.shippingAddress)]
  );

  const session=await client.query(
   "INSERT INTO checkout_sessions(user_id,items,total_amount,shipping_address,coupon_code,order_id,status) VALUES($1,$2,$3,$4,$5,$6,'awaiting_payment') RETURNING id",
   [req.user.id,JSON.stringify(items),total,JSON.stringify(req.body.shippingAddress),coupon,orderId]
  );

  await client.query("DELETE FROM cart_items WHERE user_id=$1",[req.user.id]);
  await client.query(
   "INSERT INTO notifications(user_id,title,message) VALUES($1,'Đơn hàng chờ thanh toán','Đơn hàng của bạn đang chờ xác nhận chuyển khoản.')",
   [req.user.id]
  );

  await client.query("COMMIT");
  res.status(201).json({
   sessionId:session.rows[0].id,
   orderId,
   paymentMode:"manual_qr",
   paymentStatus:"pending",
   subtotal,
   discountPercentage:discount,
   totalAmount:total
  });
 }catch(e){
  await client.query("ROLLBACK");
  throw e;
 }finally{
  client.release();
 }
}));

app.post("/api/payments/checkout-success",auth,wrap(async(req,res)=>{
 const r=await q(
  "SELECT order_id FROM checkout_sessions WHERE id=$1 AND user_id=$2",
  [req.body.sessionId,req.user.id]
 );
 if(!r.rowCount)return res.status(404).json({message:"Checkout session not found"});
 if(!r.rows[0].order_id)return res.status(400).json({message:"Order has not been created"});
 res.status(410).json({
  message:"Thanh toán cần được quản trị viên xác nhận sau khi kiểm tra giao dịch ngân hàng."
 });
}));

app.patch("/api/orders/:id/payment-confirm",auth,adminOnly,wrap(async(req,res)=>{
 const client=await pool.connect();

 try{
  await client.query("BEGIN");

  const result=await client.query(
   "SELECT * FROM orders WHERE id=$1 FOR UPDATE",
   [req.params.id]
  );

  if(!result.rowCount){
   await client.query("ROLLBACK");
   return res.status(404).json({message:"Order not found"});
  }

  const order=result.rows[0];

  if(order.payment_status==="paid"||order.payment_status==="simulated"){
   await client.query("COMMIT");
   return res.json({success:true,alreadyConfirmed:true,order:orderView(order)});
  }

  if(order.payment_status!=="pending"||["cancelled","refunded"].includes(order.status)){
   await client.query("ROLLBACK");
   return res.status(400).json({message:"Order cannot be confirmed"});
  }

  for(const item of order.items){
   const productResult=await client.query(
    "SELECT * FROM products WHERE id=$1 FOR UPDATE",
    [item.productId]
   );

   if(!productResult.rowCount){
    await client.query("ROLLBACK");
    return res.status(400).json({message:"Product not found"});
   }

   const product=productResult.rows[0];

   if(item.variantId){
    const variants=product.variants||[];
    const variant=variants.find(v=>v.id===item.variantId);

    if(!variant||Number(variant.stock)<item.quantity){
     await client.query("ROLLBACK");
     return res.status(400).json({message:"Insufficient variant stock"});
    }

    const updated=variants.map(v=>
     v.id===item.variantId
      ? {...v,stock:Number(v.stock)-item.quantity}
      : v
    );

    await client.query(
     "UPDATE products SET variants=$2 WHERE id=$1",
     [product.id,JSON.stringify(updated)]
    );
   }else{
    if(Number(product.stock)<item.quantity){
     await client.query("ROLLBACK");
     return res.status(400).json({message:"Insufficient stock"});
    }

    await client.query(
     "UPDATE products SET stock=stock-$2 WHERE id=$1",
     [product.id,item.quantity]
    );
   }
  }

  const updatedOrder=await client.query(
   "UPDATE orders SET payment_status='paid' WHERE id=$1 RETURNING *",
   [order.id]
  );

  await client.query(
   "UPDATE checkout_sessions SET status='confirmed' WHERE order_id=$1",
   [order.id]
  );

  await client.query(
   "INSERT INTO notifications(user_id,title,message) VALUES($1,'Thanh toán thành công','Đơn hàng của bạn đã được xác nhận thanh toán.')",
   [order.user_id]
  );

  await client.query("COMMIT");
  res.json({success:true,order:orderView(updatedOrder.rows[0])});
 }catch(e){
  await client.query("ROLLBACK");
  throw e;
 }finally{
  client.release();
 }
}));

app.get("/api/orders",auth,wrap(async(req,res)=>{const r=await q("SELECT * FROM orders WHERE user_id=$1 ORDER BY created_at DESC",[req.user.id]);res.json({orders:r.rows.map(orderView)});}));
app.get("/api/orders/admin",auth,adminOnly,wrap(async(_req,res)=>{const r=await q("SELECT * FROM orders ORDER BY created_at DESC");res.json({orders:r.rows.map(orderView)});}));
app.get("/api/orders/:id",auth,wrap(async(req,res)=>{
 const r=await q("SELECT * FROM orders WHERE id=$1",[req.params.id]);if(!r.rowCount)return res.status(404).json({message:"Order not found"});
 if(r.rows[0].user_id!==req.user.id&&req.user.role!=="admin")return res.status(404).json({message:"Order not found"});
 res.json({order:orderView(r.rows[0])});
}));
app.post("/api/orders/:id/cancel",auth,wrap(async(req,res)=>{
 const client=await pool.connect();
 try{
  await client.query("BEGIN");const r=await client.query("SELECT * FROM orders WHERE id=$1 FOR UPDATE",[req.params.id]);
  if(!r.rowCount){await client.query("ROLLBACK");return res.status(404).json({message:"Order not found"});}
  const o=r.rows[0];if(o.user_id!==req.user.id){await client.query("ROLLBACK");return res.status(404).json({message:"Order not found"});}
  if(o.status!=="processing"){await client.query("ROLLBACK");return res.status(400).json({message:"Only processing orders can be cancelled"});}
  if(o.payment_status!=="pending"){
  for(const item of o.items){
   const pr=await client.query("SELECT * FROM products WHERE id=$1 FOR UPDATE",[item.productId]);if(!pr.rowCount)continue;
   const p=pr.rows[0];
   if(item.variantId){const vs=(p.variants||[]).map(v=>v.id===item.variantId?{...v,stock:Number(v.stock)+item.quantity}:v);await client.query("UPDATE products SET variants=$2 WHERE id=$1",[p.id,JSON.stringify(vs)]);}
   else await client.query("UPDATE products SET stock=stock+$2 WHERE id=$1",[p.id,item.quantity]);
  }
  }
  const updated=await client.query("UPDATE orders SET status='cancelled' WHERE id=$1 RETURNING *",[o.id]);
  await client.query("COMMIT");res.json({order:orderView(updated.rows[0])});
 }catch(e){await client.query("ROLLBACK");throw e;}finally{client.release();}
}));
app.patch("/api/orders/:id/status",auth,adminOnly,wrap(async(req,res)=>{
 const allowed={processing:["shipped","cancelled"],shipped:["delivered"],delivered:["refunded"]};
 const old=await q("SELECT status,payment_status FROM orders WHERE id=$1",[req.params.id]);
 if(!old.rowCount)return res.status(404).json({message:"Order not found"});
 if(!(allowed[old.rows[0].status]||[]).includes(req.body.status))return res.status(400).json({message:"Invalid status transition"});
 if(req.body.status==="shipped"&&old.rows[0].payment_status==="pending")return res.status(400).json({message:"Order payment has not been confirmed"});
 const r=await q("UPDATE orders SET status=$2,tracking_number=COALESCE($3,tracking_number),carrier=COALESCE($4,carrier) WHERE id=$1 RETURNING *",[req.params.id,req.body.status,req.body.trackingNumber,req.body.carrier]);
 res.json({order:orderView(r.rows[0])});
}));

app.get("/api/reviews/:productId",wrap(async(req,res)=>{
 const r=await q("SELECT r.*,u.name AS reviewer_name FROM reviews r JOIN users u ON u.id=r.user_id WHERE r.product_id=$1 AND r.status='approved' ORDER BY r.created_at DESC",[req.params.productId]);
 const reviews=r.rows.map(x=>({id:x.id,rating:x.rating,title:x.title,comment:x.comment,userName:x.reviewer_name,status:x.status}));
 const average=reviews.length?reviews.reduce((s,x)=>s+x.rating,0)/reviews.length:0;res.json({reviews,average});
}));
app.get("/api/account/reviews/:productId",auth,wrap(async(req,res)=>{const r=await q("SELECT * FROM reviews WHERE product_id=$1 AND user_id=$2",[req.params.productId,req.user.id]);res.json({reviews:r.rows});}));
app.post("/api/account/reviews/:productId",auth,wrap(async(req,res)=>{
 const rating=Number(req.body.rating);if(!Number.isInteger(rating)||rating<1||rating>5||!isText(req.body.comment))return res.status(400).json({message:"Rating 1-5 and comment are required"});
 const p=await q("SELECT id FROM products WHERE id=$1",[req.params.productId]);if(!p.rowCount)return res.status(404).json({message:"Product not found"});
 const os=await q("SELECT items FROM orders WHERE user_id=$1 AND status NOT IN ('cancelled','refunded')",[req.user.id]);
 const purchased=os.rows.some(o=>o.items.some(i=>i.productId===req.params.productId));if(!purchased)return res.status(403).json({message:"A valid purchase is required"});
 const r=await q("INSERT INTO reviews(product_id,user_id,rating,title,comment,status) VALUES($1,$2,$3,$4,$5,'pending') RETURNING *",[req.params.productId,req.user.id,rating,req.body.title||"",req.body.comment.trim()]);
 res.status(201).json({review:r.rows[0]});
}));
app.get("/api/reviews",auth,adminOnly,wrap(async(_req,res)=>{const r=await q("SELECT r.*,u.name AS reviewer_name,p.name AS product_name FROM reviews r JOIN users u ON u.id=r.user_id JOIN products p ON p.id=r.product_id ORDER BY r.created_at DESC");res.json({reviews:r.rows});}));
app.patch("/api/reviews/:id",auth,adminOnly,wrap(async(req,res)=>{
 if(!["pending","approved","rejected"].includes(req.body.status))return res.status(400).json({message:"Invalid review status"});
 const r=await q("UPDATE reviews SET status=$2 WHERE id=$1 RETURNING *",[req.params.id,req.body.status]);if(!r.rowCount)return res.status(404).json({message:"Review not found"});res.json({review:r.rows[0]});
}));
app.delete("/api/reviews/:id",auth,adminOnly,wrap(async(req,res)=>{const r=await q("DELETE FROM reviews WHERE id=$1 RETURNING id",[req.params.id]);if(!r.rowCount)return res.status(404).json({message:"Review not found"});res.json({success:true});}));
app.get("/api/questions/:productId",wrap(async(req,res)=>{const r=await q("SELECT q.*,u.name AS user_name FROM questions q JOIN users u ON u.id=q.user_id WHERE q.product_id=$1 ORDER BY q.created_at DESC",[req.params.productId]);res.json({questions:r.rows.map(x=>({id:x.id,question:x.question,answer:x.answer,userName:x.user_name,createdAt:x.created_at}))});}));
app.post("/api/questions/:productId",auth,wrap(async(req,res)=>{
 if(!isText(req.body.question))return res.status(400).json({message:"Question is required"});
 const p=await q("SELECT id FROM products WHERE id=$1",[req.params.productId]);if(!p.rowCount)return res.status(404).json({message:"Product not found"});
 const r=await q("INSERT INTO questions(product_id,user_id,question) VALUES($1,$2,$3) RETURNING *",[req.params.productId,req.user.id,req.body.question.trim()]);res.status(201).json({question:r.rows[0]});
}));
app.patch("/api/questions/:id/answer",auth,adminOnly,wrap(async(req,res)=>{
 if(!isText(req.body.answer))return res.status(400).json({message:"Answer is required"});
 const r=await q("UPDATE questions SET answer=$2,answered_at=NOW() WHERE id=$1 RETURNING *",[req.params.id,req.body.answer.trim()]);if(!r.rowCount)return res.status(404).json({message:"Question not found"});res.json({question:r.rows[0]});
}));

app.post("/api/support/contact",wrap(async(req,res)=>{
 const b=req.body||{};if(!isText(b.name)||!isEmail(b.email)||!isText(b.subject)||!isText(b.message))return res.status(400).json({message:"All contact fields are required"});
 const r=await q("INSERT INTO contacts(name,email,subject,message) VALUES($1,$2,$3,$4) RETURNING id",[b.name.trim(),b.email.toLowerCase(),b.subject.trim(),b.message.trim()]);
 res.status(201).json({contactId:r.rows[0].id,message:"Contact received"});
}));
app.get("/api/support/contact",auth,adminOnly,wrap(async(_req,res)=>{const r=await q("SELECT * FROM contacts ORDER BY created_at DESC");res.json({contacts:r.rows});}));
app.patch("/api/support/contact/:id",auth,adminOnly,wrap(async(req,res)=>{
 if(!["new","in_progress","resolved"].includes(req.body.status))return res.status(400).json({message:"Invalid contact status"});
 const r=await q("UPDATE contacts SET status=$2 WHERE id=$1 RETURNING *",[req.params.id,req.body.status]);if(!r.rowCount)return res.status(404).json({message:"Contact not found"});res.json({contact:r.rows[0]});
}));
app.post("/api/support/subscribe",wrap(async(req,res)=>{
 const e=String(req.body.email||"").trim().toLowerCase();if(!isEmail(e))return res.status(400).json({message:"Valid email is required"});
 const r=await q("INSERT INTO subscribers(email,status) VALUES($1,'subscribed') ON CONFLICT(email) DO UPDATE SET status='subscribed' RETURNING *",[e]);res.status(201).json({subscriber:r.rows[0],message:"Subscribed"});
}));
app.get("/api/support/unsubscribe",wrap(async(req,res)=>{
 const e=String(req.query.email||"").trim().toLowerCase();const r=await q("UPDATE subscribers SET status='unsubscribed' WHERE email=$1 RETURNING *",[e]);
 if(!r.rowCount)return res.status(404).json({message:"Subscriber not found"});res.json({message:"Unsubscribed"});
}));
app.get("/api/support/subscribers",auth,adminOnly,wrap(async(_req,res)=>{const r=await q("SELECT * FROM subscribers ORDER BY created_at DESC");res.json({subscribers:r.rows});}));
app.post("/api/support/newsletter/send",auth,adminOnly,wrap(async(req,res)=>{
 if(!isText(req.body.subject)||!isText(req.body.html))return res.status(400).json({message:"Subject and HTML content are required"});
 const count=Number((await q("SELECT COUNT(*) FROM subscribers WHERE status='subscribed'")).rows[0].count);
 const r=await q("INSERT INTO newsletters(subject,html,recipient_count) VALUES($1,$2,$3) RETURNING id",[req.body.subject.trim(),req.body.html,count]);
 res.status(201).json({newsletterId:r.rows[0].id,recipientCount:count,message:"Campaign saved. No email was sent."});
}));
app.get("/api/analytics",auth,adminOnly,wrap(async(_req,res)=>{
 const a=await Promise.all([
  q("SELECT COUNT(*) FROM users WHERE role='customer'"),q("SELECT COUNT(*) FROM products"),
  q("SELECT COUNT(*) FROM orders WHERE status NOT IN ('cancelled','refunded')"),
  q("SELECT COALESCE(SUM(total_amount),0) total FROM orders WHERE status NOT IN ('cancelled','refunded')")
 ]);
 res.json({analyticsData:{users:Number(a[0].rows[0].count),products:Number(a[1].rows[0].count),orders:Number(a[2].rows[0].count),revenue:Number(a[3].rows[0].total)}});
}));
app.get("/api/account/admin/customers",auth,adminOnly,wrap(async(_req,res)=>{const r=await q("SELECT id,name,email,role,created_at FROM users WHERE role='customer' ORDER BY created_at DESC");res.json({customers:r.rows});}));
app.get("/api/notifications",auth,wrap(async(req,res)=>{const r=await q("SELECT * FROM notifications WHERE user_id=$1 ORDER BY created_at DESC",[req.user.id]);res.json({notifications:r.rows,unread:r.rows.filter(x=>!x.read).length});}));
app.patch("/api/notifications/:id/read",auth,wrap(async(req,res)=>{const r=await q("UPDATE notifications SET read=true WHERE id=$1 AND user_id=$2 RETURNING *",[req.params.id,req.user.id]);if(!r.rowCount)return res.status(404).json({message:"Notification not found"});res.json({notification:r.rows[0]});}));
app.patch("/api/notifications/read-all",auth,wrap(async(req,res)=>{await q("UPDATE notifications SET read=true WHERE user_id=$1",[req.user.id]);res.json({success:true});}));

// ===== ADMIN: CATEGORIES =====
app.get("/api/admin/categories",auth,adminOnly,wrap(async(_req,res)=>{
 const r=await q("SELECT * FROM categories ORDER BY created_at DESC");
 res.json({categories:r.rows});
}));

app.post("/api/admin/categories",auth,adminOnly,wrap(async(req,res)=>{
 const b=req.body||{};
 const slug=String(b.slug||"").trim().toLowerCase();
 const name=String(b.name||"").trim();
 const description=String(b.description||"").trim();
 if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||!isText(name))
  return res.status(400).json({message:"Danh mục cần slug hợp lệ và tên không được để trống"});
 const r=await q(
  "INSERT INTO categories(slug,name,description) VALUES($1,$2,$3) RETURNING *",
  [slug,name,description]
 );
 await q(
  "INSERT INTO admin_audit_logs(admin_id,action,entity_type,entity_id,details) VALUES($1,$2,$3,$4,$5)",
  [req.user.id,"create","category",r.rows[0].id,JSON.stringify({slug,name})]
 );
 res.status(201).json({category:r.rows[0]});
}));

app.patch("/api/admin/categories/:id",auth,adminOnly,wrap(async(req,res)=>{
 const b=req.body||{};
 if(b.name!==undefined&&!isText(b.name))
  return res.status(400).json({message:"Tên danh mục không hợp lệ"});
 if(b.description!==undefined&&typeof b.description!=="string")
  return res.status(400).json({message:"Mô tả không hợp lệ"});
 if(b.is_active!==undefined&&typeof b.is_active!=="boolean")
  return res.status(400).json({message:"Trạng thái không hợp lệ"});
 const r=await q(
  `UPDATE categories
   SET name=COALESCE($2,name),
       description=COALESCE($3,description),
       is_active=COALESCE($4,is_active),
       updated_at=NOW()
   WHERE id=$1 RETURNING *`,
  [req.params.id,b.name?.trim()??null,b.description??null,b.is_active??null]
 );
 if(!r.rowCount)return res.status(404).json({message:"Category not found"});
 await q(
  "INSERT INTO admin_audit_logs(admin_id,action,entity_type,entity_id,details) VALUES($1,$2,$3,$4,$5)",
  [req.user.id,"update","category",req.params.id,JSON.stringify(b)]
 );
 res.json({category:r.rows[0]});
}));

app.delete("/api/admin/categories/:id",auth,adminOnly,wrap(async(req,res)=>{
 const r=await q(
  "UPDATE categories SET is_active=false,updated_at=NOW() WHERE id=$1 RETURNING *",
  [req.params.id]
 );
 if(!r.rowCount)return res.status(404).json({message:"Category not found"});
 await q(
  "INSERT INTO admin_audit_logs(admin_id,action,entity_type,entity_id) VALUES($1,$2,$3,$4)",
  [req.user.id,"deactivate","category",req.params.id]
 );
 res.json({success:true,message:"Danh mục đã được ẩn"});
}));

// ===== ADMIN: COUPONS =====
app.get("/api/admin/coupons",auth,adminOnly,wrap(async(_req,res)=>{
 const r=await q(
  `SELECT c.*,u.email AS assigned_email
   FROM coupons c LEFT JOIN users u ON u.id=c.user_id
   ORDER BY c.expires_at DESC`
 );
 res.json({coupons:r.rows});
}));

app.post("/api/admin/coupons",auth,adminOnly,wrap(async(req,res)=>{
 const b=req.body||{};
 const code=String(b.code||"").trim().toUpperCase();
 const discount=Number(b.discountPercentage);
 const expiresAt=b.expiresAt;
 const userId=b.userId||null;
 if(!/^[A-Z0-9_-]{3,40}$/.test(code)||
    !Number.isInteger(discount)||discount<1||discount>100||
    !expiresAt||!Number.isFinite(Date.parse(expiresAt))||
    Date.parse(expiresAt)<=Date.now())
  return res.status(400).json({message:"Thông tin mã giảm giá không hợp lệ"});
 const r=await q(
  `INSERT INTO coupons(code,discount_percentage,expires_at,user_id)
   VALUES($1,$2,$3,$4) RETURNING *`,
  [code,discount,new Date(expiresAt).toISOString(),userId]
 );
 await q(
  "INSERT INTO admin_audit_logs(admin_id,action,entity_type,entity_id,details) VALUES($1,$2,$3,$4,$5)",
  [req.user.id,"create","coupon",r.rows[0].id,JSON.stringify({code,discountPercentage:discount})]
 );
 res.status(201).json({coupon:r.rows[0]});
}));

app.patch("/api/admin/coupons/:id",auth,adminOnly,wrap(async(req,res)=>{
 const b=req.body||{};
 const discount=b.discountPercentage===undefined?null:Number(b.discountPercentage);
 const expiresAt=b.expiresAt===undefined?null:b.expiresAt;
 const active=b.isActive===undefined?null:b.isActive;
 if(discount!==null&&(!Number.isInteger(discount)||discount<1||discount>100))
  return res.status(400).json({message:"Phần trăm giảm giá phải từ 1 đến 100"});
 if(expiresAt!==null&&(!Number.isFinite(Date.parse(expiresAt))))
  return res.status(400).json({message:"Ngày hết hạn không hợp lệ"});
 if(active!==null&&typeof active!=="boolean")
  return res.status(400).json({message:"Trạng thái mã giảm giá không hợp lệ"});
 const r=await q(
  `UPDATE coupons
   SET discount_percentage=COALESCE($2,discount_percentage),
       expires_at=COALESCE($3,expires_at),
       is_active=COALESCE($4,is_active)
   WHERE id=$1 RETURNING *`,
  [req.params.id,discount,expiresAt?new Date(expiresAt).toISOString():null,active]
 );
 if(!r.rowCount)return res.status(404).json({message:"Coupon not found"});
 await q(
  "INSERT INTO admin_audit_logs(admin_id,action,entity_type,entity_id,details) VALUES($1,$2,$3,$4,$5)",
  [req.user.id,"update","coupon",req.params.id,JSON.stringify(b)]
 );
 res.json({coupon:r.rows[0]});
}));

app.delete("/api/admin/coupons/:id",auth,adminOnly,wrap(async(req,res)=>{
 const r=await q("DELETE FROM coupons WHERE id=$1 RETURNING id",[req.params.id]);
 if(!r.rowCount)return res.status(404).json({message:"Coupon not found"});
 await q(
  "INSERT INTO admin_audit_logs(admin_id,action,entity_type,entity_id) VALUES($1,$2,$3,$4)",
  [req.user.id,"delete","coupon",req.params.id]
 );
 res.json({success:true});
}));

// ===== ADMIN: CUSTOMER QUESTIONS =====
app.get("/api/admin/questions",auth,adminOnly,wrap(async(_req,res)=>{
 const r=await q(
  `SELECT q.*,u.name AS user_name,u.email AS user_email,p.name AS product_name
   FROM questions q
   JOIN users u ON u.id=q.user_id
   JOIN products p ON p.id=q.product_id
   ORDER BY q.created_at DESC`
 );
 res.json({questions:r.rows});
}));

app.use("/api",(req,res)=>res.status(404).json({message:"API route not found"}));
app.use((err,_req,res,_next)=>{console.error(err);const status=err.code==="23505"?409:err.code==="23503"?400:500;res.status(status).json({message:status===409?"This record already exists":err.message||"Internal server error"});});

async function start(){
 await runMigrations(pool);
 const email=String(process.env.ADMIN_EMAIL||"admin@thread.local").toLowerCase(),password=process.env.ADMIN_PASSWORD||"Admin123!";
 const existing=await q("SELECT id FROM users WHERE email=$1",[email]);
 if(!existing.rowCount)await q("INSERT INTO users(name,email,password_hash,role) VALUES('Thread Theory Admin',$1,$2,'admin')",[email,await bcrypt.hash(password,12)]);
 app.listen(PORT,"0.0.0.0",()=>console.log("Thread Theory API listening on port "+PORT));
}
start().catch(error=>{console.error("API startup failed",error);process.exit(1);});
