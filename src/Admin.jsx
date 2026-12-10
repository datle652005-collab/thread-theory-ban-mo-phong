import React, { useCallback, useEffect, useState } from "react";
import "./Admin.css";

const API = "";
const money = value =>
  new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0
  }).format(Number(value || 0));

const menus = [
  ["dashboard", "Tổng quan", "▦"],
  ["products", "Sản phẩm", "□"],
  ["categories", "Danh mục", "▤"],
  ["orders", "Đơn hàng", "▣"],
  ["customers", "Khách hàng", "♙"],
  ["coupons", "Mã giảm giá", "%"],
  ["reviews", "Đánh giá", "☆"],
  ["questions", "Câu hỏi", "?"],
  ["contacts", "Liên hệ", "✉"]
];

export default function Admin() {
  const [user, setUser] = useState(null);
  const [page, setPage] = useState("dashboard");
  const [data, setData] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const request = useCallback(async (path, options = {}) => {
    const token = sessionStorage.getItem("tt_access_token");
    const headers = {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    };
    const response = await fetch(API + path, { ...options, headers });
    const result = response.status === 204
      ? {}
      : await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.message || "Không thể thực hiện yêu cầu");
    return result;
  }, []);

  const load = useCallback(async (section = page) => {
    setLoading(true);
    setError("");
    const endpoints = {
      dashboard: ["/api/analytics", "/api/orders/admin"],
      products: ["/api/products"],
      categories: ["/api/admin/categories"],
      orders: ["/api/orders/admin"],
      customers: ["/api/account/admin/customers"],
      coupons: ["/api/admin/coupons"],
      reviews: ["/api/reviews"],
      questions: ["/api/admin/questions"],
      contacts: ["/api/support/contact"]
    };

    try {
      const paths = endpoints[section] || [];
      const results = await Promise.all(paths.map(path => request(path)));
      const next = {};
      paths.forEach((path, index) => {
        if (path === "/api/analytics") next.analytics = results[index].analyticsData || {};
        else if (path === "/api/orders/admin") next.orders = results[index].orders || [];
        else if (path === "/api/products") next.products = results[index].products || [];
        else if (path === "/api/admin/categories") next.categories = results[index].categories || [];
        else if (path === "/api/account/admin/customers") next.customers = results[index].customers || [];
        else if (path === "/api/admin/coupons") next.coupons = results[index].coupons || [];
        else if (path === "/api/reviews") next.reviews = results[index].reviews || [];
        else if (path === "/api/admin/questions") next.questions = results[index].questions || [];
        else if (path === "/api/support/contact") next.contacts = results[index].contacts || [];
      });
      setData(old => ({ ...old, ...next }));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [page, request]);

  useEffect(() => {
    let active = true;
    async function verify() {
      const token = sessionStorage.getItem("tt_access_token");
      if (!token) {
        window.location.href = "/";
        return;
      }
      try {
        const result = await request("/api/auth/profile");
        const profile = result.user || result;
        if (!active) return;
        if (profile.role !== "admin") {
          window.location.href = "/";
          return;
        }
        setUser(profile);
      } catch {
        sessionStorage.removeItem("tt_access_token");
        window.location.href = "/";
      }
    }
    verify();
    return () => { active = false; };
  }, [request]);

  useEffect(() => {
    if (user) load(page);
  }, [user, page, load]);

  const notify = message => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 3000);
  };

  const run = async (path, method, body, success) => {
    try {
      await request(path, {
        method,
        ...(body !== undefined ? { body: JSON.stringify(body) } : {})
      });
      notify(success || "Đã cập nhật thành công");
      load(page);
    } catch (err) {
      setError(err.message);
    }
  };

  const ask = (label, initial = "") => {
    const value = window.prompt(label, initial);
    return value === null ? null : value.trim();
  };

  const addProduct = async () => {
    const name = ask("Tên sản phẩm:");
    if (!name) return;
    const price = Number(ask("Giá bán (VNĐ):", "250000"));
    if (!Number.isFinite(price) || price < 0) return alert("Giá không hợp lệ");
    const stock = Number(ask("Số lượng tồn kho:", "10"));
    if (!Number.isInteger(stock) || stock < 0) return alert("Số lượng không hợp lệ");
    const category = ask("Mã danh mục (ví dụ: t-shirts):", "t-shirts");
    if (!category) return;
    const image = ask("Đường dẫn ảnh sản phẩm:");
    if (!image) return;
    const description = ask("Mô tả sản phẩm:", "");
    await run("/api/products", "POST", {
      name, price, stock, category, image, description: description || "",
      variants: []
    }, "Đã thêm sản phẩm");
  };

  const editProduct = async product => {
    const name = ask("Tên sản phẩm:", product.name);
    if (name === null || !name) return;
    const price = Number(ask("Giá bán:", String(product.price)));
    if (!Number.isFinite(price) || price < 0) return alert("Giá không hợp lệ");
    const stock = Number(ask("Số lượng tồn kho:", String(product.stock)));
    if (!Number.isInteger(stock) || stock < 0) return alert("Số lượng không hợp lệ");
    await run(`/api/products/${product.id}`, "PUT", {
      name, price, stock,
      description: product.description || "",
      lowStockThreshold: product.lowStockThreshold ?? 5,
      image: product.image,
      category: product.category,
      variants: product.variants || []
    }, "Đã cập nhật sản phẩm");
  };

  const addCategory = async () => {
    const name = ask("Tên danh mục:");
    if (!name) return;
    const slug = ask("Mã danh mục (chữ thường, số, dấu gạch ngang):");
    if (!slug) return;
    const description = ask("Mô tả:", "");
    await run("/api/admin/categories", "POST", { name, slug, description: description || "" }, "Đã thêm danh mục");
  };

  const addCoupon = async () => {
    const code = ask("Mã giảm giá (VD: SALE10):");
    if (!code) return;
    const discountPercentage = Number(ask("Phần trăm giảm giá:", "10"));
    if (!Number.isInteger(discountPercentage) || discountPercentage < 1 || discountPercentage > 100)
      return alert("Mức giảm phải từ 1 đến 100%");
    const expiresAt = ask("Ngày hết hạn (YYYY-MM-DD):");
    if (!expiresAt) return;
    await run("/api/admin/coupons", "POST", {
      code: code.toUpperCase(),
      discountPercentage,
      expiresAt: new Date(`${expiresAt}T23:59:59`).toISOString()
    }, "Đã tạo mã giảm giá");
  };

  const statusLabel = status => ({
    processing: "Đang xử lý",
    shipped: "Đang giao",
    delivered: "Đã giao",
    cancelled: "Đã hủy",
    refunded: "Đã hoàn tiền",
    pending: "Chờ duyệt",
    approved: "Đã duyệt",
    rejected: "Từ chối",
    new: "Mới",
    in_progress: "Đang xử lý",
    resolved: "Đã giải quyết"
  }[status] || status || "—");

  const changeOrderStatus = order => {
    const allowed = {
      processing: ["shipped", "cancelled"],
      shipped: ["delivered"],
      delivered: ["refunded"]
    }[order.status] || [];
    if (!allowed.length) return alert("Đơn hàng không có trạng thái tiếp theo hợp lệ.");
    const status = ask(`Trạng thái mới (${allowed.join(" / ")}):`, allowed[0]);
    if (!status || !allowed.includes(status)) return;
    const trackingNumber = status === "shipped"
      ? ask("Mã vận đơn:", order.trackingNumber || "") : order.trackingNumber;
    const carrier = status === "shipped"
      ? ask("Đơn vị vận chuyển:", order.carrier || "") : order.carrier;
    run(`/api/orders/${order.id}/status`, "PATCH", {
      status, trackingNumber: trackingNumber || "", carrier: carrier || ""
    }, "Đã cập nhật đơn hàng");
  };


  const confirmOrderPayment = order => {
    if (order.paymentStatus !== "pending") return;

    const confirmed = window.confirm(
      `Bạn đã kiểm tra tài khoản ngân hàng và nhận được ${money(order.total)} cho đơn hàng ${String(order.id).slice(0, 8)} chưa?`
    );

    if (!confirmed) return;

    run(
      `/api/orders/${order.id}/payment-confirm`,
      "PATCH",
      {},
      "Đã xác nhận thanh toán và cập nhật tồn kho"
    );
  };

  const title = menus.find(item => item[0] === page)?.[1] || "Tổng quan";

  const table = (headers, rows) => (
    <div className="admin-table-wrap">
      <table className="admin-table">
        <thead><tr>{headers.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
        <tbody>{rows.length ? rows : <tr><td colSpan={headers.length} className="admin-empty">Chưa có dữ liệu</td></tr>}</tbody>
      </table>
    </div>
  );

  const actionButton = (label, onClick, danger = false) => (
    <button className={`admin-action ${danger ? "danger" : ""}`} onClick={onClick}>{label}</button>
  );

  const renderPage = () => {
    if (page === "dashboard") {
      const a = data.analytics || {};
      return <>
        <div className="admin-stats-grid">
          {[
            ["Khách hàng", a.users ?? 0],
            ["Sản phẩm", a.products ?? 0],
            ["Đơn hàng", a.orders ?? 0],
            ["Doanh thu", money(a.revenue)]
          ].map(([label, value]) => <div className="admin-stat" key={label}>
            <span>{label}</span><strong>{value}</strong>
          </div>)}
        </div>
        <section className="admin-panel">
          <div className="admin-panel-heading"><h3>Đơn hàng gần đây</h3><button onClick={() => setPage("orders")}>Xem tất cả →</button></div>
          {table(["Mã đơn", "Ngày đặt", "Tổng tiền", "Trạng thái"], (data.orders || []).slice(0, 8).map(o =>
            <tr key={o.id}><td>{String(o.id).slice(0, 8)}…</td><td>{o.createdAt ? new Date(o.createdAt).toLocaleString("vi-VN") : "—"}</td><td>{money(o.total)}</td><td><span className="admin-status">{statusLabel(o.status)}</span></td></tr>
          ))}
        </section>
      </>;
    }

    if (page === "products") return <section className="admin-panel">
      <div className="admin-panel-heading"><h3>Danh sách sản phẩm</h3><button className="admin-primary" onClick={addProduct}>+ Thêm sản phẩm</button></div>
      {table(["Sản phẩm", "Danh mục", "Giá", "Tồn kho", "Nổi bật", "Thao tác"], (data.products || []).map(p =>
        <tr key={p.id}><td className="admin-product-cell">{p.image && <img src={p.image} alt="" />}<span>{p.name}</span></td><td>{p.category}</td><td>{money(p.price)}</td><td>{p.stock}</td><td>{p.featured ? "Có" : "Không"}</td><td className="admin-actions">
          {actionButton("Sửa", () => editProduct(p))}
          {actionButton(p.featured ? "Bỏ nổi bật" : "Nổi bật", () => run(`/api/products/${p.id}/feature`, "PATCH", { featured: !p.featured }))}
          {actionButton("Xóa", () => window.confirm("Bạn chắc chắn muốn xóa sản phẩm này?") && run(`/api/products/${p.id}`, "DELETE"), true)}
        </td></tr>
      ))}
    </section>;

    if (page === "categories") return <section className="admin-panel">
      <div className="admin-panel-heading"><h3>Quản lý danh mục</h3><button className="admin-primary" onClick={addCategory}>+ Thêm danh mục</button></div>
      {table(["Tên danh mục", "Mã", "Mô tả", "Trạng thái", "Thao tác"], (data.categories || []).map(c =>
        <tr key={c.id}><td>{c.name}</td><td>{c.slug}</td><td>{c.description || "—"}</td><td>{c.is_active ? "Đang hoạt động" : "Đã ẩn"}</td><td className="admin-actions">
          {actionButton("Sửa", async () => {
            const name = ask("Tên danh mục:", c.name);
            if (name === null || !name) return;
            const description = ask("Mô tả:", c.description || "");
            if (description === null) return;
            const is_active = ask("Trạng thái (active / inactive):", c.is_active ? "active" : "inactive");
            if (is_active === null) return;
            run(`/api/admin/categories/${c.id}`, "PATCH", { name, description, is_active: is_active === "active" });
          })}
          {actionButton(c.is_active ? "Ẩn" : "Hiện", () => run(`/api/admin/categories/${c.id}`, "PATCH", { is_active: !c.is_active }))}
        </td></tr>
      ))}
    </section>;

    if (page === "orders") return <section className="admin-panel">
      <div className="admin-panel-heading"><h3>Quản lý đơn hàng</h3><span>{(data.orders || []).length} đơn hàng</span></div>
      {table(["Mã đơn", "Ngày đặt", "Tổng tiền", "Thanh toán", "Trạng thái", "Thao tác"], (data.orders || []).map(o =>
        <tr key={o.id}><td>{String(o.id).slice(0, 8)}…</td><td>{o.createdAt ? new Date(o.createdAt).toLocaleString("vi-VN") : "—"}</td><td>{money(o.total)}</td><td>{o.paymentStatus === "pending" ? "Chờ xác nhận" : o.paymentStatus === "paid" ? "Đã thanh toán" : o.paymentStatus === "simulated" ? "Đã thanh toán (đơn cũ)" : o.paymentStatus || "—"}</td><td><span className="admin-status">{statusLabel(o.status)}</span></td><td className="admin-actions">
          {o.paymentStatus === "pending" && actionButton("Xác nhận tiền", () => confirmOrderPayment(o))}
          {actionButton("Cập nhật", () => changeOrderStatus(o))}
        </td></tr>
      ))}
    </section>;

    if (page === "customers") return <section className="admin-panel">
      <div className="admin-panel-heading"><h3>Danh sách khách hàng</h3></div>
      {table(["Họ tên", "Email", "Vai trò", "Ngày tạo"], (data.customers || []).map(c =>
        <tr key={c.id}><td>{c.name}</td><td>{c.email}</td><td>{c.role}</td><td>{c.created_at ? new Date(c.created_at).toLocaleDateString("vi-VN") : "—"}</td></tr>
      ))}
    </section>;

    if (page === "coupons") return <section className="admin-panel">
      <div className="admin-panel-heading"><h3>Mã giảm giá</h3><button className="admin-primary" onClick={addCoupon}>+ Tạo mã</button></div>
      {table(["Mã", "Giảm giá", "Hết hạn", "Trạng thái", "Thao tác"], (data.coupons || []).map(c =>
        <tr key={c.id}><td><strong>{c.code}</strong></td><td>{c.discount_percentage ?? c.discountPercentage}%</td><td>{c.expires_at ? new Date(c.expires_at).toLocaleDateString("vi-VN") : c.expiresAt ? new Date(c.expiresAt).toLocaleDateString("vi-VN") : "—"}</td><td>{(c.is_active ?? c.isActive) ? "Đang dùng" : "Đã tắt"}</td><td className="admin-actions">
          {actionButton("Sửa", () => {
            const discountPercentage = Number(ask("Phần trăm giảm:", String(c.discount_percentage ?? c.discountPercentage)));
            if (!Number.isInteger(discountPercentage) || discountPercentage < 1 || discountPercentage > 100) return alert("Mức giảm không hợp lệ");
            const date = ask("Ngày hết hạn (YYYY-MM-DD):", String(c.expires_at || c.expiresAt || "").slice(0, 10));
            if (!date) return;
            run(`/api/admin/coupons/${c.id}`, "PATCH", { discountPercentage, expiresAt: new Date(`${date}T23:59:59`).toISOString() });
          })}
          {actionButton((c.is_active ?? c.isActive) ? "Tắt" : "Bật", () => run(`/api/admin/coupons/${c.id}`, "PATCH", { isActive: !(c.is_active ?? c.isActive) }))}
          {actionButton("Xóa", () => window.confirm("Xóa mã giảm giá này?") && run(`/api/admin/coupons/${c.id}`, "DELETE"), true)}
        </td></tr>
      ))}
    </section>;

    if (page === "reviews") return <section className="admin-panel">
      <div className="admin-panel-heading"><h3>Kiểm duyệt đánh giá</h3></div>
      {table(["Khách hàng", "Sản phẩm", "Nội dung", "Trạng thái", "Thao tác"], (data.reviews || []).map(r =>
        <tr key={r.id}><td>{r.reviewer_name || "—"}</td><td>{r.product_name || "—"}</td><td className="admin-long-text">{r.comment || r.content || "—"}</td><td>{statusLabel(r.status)}</td><td className="admin-actions">
          {actionButton("Duyệt", () => run(`/api/reviews/${r.id}`, "PATCH", { status: "approved" }))}
          {actionButton("Từ chối", () => run(`/api/reviews/${r.id}`, "PATCH", { status: "rejected" }))}
          {actionButton("Xóa", () => window.confirm("Xóa đánh giá này?") && run(`/api/reviews/${r.id}`, "DELETE"), true)}
        </td></tr>
      ))}
    </section>;

    if (page === "questions") return <section className="admin-panel">
      <div className="admin-panel-heading"><h3>Câu hỏi của khách hàng</h3></div>
      {table(["Khách hàng", "Email", "Sản phẩm", "Câu hỏi", "Trả lời"], (data.questions || []).map(q =>
        <tr key={q.id}><td>{q.user_name || "—"}</td><td>{q.user_email || "—"}</td><td>{q.product_name || "—"}</td><td className="admin-long-text">{q.question || q.content || "—"}</td><td>{actionButton(q.answer ? "Sửa trả lời" : "Trả lời", () => {
          const answer = ask("Nội dung trả lời:", q.answer || "");
          if (answer) run(`/api/questions/${q.id}/answer`, "PATCH", { answer });
        })}</td></tr>
      ))}
    </section>;

    if (page === "contacts") return <section className="admin-panel">
      <div className="admin-panel-heading"><h3>Thông tin liên hệ</h3></div>
      {table(["Họ tên", "Email", "Nội dung", "Trạng thái", "Thao tác"], (data.contacts || []).map(c =>
        <tr key={c.id}><td>{c.name || "—"}</td><td>{c.email || "—"}</td><td className="admin-long-text">{c.message || c.content || "—"}</td><td>{statusLabel(c.status)}</td><td>{actionButton("Cập nhật", () => {
          const status = ask("Trạng thái: new / in_progress / resolved", c.status || "new");
          if (["new", "in_progress", "resolved"].includes(status))
            run(`/api/support/contact/${c.id}`, "PATCH", { status });
        })}</td></tr>
      ))}
    </section>;

    return null;
  };

  if (!user) return <div className="admin-loading">Đang xác thực tài khoản quản trị...</div>;

  return <div className="admin-layout">
    <aside className="admin-sidebar">
      <div className="admin-brand"><span>THREAD THEORY</span><small>ADMINISTRATION</small></div>
      <div className="admin-menu-label">QUẢN LÝ CỬA HÀNG</div>
      <nav>{menus.map(([id, label, icon]) =>
        <button key={id} className={page === id ? "active" : ""} onClick={() => setPage(id)}>
          <span className="admin-menu-icon">{icon}</span>{label}
        </button>
      )}</nav>
      <button className="admin-back-store" onClick={() => window.location.href = "/"}>← Quay lại cửa hàng</button>
    </aside>

    <main className="admin-main">
      <header className="admin-topbar">
        <div><span className="admin-eyebrow">THREAD THEORY / ADMIN</span><h1>{title}</h1></div>
        <div className="admin-user"><span>{user.name || user.email}</span><button onClick={() => load(page)}>↻ Làm mới</button></div>
      </header>
      {notice && <div className="admin-notice">{notice}</div>}
      {error && <div className="admin-error">{error}<button onClick={() => setError("")}>×</button></div>}
      {loading ? <div className="admin-loading">Đang tải dữ liệu...</div> : renderPage()}
      <footer className="admin-footer">THREAD THEORY · HỆ THỐNG QUẢN TRỊ</footer>
    </main>
  </div>;
}
