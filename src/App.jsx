import React,{useEffect,useMemo,useState}from"react";

const API="/api";
const money=value=>new Intl.NumberFormat("vi-VN",{style:"currency",currency:"VND",maximumFractionDigits:0}).format(Number(value||0));
async function request(path,options={}){
  const headers={...(options.body?{"Content-Type":"application/json"}:{}),...(options.headers||{})};
  const token=sessionStorage.getItem("tt_access_token");
  if(token)headers.Authorization="Bearer "+token;
  const response=await fetch(API+path,{...options,headers});
  const data=response.status===204?{}:await response.json().catch(()=>({message:"Phản hồi không hợp lệ"}));
  if(!response.ok)throw new Error(data.message||"Có lỗi xảy ra");
  return data;
}
const categories=[
 {id:"all",name:"Tất cả",image:"https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=900&q=85",count:"Bộ sưu tập"},
 {id:"t-shirts",name:"Áo thun",image:"https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=900&q=85",count:"Essentials"},
 {id:"jeans",name:"Denim",image:"https://images.unsplash.com/photo-1542272604-787c3835535d?auto=format&fit=crop&w=900&q=85",count:"Everyday fit"},
 {id:"jackets",name:"Áo khoác",image:"https://images.unsplash.com/photo-1591047139829-d91aecb6caea?auto=format&fit=crop&w=900&q=85",count:"Outerwear"},
 {id:"hoodies",name:"Hoodies",image:"https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&w=900&q=85",count:"Comfort wear"},
 {id:"shoes",name:"Giày",image:"https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=900&q=85",count:"Step outside"}
];
const emptyAddress={name:"",line1:"",city:"Hà Nội",state:"Hà Nội",postalCode:"100000",country:"Việt Nam",phone:""};

export default function App(){
 const[products,setProducts]=useState([]),[featured,setFeatured]=useState([]);
 const[search,setSearch]=useState(""),[activeCategory,setActiveCategory]=useState("all"),[sort,setSort]=useState("featured");
 const[user,setUser]=useState(null),[cart,setCart]=useState([]),[wishlist,setWishlist]=useState([]);
 const[authOpen,setAuthOpen]=useState(false),[authMode,setAuthMode]=useState("login"),[productOpen,setProductOpen]=useState(null),[selectedSize,setSelectedSize]=useState("");
 const[cartOpen,setCartOpen]=useState(false),[checkoutOpen,setCheckoutOpen]=useState(false),[address,setAddress]=useState(emptyAddress),[coupon,setCoupon]=useState(""),[paymentOrder,setPaymentOrder]=useState(null);
 const[notice,setNotice]=useState(""),[loading,setLoading]=useState(false),[adminData,setAdminData]=useState(null);
 const[newsletter,setNewsletter]=useState("");
 const token=sessionStorage.getItem("tt_access_token");
 const flash=message=>{setNotice(message);window.clearTimeout(window.__ttNotice);window.__ttNotice=window.setTimeout(()=>setNotice(""),3200);};
 const loadCatalog=async()=>{try{const d=await request("/products");setProducts(d.products||[]);const f=await request("/products/featured");setFeatured(f.products||[]);}catch(e){flash(e.message);}};
 const loadPrivate=async()=>{try{const p=await request("/auth/profile");setUser(p.user);const c=await request("/cart");setCart(c.items||[]);const w=await request("/account/wishlist");setWishlist(w.products||[]);}catch{sessionStorage.removeItem("tt_access_token");setUser(null);}};
 useEffect(()=>{loadCatalog();if(token)loadPrivate();},[]);
 const filtered=useMemo(()=>products.filter(p=>(activeCategory==="all"||p.category===activeCategory)&&(!search||p.name.toLowerCase().includes(search.toLowerCase())||p.description.toLowerCase().includes(search.toLowerCase()))).sort((a,b)=>sort==="price-asc"?a.price-b.price:sort==="price-desc"?b.price-a.price:sort==="name"?a.name.localeCompare(b.name):Number(b.featured)-Number(a.featured)),[products,activeCategory,search,sort]);
 const cartCount=cart.reduce((n,x)=>n+x.quantity,0),cartTotal=cart.reduce((n,x)=>n+x.lineTotal,0);
 async function submitAuth(e){
  e.preventDefault();setLoading(true);
  const form=new FormData(e.currentTarget),body={email:form.get("email"),password:form.get("password")};
  if(authMode==="signup")body.name=form.get("name");
  try{
   const d=await request(authMode==="signup"?"/auth/signup":"/auth/login",{method:"POST",body:JSON.stringify(body)});
   sessionStorage.setItem("tt_access_token",d.token);setUser(d.user);setAuthOpen(false);setAuthMode("login");await loadPrivate();flash(authMode==="signup"?"Tạo tài khoản thành công":"Chào mừng bạn quay lại");
  }catch(e){flash(e.message);}finally{setLoading(false);}
 }
 async function logout(){try{await request("/auth/logout");}catch{}sessionStorage.removeItem("tt_access_token");setUser(null);setCart([]);setWishlist([]);flash("Bạn đã đăng xuất");}
 async function addToCart(product,variantId=null){
  if(!user){setAuthOpen(true);flash("Đăng nhập để thêm sản phẩm vào giỏ");return;}
  try{const d=await request("/cart",{method:"POST",body:JSON.stringify({productId:product.id,variantId:variantId||"",quantity:1})});setCart(d.items||[]);setProductOpen(null);setCartOpen(true);flash("Đã thêm sản phẩm vào giỏ");}
  catch(e){flash(e.message);}
 }
 async function changeQty(item,quantity){
  try{const d=await request("/cart",{method:"PUT",body:JSON.stringify({productId:item.productId,variantId:item.variantId||"",quantity})});setCart(d.items||[]);}
  catch(e){flash(e.message);}
 }
 async function removeItem(item){try{const d=await request("/cart/"+item.productId,{method:"DELETE"});setCart(d.items||[]);flash("Đã xóa sản phẩm");}catch(e){flash(e.message);}}
 async function toggleWishlist(product){
  if(!user){setAuthOpen(true);return;}
  try{const d=await request("/account/wishlist/"+product.id,{method:"PATCH"});setWishlist(old=>d.wishlisted?[...old,product]:old.filter(x=>x.id!==product.id));flash(d.wishlisted?"Đã thêm vào yêu thích":"Đã bỏ khỏi yêu thích");}
  catch(e){flash(e.message);}
 }
 async function completeCheckout(e){
  e.preventDefault();
  setLoading(true);
  try{
   const d=await request("/payments/create-checkout-session",{
    method:"POST",
    body:JSON.stringify({
     shippingAddress:address,
     couponCode:coupon.trim()||undefined
    })
   });

   setPaymentOrder({
    orderId:d.orderId,
    totalAmount:d.totalAmount
   });
   setCart([]);
   setCoupon("");
   flash("Đơn hàng đã tạo · Chờ xác nhận thanh toán");
  }catch(e){
   flash(e.message);
  }finally{
   setLoading(false);
  }
 }
 async function applyCoupon(){try{const d=await request("/coupons/validate",{method:"POST",body:JSON.stringify({code:coupon})});flash("Áp dụng mã "+d.code+" · giảm "+d.discountPercentage+"%");}catch(e){flash(e.message);}}
 async function sendNewsletter(e){e.preventDefault();try{await request("/support/subscribe",{method:"POST",body:JSON.stringify({email:newsletter})});setNewsletter("");flash("Cảm ơn bạn đã đăng ký nhận tin");}catch(e){flash(e.message);}}
 async function loadAnalytics(){try{const d=await request("/analytics");setAdminData(d.analyticsData);}catch(e){flash(e.message);}}
 async function sendContact(e){e.preventDefault();const f=new FormData(e.currentTarget);try{await request("/support/contact",{method:"POST",body:JSON.stringify({name:f.get("name"),email:f.get("email"),subject:f.get("subject"),message:f.get("message")})});e.currentTarget.reset();flash("Thông tin liên hệ đã được gửi");}catch(e){flash(e.message);}}
 return <div className="site-shell">
  <div className="announcement"><span>NEW SEASON / 2026</span><p>Miễn phí vận chuyển cho đơn hàng từ 1.000.000₫</p><span>THINK LESS. WEAR BETTER.</span></div>
  <header className="site-header">
   <a className="brand" href="#home" aria-label="Thread Theory home"><span className="brand-mark">T</span><span className="brand-name">THREAD THEORY<small>EVERYDAY, INTENTIONAL.</small></span></a>
   <nav className="main-nav"><a href="#shop">Cửa hàng</a><a href="#collections">Danh mục</a><a href="#story">Câu chuyện</a><a href="#contact">Liên hệ</a></nav>
   <div className="header-actions">
    <form className="header-search" onSubmit={e=>{e.preventDefault();document.getElementById("shop").scrollIntoView({behavior:"smooth"});}}><span>⌕</span><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Tìm sản phẩm"/></form>
    {user?<button className="icon-action account-action" onClick={()=>user.role==="admin"?(window.location.href="/admin"):flash("Xin chào, "+user.name)} title={user.name}>♙<span>{user.role==="admin"?"Admin":"Tài khoản"}</span></button>:<button className="icon-action" onClick={()=>setAuthOpen(true)} title="Đăng nhập">♙</button>}
    <button className="icon-action bag-action" onClick={()=>{if(!user)setAuthOpen(true);else{request("/cart").then(d=>setCart(d.items||[])).catch(e=>flash(e.message));setCartOpen(true);}}} title="Giỏ hàng">♧<span className="bag-count">{cartCount}</span></button>
    {user&&<button className="logout-action" onClick={logout}>Thoát</button>}
   </div>
  </header>
  <main id="home">
   <section className="hero">
    <div className="hero-copy">
     <div className="eyebrow"><span></span> THE NEW EVERYDAY UNIFORM</div>
     <h1>Wear your<br/><em>own story.</em></h1>
     <p>Những món đồ cơ bản, được làm chỉn chu. Thiết kế tối giản cho nhịp sống không ngừng chuyển động.</p>
     <div className="hero-actions"><a href="#shop" className="button button-gold">KHÁM PHÁ BỘ SƯU TẬP <b>↗</b></a><a className="text-link" href="#story">Tìm hiểu thêm <span>→</span></a></div>
     <div className="hero-meta"><span>01 / 03</span><span className="hero-line"></span><span>EST. MMXXVI</span></div>
    </div>
    <div className="hero-image">
     <img src="https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&w=1500&q=90" alt="Editorial fashion collection"/>
     <div className="image-label"><span>COLLECTION 01</span><strong>THE EVERYDAY<br/>EDIT</strong><small>Made to move with you.</small></div>
     <div className="image-stamp">TT<br/><small>STUDIO</small></div>
    </div>
    <div className="hero-bottom"><span>01 — DESIGNED FOR DAILY LIFE</span><span>SCROLL TO DISCOVER ↓</span></div>
   </section>
   <section className="benefit-strip">
    <div><span className="benefit-icon">✳</span><p><b>Chất liệu chọn lọc</b><small>Comfort in every detail</small></p></div>
    <div><span className="benefit-icon">◇</span><p><b>Thiết kế bền dáng</b><small>Timeless, never seasonal</small></p></div>
    <div><span className="benefit-icon">↗</span><p><b>Giao hàng toàn quốc</b><small>Carefully packed for you</small></p></div>
    <div><span className="benefit-icon">♡</span><p><b>Đổi trả dễ dàng</b><small>Made for peace of mind</small></p></div>
   </section>
   <section className="section category-section" id="collections">
    <div className="section-top"><div><div className="eyebrow">CURATED CATEGORIES</div><h2>Find your <em>everyday.</em></h2></div><p>Mỗi món đồ là một phần của phong cách riêng.<br/>Chọn điều phù hợp với câu chuyện của bạn.</p></div>
    <div className="category-grid">{categories.filter(x=>x.id!=="all").map((c,i)=><button key={c.id} className={"category-card category-card-"+i} onClick={()=>{setActiveCategory(c.id);document.getElementById("shop").scrollIntoView({behavior:"smooth"});}}>
     <img src={c.image} alt={c.name}/><span className="category-number">0{i+1}</span><div className="category-caption"><span>{c.count}</span><strong>{c.name}</strong><b>↗</b></div>
    </button>)}</div>
   </section>
   <section className="section shop-section" id="shop">
    <div className="section-top shop-heading"><div><div className="eyebrow">THE GOOD THINGS</div><h2>Made for <em>every day.</em></h2></div><div className="shop-tools"><span>{filtered.length} sản phẩm</span><select value={sort} onChange={e=>setSort(e.target.value)}><option value="featured">Nổi bật</option><option value="price-asc">Giá tăng dần</option><option value="price-desc">Giá giảm dần</option><option value="name">Tên A–Z</option></select></div></div>
    <div className="shop-filter">{categories.map(c=><button key={c.id} className={activeCategory===c.id?"selected":""} onClick={()=>setActiveCategory(c.id)}>{c.name}</button>)}</div>
    <div className="product-grid">{filtered.map((p,i)=><article className="product-card" key={p.id}>
      <div className="product-photo" onClick={()=>{setProductOpen(p);setSelectedSize("");}}><img src={p.image} alt={p.name}/><span className="product-tag">{p.featured?"BESTSELLER":p.stock<5?"LOW STOCK":"ESSENTIAL"}</span><button className={"wish-button "+(wishlist.some(w=>w.id===p.id)?"wished":"")} onClick={e=>{e.stopPropagation();toggleWishlist(p);}} aria-label="Yêu thích">♡</button><button className="quick-view" onClick={e=>{e.stopPropagation();setProductOpen(p);setSelectedSize("");}}>XEM CHI TIẾT <span>↗</span></button></div>
      <div className="product-info"><div><span className="product-category">{p.category.replace("-"," ").toUpperCase()}</span><h3>{p.name}</h3><p>{money(p.price)}</p></div><button className="add-small" onClick={()=>p.variants?.length?(setProductOpen(p),setSelectedSize("")):addToCart(p)}>＋</button></div>
     </article>)}</div>
    {!filtered.length&&<div className="empty-state">Không tìm thấy sản phẩm phù hợp. Hãy thử từ khóa hoặc danh mục khác.</div>}
    <div className="center-link"><button className="outline-button" onClick={()=>{setActiveCategory("all");setSearch("");}}>XEM TẤT CẢ SẢN PHẨM <span>→</span></button></div>
   </section>
   <section className="editorial" id="story">
    <div className="editorial-image"><img src="https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=1200&q=85" alt="Thread Theory editorial"/></div>
    <div className="editorial-copy"><div className="eyebrow">OUR POINT OF VIEW</div><h2>Less noise.<br/><em>More meaning.</em></h2><p>Chúng tôi tin rằng phong cách không đến từ việc có thật nhiều lựa chọn. Nó đến từ việc tìm thấy những món đồ bạn muốn mặc đi mặc lại — vì chúng vừa vặn, thoải mái và đúng với bạn.</p><a href="#collections" className="button button-light">KHÁM PHÁ TRIẾT LÝ CỦA CHÚNG TÔI ↗</a><span className="editorial-sign">THREAD THEORY / 01</span></div>
   </section>
   <section className="newsletter-section">
    <div><div className="eyebrow">THE THREAD LETTER</div><h2>Good things,<br/><em>occasionally.</em></h2><p>Nhận thông tin về bộ sưu tập mới, câu chuyện thiết kế và những ưu đãi dành riêng cho bạn.</p></div>
    <form onSubmit={sendNewsletter}><label htmlFor="newsletter-email">ĐỊA CHỈ EMAIL CỦA BẠN</label><div className="newsletter-input"><input id="newsletter-email" type="email" required placeholder="you@example.com" value={newsletter} onChange={e=>setNewsletter(e.target.value)}/><button>ĐĂNG KÝ <span>↗</span></button></div><small>Không spam. Chỉ những điều đáng đọc.</small></form>
   </section>
   <section className="contact-section" id="contact"><div><div className="eyebrow">LET'S TALK</div><h2>We'd love to<br/><em>hear from you.</em></h2><p>Có câu hỏi về sản phẩm, đơn hàng hoặc cần tư vấn? Gửi lời nhắn cho chúng tôi.</p></div>
    <form onSubmit={sendContact} className="contact-form"><div className="form-row"><input name="name" placeholder="Họ và tên" required/><input name="email" type="email" placeholder="Email" required/></div><input name="subject" placeholder="Chủ đề" required/><textarea name="message" rows="3" placeholder="Nội dung lời nhắn" required/><button className="button button-gold">GỬI LỜI NHẮN ↗</button></form>
   </section>
  </main>
  <footer className="site-footer"><div className="footer-main"><div className="footer-brand"><a className="brand" href="#home"><span className="brand-mark">T</span><span className="brand-name">THREAD THEORY<small>EVERYDAY, INTENTIONAL.</small></span></a><p>Everyday essentials, made intentional.<br/>Wear your own story.</p></div><div><b>EXPLORE</b><a href="#shop">Cửa hàng</a><a href="#collections">Danh mục</a><a href="#story">Câu chuyện</a></div><div><b>HELP</b><a href="#contact">Liên hệ</a><a href="#contact">Hỗ trợ khách hàng</a><a href="#contact">Chính sách đổi trả</a></div><div><b>FOLLOW ALONG</b><a href="#home">Instagram ↗</a><a href="#home">Facebook ↗</a><a href="#home">Pinterest ↗</a></div></div><div className="footer-bottom"><span>© 2026 THREAD THEORY STUDIO</span><span>BUILT FOR THE EVERYDAY, NOT JUST THE MOMENT.</span><span>VIETNAM · MADE WITH INTENTION</span></div></footer>

  {authOpen&&<div className="overlay" onClick={()=>setAuthOpen(false)}><div className="auth-modal modal-card" onClick={e=>e.stopPropagation()}><button className="close-button" onClick={()=>setAuthOpen(false)}>×</button><div className="eyebrow">WELCOME TO THE STUDIO</div><h2>{authMode==="login"?"Good to see you.":"Join the thread."}</h2><p>{authMode==="login"?"Đăng nhập để tiếp tục mua sắm.":"Tạo tài khoản để lưu giỏ hàng và theo dõi đơn hàng."}</p><form onSubmit={submitAuth}>{authMode==="signup"&&<input name="name" placeholder="Họ và tên" required/>}<input name="email" type="email" placeholder="Email" required/><input name="password" type="password" placeholder="Mật khẩu (tối thiểu 6 ký tự)" minLength="6" required/><button className="button button-gold full-button" disabled={loading}>{loading?"ĐANG XỬ LÝ...":authMode==="login"?"ĐĂNG NHẬP":"TẠO TÀI KHOẢN"}</button></form><div className="modal-switch">{authMode==="login"?"Chưa có tài khoản?":"Đã có tài khoản?"} <button onClick={()=>setAuthMode(authMode==="login"?"signup":"login")}>{authMode==="login"?"Đăng ký":"Đăng nhập"}</button></div></div></div>}

  {productOpen&&<div className="overlay" onClick={()=>setProductOpen(null)}><div className="product-modal modal-card" onClick={e=>e.stopPropagation()}><button className="close-button" onClick={()=>setProductOpen(null)}>×</button><img src={productOpen.image} alt={productOpen.name}/><div className="product-modal-info"><div className="eyebrow">{productOpen.category.toUpperCase()} / THREAD THEORY</div><h2>{productOpen.name}</h2><strong>{money(productOpen.price)}</strong><p>{productOpen.description}</p>{productOpen.variants?.length>0&&<div className="size-picker"><label>CHỌN KÍCH CỠ</label><div>{productOpen.variants.map(v=><button key={v.id} className={selectedSize===v.id?"chosen":""} disabled={Number(v.stock)===0} onClick={()=>setSelectedSize(v.id)}>{v.name}</button>)}</div></div>}<button className="button button-gold full-button" disabled={productOpen.variants?.length>0&&!selectedSize} onClick={()=>addToCart(productOpen,selectedSize||null)}>THÊM VÀO GIỎ ↗</button><small className="stock-note">{productOpen.stock} sản phẩm có sẵn · Thanh toán mô phỏng an toàn</small></div></div></div>}

  {cartOpen&&<div className="drawer-backdrop" onClick={()=>{setCartOpen(false);setCheckoutOpen(false);}}><aside className="cart-drawer" onClick={e=>e.stopPropagation()}><div className="drawer-head"><div><div className="eyebrow">YOUR SELECTION</div><h2>{checkoutOpen?(paymentOrder?"Thanh toán đơn hàng":"Thông tin giao hàng"):"Giỏ hàng"} <span>({cartCount})</span></h2></div><button className="close-button" onClick={()=>{setCartOpen(false);setCheckoutOpen(false);}}>×</button></div>
   {!checkoutOpen?<>{cart.length===0?<div className="drawer-empty"><span>♧</span><h3>Giỏ hàng đang trống</h3><p>Khám phá những món đồ dành cho mỗi ngày.</p><button className="button button-gold" onClick={()=>setCartOpen(false)}>TIẾP TỤC MUA SẮM</button></div>:<><div className="cart-lines">{cart.map((item,i)=><div className="cart-line" key={item.productId+"-"+(item.variantId||"") }><img src={item.product.image} alt={item.product.name}/><div className="cart-line-info"><b>{item.product.name}</b><small>{item.variantId?"Size "+item.variantId.replace("size-","").toUpperCase():"One size"}</small><strong>{money(item.lineTotal)}</strong><div className="qty-controls"><button onClick={()=>changeQty(item,Math.max(1,item.quantity-1))}>−</button><span>{item.quantity}</span><button onClick={()=>changeQty(item,item.quantity+1)}>＋</button><button className="remove-line" onClick={()=>removeItem(item)}>Xóa</button></div></div></div>)}</div><div className="cart-summary"><div><span>Tạm tính</span><b>{money(cartTotal)}</b></div><div><span>Vận chuyển</span><b>Được tính khi xác nhận</b></div><div className="cart-total"><span>Tổng cộng</span><b>{money(cartTotal)}</b></div><button className="button button-gold full-button" onClick={()=>setCheckoutOpen(true)}>TIẾN HÀNH THANH TOÁN ↗</button><small>Thanh toán mô phỏng · Không thu thập thông tin thẻ</small></div></>}</>:paymentOrder?<div className="checkout-form payment-qr-panel">
    <p>Đơn hàng đã được tạo. Quét mã QR bằng ứng dụng ngân hàng để chuyển khoản.</p>
    <img src="/mb-vietqr.jpg" alt="Mã QR chuyển khoản MB Bank"/>
    <div className="cart-total">
     <span>Số tiền cần chuyển</span>
     <b>{money(paymentOrder.totalAmount)}</b>
    </div>
    <p><b>Nội dung chuyển khoản</b></p>
    <div className="payment-order-code">
     {"TT "+paymentOrder.orderId.slice(0,8).toUpperCase()}
    </div>
    <button type="button" className="back-link" onClick={()=>{
     navigator.clipboard?.writeText("TT "+paymentOrder.orderId.slice(0,8).toUpperCase())
      .then(()=>flash("Đã sao chép nội dung chuyển khoản"))
      .catch(()=>flash("Vui lòng tự nhập nội dung chuyển khoản"));
    }}>
     SAO CHÉP NỘI DUNG CHUYỂN KHOẢN
    </button>
    <p>Vui lòng kiểm tra đúng người nhận và số tiền trên ứng dụng ngân hàng trước khi chuyển khoản.</p>
    <p>Đơn hàng chỉ được xác nhận sau khi quản trị viên kiểm tra giao dịch ngân hàng thực tế.</p>
    <button className="button button-gold full-button" type="button" onClick={()=>{
     setCartOpen(false);
     setCheckoutOpen(false);
     flash("Đơn hàng đang chờ quản trị viên xác nhận thanh toán.");
    }}>
     TÔI ĐÃ CHUYỂN KHOẢN
    </button>
    <small>Nút này không tự xác nhận thanh toán. Quản trị viên sẽ đối chiếu giao dịch ngân hàng.</small>
   </div>:<form className="checkout-form" onSubmit={completeCheckout}><p>Vui lòng nhập địa chỉ nhận hàng để tạo đơn hàng.</p>{["name","line1","city","state","postalCode","country","phone"].map(k=><label key={k}>{({name:"Người nhận",line1:"Địa chỉ",city:"Thành phố",state:"Tỉnh / bang",postalCode:"Mã bưu chính",country:"Quốc gia",phone:"Số điện thoại"})[k]}<input required={k!=="phone"} value={address[k]} onChange={e=>setAddress({...address,[k]:e.target.value})}/></label>)}<label>MÃ GIẢM GIÁ<div className="coupon-line"><input value={coupon} onChange={e=>setCoupon(e.target.value)} placeholder="Nhập coupon"/><button type="button" onClick={applyCoupon}>ÁP DỤNG</button></div></label><div className="cart-total"><span>Tổng thanh toán</span><b>{money(cartTotal)}</b></div><button className="button button-gold full-button" disabled={loading}>{loading?"ĐANG XÁC NHẬN...":"XÁC NHẬN ĐẶT HÀNG"}</button><button type="button" className="back-link" onClick={()=>setCheckoutOpen(false)}>← Quay lại giỏ hàng</button><small>Thanh toán giả lập phục vụ kiểm thử phần mềm. Không có giao dịch tiền thật.</small></form>}
  </aside></div>}

  {adminData&&<div className="overlay" onClick={()=>setAdminData(null)}><div className="admin-modal modal-card" onClick={e=>e.stopPropagation()}><button className="close-button" onClick={()=>setAdminData(null)}>×</button><div className="eyebrow">ADMIN OVERVIEW</div><h2>Tổng quan cửa hàng</h2><div className="admin-stats"><div><small>KHÁCH HÀNG</small><b>{adminData.users}</b></div><div><small>SẢN PHẨM</small><b>{adminData.products}</b></div><div><small>ĐƠN HÀNG</small><b>{adminData.orders}</b></div><div><small>DOANH THU</small><b>{money(adminData.revenue)}</b></div></div><p className="stock-note">Dữ liệu lấy trực tiếp từ PostgreSQL qua API quản trị.</p></div></div>}
  {notice&&<div className="toast-message"><span>✳</span>{notice}<button onClick={()=>setNotice("")}>×</button></div>}
 </div>;
}
