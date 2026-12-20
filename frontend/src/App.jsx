import React, { useState, useEffect, useRef } from "react";
import "./App.css";

const API = "http://localhost:5000/api";

const statuses = [
  "Chờ xác nhận",
  "Đang chuẩn bị hàng",
  "Đang giao",
  "Hoàn thành",
  "Đã hủy",
];

const emptyCart = {
  items: [],
  total_items: 0,
  items_total: 0,
};

const emptyBook = {
  title: "",
  author: "",
  category_id: "",
  price: "",
  stock: "",
  image_url: "",
  description: "",
};

// ================= ĐỊNH DẠNG TIỀN =================

function money(value) {
  return Number(value || 0).toLocaleString("vi-VN") + " đ";
}

function dateTime(value) {
  return value ? new Date(value).toLocaleString("vi-VN") : "";
}

function getSession() {
  let id = localStorage.getItem("bookstore_v3_session");

  if (!id) {
    id = "sess_" + Math.random().toString(36).slice(2, 12);
    localStorage.setItem("bookstore_v3_session", id);
  }

  return id;
}

function getUser() {
  try {
    return JSON.parse(
      localStorage.getItem("bookstore_v3_user") || "null"
    );
  } catch {
    return null;
  }
}

// ================= HIỆN / ẨN MẬT KHẨU =================

function PasswordInput({
  id,
  label,
  placeholder,
  value,
  onChange,
  register = false,
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="form-group">
      <label htmlFor={id}>{label}</label>

      <div className="password-box">
        <input
          id={id}
          type={visible ? "text" : "password"}
          className="form-control"
          placeholder={placeholder}
          value={value}
          onChange={onChange}
          minLength={register ? 6 : undefined}
          autoComplete={
            register ? "new-password" : "current-password"
          }
          required
        />

        <button
          type="button"
          className="password-toggle"
          aria-controls={id}
          aria-pressed={visible}
          onClick={() => setVisible(!visible)}
        >
          {visible ? "Ẩn" : "Hiện"}
        </button>
      </div>
    </div>
  );
}

// ================= HỘP THOẠI ĐĂNG NHẬP =================

function LoginModal({ onClose, onLogin, onRegister }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    const oldOverflow = document.body.style.overflow;

    dialog.showModal();
    document.body.style.overflow = "hidden";

    return () => {
      dialog.close();
      document.body.style.overflow = oldOverflow;
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="login-modal"
      aria-labelledby="login-modal-title"
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <div className="login-modal-content">
        <button
          type="button"
          className="modal-close"
          onClick={onClose}
          aria-label="Đóng thông báo"
        >
          ×
        </button>

        <div className="modal-icon">
          <svg
            width="42"
            height="42"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect
              x="3"
              y="10"
              width="18"
              height="12"
              rx="3"
            />
            <path d="M7 10V7a5 5 0 0 1 10 0v3" />
            <circle cx="12" cy="15" r="1" />
            <path d="M12 16v2" />
          </svg>
        </div>

        <h2 id="login-modal-title">
          Bạn chưa đăng nhập
        </h2>

        <p className="modal-description">
          Vui lòng đăng nhập hoặc đăng ký tài khoản để thêm sách
          vào giỏ hàng và thực hiện mua hàng tại
          <strong> BOOKSTORE</strong>.
        </p>

        <button
          type="button"
          className="modal-login-btn"
          onClick={onLogin}
        >
          Đăng nhập ngay
        </button>

        <button
          type="button"
          className="modal-register-btn"
          onClick={onRegister}
        >
          Đăng ký tài khoản
        </button>

        <button
          type="button"
          className="modal-continue-btn"
          onClick={onClose}
        >
          ← Tiếp tục xem sách
        </button>
      </div>
    </dialog>
  );
}

// ================= ỨNG DỤNG CHÍNH =================

export default function App() {
  const [session, setSession] = useState(getSession);

  const [page, setPage] = useState("home");
  const [authTab, setAuthTab] = useState("login");

  const [user, setUser] = useState(getUser);

  const [token, setToken] = useState(
    localStorage.getItem("bookstore_v3_token") || ""
  );

  const loggedIn = Boolean(user && token);
  const isAdmin = loggedIn && user.role === "ADMIN";

  const [showLoginModal, setShowLoginModal] = useState(false);

  const [books, setBooks] = useState([]);
  const [categories, setCategories] = useState([]);
  const [cart, setCart] = useState(emptyCart);

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");

  const [selectedBook, setSelectedBook] = useState(null);
  const [quantity, setQuantity] = useState(1);

  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);

  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const [login, setLogin] = useState({
    email: "",
    password: "",
  });

  const [register, setRegister] = useState({
    full_name: "",
    email: "",
    phone: "",
    password: "",
    confirm_password: "",
  });

  const [checkout, setCheckout] = useState({
    receiver_name: user?.full_name || "",
    receiver_phone: user?.phone || "",
    shipping_address: "",
    payment_method: "COD",
  });

  const [success, setSuccess] = useState(null);

  const [orders, setOrders] = useState([]);
  const [orderDetail, setOrderDetail] = useState(null);
  const [keyword, setKeyword] = useState("");

  const [adminTab, setAdminTab] = useState("orders");
  const [adminOrders, setAdminOrders] = useState([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [adminSearch, setAdminSearch] = useState("");

  const [customers, setCustomers] = useState([]);
  const [customerSearch, setCustomerSearch] = useState("");

  const [bookForm, setBookForm] = useState(emptyBook);
  const [editingId, setEditingId] = useState(null);

  const [catForm, setCatForm] = useState({
    category_name: "",
    description: "",
  });

  const [note, setNote] = useState("");

  // ================= THÔNG BÁO =================

  function notify(message, type = "success") {
    clearTimeout(toastTimer.current);

    setToast({
      message,
      type,
      id: Date.now(),
    });

    toastTimer.current = setTimeout(() => {
      setToast(null);
    }, 4000);
  }

  // ================= KIỂM TRA ĐĂNG NHẬP =================

  function checkLogin() {
    if (!loggedIn) {
      setToast(null);
      setShowLoginModal(true);
      return false;
    }

    return true;
  }

  function go(nextPage) {
    const protectedPages = [
      "cart",
      "checkout",
      "profile",
      "success",
    ];

    if (
      protectedPages.includes(nextPage) &&
      !checkLogin()
    ) {
      return;
    }

    setPage(nextPage);
    window.scrollTo(0, 0);
  }

  function openLogin() {
    setShowLoginModal(false);
    setAuthTab("login");
    go("auth");
  }

  function openRegister() {
    setShowLoginModal(false);
    setAuthTab("register");
    go("auth");
  }

  // ================= GỌI API =================

  async function request(
    path,
    method = "GET",
    body,
    activeToken = token
  ) {
    const response = await fetch(API + path, {
      method,

      headers: {
        "Content-Type": "application/json",

        ...(activeToken
          ? { Authorization: `Bearer ${activeToken}` }
          : {}),
      },

      body:
        body === undefined
          ? undefined
          : JSON.stringify(body),
    });

    const data = await response.json();

    if (!response.ok) {
      const error = new Error(
        data.message || "Có lỗi xảy ra"
      );

      error.status = response.status;
      throw error;
    }

    return data;
  }

  async function run(action) {
    if (busyRef.current) return;

    busyRef.current = true;
    setBusy(true);

    try {
      await action();
    } catch (error) {
      notify(
        error.message === "Failed to fetch"
          ? "Không thể kết nối máy chủ. Vui lòng kiểm tra backend."
          : error.message,
        "error"
      );
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  // ================= TẢI DỮ LIỆU =================

  async function loadBooks(q = search, cat = category) {
    const params = new URLSearchParams();

    if (q.trim()) {
      params.set("search", q.trim());
    }

    if (cat) {
      params.set("category_id", cat);
    }

    const data = await request("/books?" + params);

    setBooks(data);
  }

  async function loadCategories() {
    const data = await request("/categories");
    setCategories(data);
  }

  async function loadCart(activeToken = token) {
    if (!activeToken) {
      setCart(emptyCart);
      return emptyCart;
    }

    const data = await request(
      "/cart?session_id=" + encodeURIComponent(session),
      "GET",
      undefined,
      activeToken
    );

    setCart(data);
    return data;
  }

  async function loadOrders(q = "") {
    const params = new URLSearchParams();

    if (q.trim()) {
      params.set("keyword", q.trim());
    }

    if (loggedIn) {
      params.set("mine", "true");
    } else if (!q.trim()) {
      setOrders([]);
      return;
    }

    const data = await request("/orders?" + params);
    setOrders(data);
  }

  async function loadAdminOrders(
    status = statusFilter,
    q = adminSearch
  ) {
    const params = new URLSearchParams({
      status,
      keyword: q,
    });

    const data = await request("/orders?" + params);
    setAdminOrders(data);
  }

  async function loadCustomers(q = customerSearch) {
    const data = await request(
      "/admin/customers?keyword=" +
        encodeURIComponent(q)
    );

    setCustomers(data);
  }

  async function viewOrder(id) {
    const data = await request("/orders/" + id);

    setOrderDetail(data);
    setNote("");
  }

// ================= KHÁCH HÀNG HỦY ĐƠN =================
async function cancelOrder(id) {
  if (!window.confirm("Bạn có chắc chắn muốn hủy đơn hàng này không?")) {
    return;
  }

  await request("/orders/" + id + "/cancel", "PATCH");

  notify("Hủy đơn hàng thành công!");

  // Tải lại chi tiết đơn hàng
  await viewOrder(id);

  // Tải lại danh sách đơn hàng
  await loadOrders("");
}

  useEffect(() => {
    Promise.all([
      loadBooks("", ""),
      loadCategories(),
    ]).catch(() => {
      notify("Không thể tải dữ liệu sách!", "error");
    });

    if (loggedIn) {
      request("/auth/me")
        .then(() => loadCart())
        .catch((error) => {
          if (error.status === 401 || error.status === 403) {
            clearAccount();
            notify(
              "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
              "error"
            );
          } else {
            notify("Không thể tải giỏ hàng!", "error");
          }
        });
    }

    return () => clearTimeout(toastTimer.current);
  }, []);

  // ================= ĐĂNG KÝ =================

  function handleRegister(e) {
    e.preventDefault();

    if (!register.full_name.trim()) {
      notify("Vui lòng nhập họ tên!", "error");
      return;
    }

    if (register.password.length < 6) {
      notify(
        "Mật khẩu phải có ít nhất 6 ký tự!",
        "error"
      );

      return;
    }

    if (register.password !== register.confirm_password) {
      notify("Mật khẩu xác nhận không khớp!", "error");
      return;
    }

    if (!/^0\d{9}$/.test(register.phone.trim())) {
      notify("Số điện thoại không hợp lệ!", "error");
      return;
    }

    run(async () => {
      await request("/auth/register", "POST", register);

      notify("Đăng ký thành công! Vui lòng đăng nhập.");

      setLogin({
        email: register.email,
        password: "",
      });

      setRegister({
        full_name: "",
        email: "",
        phone: "",
        password: "",
        confirm_password: "",
      });

      setAuthTab("login");
    });
  }

  // ================= ĐĂNG NHẬP =================

  function handleLogin(e) {
    e.preventDefault();

    run(async () => {
      const data = await request(
        "/auth/login",
        "POST",
        login
      );

      localStorage.setItem(
        "bookstore_v3_token",
        data.token
      );

      localStorage.setItem(
        "bookstore_v3_user",
        JSON.stringify(data.user)
      );

      setToken(data.token);
      setUser(data.user);

      setLogin({
        email: login.email,
        password: "",
      });

      setCheckout({
        receiver_name: data.user.full_name,
        receiver_phone: data.user.phone,
        shipping_address: "",
        payment_method: "COD",
      });

      setOrders([]);
      setOrderDetail(null);
      setShowLoginModal(false);

      notify(
        `Chào mừng ${data.user.full_name} quay trở lại!`
      );

      if (data.user.role === "ADMIN") {
        setAdminTab("orders");
        setPage("admin");

        const result = await request(
          "/orders",
          "GET",
          undefined,
          data.token
        );

        setAdminOrders(result);
      } else {
        setPage("home");
      }

      window.scrollTo(0, 0);

      await loadCart(data.token);
    });
  }

  // ================= ĐĂNG XUẤT =================

  function clearAccount() {
    localStorage.removeItem("bookstore_v3_token");
    localStorage.removeItem("bookstore_v3_user");
    localStorage.removeItem("bookstore_v3_session");

    setSession(getSession());

    setToken("");
    setUser(null);
    setCart(emptyCart);
    setOrders([]);
    setCustomers([]);
    setAdminOrders([]);
    setOrderDetail(null);
    setSuccess(null);
    setShowLoginModal(false);

    setCheckout({
      receiver_name: "",
      receiver_phone: "",
      shipping_address: "",
      payment_method: "COD",
    });

    setPage("home");
    window.scrollTo(0, 0);
  }

  function logout() {
    clearAccount();
    notify("Đăng xuất thành công!");
  }

  // ================= CHI TIẾT SÁCH =================

  function showBook(id) {
    run(async () => {
      const data = await request("/books/" + id);

      setSelectedBook(data);
      setQuantity(1);

      go("detail");
    });
  }

  // ================= GIỎ HÀNG =================

  function openCart() {
    if (!checkLogin()) return;

    go("cart");

    run(() => loadCart());
  }

  // ================= THÊM GIỎ / MUA NGAY =================

  function addToCart(book, qty = 1, buyNow = false) {
    // Bắt buộc đăng nhập
    if (!checkLogin()) return;

    if (
      !Number.isInteger(qty) ||
      qty < 1 ||
      qty > Number(book.stock)
    ) {
      notify("Số lượng sách không hợp lệ!", "error");
      return;
    }

    run(async () => {
      await request("/cart/items", "POST", {
        session_id: session,
        book_id: book.book_id,
        quantity: qty,
      });

      await loadCart();

      if (buyNow) {
        setSuccess(null);
        go("checkout");
      } else {
        notify(
          `Đã thêm "${book.title}" vào giỏ hàng!`
        );
      }
    });
  }

  function updateQuantity(id, qty) {
    if (!checkLogin()) return;

    if (qty < 1) return;

    run(async () => {
      await request("/cart/items/" + id, "PUT", {
        quantity: qty,
      });

      await loadCart();
    });
  }

  function removeItem(id) {
    if (!checkLogin()) return;

    run(async () => {
      await request("/cart/items/" + id, "DELETE");

      await loadCart();

      notify("Đã xóa sách khỏi giỏ hàng!");
    });
  }

  // ================= TÍNH TIỀN =================

  const shipping =
    Number(cart.items_total) >= 300000 ||
    Number(cart.items_total) === 0
      ? 0
      : 30000;

  const total = Number(cart.items_total) + shipping;

  // ================= ĐẶT HÀNG =================

  function placeOrder(e) {
    e.preventDefault();

    if (!checkLogin()) return;

    if (!cart.items.length) {
      notify("Giỏ hàng đang trống!", "error");
      return;
    }

    if (
      !checkout.receiver_name.trim() ||
      !checkout.shipping_address.trim()
    ) {
      notify(
        "Vui lòng nhập đầy đủ thông tin giao hàng!",
        "error"
      );

      return;
    }

    if (!/^0\d{9}$/.test(checkout.receiver_phone.trim())) {
      notify("Số điện thoại không hợp lệ!", "error");
      return;
    }

    run(async () => {
      let data;

      try {
        data = await request("/orders", "POST", {
          session_id: session,
          ...checkout,
        });
      } catch (error) {
        if (error instanceof TypeError) {
          throw new Error(
            "Mất kết nối. Vui lòng kiểm tra đơn hàng trước khi đặt lại."
          );
        }

        throw error;
      }

      if (!data.order_id) {
        throw new Error(
          "Chưa nhận được mã đơn hàng từ máy chủ."
        );
      }

      setSuccess({
        ...data,
        ...checkout,
        items: cart.items,
        total_items: cart.total_items,
      });

      setCart(emptyCart);

      setCheckout({
        receiver_name: user?.full_name || "",
        receiver_phone: user?.phone || "",
        shipping_address: "",
        payment_method: "COD",
      });

      go("success");

      notify("Bạn đã đặt hàng thành công!");

      loadBooks().catch(() => {});
    });
  }

  // ================= TRA CỨU ĐƠN =================

  function openTracking() {
    setOrderDetail(null);
    setKeyword("");
    setOrders([]);

    go("track");

    if (loggedIn) {
      run(() => loadOrders(""));
    }
  }

  // ================= QUẢN TRỊ =================

  function openAdmin(tab = "orders") {
    if (!isAdmin) return;

    setAdminTab(tab);
    setOrderDetail(null);

    go("admin");

    run(async () => {
      if (tab === "orders") {
        await loadAdminOrders();
      }

      if (tab === "customers") {
        await loadCustomers();
      }

      if (tab === "books" || tab === "categories") {
        await Promise.all([
          loadBooks("", ""),
          loadCategories(),
        ]);
      }
    });
  }

  function saveBook(e) {
    e.preventDefault();

    run(async () => {
      await request(
        editingId ? "/books/" + editingId : "/books",
        editingId ? "PUT" : "POST",
        {
          ...bookForm,
          price: Number(bookForm.price),
          stock: Number(bookForm.stock),
        }
      );

      notify(
        editingId
          ? "Cập nhật sách thành công!"
          : "Thêm sách thành công!"
      );

      setBookForm(emptyBook);
      setEditingId(null);

      await Promise.all([
        loadBooks("", ""),
        loadCategories(),
      ]);
    });
  }

  function deleteBook(book) {
    if (!window.confirm(`Bạn có chắc muốn xóa sách \"${book.title}\" khỏi cửa hàng?`)) return;

    run(async () => {
      await request('/books/' + book.book_id, 'DELETE');
      notify('Đã xóa sách thành công!');
      if (editingId === book.book_id) {
        setEditingId(null);
        setBookForm(emptyBook);
      }
      await Promise.all([loadBooks('', ''), loadCategories()]);
    });
  }

  function saveCategory(e) {
    e.preventDefault();

    run(async () => {
      await request("/categories", "POST", catForm);

      setCatForm({
        category_name: "",
        description: "",
      });

      await loadCategories();

      notify("Thêm danh mục thành công!");
    });
  }

  function deleteCategory(id) {
    if (!window.confirm("Bạn có chắc muốn xóa danh mục?")) {
      return;
    }

    run(async () => {
      await request("/categories/" + id, "DELETE");

      await loadCategories();

      notify("Đã xóa danh mục!");
    });
  }

  function changeStatus(id, status) {
    if (
      status === "Đã hủy" &&
      !window.confirm("Bạn có chắc muốn hủy đơn hàng?")
    ) {
      return;
    }

    run(async () => {
      await request("/orders/" + id + "/status", "PATCH", {
        status,
        note,
      });

      await Promise.all([
        viewOrder(id),
        loadAdminOrders(),
        loadBooks("", ""),
      ]);

      notify("Cập nhật trạng thái đơn hàng thành công!");
    });
  }

  function toggleCustomer(customer) {
    run(async () => {
      await request(
        "/admin/customers/" + customer.user_id + "/status",
        "PATCH",
        {
          is_active: !customer.is_active,
        }
      );

      await loadCustomers();

      notify("Đã cập nhật trạng thái tài khoản!");
    });
  }

  // ================= DANH SÁCH ĐƠN HÀNG =================

  function renderOrders(list) {
    if (!list.length) {
      return (
        <p className="empty">
          Chưa có đơn hàng nào.
        </p>
      );
    }

    return (
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Mã đơn</th>
              <th>Người nhận</th>
              <th>Ngày đặt</th>
              <th>Tổng tiền</th>
              <th>Trạng thái</th>
              <th>Chi tiết</th>
            </tr>
          </thead>

          <tbody>
            {list.map((o) => (
              <tr key={o.order_id}>
                <td>
                  <strong>#DH{o.order_id}</strong>
                </td>

                <td>{o.receiver_name}</td>
                <td>{dateTime(o.created_at)}</td>
                <td>{money(o.total_amount)}</td>

                <td>
                  <span
                    className="status"
                    data-status={o.status}
                  >
                    {o.status}
                  </span>
                </td>

                <td>
                  <button
                    className="btn-outline"
                    onClick={() =>
                      run(async () => {
                        await viewOrder(o.order_id);

                        if (page === "profile") {
                          go("track");
                        }
                      })
                    }
                  >
                    Xem chi tiết
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  // ================= CHI TIẾT ĐƠN HÀNG =================

  function renderDetail(admin = false) {
    const o = orderDetail;

    if (!o) return null;

    return (
      <div className="order-detail">
        <button
          className="btn-outline"
          onClick={() => setOrderDetail(null)}
        >
          ← Quay lại
        </button>

        <h2>Đơn hàng #DH{o.order_id}</h2>

        <p>
          Người nhận: <strong>{o.receiver_name}</strong>
        </p>

        <p>Điện thoại: {o.receiver_phone}</p>
        <p>Địa chỉ: {o.shipping_address}</p>

        <p>
          Thanh toán:{" "}
          {o.payment_method === "COD"
            ? "Khi nhận hàng"
            : "Chuyển khoản"}
        </p>

        <span className="status" data-status={o.status}>
          {o.status}
        </span>

        <h3>Sách đã đặt</h3>

        {o.items?.map((item, index) => (
          <div className="summary-row" key={index}>
            <span>
              {item.title} × {item.quantity}
            </span>

            <strong>{money(item.subtotal)}</strong>
          </div>
        ))}

        <div className="summary-row">
          <span>Phí vận chuyển</span>
          <strong>{money(o.shipping_fee)}</strong>
        </div>

        <div className="summary-row total">
          <span>Tổng tiền</span>
          <strong>{money(o.total_amount)}</strong>
        </div>

        <h3>Lịch sử trạng thái đơn hàng</h3>

        {o.history?.map((h, index) => (
          <div className="history" key={index}>
            <strong>{h.status}</strong>

            <p>{h.note}</p>

            <small>
              {dateTime(h.updated_at)}{" "}
              {h.updated_by_name || ""}
            </small>
          </div>
        ))}

{/* NÚT HỦY ĐƠN DÀNH CHO KHÁCH HÀNG */}
{!admin && o.status === "Chờ xác nhận" && (
  <div className="actions">
    <button
      className="btn-danger"
      disabled={busy}
      onClick={() =>
        run(() => cancelOrder(o.order_id))
      }
    >
      Hủy đơn hàng
    </button>
  </div>
)}

        {admin &&
          !["Hoàn thành", "Đã hủy"].includes(o.status) && (
            <>
              <h3>Cập nhật trạng thái</h3>

              <input
                className="form-control"
                placeholder="Nhập ghi chú..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />

              <div className="actions">
                {statuses.slice(1).map((st) => (
                  <button
                    key={st}
                    disabled={busy || o.status === st}
                    className={
                      st === "Đã hủy"
                        ? "btn-danger"
                        : "btn-primary"
                    }
                    onClick={() =>
                      changeStatus(o.order_id, st)
                    }
                  >
                    {st}
                  </button>
                ))}
              </div>
            </>
          )}
      </div>
    );
  }

  // ================= GIAO DIỆN CHÍNH =================

  return (
    <div>
      {/* HỘP THOẠI YÊU CẦU ĐĂNG NHẬP */}

      {showLoginModal && (
        <LoginModal
          onClose={() => setShowLoginModal(false)}
          onLogin={openLogin}
          onRegister={openRegister}
        />
      )}

      {/* THÔNG BÁO NỔI */}

      {toast && (
        <div
          key={toast.id}
          className={`toast ${toast.type}`}
          role={toast.type === "error" ? "alert" : "status"}
        >
          <div className="toast-icon">
            {toast.type === "success" ? "✓" : "!"}
          </div>

          <div className="toast-content">
            <strong>
              {toast.type === "success"
                ? "Thành công"
                : "Đã xảy ra lỗi"}
            </strong>

            <p>{toast.message}</p>
          </div>

          <button
            className="toast-close"
            onClick={() => setToast(null)}
            aria-label="Đóng thông báo"
          >
            ×
          </button>
        </div>
      )}

      {/* HEADER */}

      <header className="header">
        <div className="container">
          <div className="header-top">
            <button
              className="logo"
              onClick={() => {
                setSearch("");
                setCategory("");
                go("home");

                run(() => loadBooks("", ""));
              }}
            >
              📚 BOOKSTORE
            </button>

            <form
              className="search-bar"
              onSubmit={(e) => {
                e.preventDefault();
                go("home");
                run(() => loadBooks());
              }}
            >
              <input
                placeholder="Tìm tên sách, tác giả..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />

              <button type="submit">
                Tìm kiếm
              </button>
            </form>

            <div className="header-actions">
              <button
                className="btn-outline cart-button"
                onClick={openCart}
              >
                🛒 Giỏ hàng

                <span className="cart-badge">
                  {loggedIn ? cart.total_items : 0}
                </span>
              </button>

              {loggedIn ? (
                <>
                  <button
                    className="btn-primary"
                    onClick={() => {
                      setOrderDetail(null);
                      setOrders([]);
                      go("profile");

                      run(() => loadOrders(""));
                    }}
                  >
                    👤 {user.full_name}
                  </button>

                  <button
                    className="btn-danger"
                    onClick={logout}
                    disabled={busy}
                  >
                    Đăng xuất
                  </button>
                </>
              ) : (
                <button
                  className="btn-primary"
                  onClick={openLogin}
                >
                  👤 Đăng nhập / Đăng ký
                </button>
              )}
            </div>
          </div>

          <nav className="nav-bar">
            <button
              className={page === "home" ? "active" : ""}
              onClick={() => go("home")}
            >
              Trang chủ
            </button>

            <button
              className={page === "cart" ? "active" : ""}
              onClick={openCart}
            >
              Giỏ hàng ({loggedIn ? cart.total_items : 0})
            </button>

            <button
              className={page === "track" ? "active" : ""}
              onClick={openTracking}
            >
              🚚 Tra cứu đơn hàng
            </button>

            {isAdmin && (
              <button
                className={page === "admin" ? "active" : ""}
                onClick={() => openAdmin()}
              >
                ⚙ Quản trị hệ thống
              </button>
            )}
          </nav>
        </div>
      </header>

      <main className="container">

        {/* ================= TRANG CHỦ ================= */}

        {page === "home" && (
          <>
            <section className="hero">
              <div>
                <div className="hero-tag">
                  NHÀ SÁCH TRỰC TUYẾN
                </div>

                <h1>
                  MỞ THẾ GIỚI QUA TỪNG TRANG SÁCH
                </h1>

                <p>
                  Khám phá những cuốn sách yêu thích của bạn.
                  Miễn phí vận chuyển cho đơn hàng từ 300.000 đ.
                </p>

                <button
                  className="btn-accent"
                  onClick={() =>
                    document
                      .getElementById("book-list")
                      ?.scrollIntoView({
                        behavior: "smooth",
                      })
                  }
                >
                  Khám phá sách →
                </button>
              </div>

              <div className="hero-art">📖</div>
            </section>

            <div className="category-bar" id="book-list">
              <button
                className={!category ? "cat active" : "cat"}
                onClick={() => {
                  setCategory("");
                  run(() => loadBooks(search, ""));
                }}
              >
                Tất cả sách
              </button>

              {categories.map((c) => (
                <button
                  key={c.category_id}
                  className={
                    category === c.category_id
                      ? "cat active"
                      : "cat"
                  }
                  onClick={() => {
                    setCategory(c.category_id);

                    run(() =>
                      loadBooks(search, c.category_id)
                    );
                  }}
                >
                  {c.category_name} ({c.book_count})
                </button>
              ))}
            </div>

            <div className="book-grid">
              {books.map((book) => (
                <div
                  className="book-card"
                  key={book.book_id}
                >
                  <img
                    src={book.image_url}
                    alt={book.title}
                    className="book-img"
                    onClick={() => showBook(book.book_id)}
                  />

                  <div className="book-body">
                    <div className="book-cat">
                      {book.category_name}
                    </div>

                    <h3 onClick={() => showBook(book.book_id)}>
                      {book.title}
                    </h3>

                    <p className="muted">
                      Tác giả: {book.author}
                    </p>

                    <p className="muted">
                      Tồn kho: <strong>{book.stock}</strong> cuốn
                    </p>

                    <div className="book-footer">
                      <strong className="price">
                        {money(book.price)}
                      </strong>

                      <button
                        className="btn-outline"
                        disabled={busy || book.stock <= 0}
                        onClick={() => addToCart(book)}
                      >
                        {book.stock > 0
                          ? "+ Thêm giỏ"
                          : "Hết hàng"}
                      </button>
                    </div>

                    {book.stock > 0 && (
                      <button
                        className="btn-primary buy-now"
                        disabled={busy}
                        onClick={() =>
                          addToCart(book, 1, true)
                        }
                      >
                        Mua ngay
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {!books.length && (
              <div className="panel empty">
                Không tìm thấy sách phù hợp.
              </div>
            )}
          </>
        )}

        {/* ================= ĐĂNG NHẬP / ĐĂNG KÝ ================= */}

        {page === "auth" && (
          <div className="panel auth-panel">
            <div className="auth-tabs">
              <button
                className={
                  authTab === "login"
                    ? "btn-primary"
                    : "btn-outline"
                }
                onClick={() => setAuthTab("login")}
              >
                Đăng nhập
              </button>

              <button
                className={
                  authTab === "register"
                    ? "btn-primary"
                    : "btn-outline"
                }
                onClick={() => setAuthTab("register")}
              >
                Đăng ký tài khoản
              </button>
            </div>

            {authTab === "login" ? (
              <form key="login" onSubmit={handleLogin}>
                <h2>Đăng nhập BOOKSTORE</h2>

                <div className="form-group">
                  <label>Email *</label>

                  <input
                    type="email"
                    className="form-control"
                    placeholder="Nhập địa chỉ email"
                    autoComplete="email"
                    value={login.email}
                    onChange={(e) =>
                      setLogin({
                        ...login,
                        email: e.target.value,
                      })
                    }
                    required
                  />
                </div>

                <PasswordInput
                  id="login-password"
                  label="Mật khẩu *"
                  placeholder="Nhập mật khẩu"
                  value={login.password}
                  onChange={(e) =>
                    setLogin({
                      ...login,
                      password: e.target.value,
                    })
                  }
                />

                <button
                  type="submit"
                  className="btn-primary full"
                  disabled={busy}
                >
                  {busy ? "Đang xử lý..." : "Đăng nhập"}
                </button>

                <p className="auth-bottom">
                  Bạn chưa có tài khoản?{" "}

                  <button
                    type="button"
                    className="text-button"
                    onClick={openRegister}
                  >
                    Đăng ký ngay
                  </button>
                </p>
              </form>
            ) : (
              <form
                key="register"
                onSubmit={handleRegister}
              >
                <h2>Đăng ký thành viên mới</h2>

                <div className="form-group">
                  <label>Họ và tên *</label>

                  <input
                    className="form-control"
                    placeholder="Nhập họ tên đầy đủ"
                    value={register.full_name}
                    onChange={(e) =>
                      setRegister({
                        ...register,
                        full_name: e.target.value,
                      })
                    }
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Email *</label>

                  <input
                    type="email"
                    className="form-control"
                    placeholder="VD: nguyenvana@gmail.com"
                    value={register.email}
                    onChange={(e) =>
                      setRegister({
                        ...register,
                        email: e.target.value,
                      })
                    }
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Số điện thoại (10 số) *</label>

                  <input
                    type="tel"
                    className="form-control"
                    placeholder="VD: 0912345678"
                    maxLength={10}
                    value={register.phone}
                    onChange={(e) =>
                      setRegister({
                        ...register,
                        phone: e.target.value,
                      })
                    }
                    required
                  />
                </div>

                <PasswordInput
                  id="register-password"
                  label="Mật khẩu (tối thiểu 6 ký tự) *"
                  placeholder="Nhập mật khẩu"
                  register
                  value={register.password}
                  onChange={(e) =>
                    setRegister({
                      ...register,
                      password: e.target.value,
                    })
                  }
                />

                <PasswordInput
                  id="confirm-password"
                  label="Xác nhận mật khẩu *"
                  placeholder="Nhập lại mật khẩu"
                  register
                  value={register.confirm_password}
                  onChange={(e) =>
                    setRegister({
                      ...register,
                      confirm_password: e.target.value,
                    })
                  }
                />

                <button
                  type="submit"
                  className="btn-primary full"
                  disabled={busy}
                >
                  {busy
                    ? "Đang xử lý..."
                    : "Hoàn tất đăng ký"}
                </button>

                <p className="auth-bottom">
                  Bạn đã có tài khoản?{" "}

                  <button
                    type="button"
                    className="text-button"
                    onClick={openLogin}
                  >
                    Đăng nhập
                  </button>
                </p>
              </form>
            )}
          </div>
        )}

        {/* ================= CHI TIẾT SÁCH ================= */}

        {page === "detail" && selectedBook && (
          <div className="panel">
            <button
              className="btn-outline"
              onClick={() => go("home")}
            >
              ← Quay lại danh sách
            </button>

            <div className="book-detail">
              <img
                src={selectedBook.image_url}
                alt={selectedBook.title}
              />

              <div>
                <div className="book-cat">
                  {selectedBook.category_name}
                </div>

                <h2>{selectedBook.title}</h2>

                <p>Tác giả: {selectedBook.author}</p>

                <h2 className="price">
                  {money(selectedBook.price)}
                </h2>

                <p>
                  Còn lại: {selectedBook.stock} cuốn
                </p>

                <p>
                  {selectedBook.description ||
                    "Chưa có mô tả chi tiết."}
                </p>

                {selectedBook.stock > 0 ? (
                  <div className="actions">
                    <input
                      type="number"
                      className="form-control qty-input"
                      min="1"
                      max={selectedBook.stock}
                      value={quantity}
                      onChange={(e) =>
                        setQuantity(Number(e.target.value))
                      }
                    />

                    <button
                      className="btn-outline"
                      disabled={busy}
                      onClick={() =>
                        addToCart(selectedBook, quantity)
                      }
                    >
                      🛒 Thêm vào giỏ
                    </button>

                    <button
                      className="btn-primary"
                      disabled={busy}
                      onClick={() =>
                        addToCart(
                          selectedBook,
                          quantity,
                          true
                        )
                      }
                    >
                      Mua ngay
                    </button>
                  </div>
                ) : (
                  <p>Sách đã hết hàng.</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ================= GIỎ HÀNG ================= */}

        {page === "cart" && loggedIn && (
          <div className="cart-layout">
            <div className="panel">
              <h2>Giỏ hàng của bạn</h2>

              {!cart.items.length ? (
                <div className="empty">
                  <div className="empty-cart-icon">🛒</div>

                  <p>Giỏ hàng của bạn đang trống.</p>

                  <button
                    className="btn-primary"
                    onClick={() => go("home")}
                  >
                    Tiếp tục mua sắm
                  </button>
                </div>
              ) : (
                cart.items.map((item) => (
                  <div
                    className="cart-item"
                    key={item.cart_item_id}
                  >
                    <img
                      src={item.image_url}
                      alt={item.title}
                    />

                    <div className="cart-info">
                      <strong>{item.title}</strong>

                      <p>{item.author}</p>

                      <span className="price">
                        {money(item.price)}
                      </span>
                    </div>

                    <div className="qty-box">
                      <button
                        disabled={busy || item.quantity <= 1}
                        onClick={() =>
                          updateQuantity(
                            item.cart_item_id,
                            item.quantity - 1
                          )
                        }
                      >
                        −
                      </button>

                      <span>{item.quantity}</span>

                      <button
                        disabled={
                          busy || item.quantity >= item.stock
                        }
                        onClick={() =>
                          updateQuantity(
                            item.cart_item_id,
                            item.quantity + 1
                          )
                        }
                      >
                        +
                      </button>
                    </div>

                    <strong>{money(item.subtotal)}</strong>

                    <button
                      className="btn-danger"
                      disabled={busy}
                      onClick={() =>
                        removeItem(item.cart_item_id)
                      }
                    >
                      Xóa
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="panel">
              <h3>Tổng kết đơn hàng</h3>

              <div className="summary-row">
                <span>Số lượng</span>
                <strong>{cart.total_items} cuốn</strong>
              </div>

              <div className="summary-row">
                <span>Tạm tính</span>
                <strong>{money(cart.items_total)}</strong>
              </div>

              <div className="summary-row">
                <span>Phí vận chuyển</span>

                <strong>
                  {shipping ? money(shipping) : "Miễn phí"}
                </strong>
              </div>

              <div className="summary-row total">
                <span>Tổng tiền</span>
                <strong>{money(total)}</strong>
              </div>

              <p className="muted">
                Miễn phí vận chuyển cho đơn hàng từ 300.000 đ.
              </p>

              <button
                className="btn-primary full"
                disabled={!cart.items.length || busy}
                onClick={() => go("checkout")}
              >
                Tiến hành mua hàng →
              </button>
            </div>
          </div>
        )}

        {/* ================= THANH TOÁN ================= */}

        {page === "checkout" && loggedIn && (
          <div className="panel checkout-panel">
            <button
              className="btn-outline"
              onClick={openCart}
            >
              ← Quay lại giỏ hàng
            </button>

            <h2>Thông tin giao hàng</h2>

            <form onSubmit={placeOrder}>
              <div className="form-group">
                <label>Họ tên người nhận *</label>

                <input
                  className="form-control"
                  placeholder="Nhập họ tên người nhận"
                  value={checkout.receiver_name}
                  onChange={(e) =>
                    setCheckout({
                      ...checkout,
                      receiver_name: e.target.value,
                    })
                  }
                  required
                />
              </div>

              <div className="form-group">
                <label>Số điện thoại *</label>

                <input
                  type="tel"
                  className="form-control"
                  placeholder="Nhập số điện thoại"
                  maxLength={10}
                  value={checkout.receiver_phone}
                  onChange={(e) =>
                    setCheckout({
                      ...checkout,
                      receiver_phone: e.target.value,
                    })
                  }
                  required
                />
              </div>

              <div className="form-group">
                <label>Địa chỉ nhận hàng *</label>

                <textarea
                  className="form-control"
                  placeholder="Số nhà, đường, phường/xã, tỉnh/thành phố..."
                  value={checkout.shipping_address}
                  onChange={(e) =>
                    setCheckout({
                      ...checkout,
                      shipping_address: e.target.value,
                    })
                  }
                  required
                />
              </div>

              <h3>Phương thức thanh toán</h3>

              {[
                ["COD", "🚚 Thanh toán khi nhận hàng (COD)"],
                [
                  "BANK_TRANSFER",
                  "🏦 Chuyển khoản ngân hàng (demo)",
                ],
              ].map(([value, label]) => (
                <label
                  key={value}
                  className={
                    checkout.payment_method === value
                      ? "payment selected"
                      : "payment"
                  }
                >
                  <input
                    type="radio"
                    name="payment"
                    checked={
                      checkout.payment_method === value
                    }
                    onChange={() =>
                      setCheckout({
                        ...checkout,
                        payment_method: value,
                      })
                    }
                  />

                  {label}
                </label>
              ))}

              <h3>Thông tin đơn hàng</h3>

              {cart.items.map((item) => (
                <div
                  className="summary-row"
                  key={item.cart_item_id}
                >
                  <span>
                    {item.title} × {item.quantity}
                  </span>

                  <strong>
                    {money(item.subtotal)}
                  </strong>
                </div>
              ))}

              <div className="summary-row">
                <span>Tiền sách</span>
                <strong>{money(cart.items_total)}</strong>
              </div>

              <div className="summary-row">
                <span>Phí vận chuyển</span>

                <strong>
                  {shipping ? money(shipping) : "Miễn phí"}
                </strong>
              </div>

              <div className="summary-row total">
                <span>Tổng thanh toán</span>
                <strong>{money(total)}</strong>
              </div>

              <button
                type="submit"
                className="btn-primary full"
                disabled={busy || !cart.items.length}
              >
                {busy
                  ? "Đang xử lý đơn hàng..."
                  : "Xác nhận mua hàng"}
              </button>
            </form>
          </div>
        )}

        {/* ================= ĐẶT HÀNG THÀNH CÔNG ================= */}

        {page === "success" && success && loggedIn && (
          <div className="panel success-panel">
            <div className="success-icon">✓</div>

            <h2>Đặt hàng thành công!</h2>

            <p>
              Cảm ơn <strong>{success.receiver_name}</strong>{" "}
              đã mua sách tại BOOKSTORE!
            </p>

            <p className="muted">
              Đơn hàng của bạn đã được ghi nhận và đang
              chờ xác nhận.
            </p>

            <div className="receipt">
              <div className="summary-row">
                <span>Mã đơn hàng</span>

                <strong>#DH{success.order_id}</strong>
              </div>

              <div className="summary-row">
                <span>Người nhận</span>

                <strong>{success.receiver_name}</strong>
              </div>

              <div className="summary-row">
                <span>Số điện thoại</span>

                <strong>{success.receiver_phone}</strong>
              </div>

              <div className="summary-row">
                <span>Địa chỉ giao hàng</span>

                <strong>{success.shipping_address}</strong>
              </div>

              <div className="summary-row">
                <span>Số lượng sách</span>

                <strong>{success.total_items} cuốn</strong>
              </div>

              <div className="summary-row">
                <span>Phí vận chuyển</span>

                <strong>
                  {Number(success.shipping_fee) === 0
                    ? "Miễn phí"
                    : money(success.shipping_fee)}
                </strong>
              </div>

              <div className="summary-row">
                <span>Thanh toán</span>

                <strong>
                  {success.payment_method === "COD"
                    ? "Khi nhận hàng"
                    : "Chuyển khoản (demo)"}
                </strong>
              </div>

              <div className="summary-row">
                <span>Trạng thái</span>

                <span className="status">
                  Chờ xác nhận
                </span>
              </div>

              <div className="summary-row total">
                <span>Tổng thanh toán</span>

                <strong>
                  {money(success.total_amount)}
                </strong>
              </div>
            </div>

            <div className="actions center">
              <button
                className="btn-primary"
                onClick={() => {
                  setKeyword("#DH" + success.order_id);
                  setOrderDetail(null);

                  go("track");

                  run(async () => {
                    await loadOrders(
                      "#DH" + success.order_id
                    );

                    await viewOrder(success.order_id);
                  });
                }}
              >
                Theo dõi đơn hàng
              </button>

              <button
                className="btn-outline"
                onClick={() => go("home")}
              >
                Tiếp tục mua sắm
              </button>
            </div>
          </div>
        )}

        {/* ================= HỒ SƠ NGƯỜI DÙNG ================= */}

        {page === "profile" && loggedIn && (
          <div className="panel">
            <h2>Thông tin tài khoản</h2>

            <div className="profile-info">
              <p>
                Họ tên: <strong>{user.full_name}</strong>
              </p>

              <p>Email: {user.email}</p>

              <p>Số điện thoại: {user.phone}</p>

              <p>
                Vai trò:{" "}
                {isAdmin ? "Quản trị viên" : "Khách hàng"}
              </p>
            </div>

            <h3>Lịch sử mua hàng</h3>

            {renderOrders(orders)}
          </div>
        )}

        {/* ================= TRA CỨU ĐƠN HÀNG ================= */}

        {page === "track" && (
          <div className="panel">
            <h2>Tra cứu đơn hàng</h2>

            <form
              className="actions"
              onSubmit={(e) => {
                e.preventDefault();

                setOrderDetail(null);

                run(() => loadOrders(keyword));
              }}
            >
              <input
                className="form-control"
                placeholder="Nhập mã đơn hàng hoặc số điện thoại"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                required={!loggedIn}
              />

              <button
                className="btn-primary"
                type="submit"
              >
                Tra cứu
              </button>
            </form>

            {orderDetail
              ? renderDetail(false)
              : renderOrders(orders)}
          </div>
        )}

        {/* ================= TRANG QUẢN TRỊ ================= */}

        {page === "admin" && isAdmin && (
          <div className="panel">
            <h2>Quản trị hệ thống</h2>

            <div className="actions">
              {[
                ["orders", "Đơn hàng"],
                ["books", "Sách"],
                ["categories", "Danh mục"],
                ["customers", "Khách hàng"],
              ].map(([id, label]) => (
                <button
                  key={id}
                  className={
                    adminTab === id
                      ? "btn-primary"
                      : "btn-outline"
                  }
                  onClick={() => openAdmin(id)}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* QUẢN LÝ ĐƠN HÀNG */}

            {adminTab === "orders" && (
              <>
                <h3>Quản lý đơn hàng</h3>

                <form
                  className="actions"
                  onSubmit={(e) => {
                    e.preventDefault();
                    setOrderDetail(null);

                    run(() => loadAdminOrders());
                  }}
                >
                  <input
                    className="form-control"
                    placeholder="Tìm mã đơn, tên, số điện thoại"
                    value={adminSearch}
                    onChange={(e) =>
                      setAdminSearch(e.target.value)
                    }
                  />

                  <select
                    className="form-control"
                    value={statusFilter}
                    onChange={(e) =>
                      setStatusFilter(e.target.value)
                    }
                  >
                    <option value="">
                      Tất cả trạng thái
                    </option>

                    {statuses.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>

                  <button
                    className="btn-primary"
                    type="submit"
                  >
                    Lọc đơn
                  </button>
                </form>

                {orderDetail
                  ? renderDetail(true)
                  : renderOrders(adminOrders)}
              </>
            )}

            {/* QUẢN LÝ DANH MỤC */}

            {adminTab === "categories" && (
              <>
                <h3>Quản lý danh mục</h3>

                <form
                  className="actions"
                  onSubmit={saveCategory}
                >
                  <input
                    className="form-control"
                    placeholder="Tên danh mục"
                    value={catForm.category_name}
                    onChange={(e) =>
                      setCatForm({
                        ...catForm,
                        category_name: e.target.value,
                      })
                    }
                    required
                  />

                  <input
                    className="form-control"
                    placeholder="Mô tả"
                    value={catForm.description}
                    onChange={(e) =>
                      setCatForm({
                        ...catForm,
                        description: e.target.value,
                      })
                    }
                  />

                  <button
                    type="submit"
                    className="btn-primary"
                    disabled={busy}
                  >
                    Thêm danh mục
                  </button>
                </form>

                {categories.map((c) => (
                  <div
                    className="summary-row"
                    key={c.category_id}
                  >
                    <span>
                      {c.category_name} ({c.book_count} sách)
                    </span>

                    <button
                      className="btn-danger"
                      onClick={() =>
                        deleteCategory(c.category_id)
                      }
                    >
                      Xóa
                    </button>
                  </div>
                ))}
              </>
            )}

            {/* QUẢN LÝ SÁCH */}

            {adminTab === "books" && (
              <>
                <h3>
                  {editingId ? "Cập nhật sách" : "Thêm sách"}
                </h3>

                <form
                  className="form-grid"
                  onSubmit={saveBook}
                >
                  {[
                    ["title", "Tên sách", "text"],
                    ["author", "Tác giả", "text"],
                    ["price", "Giá bán", "number"],
                    ["stock", "Tồn kho", "number"],
                    ["image_url", "Đường dẫn ảnh", "text"],
                    ["description", "Mô tả", "text"],
                  ].map(([key, label, type]) => (
                    <div className="form-group" key={key}>
                      <label>{label}</label>

                      <input
                        className="form-control"
                        type={type}
                        min={
                          type === "number"
                            ? key === "price"
                              ? 1
                              : 0
                            : undefined
                        }
                        value={bookForm[key] ?? ""}
                        onChange={(e) =>
                          setBookForm({
                            ...bookForm,
                            [key]: e.target.value,
                          })
                        }
                        required={
                          ![
                            "image_url",
                            "description",
                          ].includes(key)
                        }
                      />
                    </div>
                  ))}

                  <div className="form-group image-preview-group">
                    <label>Xem trước ảnh bìa</label>
                    {bookForm.image_url ? (
  <>
    <img
      src={bookForm.image_url}
      alt="Ảnh bìa sách"
      onLoad={(e) => { e.currentTarget.style.display = "block"; }}
    />

    <p className="image-help">
      Nếu ảnh không hiện, hãy kiểm tra link có mở trực tiếp ra ảnh và bắt đầu bằng https:// hay không.
      Link trang Google Images/Facebook thường không dùng trực tiếp được.
    </p>
  </>
) : (
  <p className="image-help">
    Dán đường dẫn trực tiếp đến tệp ảnh (jpg, jpeg, png hoặc webp) vào ô Đường dẫn ảnh.
  </p>
)}
                  </div>

                  <div className="form-group">
                    <label>Danh mục</label>

                    <select
                      className="form-control"
                      value={bookForm.category_id}
                      onChange={(e) =>
                        setBookForm({
                          ...bookForm,
                          category_id: e.target.value,
                        })
                      }
                      required
                    >
                      <option value="">
                        Chọn danh mục
                      </option>

                      {categories.map((c) => (
                        <option
                          key={c.category_id}
                          value={c.category_id}
                        >
                          {c.category_name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="actions">
                    <button
                      className="btn-primary"
                      type="submit"
                      disabled={busy}
                    >
                      {editingId
                        ? "Cập nhật sách"
                        : "Thêm sách"}
                    </button>

                    {editingId && (
                      <button
                        type="button"
                        className="btn-outline"
                        onClick={() => {
                          setEditingId(null);
                          setBookForm(emptyBook);
                        }}
                      >
                        Hủy sửa
                      </button>
                    )}
                  </div>
                </form>

                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Tên sách</th>
                        <th>Tác giả</th>
                        <th>Giá</th>
                        <th>Tồn kho</th>
                        <th>Thao tác</th>
                      </tr>
                    </thead>

                    <tbody>
                      {books.map((b) => (
                        <tr key={b.book_id}>
                          <td>{b.title}</td>
                          <td>{b.author}</td>
                          <td>{money(b.price)}</td>
                          <td>{b.stock}</td>

                          <td>
                            <button
                              className="btn-primary"
                              onClick={() => {
                                setEditingId(b.book_id);
                                setBookForm({ ...b });
                                window.scrollTo(0, 0);
                              }}
                            >
                              Sửa sách / Tồn kho
                            </button>
                            <button
                              type="button"
                              className="btn-danger"
                              disabled={busy}
                              onClick={() => deleteBook(b)}
                              style={{ marginLeft: 8 }}
                            >
                              Xóa sách
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {/* QUẢN LÝ KHÁCH HÀNG */}

            {adminTab === "customers" && (
              <>
                <h3>Quản lý khách hàng</h3>

                <form
                  className="actions"
                  onSubmit={(e) => {
                    e.preventDefault();

                    run(() => loadCustomers());
                  }}
                >
                  <input
                    className="form-control"
                    placeholder="Tên, email, số điện thoại"
                    value={customerSearch}
                    onChange={(e) =>
                      setCustomerSearch(e.target.value)
                    }
                  />

                  <button
                    className="btn-primary"
                    type="submit"
                  >
                    Tìm kiếm
                  </button>
                </form>

                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Họ tên</th>
                        <th>Email</th>
                        <th>Điện thoại</th>
                        <th>Số đơn</th>
                        <th>Chi tiêu</th>
                        <th>Trạng thái</th>
                        <th>Thao tác</th>
                      </tr>
                    </thead>

                    <tbody>
                      {customers.map((c) => (
                        <tr key={c.user_id}>
                          <td>{c.full_name}</td>
                          <td>{c.email}</td>
                          <td>{c.phone}</td>
                          <td>{c.total_orders}</td>
                          <td>{money(c.total_spent)}</td>

                          <td>
                            {c.is_active
                              ? "Hoạt động"
                              : "Đã khóa"}
                          </td>

                          <td>
                            <button
                              className={
                                c.is_active
                                  ? "btn-danger"
                                  : "btn-primary"
                              }
                              disabled={busy}
                              onClick={() =>
                                toggleCustomer(c)
                              }
                            >
                              {c.is_active
                                ? "Khóa"
                                : "Mở khóa"}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}
      </main>

      {/* FOOTER */}

      <footer className="footer">
        <strong>📚 BOOKSTORE</strong>

        <p>Nhà sách trực tuyến — Kết nối tri thức</p>

        <p>© 2026 BOOKSTORE. All rights reserved.</p>
      </footer>
    </div>
  );
}