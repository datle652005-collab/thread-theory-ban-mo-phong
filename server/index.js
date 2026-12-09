import express from 'express';import cors from 'cors';import bcrypt from 'bcryptjs';import jwt from 'jsonwebtoken';import {Pool} from 'pg';
const app=express();app.use(cors());app.use(express.json());const PORT=process.env.PORT||5011,SECRET=process.env.JWT_SECRET||'thread-theory-local-secret';
let users=[{id:'u-admin-demo',name:'Demo Admin',email:(process.env.ADMIN_EMAIL||'admin@thread.local').toLowerCase(),password:await bcrypt.hash(process.env.ADMIN_PASSWORD||'Admin123!',10),role:'admin'}],products=[
{id:'p100',name:'Essential Logo Tee',category:'T-Shirts',price:390000,stock:30,featured:true,description:'Áo thun cotton tối giản.'},
{id:'p101',name:'Heavyweight Boxy Tee',category:'T-Shirts',price:490000,stock:24,featured:true},
{id:'p102',name:'Classic Pullover Hoodie',category:'Hoodies',price:890000,stock:18,featured:true},
{id:'p103',name:'Everyday Zip Hoodie',category:'Hoodies',price:990000,stock:12,featured:false},
{id:'p104',name:'Canvas Tote Bag',category:'Accessories',price:250000,stock:40,featured:true},
{id:'p105',name:'Logo Cap',category:'Accessories',price:320000,stock:20,featured:false},
{id:'p106',name:'Relaxed Fit Tee',category:'T-Shirts',price:420000,stock:15,featured:false},
{id:'p107',name:'Studio Hoodie',category:'Hoodies',price:950000,stock:10,featured:false}];
let carts={},orders=[],revoked=new Set(),contacts=[],subscribers=[],questions=[],reviews=[],coupons=[{code:'WELCOME10',percent:10,active:true}],addresses={};
const pool=process.env.DATABASE_URL?new Pool({connectionString:process.env.DATABASE_URL}):null;
if(pool){try{await pool.query('select 1');console.log('PostgreSQL connected')}catch(e){console.error('PostgreSQL connection failed:',e.message);process.exit(1)}}
const auth=(req,res,next)=>{try{const t=(req.headers.authorization||'').replace(/^Bearer /,'');if(!t)throw 0;const d=jwt.verify(t,SECRET);if(revoked.has(t))throw 0;req.user=users.find(u=>u.id===d.id);if(!req.user)throw 0;next()}catch{res.status(401).json({message:'Unauthorized'})}};
const admin=(req,res,next)=>req.user?.role==='admin'?next():res.status(403).json({message:'Forbidden'});
const safe=u=>({id:u.id,name:u.name,email:u.email,role:u.role});
const token=u=>jwt.sign({id:u.id},SECRET,{expiresIn:'8h'});
app.get('/api/health',(_,res)=>res.json({status:'ok',database:pool?'postgresql':'memory-demo'}));
app.post('/api/auth/signup',async(req,res)=>{const{name,email,password}=req.body||{};if(!name||!/^\S+@\S+\.\S+$/.test(email||'')||(password||'').length<6)return res.status(400).json({message:'Invalid signup data'});const e=email.toLowerCase();if(users.some(u=>u.email===e))return res.status(409).json({message:'Email already exists'});const u={id:'u'+Date.now(),name,email:e,password:await bcrypt.hash(password,10),role:'customer'};users.push(u);res.status(201).json({user:safe(u),token:token(u)})});
app.post('/api/auth/login',async(req,res)=>{const u=users.find(x=>x.email===(req.body.email||'').toLowerCase());if(!u||!await bcrypt.compare(req.body.password||'',u.password))return res.status(401).json({message:'Invalid credentials'});res.json({user:safe(u),token:token(u)})});
app.post('/api/auth/logout',auth,(req,res)=>{revoked.add((req.headers.authorization||'').slice(7));res.json({message:'Logged out'})});
app.post('/api/auth/refresh-token',auth,(req,res)=>res.json({token:token(req.user)}));
app.get('/api/auth/profile',auth,(req,res)=>res.json({user:safe(req.user)}));
app.get('/api/products',(req,res)=>{let a=[...products];if(req.query.search)a=a.filter(p=>p.name.toLowerCase().includes(req.query.search.toLowerCase()));if(req.query.category)a=a.filter(p=>p.category===req.query.category);res.json({products:a})});
app.get('/api/products/featured',(_,res)=>res.json({products:products.filter(p=>p.featured)}));app.get('/api/products/recommendations',(_,res)=>res.json({products:products.slice(0,4)}));
app.get('/api/products/category/:category',(req,res)=>res.json({products:products.filter(p=>p.category.toLowerCase()===req.params.category.toLowerCase())}));
app.get('/api/products/:id',(req,res)=>{const p=products.find(x=>x.id===req.params.id);p?res.json({product:p}):res.status(404).json({message:'Product not found'})});
app.post('/api/products',auth,admin,(req,res)=>{const{name,price,stock=0,category='T-Shirts'}=req.body;if(!name||!Number.isFinite(+price)||+price<0||+stock<0)return res.status(400).json({message:'Invalid product'});const p={id:'p'+Date.now(),...req.body,price:+price,stock:+stock,category};products.push(p);res.status(201).json({product:p})});
app.put('/api/products/:id',auth,admin,(req,res)=>{const i=products.findIndex(p=>p.id===req.params.id);if(i<0)return res.status(404).json({message:'Not found'});products[i]={...products[i],...req.body,id:req.params.id};res.json({product:products[i]})});
app.patch('/api/products/:id/feature',auth,admin,(req,res)=>{const p=products.find(x=>x.id===req.params.id);if(!p)return res.status(404).json({message:'Not found'});p.featured=!!req.body.featured;res.json({product:p})});
app.delete('/api/products/:id',auth,admin,(req,res)=>{products=products.filter(p=>p.id!==req.params.id);res.status(204).end()});
app.get('/api/cart',auth,(req,res)=>res.json({items:carts[req.user.id]||[]}));
app.post('/api/cart',auth,(req,res)=>{const{productId,quantity=1}=req.body||{},p=products.find(x=>x.id===productId);if(!p||!Number.isInteger(quantity)||quantity<1)return res.status(400).json({message:'Invalid cart item'});const c=carts[req.user.id]||[];const x=c.find(i=>i.productId===productId);if(x)x.quantity+=quantity;else c.push({productId,quantity,price:p.price,name:p.name});carts[req.user.id]=c;res.status(201).json({items:c})});
app.put('/api/cart',auth,(req,res)=>{const{productId,quantity}=req.body||{};if(!Number.isInteger(quantity)||quantity<1)return res.status(400).json({message:'Invalid quantity'});let c=carts[req.user.id]||[];c=c.map(x=>x.productId===productId?{...x,quantity}:x);carts[req.user.id]=c;res.json({items:c})});
app.delete('/api/cart/:productId',auth,(req,res)=>{carts[req.user.id]=(carts[req.user.id]||[]).filter(x=>x.productId!==req.params.productId);res.json({items:carts[req.user.id]})});
app.get('/api/account/profile',auth,(req,res)=>res.json({user:safe(req.user)}));
app.put('/api/account/profile',auth,(req,res)=>{req.user.name=req.body.name||req.user.name;res.json({user:safe(req.user)})});
app.get('/api/account/addresses',auth,(req,res)=>res.json({addresses:addresses[req.user.id]||[]}));
app.post('/api/account/addresses',auth,(req,res)=>{const a=addresses[req.user.id]||[];a.push({id:'a'+Date.now(),...req.body});addresses[req.user.id]=a;res.status(201).json({addresses:a})});
app.get('/api/account/wishlist',auth,(req,res)=>res.json({products:[]}));
app.post('/api/coupons/validate',auth,(req,res)=>{const c=coupons.find(x=>x.code===req.body.code&&x.active);c?res.json({valid:true,discount:c.percent}):res.status(400).json({message:'Coupon invalid'})});
app.post('/api/payments/create-checkout-session',auth,(req,res)=>{const c=carts[req.user.id]||[];if(!c.length)return res.status(400).json({message:'Cart is empty'});if(!req.body.address)return res.status(400).json({message:'Address required'});for(const x of c){const p=products.find(y=>y.id===x.productId);if(!p||p.stock<x.quantity)return res.status(400).json({message:'Insufficient stock'})}const total=c.reduce((s,x)=>s+x.price*x.quantity,0);const o={id:'o'+Date.now(),userId:req.user.id,items:c.map(x=>({...x})),total,status:'processing',paymentStatus:'simulated'};for(const x of c)products.find(p=>p.id===x.productId).stock-=x.quantity;orders.push(o);carts[req.user.id]=[];res.status(201).json({order:o,checkoutUrl:'/checkout-success?orderId='+o.id})});
app.post('/api/payments/checkout-success',auth,(req,res)=>res.json({success:true}));
app.get('/api/orders',auth,(req,res)=>res.json({orders:orders.filter(o=>o.userId===req.user.id)}));
app.get('/api/orders/admin',auth,admin,(_,res)=>res.json({orders}));
app.get('/api/orders/:id',auth,(req,res)=>{const o=orders.find(x=>x.id===req.params.id);if(!o)return res.status(404).json({message:'Not found'});if(o.userId!==req.user.id&&req.user.role!=='admin')return res.status(403).json({message:'Forbidden'});res.json({order:o})});
app.post('/api/orders/:id/cancel',auth,(req,res)=>{const o=orders.find(x=>x.id===req.params.id);if(!o)return res.status(404).json({message:'Not found'});if(o.userId!==req.user.id&&req.user.role!=='admin')return res.status(403).json({message:'Forbidden'});if(o.status!=='processing')return res.status(400).json({message:'Invalid transition'});o.status='cancelled';for(const x of o.items){const p=products.find(p=>p.id===x.productId);if(p)p.stock+=x.quantity}res.json({order:o})});
app.patch('/api/orders/:id/status',auth,admin,(req,res)=>{const o=orders.find(x=>x.id===req.params.id);if(!o)return res.status(404).json({message:'Not found'});if(!['processing','shipped','delivered','cancelled'].includes(req.body.status))return res.status(400).json({message:'Invalid status'});o.status=req.body.status;res.json({order:o})});
app.post('/api/support/contact',(req,res)=>{contacts.push({...req.body,status:'new'});res.status(201).json({message:'Contact saved'})});
app.post('/api/support/subscribe',(req,res)=>{const email=(req.body.email||'').toLowerCase();if(!/^\S+@\S+\.\S+$/.test(email))return res.status(400).json({message:'Invalid email'});if(!subscribers.includes(email))subscribers.push(email);res.status(201).json({message:'Subscribed'})});
app.get('/api/support/subscribers',auth,admin,(_,res)=>res.json({subscribers}));
app.get('/api/questions/:productId', (req,res)=>res.json({questions:questions.filter(q=>q.productId===req.params.productId)}));
app.post('/api/questions/:productId',auth,(req,res)=>{if(!req.body.content)return res.status(400).json({message:'Content required'});questions.push({id:'q'+Date.now(),productId:req.params.productId,userId:req.user.id,content:req.body.content});res.status(201).json({message:'Question submitted'})});
app.post('/api/account/reviews/:productId',auth,(req,res)=>{const rating=+req.body.rating;if(rating<1||rating>5||!Number.isInteger(rating))return res.status(400).json({message:'Rating must be 1-5'});if(!orders.some(o=>o.userId===req.user.id&&o.items.some(i=>i.productId===req.params.productId)))return res.status(403).json({message:'Purchase required'});if(reviews.some(r=>r.userId===req.user.id&&r.productId===req.params.productId))return res.status(409).json({message:'Review exists'});reviews.push({productId:req.params.productId,userId:req.user.id,rating,status:'pending',content:req.body.content||''});res.status(201).json({message:'Review pending'})});
app.get('/api/reviews',auth,admin,(_,res)=>res.json({reviews}));
app.patch('/api/reviews/:id',auth,admin,(req,res)=>{const r=reviews.find(x=>x.id===req.params.id);if(!r)return res.status(404).json({message:'Not found'});r.status=req.body.status||'approved';res.json({review:r})});
app.get('/api/analytics',auth,admin,(_,res)=>res.json({products:products.length,orders:orders.length,revenue:orders.reduce((s,o)=>s+o.total,0),customers:users.length}));
app.get('/api/account/admin/customers',auth,admin,(_,res)=>res.json({customers:users.map(safe)}));
app.post('/api/admin/seed',auth,admin,(req,res)=>{if(process.env.NODE_ENV==='production')return res.status(403).json({message:'Disabled'});res.json({message:'Demo seed already loaded'})});
app.listen(PORT,()=>console.log('Thread Theory API running on http://localhost:'+PORT));