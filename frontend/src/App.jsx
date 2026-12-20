import React, { useState, useEffect } from 'react';

const API_URL = 'http://localhost:5000/api';

function getSessionId() {
  let sid = localStorage.getItem('bookstore_v2_session');
  if (!sid) {
    sid = 'sess_' + Math.random().toString(36).substring(2, 12);
    localStorage.setItem('bookstore_v2_session', sid);
  }
  return sid;
}

function formatVND(amount) {
  return Number(amount || 0).toLocaleString('vi-VN') + ' đ';
}

function formatDateTime(dt) {
  if (!dt) return '';
  return new Date(dt).toLocaleString('vi-VN');
}

function getStatusBadgeStyle(status) {
  switch (status) {
    case 'Chờ xác nhận':
      return { background: '#FEF3C7', color: '#92400E', border: '1px solid #F59E0B' };
    case 'Đang chuẩn bị hàng':
      return { background: '#E0F2FE', color: '#075985', border: '1px solid #0284C7' };
    case 'Đang giao':
      return { background: '#EDE9FE', color: '#5B21B6', border: '1px solid #7C3AED' };
    case 'Hoàn thành':
      return { background: '#DCFCE7', color: '#166534', border: '1px solid #16A34A' };
    case 'Đã hủy':
      return { background: '#FEE2E2', color: '#991B1B', border: '1px solid #DC2626' };
    default:
      return { background: '#F3F4F6', color: '#374151' };
  }
}

export default function App() {
  const sessionId = getSessionId();

  // Điều hướng trang: home | detail | cart | checkout | track | admin
  const [page, setPage] = useState('home');
  const [adminTab, setAdminTab] = useState('orders'); // orders | books | categories

  // Dữ liệu V1.0 (Danh mục, Sách, Giỏ hàng)
  const [categories, setCategories] = useState([]);
  const [books, setBooks] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [selectedBook, setSelectedBook] = useState(null);
  const [detailQty, setDetailQty] = useState(1);
  const [cart, setCart] = useState({ items: [], total_items: 0, items_total: 0 });

  // Đặt hàng V1.0
  const [checkoutForm, setCheckoutForm] = useState({
    receiver_name: '',
    receiver_phone: '',
    shipping_address: '',
    payment_method: 'COD',
  });
  const [orderSuccess, setOrderSuccess] = useState(null);

  // Quản trị Danh mục & Sách V1.0
  const [catForm, setCatForm] = useState({ category_name: '', description: '' });
  const [bookForm, setBookForm] = useState({
    category_id: '',
    title: '',
    author: '',
    price: '',
    stock: '',
    image_url: '',
    description: '',
  });
  const [editingBookId, setEditingBookId] = useState(null);
  const [stockInputs, setStockInputs] = useState({});

  // Dữ liệu V2.0: Quản lý & Tra cứu đơn hàng
  const [adminOrders, setAdminOrders] = useState([]);
  const [orderFilterStatus, setOrderFilterStatus] = useState('');
  const [orderSearchKeyword, setOrderSearchKeyword] = useState('');
  const [selectedOrderDetail, setSelectedOrderDetail] = useState(null);
  const [statusNote, setStatusNote] = useState('');

  // Tra cứu đơn phía khách hàng (V2.0)
  const [trackKeyword, setTrackKeyword] = useState('');
  const [customerOrders, setCustomerOrders] = useState([]);
  const [trackedOrderDetail, setTrackedOrderDetail] = useState(null);

  // Thông báo trạng thái
  const [toast, setToast] = useState({ type: '', text: '' });
  const showToast = (type, text) => {
    setToast({ type, text });
    setTimeout(() => setToast({ type: '', text: '' }), 4000);
  };

  // ==================== API LOADERS ====================
  const fetchCategories = async () => {
    try {
      const res = await fetch(`${API_URL}/categories`);
      const data = await res.json();
      setCategories(Array.isArray(data) ? data : []);
      if (data.length > 0 && !bookForm.category_id) {
        setBookForm((prev) => ({ ...prev, category_id: data[0].category_id }));
      }
    } catch {
      showToast('error', 'Không thể kết nối máy chủ Backend (cổng 5000)');
    }
  };

  const fetchBooks = async (search = searchInput, catId = selectedCategory) => {
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.append('search', search.trim());
      if (catId) params.append('category_id', catId);
      const res = await fetch(`${API_URL}/books?${params.toString()}`);
      const data = await res.json();
      const list = Array.isArray(data) ? data : [];
      setBooks(list);

      const stocks = {};
      list.forEach((b) => {
        stocks[b.book_id] = b.stock;
      });
      setStockInputs(stocks);
    } catch {
      showToast('error', 'Lỗi tải danh sách sách');
    }
  };

  const fetchCart = async () => {
    try {
      const res = await fetch(`${API_URL}/cart?session_id=${sessionId}`);
      const data = await res.json();
      if (res.ok && Array.isArray(data.items)) {
        setCart(data);
      } else {
        setCart({ items: [], total_items: 0, items_total: 0 });
      }
    } catch {
      setCart({ items: [], total_items: 0, items_total: 0 });
    }
  };

  // V2.0: Tải toàn bộ đơn hàng cho Admin
  const fetchAdminOrders = async (status = orderFilterStatus, keyword = orderSearchKeyword) => {
    try {
      const params = new URLSearchParams();
      if (status) params.append('status', status);
      if (keyword.trim()) params.append('keyword', keyword.trim());
      const res = await fetch(`${API_URL}/orders?${params.toString()}`);
      const data = await res.json();
      setAdminOrders(Array.isArray(data) ? data : []);
    } catch {
      showToast('error', 'Lỗi tải danh sách đơn hàng');
    }
  };

  // V2.0: Tải đơn hàng của khách (theo session hiện tại hoặc từ khóa tra cứu)
  const fetchCustomerOrders = async (kw = trackKeyword) => {
    try {
      const params = new URLSearchParams();
      if (kw.trim()) {
        params.append('keyword', kw.trim());
      } else {
        params.append('session_id', sessionId);
      }
      const res = await fetch(`${API_URL}/orders?${params.toString()}`);
      const data = await res.json();
      setCustomerOrders(Array.isArray(data) ? data : []);
    } catch {
      showToast('error', 'Lỗi tra cứu đơn hàng');
    }
  };

  useEffect(() => {
    fetchCategories();
    fetchBooks('', '');
    fetchCart();
    fetchAdminOrders('', '');
    fetchCustomerOrders('');
  }, []);

  // ==================== HANDLERS V1.0 ====================
  const handleSearch = (e) => {
    e.preventDefault();
    setPage('home');
    fetchBooks(searchInput, selectedCategory);
  };

  const handleFilterCategory = (catId) => {
    setSelectedCategory(catId);
    setPage('home');
    fetchBooks(searchInput, catId);
  };

  const handleViewDetail = async (bookId) => {
    try {
      const res = await fetch(`${API_URL}/books/${bookId}`);
      const data = await res.json();
      if (!res.ok) return showToast('error', data.message);
      setSelectedBook(data);
      setDetailQty(1);
      setPage('detail');
    } catch {
      showToast('error', 'Không thể tải chi tiết sách');
    }
  };

  const handleAddToCart = async (bookId, quantity = 1) => {
    try {
      const res = await fetch(`${API_URL}/cart/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sessionId, book_id: bookId, quantity }),
      });
      const data = await res.json();
      if (!res.ok) return showToast('error', data.message);
      showToast('success', data.message);
      fetchCart();
    } catch {
      showToast('error', 'Lỗi thêm sách vào giỏ hàng');
    }
  };

  const handleUpdateCartQty = async (itemId, newQty) => {
    if (newQty <= 0) return;
    try {
      const res = await fetch(`${API_URL}/cart/items/${itemId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quantity: newQty }),
      });
      const data = await res.json();
      if (!res.ok) return showToast('error', data.message);
      fetchCart();
    } catch {
      showToast('error', 'Lỗi cập nhật số lượng');
    }
  };

  const handleRemoveCartItem = async (itemId) => {
    try {
      const res = await fetch(`${API_URL}/cart/items/${itemId}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) return showToast('error', data.message);
      showToast('success', data.message);
      fetchCart();
    } catch {
      showToast('error', 'Lỗi xóa sản phẩm');
    }
  };

  const shippingFee = cart.items_total >= 300000 || cart.items_total === 0 ? 0 : 30000;
  const grandTotal = Number(cart.items_total) + shippingFee;

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch(`${API_URL}/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sessionId, ...checkoutForm }),
      });
      const data = await res.json();
      if (!res.ok) return showToast('error', data.message);
      setOrderSuccess(data);
      setCheckoutForm({
        receiver_name: '',
        receiver_phone: '',
        shipping_address: '',
        payment_method: 'COD',
      });
      fetchCart();
      fetchBooks();
      fetchAdminOrders();
      fetchCustomerOrders('');
      showToast('success', 'Đặt hàng thành công!');
    } catch {
      showToast('error', 'Lỗi khi gửi đơn hàng');
    }
  };

  const handleAddCategory = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch(`${API_URL}/categories`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(catForm),
      });
      const data = await res.json();
      if (!res.ok) return showToast('error', data.message);
      showToast('success', data.message);
      setCatForm({ category_name: '', description: '' });
      fetchCategories();
    } catch {
      showToast('error', 'Lỗi thêm danh mục');
    }
  };

  const handleDeleteCategory = async (id, name) => {
    if (!window.confirm(`Bạn có chắc muốn xóa danh mục "${name}"?`)) return;
    try {
      const res = await fetch(`${API_URL}/categories/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) return showToast('error', data.message);
      showToast('success', data.message);
      fetchCategories();
    } catch {
      showToast('error', 'Lỗi xóa danh mục');
    }
  };

  const handleSaveBook = async (e) => {
    e.preventDefault();
    try {
      const url = editingBookId ? `${API_URL}/books/${editingBookId}` : `${API_URL}/books`;
      const method = editingBookId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bookForm),
      });
      const data = await res.json();
      if (!res.ok) return showToast('error', data.message);
      showToast('success', data.message);
      setEditingBookId(null);
      setBookForm({
        category_id: categories[0]?.category_id || '',
        title: '',
        author: '',
        price: '',
        stock: '',
        image_url: '',
        description: '',
      });
      fetchBooks();
      fetchCategories();
    } catch {
      showToast('error', 'Lỗi lưu thông tin sách');
    }
  };

  const startEditBook = (book) => {
    setEditingBookId(book.book_id);
    setBookForm({
      category_id: book.category_id,
      title: book.title,
      author: book.author,
      price: book.price,
      stock: book.stock,
      image_url: book.image_url || '',
      description: book.description || '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleUpdateStock = async (bookId) => {
    try {
      const res = await fetch(`${API_URL}/books/${bookId}/stock`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stock: Number(stockInputs[bookId]) }),
      });
      const data = await res.json();
      if (!res.ok) return showToast('error', data.message);
      showToast('success', data.message);
      fetchBooks();
    } catch {
      showToast('error', 'Lỗi cập nhật tồn kho');
    }
  };

  // ==================== HANDLERS V2.0 (ĐƠN HÀNG & TRẠNG THÁI) ====================
  const handleViewOrderDetail = async (orderId, target = 'admin') => {
    try {
      const res = await fetch(`${API_URL}/orders/${orderId}`);
      const data = await res.json();
      if (!res.ok) return showToast('error', data.message);
      if (target === 'admin') {
        setSelectedOrderDetail(data);
        setStatusNote('');
      } else {
        setTrackedOrderDetail(data);
      }
    } catch {
      showToast('error', 'Lỗi tải chi tiết đơn hàng');
    }
  };

  const handleUpdateOrderStatus = async (orderId, newStatus) => {
    if (
      newStatus === 'Đã hủy' &&
      !window.confirm(`Xác nhận HỦY đơn #DH${orderId}? Hệ thống sẽ tự động hoàn trả lại tồn kho.`)
    ) {
      return;
    }
    try {
      const res = await fetch(`${API_URL}/orders/${orderId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus, note: statusNote }),
      });
      const data = await res.json();
      if (!res.ok) return showToast('error', data.message);
      showToast('success', data.message);
      setStatusNote('');
      fetchAdminOrders();
      fetchBooks(); // Cập nhật lại tồn kho nếu vừa hủy đơn
      handleViewOrderDetail(orderId, 'admin');
    } catch {
      showToast('error', 'Lỗi cập nhật trạng thái đơn hàng');
    }
  };
  // V2.0: Khách hàng tự hủy đơn (chỉ khi Chờ xác nhận)
  const handleCancelOrderByCustomer = async (orderId) => {
    if (!window.confirm(`Bạn có chắc muốn hủy đơn hàng #DH${orderId}?`)) return;
    try {
      const res = await fetch(`${API_URL}/orders/${orderId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'Đã hủy', note: 'Khách hàng tự hủy đơn hàng' }),
      });
      const data = await res.json();
      if (!res.ok) return showToast('error', data.message);
      showToast('success', `Đã hủy đơn hàng #DH${orderId} thành công`);
      fetchCustomerOrders(trackKeyword);
      fetchAdminOrders();
      fetchBooks(); // Cập nhật lại tồn kho trên trang chủ
      if (trackedOrderDetail?.order_id === orderId) {
        handleViewOrderDetail(orderId, 'customer');
      }
    } catch {
      showToast('error', 'Lỗi khi hủy đơn hàng');
    }
  };

  return (
    <div>
      {/* HEADER */}
      <header className="header">
        <div className="container">
          <div className="header-top">
            <div
              className="logo"
              onClick={() => {
                setPage('home');
                setSelectedCategory('');
                setSearchInput('');
                fetchBooks('', '');
              }}
            >
              <span className="logo-badge">📚</span>
              <span>BOOKSTORE</span>
            </div>

            <form className="search-bar" onSubmit={handleSearch}>
              <input
                type="text"
                placeholder="Tìm tên sách, tác giả..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
              />
              <button type="submit">Tìm kiếm</button>
            </form>

            <div className="header-actions">
              <button className="btn-cart" onClick={() => setPage('cart')}>
                🛒 Giỏ hàng <span className="cart-badge">{cart.total_items || 0}</span>
              </button>
            </div>
          </div>

          <nav className="nav-bar">
            <button
              className={`nav-link ${page === 'home' ? 'active' : ''}`}
              onClick={() => setPage('home')}
            >
              Trang chủ
            </button>
            <button
              className={`nav-link ${page === 'cart' ? 'active' : ''}`}
              onClick={() => setPage('cart')}
            >
              Giỏ hàng ({cart.total_items || 0})
            </button>
            <button
              className={`nav-link ${page === 'track' ? 'active' : ''}`}
              onClick={() => {
                setPage('track');
                setTrackedOrderDetail(null);
                fetchCustomerOrders('');
              }}
            >
              🚚 Tra cứu đơn hàng
            </button>
            <button
              className={`nav-link ${page === 'admin' ? 'active' : ''}`}
              onClick={() => {
                setPage('admin');
                fetchAdminOrders();
              }}
            >
              🛠️ Quản trị hệ thống (V2.0)
            </button>
          </nav>
        </div>
      </header>

      <main className="container">
        {toast.text && (
          <div className={`alert ${toast.type === 'error' ? 'alert-error' : 'alert-success'}`}>
            {toast.text}
          </div>
        )}

        {/* ==================== 1. TRANG CHỦ (V1.0) ==================== */}
        {page === 'home' && (
          <>
            <section className="hero">
              <div>
                <div className="hero-tag">KHÔNG GIAN TRI THỨC • PHIÊN BẢN V2.0</div>
                <h1>MỞ THẾ GIỚI QUA TỪNG TRANG SÁCH</h1>
                <p>
                  Khám phá kho sách phong phú, đặt hàng trực tuyến và theo dõi hành trình đơn hàng theo thời gian thực.
                </p>
                <button
                  className="btn-accent"
                  onClick={() => document.getElementById('book-list')?.scrollIntoView({ behavior: 'smooth' })}
                >
                  Khám phá sách →
                </button>
              </div>
              <div className="hero-art">📖</div>
            </section>

            <div className="category-bar" id="book-list">
              <button
                className={`cat-pill ${selectedCategory === '' ? 'active' : ''}`}
                onClick={() => handleFilterCategory('')}
              >
                Tất cả sách
              </button>
              {categories.map((c) => (
                <button
                  key={c.category_id}
                  className={`cat-pill ${String(selectedCategory) === String(c.category_id) ? 'active' : ''}`}
                  onClick={() => handleFilterCategory(c.category_id)}
                >
                  {c.category_name} ({c.book_count})
                </button>
              ))}
            </div>

            {books.length === 0 ? (
              <div className="panel" style={{ textAlign: 'center', padding: 40 }}>
                <p style={{ color: 'var(--muted)' }}>Không tìm thấy sách phù hợp hoặc chưa có sách mở bán.</p>
              </div>
            ) : (
              <div className="book-grid">
                {books.map((book) => (
                  <div key={book.book_id} className="book-card">
                    <img
                      src={book.image_url}
                      alt={book.title}
                      className="book-img"
                      onClick={() => handleViewDetail(book.book_id)}
                    />
                    <div className="book-body">
                      <div className="book-cat">{book.category_name}</div>
                      <div className="book-title" onClick={() => handleViewDetail(book.book_id)}>
                        {book.title}
                      </div>
                      <div className="book-author">Tác giả: {book.author}</div>
                      <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 10 }}>
                        Tồn kho: <strong>{book.stock}</strong> cuốn
                      </div>
                      <div className="book-footer">
                        <span className="book-price">{formatVND(book.price)}</span>
                        <button
                          className="btn-primary"
                          disabled={book.stock <= 0}
                          onClick={() => handleAddToCart(book.book_id, 1)}
                        >
                          {book.stock > 0 ? '+ Thêm giỏ' : 'Hết hàng'}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* ==================== 2. CHI TIẾT SÁCH (V1.0) ==================== */}
        {page === 'detail' && selectedBook && (
          <div className="panel">
            <button className="btn-outline" onClick={() => setPage('home')} style={{ marginBottom: 20 }}>
              ← Quay lại danh sách
            </button>
            <div style={{ display: 'grid', gridTemplateColumns: '300px 1fr', gap: 32 }}>
              <img
                src={selectedBook.image_url}
                alt={selectedBook.title}
                style={{ width: '100%', borderRadius: 12, objectFit: 'cover' }}
              />
              <div>
                <div className="book-cat">{selectedBook.category_name}</div>
                <h2 style={{ fontSize: 28, marginBottom: 8 }}>{selectedBook.title}</h2>
                <p style={{ color: 'var(--muted)', marginBottom: 16 }}>
                  Tác giả: <strong>{selectedBook.author}</strong>
                </p>
                <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--primary)', marginBottom: 16 }}>
                  {formatVND(selectedBook.price)}
                </div>
                <p style={{ marginBottom: 16 }}>
                  Tình trạng:{' '}
                  {selectedBook.stock > 0 ? (
                    <span style={{ color: 'var(--success)', fontWeight: 600 }}>
                      Còn hàng ({selectedBook.stock} cuốn)
                    </span>
                  ) : (
                    <span style={{ color: 'var(--danger)', fontWeight: 600 }}>Hết hàng</span>
                  )}
                </p>
                <p style={{ marginBottom: 24, color: '#374151' }}>
                  {selectedBook.description || 'Chưa có mô tả chi tiết cho cuốn sách này.'}
                </p>

                {selectedBook.stock > 0 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <input
                      type="number"
                      min="1"
                      max={selectedBook.stock}
                      value={detailQty}
                      onChange={(e) => setDetailQty(Math.max(1, Number(e.target.value)))}
                      className="form-control"
                      style={{ width: 90 }}
                    />
                    <button
                      className="btn-primary"
                      style={{ padding: '12px 24px', fontSize: 15 }}
                      onClick={() => handleAddToCart(selectedBook.book_id, detailQty)}
                    >
                      🛒 Thêm vào giỏ hàng
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ==================== 3. GIỎ HÀNG (V1.0) ==================== */}
        {page === 'cart' && (
          <div className="cart-layout">
            <div className="panel" style={{ margin: 0 }}>
              <h2 style={{ marginBottom: 16 }}>Giỏ hàng của bạn</h2>
              {cart.items.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '32px 0' }}>
                  <p style={{ color: 'var(--muted)', marginBottom: 16 }}>Giỏ hàng trống</p>
                  <button className="btn-primary" onClick={() => setPage('home')}>
                    Tiếp tục mua sắm
                  </button>
                </div>
              ) : (
                cart.items.map((item) => (
                  <div key={item.cart_item_id} className="cart-item">
                    <img src={item.image_url} alt={item.title} />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 700 }}>{item.title}</div>
                      <div style={{ fontSize: 13, color: 'var(--muted)' }}>{item.author}</div>
                      <div style={{ color: 'var(--primary)', fontWeight: 700, marginTop: 4 }}>
                        {formatVND(item.price)}
                      </div>
                    </div>
                    <div className="qty-box">
                      <button
                        className="qty-btn"
                        onClick={() => handleUpdateCartQty(item.cart_item_id, item.quantity - 1)}
                      >
                        -
                      </button>
                      <span style={{ minWidth: 28, textAlign: 'center', fontWeight: 600 }}>
                        {item.quantity}
                      </span>
                      <button
                        className="qty-btn"
                        onClick={() => handleUpdateCartQty(item.cart_item_id, item.quantity + 1)}
                      >
                        +
                      </button>
                    </div>
                    <div style={{ fontWeight: 700, minWidth: 110, textAlign: 'right' }}>
                      {formatVND(item.subtotal)}
                    </div>
                    <button
                      className="btn-danger"
                      onClick={() => handleRemoveCartItem(item.cart_item_id)}
                    >
                      Xóa
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="panel" style={{ margin: 0, height: 'fit-content' }}>
              <h3 style={{ marginBottom: 16 }}>Tổng kết đơn hàng</h3>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                <span>Tổng số sách:</span>
                <strong>{cart.total_items} cuốn</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
                <span>Tạm tính:</span>
                <strong style={{ fontSize: 18, color: 'var(--primary)' }}>
                  {formatVND(cart.items_total)}
                </strong>
              </div>
              <p style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 16 }}>
                💡 Miễn phí vận chuyển cho đơn hàng từ 300.000đ trở lên.
              </p>
              <button
                className="btn-primary"
                style={{ width: '100%', padding: 12, fontSize: 15 }}
                disabled={cart.items.length === 0}
                onClick={() => {
                  setOrderSuccess(null);
                  setPage('checkout');
                }}
              >
                Tiến hành đặt hàng →
              </button>
            </div>
          </div>
        )}

        {/* ==================== 4. ĐẶT HÀNG (V1.0) ==================== */}
        {page === 'checkout' && (
          <div className="panel" style={{ maxWidth: 680, margin: '24px auto' }}>
            {orderSuccess ? (
              <div style={{ textAlign: 'center', padding: 24 }}>
                <div style={{ fontSize: 48, marginBottom: 12 }}>🎉</div>
                <h2 style={{ color: 'var(--success)', marginBottom: 8 }}>Đặt hàng thành công!</h2>
                <p style={{ marginBottom: 8 }}>
                  Mã đơn hàng của bạn: <strong>#DH{orderSuccess.order_id}</strong>
                </p>
                <p style={{ color: 'var(--muted)', marginBottom: 20 }}>
                  Tổng thanh toán: <strong>{formatVND(orderSuccess.total_amount)}</strong>
                </p>
                <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
                  <button
                    className="btn-primary"
                    onClick={() => {
                      setPage('track');
                      handleViewOrderDetail(orderSuccess.order_id, 'customer');
                    }}
                  >
                    Theo dõi đơn hàng #DH{orderSuccess.order_id}
                  </button>
                  <button className="btn-outline" onClick={() => setPage('home')}>
                    Về trang chủ
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handlePlaceOrder}>
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => setPage('cart')}
                  style={{ marginBottom: 16 }}
                >
                  ← Quay lại giỏ hàng
                </button>
                <h2 style={{ marginBottom: 6 }}>Thông tin giao hàng</h2>
                <p style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 20 }}>
                  Vui lòng kiểm tra chính xác thông tin trước khi đặt hàng.
                </p>

                <div className="form-group">
                  <label>Họ tên người nhận *</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Nhập họ tên người nhận"
                    value={checkoutForm.receiver_name}
                    onChange={(e) => setCheckoutForm({ ...checkoutForm, receiver_name: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Số điện thoại (10 chữ số) *</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="VD: 0912345678"
                    value={checkoutForm.receiver_phone}
                    onChange={(e) => setCheckoutForm({ ...checkoutForm, receiver_phone: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Địa chỉ giao hàng *</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Số nhà, đường, phường/xã, quận/huyện, tỉnh/thành phố..."
                    value={checkoutForm.shipping_address}
                    onChange={(e) => setCheckoutForm({ ...checkoutForm, shipping_address: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Phương thức thanh toán</label>
                  <div
                    className={`payment-option ${checkoutForm.payment_method === 'COD' ? 'selected' : ''}`}
                    onClick={() => setCheckoutForm({ ...checkoutForm, payment_method: 'COD' })}
                  >
                    <input type="radio" checked={checkoutForm.payment_method === 'COD'} onChange={() => {}} />
                    <span>🚚 Thanh toán khi nhận hàng (COD)</span>
                  </div>
                  <div
                    className={`payment-option ${checkoutForm.payment_method === 'BANK_TRANSFER' ? 'selected' : ''}`}
                    onClick={() => setCheckoutForm({ ...checkoutForm, payment_method: 'BANK_TRANSFER' })}
                  >
                    <input
                      type="radio"
                      checked={checkoutForm.payment_method === 'BANK_TRANSFER'}
                      onChange={() => {}}
                    />
                    <span>🏦 Chuyển khoản ngân hàng (demo)</span>
                  </div>
                </div>

                <div style={{ borderTop: '1px solid var(--border)', paddingTop: 16, marginTop: 16 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                    <span>Tiền sách:</span>
                    <strong>{formatVND(cart.items_total)}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
                    <span>Phí vận chuyển (Tự động):</span>
                    <strong>{shippingFee === 0 ? 'Miễn phí' : formatVND(shippingFee)}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 18 }}>
                    <strong>Tổng thanh toán:</strong>
                    <strong style={{ color: 'var(--primary)' }}>{formatVND(grandTotal)}</strong>
                  </div>
                </div>

                <button
                  type="submit"
                  className="btn-primary"
                  style={{ width: '100%', padding: 14, fontSize: 16, marginTop: 20 }}
                >
                  Xác nhận đặt hàng
                </button>
              </form>
            )}
          </div>
        )}

        {/* ==================== 5. TRA CỨU & LỊCH SỬ ĐƠN HÀNG (MỚI Ở V2.0) ==================== */}
        {page === 'track' && (
          <div className="panel">
            <h2 style={{ marginBottom: 8 }}>Tra cứu & Theo dõi trạng thái đơn hàng</h2>
            <p style={{ color: 'var(--muted)', fontSize: 14, marginBottom: 20 }}>
              Nhập Mã đơn hàng (VD: 1 hoặc #DH1) hoặc Số điện thoại đặt hàng để kiểm tra tiến độ giao hàng.
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setTrackedOrderDetail(null);
                fetchCustomerOrders(trackKeyword);
              }}
              style={{ display: 'flex', gap: 10, marginBottom: 24, maxWidth: 560 }}
            >
              <input
                type="text"
                className="form-control"
                placeholder="Nhập mã đơn (#DH...) hoặc số điện thoại (VD: 0987654321)..."
                value={trackKeyword}
                onChange={(e) => setTrackKeyword(e.target.value)}
              />
              <button type="submit" className="btn-primary" style={{ whiteSpace: 'nowrap' }}>
                Tra cứu đơn
              </button>
            </form>

            {trackedOrderDetail ? (
              <div style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 20 }}>
                <button
                  className="btn-outline"
                  onClick={() => setTrackedOrderDetail(null)}
                  style={{ marginBottom: 16 }}
                >
                  ← Quay lại danh sách đơn
                </button>

                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                  <h3>Chi tiết đơn hàng #DH{trackedOrderDetail.order_id}</h3>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span
                      style={{
                        padding: '6px 14px',
                        borderRadius: 999,
                        fontWeight: 700,
                        fontSize: 13,
                        ...getStatusBadgeStyle(trackedOrderDetail.status),
                      }}
                    >
                      {trackedOrderDetail.status}
                    </span>
                    {trackedOrderDetail.status === 'Chờ xác nhận' && (
                      <button
                        className="btn-danger"
                        style={{ padding: '6px 12px', fontSize: 13 }}
                        onClick={() => handleCancelOrderByCustomer(trackedOrderDetail.order_id)}
                      >
                        ✕ Hủy đơn hàng
                      </button>
                    )}
                  </div>
                </div>


                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginBottom: 20 }}>
                  <div style={{ background: '#F9FAFB', padding: 14, borderRadius: 10 }}>
                    <div style={{ fontWeight: 700, marginBottom: 8 }}>Thông tin nhận hàng</div>
                    <div>Người nhận: <strong>{trackedOrderDetail.receiver_name}</strong></div>
                    <div>Số điện thoại: {trackedOrderDetail.receiver_phone}</div>
                    <div>Địa chỉ: {trackedOrderDetail.shipping_address}</div>
                    <div>Thanh toán: {trackedOrderDetail.payment_method}</div>
                  </div>

                  <div style={{ background: '#F9FAFB', padding: 14, borderRadius: 10 }}>
                    <div style={{ fontWeight: 700, marginBottom: 8 }}>Lịch sử trạng thái đơn hàng</div>
                    {trackedOrderDetail.history?.map((h) => (
                      <div
                        key={h.history_id}
                        style={{
                          borderLeft: '3px solid var(--primary)',
                          paddingLeft: 10,
                          marginBottom: 10,
                          fontSize: 13,
                        }}
                      >
                        <div style={{ fontWeight: 700, color: 'var(--primary)' }}>{h.status}</div>
                        <div style={{ color: '#374151' }}>{h.note}</div>
                        <div style={{ color: 'var(--muted)', fontSize: 11 }}>{formatDateTime(h.updated_at)}</div>
                      </div>
                    ))}
                  </div>
                </div>

                <table>
                  <thead>
                    <tr>
                      <th>Sách</th>
                      <th>Đơn giá</th>
                      <th>Số lượng</th>
                      <th>Thành tiền</th>
                    </tr>
                  </thead>
                  <tbody>
                    {trackedOrderDetail.items?.map((item) => (
                      <tr key={item.order_item_id}>
                        <td><strong>{item.title}</strong></td>
                        <td>{formatVND(item.unit_price)}</td>
                        <td>{item.quantity}</td>
                        <td><strong>{formatVND(item.subtotal)}</strong></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div style={{ textAlign: 'right', marginTop: 14, fontSize: 16 }}>
                  Phí vận chuyển: <strong>{formatVND(trackedOrderDetail.shipping_fee)}</strong> • Tổng cộng:{' '}
                  <strong style={{ color: 'var(--primary)', fontSize: 19 }}>
                    {formatVND(trackedOrderDetail.total_amount)}
                  </strong>
                </div>
              </div>
            ) : customerOrders.length === 0 ? (
              <p style={{ color: 'var(--muted)' }}>
                Chưa có đơn hàng nào khớp tìm kiếm. Bạn có thể nhập thử SĐT mẫu <strong>0987654321</strong> hoặc đặt đơn mới từ trang chủ.
              </p>
            ) : (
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
                  {customerOrders.map((o) => (
                    <tr key={o.order_id}>
                      <td><strong>#DH{o.order_id}</strong></td>
                      <td>
                        <div>{o.receiver_name}</div>
                        <div style={{ fontSize: 12, color: 'var(--muted)' }}>{o.receiver_phone}</div>
                      </td>
                      <td>{formatDateTime(o.created_at)}</td>
                      <td><strong>{formatVND(o.total_amount)}</strong></td>
                      <td>
                        <span
                          style={{
                            padding: '4px 10px',
                            borderRadius: 999,
                            fontSize: 12,
                            fontWeight: 700,
                            ...getStatusBadgeStyle(o.status),
                          }}
                        >
                          {o.status}
                        </span>
                      </td>
                      <td>
                        <button
                          className="btn-outline"
                          onClick={() => handleViewOrderDetail(o.order_id, 'customer')}
                        >
                          Xem hành trình
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* ==================== 6. QUẢN TRỊ HỆ THỐNG (V1.0 + V2.0) ==================== */}
        {page === 'admin' && (
          <div className="admin-layout">
            <aside className="sidebar">
              <div style={{ fontWeight: 700, marginBottom: 12, color: 'var(--primary)' }}>
                PHÂN HỆ QUẢN LÝ (V2.0)
              </div>
              <button
                className={`sidebar-btn ${adminTab === 'orders' ? 'active' : ''}`}
                onClick={() => {
                  setAdminTab('orders');
                  setSelectedOrderDetail(null);
                  fetchAdminOrders();
                }}
              >
                📦 Quản lý đơn hàng
              </button>
              <button
                className={`sidebar-btn ${adminTab === 'books' ? 'active' : ''}`}
                onClick={() => setAdminTab('books')}
              >
                📚 Quản lý sách & Tồn kho
              </button>
              <button
                className={`sidebar-btn ${adminTab === 'categories' ? 'active' : ''}`}
                onClick={() => setAdminTab('categories')}
              >
                🗂️ Quản lý danh mục
              </button>
            </aside>

            <div>
              {/* TAB QUẢN LÝ ĐƠN HÀNG (MỚI Ở V2.0) */}
              {adminTab === 'orders' && (
                <div className="panel" style={{ margin: 0 }}>
                  <h2 style={{ marginBottom: 16 }}>Quản lý đơn hàng & Cập nhật trạng thái</h2>

                  {/* Bộ lọc trạng thái */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
                    {['', 'Chờ xác nhận', 'Đang chuẩn bị hàng', 'Đang giao', 'Hoàn thành', 'Đã hủy'].map((st) => (
                      <button
                        key={st || 'ALL'}
                        className={`cat-pill ${orderFilterStatus === st ? 'active' : ''}`}
                        onClick={() => {
                          setOrderFilterStatus(st);
                          setSelectedOrderDetail(null);
                          fetchAdminOrders(st, orderSearchKeyword);
                        }}
                      >
                        {st || 'Tất cả đơn hàng'}
                      </button>
                    ))}
                  </div>

                  {/* Tìm kiếm đơn */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      setSelectedOrderDetail(null);
                      fetchAdminOrders(orderFilterStatus, orderSearchKeyword);
                    }}
                    style={{ display: 'flex', gap: 10, marginBottom: 20, maxWidth: 480 }}
                  >
                    <input
                      type="text"
                      className="form-control"
                      placeholder="Tìm mã đơn (#DH...), tên khách hoặc SĐT..."
                      value={orderSearchKeyword}
                      onChange={(e) => setOrderSearchKeyword(e.target.value)}
                    />
                    <button type="submit" className="btn-primary">
                      Tìm
                    </button>
                  </form>

                  {selectedOrderDetail ? (
                    <div style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 20 }}>
                      <button
                        className="btn-outline"
                        onClick={() => setSelectedOrderDetail(null)}
                        style={{ marginBottom: 16 }}
                      >
                        ← Quay lại danh sách đơn hàng
                      </button>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                        <h3>Xử lý đơn hàng #DH{selectedOrderDetail.order_id}</h3>
                        <span
                          style={{
                            padding: '6px 14px',
                            borderRadius: 999,
                            fontWeight: 700,
                            fontSize: 13,
                            ...getStatusBadgeStyle(selectedOrderDetail.status),
                          }}
                        >
                          {selectedOrderDetail.status}
                        </span>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginBottom: 20 }}>
                        <div style={{ background: '#F9FAFB', padding: 14, borderRadius: 10 }}>
                          <div style={{ fontWeight: 700, marginBottom: 8 }}>Thông tin khách hàng</div>
                          <div>Người nhận: <strong>{selectedOrderDetail.receiver_name}</strong></div>
                          <div>SĐT: {selectedOrderDetail.receiver_phone}</div>
                          <div>Địa chỉ: {selectedOrderDetail.shipping_address}</div>
                          <div>Thanh toán: {selectedOrderDetail.payment_method}</div>
                        </div>

                        <div style={{ background: '#F9FAFB', padding: 14, borderRadius: 10 }}>
                          <div style={{ fontWeight: 700, marginBottom: 8 }}>Cập nhật trạng thái đơn</div>
                          {selectedOrderDetail.status === 'Hoàn thành' || selectedOrderDetail.status === 'Đã hủy' ? (
                            <p style={{ color: 'var(--muted)', fontSize: 13 }}>
                              Đơn hàng đã kết thúc ở trạng thái <strong>{selectedOrderDetail.status}</strong>.
                            </p>
                          ) : (
                            <>
                              <input
                                type="text"
                                className="form-control"
                                placeholder="Ghi chú cập nhật (tùy chọn)..."
                                value={statusNote}
                                onChange={(e) => setStatusNote(e.target.value)}
                                style={{ marginBottom: 10 }}
                              />
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                                {['Đang chuẩn bị hàng', 'Đang giao', 'Hoàn thành'].map((nextSt) => (
                                  <button
                                    key={nextSt}
                                    className="btn-primary"
                                    style={{ padding: '6px 12px', fontSize: 13 }}
                                    disabled={selectedOrderDetail.status === nextSt}
                                    onClick={() => handleUpdateOrderStatus(selectedOrderDetail.order_id, nextSt)}
                                  >
                                    → {nextSt}
                                  </button>
                                ))}
                                <button
                                  className="btn-danger"
                                  style={{ padding: '6px 12px', fontSize: 13 }}
                                  onClick={() => handleUpdateOrderStatus(selectedOrderDetail.order_id, 'Đã hủy')}
                                >
                                  ✕ Hủy đơn (Hoàn kho)
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      </div>

                      <h4 style={{ marginBottom: 8 }}>Danh sách sách trong đơn</h4>
                      <table style={{ marginBottom: 20 }}>
                        <thead>
                          <tr>
                            <th>Sách</th>
                            <th>Đơn giá</th>
                            <th>SL</th>
                            <th>Thành tiền</th>
                          </tr>
                        </thead>
                        <tbody>
                          {selectedOrderDetail.items?.map((item) => (
                            <tr key={item.order_item_id}>
                              <td><strong>{item.title}</strong></td>
                              <td>{formatVND(item.unit_price)}</td>
                              <td>{item.quantity}</td>
                              <td><strong>{formatVND(item.subtotal)}</strong></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>

                      <h4 style={{ marginBottom: 8 }}>Nhật ký thay đổi trạng thái (OrderStatusHistory)</h4>
                      {selectedOrderDetail.history?.map((h) => (
                        <div
                          key={h.history_id}
                          style={{
                            borderLeft: '3px solid var(--primary)',
                            paddingLeft: 12,
                            marginBottom: 8,
                            fontSize: 13,
                          }}
                        >
                          <strong>{h.status}</strong> — {h.note}{' '}
                          <span style={{ color: 'var(--muted)' }}>({formatDateTime(h.updated_at)})</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <table>
                      <thead>
                        <tr>
                          <th>Mã đơn</th>
                          <th>Khách hàng</th>
                          <th>Thời gian đặt</th>
                          <th>Tổng tiền</th>
                          <th>Trạng thái</th>
                          <th>Thao tác</th>
                        </tr>
                      </thead>
                      <tbody>
                        {adminOrders.map((o) => (
                          <tr key={o.order_id}>
                            <td><strong>#DH{o.order_id}</strong></td>
                            <td>
                              <div><strong>{o.receiver_name}</strong></div>
                              <div style={{ fontSize: 12, color: 'var(--muted)' }}>{o.receiver_phone}</div>
                            </td>
                            <td>{formatDateTime(o.created_at)}</td>
                            <td><strong>{formatVND(o.total_amount)}</strong></td>
                            <td>
                              <span
                                style={{
                                  padding: '4px 10px',
                                  borderRadius: 999,
                                  fontSize: 12,
                                  fontWeight: 700,
                                  ...getStatusBadgeStyle(o.status),
                                }}
                              >
                                {o.status}
                              </span>
                            </td>
                            <td>
                              <button
                                className="btn-outline"
                                onClick={() => handleViewOrderDetail(o.order_id, 'admin')}
                              >
                                Chi tiết / Xử lý
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {/* TAB QUẢN LÝ DANH MỤC (V1.0) */}
              {adminTab === 'categories' && (
                <div className="panel" style={{ margin: 0 }}>
                  <h2 style={{ marginBottom: 16 }}>Quản lý danh mục sách</h2>
                  <form onSubmit={handleAddCategory} style={{ marginBottom: 24 }}>
                    <div className="form-grid">
                      <div className="form-group">
                        <label>Tên danh mục *</label>
                        <input
                          type="text"
                          className="form-control"
                          placeholder="VD: Văn học kinh điển"
                          value={catForm.category_name}
                          onChange={(e) => setCatForm({ ...catForm, category_name: e.target.value })}
                        />
                      </div>
                      <div className="form-group">
                        <label>Mô tả</label>
                        <input
                          type="text"
                          className="form-control"
                          placeholder="Mô tả ngắn gọn danh mục"
                          value={catForm.description}
                          onChange={(e) => setCatForm({ ...catForm, description: e.target.value })}
                        />
                      </div>
                    </div>
                    <button type="submit" className="btn-primary">
                      + Thêm danh mục
                    </button>
                  </form>

                  <table>
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>Tên danh mục</th>
                        <th>Mô tả</th>
                        <th>Số đầu sách</th>
                        <th>Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {categories.map((c) => (
                        <tr key={c.category_id}>
                          <td>{c.category_id}</td>
                          <td><strong>{c.category_name}</strong></td>
                          <td>{c.description}</td>
                          <td>{c.book_count}</td>
                          <td>
                            <button
                              className="btn-danger"
                              onClick={() => handleDeleteCategory(c.category_id, c.category_name)}
                            >
                              Xóa
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* TAB QUẢN LÝ SÁCH & TỒN KHO (V1.0) */}
              {adminTab === 'books' && (
                <div className="panel" style={{ margin: 0 }}>
                  <h2 style={{ marginBottom: 16 }}>
                    {editingBookId ? 'Chỉnh sửa thông tin sách' : 'Thêm sách mới'}
                  </h2>
                  <form onSubmit={handleSaveBook} style={{ marginBottom: 28 }}>
                    <div className="form-grid">
                      <div className="form-group">
                        <label>Tên sách *</label>
                        <input
                          type="text"
                          className="form-control"
                          placeholder="Nhập tên sách"
                          value={bookForm.title}
                          onChange={(e) => setBookForm({ ...bookForm, title: e.target.value })}
                        />
                      </div>
                      <div className="form-group">
                        <label>Tác giả *</label>
                        <input
                          type="text"
                          className="form-control"
                          placeholder="Nhập tên tác giả"
                          value={bookForm.author}
                          onChange={(e) => setBookForm({ ...bookForm, author: e.target.value })}
                        />
                      </div>
                      <div className="form-group">
                        <label>Giá bán (VNĐ) *</label>
                        <input
                          type="number"
                          className="form-control"
                          placeholder="VD: 100000"
                          value={bookForm.price}
                          onChange={(e) => setBookForm({ ...bookForm, price: e.target.value })}
                        />
                      </div>
                      <div className="form-group">
                        <label>Số lượng tồn kho *</label>
                        <input
                          type="number"
                          className="form-control"
                          placeholder="VD: 50"
                          value={bookForm.stock}
                          onChange={(e) => setBookForm({ ...bookForm, stock: e.target.value })}
                        />
                      </div>
                      <div className="form-group">
                        <label>Danh mục *</label>
                        <select
                          className="form-control"
                          value={bookForm.category_id}
                          onChange={(e) => setBookForm({ ...bookForm, category_id: e.target.value })}
                        >
                          <option value="">-- Chọn danh mục --</option>
                          {categories.map((c) => (
                            <option key={c.category_id} value={c.category_id}>
                              {c.category_name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="form-group">
                        <label>Link ảnh bìa (image_url)</label>
                        <input
                          type="text"
                          className="form-control"
                          placeholder="https://..."
                          value={bookForm.image_url}
                          onChange={(e) => setBookForm({ ...bookForm, image_url: e.target.value })}
                        />
                      </div>
                    </div>
                    <div className="form-group">
                      <label>Mô tả sách</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="Mô tả nội dung sách"
                        value={bookForm.description}
                        onChange={(e) => setBookForm({ ...bookForm, description: e.target.value })}
                      />
                    </div>

                    <div style={{ display: 'flex', gap: 10 }}>
                      <button type="submit" className="btn-primary">
                        {editingBookId ? 'Lưu thay đổi' : 'Thêm sách'}
                      </button>
                      {editingBookId && (
                        <button
                          type="button"
                          className="btn-outline"
                          onClick={() => {
                            setEditingBookId(null);
                            setBookForm({
                              category_id: categories[0]?.category_id || '',
                              title: '',
                              author: '',
                              price: '',
                              stock: '',
                              image_url: '',
                              description: '',
                            });
                          }}
                        >
                          Hủy sửa
                        </button>
                      )}
                    </div>
                  </form>

                  <h3 style={{ marginBottom: 12 }}>Danh sách sách & Điều chỉnh tồn kho</h3>
                  <table>
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>Tên sách</th>
                        <th>Danh mục</th>
                        <th>Giá bán</th>
                        <th>Tồn kho</th>
                        <th>Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {books.map((b) => (
                        <tr key={b.book_id}>
                          <td>{b.book_id}</td>
                          <td>
                            <strong>{b.title}</strong>
                            <div style={{ fontSize: 12, color: 'var(--muted)' }}>{b.author}</div>
                          </td>
                          <td>{b.category_name}</td>
                          <td>{formatVND(b.price)}</td>
                          <td>
                            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                              <input
                                type="number"
                                className="form-control"
                                style={{ width: 75, padding: '6px 8px' }}
                                value={stockInputs[b.book_id] ?? b.stock}
                                onChange={(e) =>
                                  setStockInputs({ ...stockInputs, [b.book_id]: e.target.value })
                                }
                              />
                              <button
                                className="btn-outline"
                                style={{ padding: '6px 10px' }}
                                onClick={() => handleUpdateStock(b.book_id)}
                              >
                                Lưu kho
                              </button>
                            </div>
                          </td>
                          <td>
                            <button className="btn-outline" onClick={() => startEditBook(b)}>
                              Sửa
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      <footer className="footer">
        Website Bán Sách (BOOKSTORE) — Phiên bản V2.0 (Sprint 1 + Sprint 2) • Nhóm 12 — Đại học Công nghiệp Hà Nội
      </footer>
    </div>
  );
}
