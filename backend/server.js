require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = express();
app.use(cors());
app.use(express.json());

const JWT_SECRET = process.env.JWT_SECRET || 'nhom12_bookstore_v3_secret_key_2026';

const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'bookstore_db3',
  waitForConnections: true,
  connectionLimit: 10,
});

// ==================== MIDDLEWARE XÁC THỰC & PHÂN QUYỀN (V3.0) ====================
function optionalAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    try {
      req.user = jwt.verify(token, JWT_SECRET);
    } catch {
      req.user = null;
    }
  }
  next();
}

function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Vui lòng đăng nhập để tiếp tục' });
  }
  const token = authHeader.split(' ')[1];
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ message: 'Phiên đăng nhập hết hạn hoặc không hợp lệ' });
  }
}

function requireAdmin(req, res, next) {
  requireAuth(req, res, () => {
    if (req.user.role !== 'ADMIN') {
      return res.status(403).json({ message: 'Truy cập bị từ chối: Yêu cầu quyền Quản trị viên (ADMIN)' });
    }
    next();
  });
}

// ==================== 0. XÁC THỰC & QUẢN LÝ TÀI KHOẢN (V3.0 - EPIC 07) ====================
// US07.01: Đăng ký tài khoản khách hàng
app.post('/api/auth/register', async (req, res) => {
  const { full_name, email, phone, password } = req.body;
  if (!full_name || !email || !phone || !password) {
    return res.status(400).json({ message: 'Vui lòng nhập đầy đủ họ tên, email, số điện thoại và mật khẩu' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return res.status(400).json({ message: 'Định dạng email không hợp lệ' });
  }
  if (!/^0\d{9}$/.test(phone.trim())) {
    return res.status(400).json({ message: 'Số điện thoại phải gồm 10 chữ số và bắt đầu bằng số 0' });
  }
  if (password.length < 6) {
    return res.status(400).json({ message: 'Mật khẩu phải có ít nhất 6 ký tự' });
  }

  try {
    const [existing] = await pool.query('SELECT user_id FROM Users WHERE email = ?', [email.trim()]);
    if (existing.length > 0) {
      return res.status(400).json({ message: 'Email này đã được đăng ký tài khoản' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      'INSERT INTO Users (full_name, email, phone, password_hash, role, is_active) VALUES (?, ?, ?, ?, "CUSTOMER", TRUE)',
      [full_name.trim(), email.trim(), phone.trim(), passwordHash]
    );

    res.status(201).json({
      message: 'Đăng ký tài khoản thành công! Vui lòng đăng nhập.',
      user_id: result.insertId,
    });
  } catch (err) {
    res.status(500).json({ message: 'Lỗi đăng ký tài khoản: ' + err.message });
  }
});

// US07.02: Đăng nhập & cấp JWT Token
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ message: 'Vui lòng nhập email và mật khẩu' });
  }

  try {
    const [users] = await pool.query('SELECT * FROM Users WHERE email = ?', [email.trim()]);
    if (users.length === 0) {
      return res.status(401).json({ message: 'Email hoặc mật khẩu không chính xác' });
    }

    const user = users[0];
    if (!user.is_active) {
      return res.status(403).json({ message: 'Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.' });
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({ message: 'Email hoặc mật khẩu không chính xác' });
    }

    const payload = {
      user_id: user.user_id,
      full_name: user.full_name,
      email: user.email,
      phone: user.phone,
      role: user.role,
    };
    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });

    res.json({
      message: `Chào mừng ${user.full_name} quay trở lại!`,
      token,
      user: payload,
    });
  } catch (err) {
    res.status(500).json({ message: 'Lỗi đăng nhập: ' + err.message });
  }
});

// Lấy thông tin hồ sơ người dùng hiện tại
app.get('/api/auth/me', requireAuth, async (req, res) => {
  try {
    const [users] = await pool.query(
      'SELECT user_id, full_name, email, phone, role, is_active, created_at FROM Users WHERE user_id = ?',
      [req.user.user_id]
    );
    if (users.length === 0) return res.status(404).json({ message: 'Không tìm thấy tài khoản' });
    res.json(users[0]);
  } catch (err) {
    res.status(500).json({ message: 'Lỗi tải hồ sơ: ' + err.message });
  }
});

// US07.03: Quản lý khách hàng dành cho Admin
app.get('/api/admin/customers', requireAdmin, async (req, res) => {
  const { keyword = '' } = req.query;
  try {
    let sql = `
      SELECT u.user_id, u.full_name, u.email, u.phone, u.role, u.is_active, u.created_at,
             COUNT(o.order_id) AS total_orders,
             COALESCE(SUM(CASE WHEN o.status != 'Đã hủy' THEN o.total_amount ELSE 0 END), 0) AS total_spent
      FROM Users u
      LEFT JOIN Orders o ON u.user_id = o.user_id
      WHERE u.role = 'CUSTOMER'
    `;
    const params = [];
    if (keyword.trim()) {
      sql += ' AND (u.full_name LIKE ? OR u.email LIKE ? OR u.phone LIKE ?)';
      params.push(`%${keyword.trim()}%`, `%${keyword.trim()}%`, `%${keyword.trim()}%`);
    }
    sql += ' GROUP BY u.user_id ORDER BY u.created_at DESC';
    const [rows] = await pool.query(sql, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: 'Lỗi tải danh sách khách hàng: ' + err.message });
  }
});

app.patch('/api/admin/customers/:id/status', requireAdmin, async (req, res) => {
  const { is_active } = req.body;
  try {
    await pool.query('UPDATE Users SET is_active = ? WHERE user_id = ? AND role = "CUSTOMER"', [
      Boolean(is_active),
      req.params.id,
    ]);
    res.json({ message: is_active ? 'Đã mở khóa tài khoản khách hàng' : 'Đã khóa tài khoản khách hàng' });
  } catch (err) {
    res.status(500).json({ message: 'Lỗi cập nhật trạng thái tài khoản: ' + err.message });
  }
});

// ==================== 1. DANH MỤC (V1.0 + PHÂN QUYỀN V3.0) ====================
app.get('/api/categories', async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT c.*, COUNT(b.book_id) AS book_count
      FROM Categories c
      LEFT JOIN Books b ON c.category_id = b.category_id AND b.is_active = TRUE
      WHERE c.is_active = TRUE
      GROUP BY c.category_id
      ORDER BY c.category_id ASC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: 'Lỗi tải danh mục: ' + err.message });
  }
});

app.post('/api/categories', requireAdmin, async (req, res) => {
  const { category_name, description } = req.body;
  if (!category_name || !category_name.trim()) {
    return res.status(400).json({ message: 'Tên danh mục không được để trống' });
  }
  try {
    const [result] = await pool.query(
      'INSERT INTO Categories (category_name, description) VALUES (?, ?)',
      [category_name.trim(), description || '']
    );
    res.status(201).json({ message: 'Thêm danh mục thành công', category_id: result.insertId });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ message: 'Tên danh mục đã tồn tại' });
    }
    res.status(500).json({ message: 'Lỗi thêm danh mục: ' + err.message });
  }
});

app.delete('/api/categories/:id', requireAdmin, async (req, res) => {
  const { id } = req.params;
  try {
    const [books] = await pool.query(
      'SELECT COUNT(*) AS count FROM Books WHERE category_id = ? AND is_active = TRUE',
      [id]
    );
    if (books[0].count > 0) {
      return res.status(400).json({ message: 'Không thể xóa danh mục đang có sách hoạt động' });
    }
    await pool.query('UPDATE Categories SET is_active = FALSE WHERE category_id = ?', [id]);
    res.json({ message: 'Xóa danh mục thành công' });
  } catch (err) {
    res.status(500).json({ message: 'Lỗi xóa danh mục: ' + err.message });
  }
});

// ==================== 2. SÁCH & TỒN KHO (V1.0 + PHÂN QUYỀN V3.0) ====================
app.get('/api/books', async (req, res) => {
  const { search = '', category_id = '' } = req.query;
  try {
    let sql = `
      SELECT b.*, c.category_name
      FROM Books b
      JOIN Categories c ON b.category_id = c.category_id
      WHERE b.is_active = TRUE
    `;
    const params = [];
    if (search.trim()) {
      sql += ' AND (b.title LIKE ? OR b.author LIKE ?)';
      params.push(`%${search.trim()}%`, `%${search.trim()}%`);
    }
    if (category_id) {
      sql += ' AND b.category_id = ?';
      params.push(category_id);
    }
    sql += ' ORDER BY b.book_id DESC';
    const [rows] = await pool.query(sql, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: 'Lỗi tải danh sách sách: ' + err.message });
  }
});

app.get('/api/books/:id', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT b.*, c.category_name FROM Books b
       JOIN Categories c ON b.category_id = c.category_id
       WHERE b.book_id = ? AND b.is_active = TRUE`,
      [req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy sách' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ message: 'Lỗi tải chi tiết sách: ' + err.message });
  }
});

app.post('/api/books', requireAdmin, async (req, res) => {
  const { category_id, title, author, price, stock, image_url, description } = req.body;
  if (!category_id || !title || !author || Number(price) <= 0 || Number(stock) < 0) {
    return res.status(400).json({ message: 'Vui lòng nhập đầy đủ và hợp lệ thông tin sách' });
  }
  try {
    const defaultImg = 'https://images.unsplash.com/photo-1544947950-fa07a98d237f?auto=format&fit=crop&w=500&q=80';
    const [result] = await pool.query(
      `INSERT INTO Books (category_id, title, author, price, stock, image_url, description)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [category_id, title.trim(), author.trim(), Number(price), Number(stock), image_url || defaultImg, description || '']
    );
    res.status(201).json({ message: 'Thêm sách mới thành công', book_id: result.insertId });
  } catch (err) {
    res.status(500).json({ message: 'Lỗi thêm sách: ' + err.message });
  }
});

app.put('/api/books/:id', requireAdmin, async (req, res) => {
  const { category_id, title, author, price, stock, image_url, description } = req.body;
  if (!category_id || !title || !author || Number(price) <= 0 || Number(stock) < 0) {
    return res.status(400).json({ message: 'Thông tin cập nhật sách không hợp lệ' });
  }
  try {
    await pool.query(
      `UPDATE Books SET category_id=?, title=?, author=?, price=?, stock=?, image_url=?, description=?
       WHERE book_id=?`,
      [category_id, title.trim(), author.trim(), Number(price), Number(stock), image_url || '', description || '', req.params.id]
    );
    res.json({ message: 'Cập nhật thông tin sách thành công' });
  } catch (err) {
    res.status(500).json({ message: 'Lỗi cập nhật sách: ' + err.message });
  }
});

// Xóa mềm sách: giữ dữ liệu đơn hàng cũ, ẩn sách khỏi cửa hàng.
app.delete('/api/books/:id', requireAdmin, async (req, res) => {
  try {
    const [result] = await pool.query(
      'UPDATE Books SET is_active = FALSE WHERE book_id = ? AND is_active = TRUE',
      [req.params.id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Không tìm thấy sách hoặc sách đã bị xóa' });
    }
    res.json({ message: 'Đã xóa sách khỏi cửa hàng' });
  } catch (err) {
    res.status(500).json({ message: 'Lỗi xóa sách: ' + err.message });
  }
});

app.patch('/api/books/:id/stock', requireAdmin, async (req, res) => {
  const { stock } = req.body;
  if (stock === undefined || Number(stock) < 0) {
    return res.status(400).json({ message: 'Số lượng tồn kho phải >= 0' });
  }
  try {
    await pool.query('UPDATE Books SET stock = ? WHERE book_id = ?', [Number(stock), req.params.id]);
    res.json({ message: 'Cập nhật tồn kho thành công' });
  } catch (err) {
    res.status(500).json({ message: 'Lỗi cập nhật tồn kho: ' + err.message });
  }
});

// ==================== 3. GIỎ HÀNG (V1.0 + V3.0) ====================
async function getOrCreateCart(sessionId, userId = null) {
  if (userId) {
    const [uCarts] = await pool.query('SELECT * FROM Carts WHERE user_id = ?', [userId]);
    if (uCarts.length > 0) return uCarts[0].cart_id;
  }
  const [carts] = await pool.query('SELECT * FROM Carts WHERE session_id = ?', [sessionId]);
  if (carts.length > 0) {
    if (userId && !carts[0].user_id) {
      await pool.query('UPDATE Carts SET user_id = ? WHERE cart_id = ?', [userId, carts[0].cart_id]);
    }
    return carts[0].cart_id;
  }
  const [res] = await pool.query('INSERT INTO Carts (user_id, session_id) VALUES (?, ?)', [userId, sessionId]);
  return res.insertId;
}

app.get('/api/cart', optionalAuth, async (req, res) => {
  const { session_id } = req.query;
  const userId = req.user?.user_id || null;
  if (!session_id && !userId) return res.json({ items: [], total_items: 0, items_total: 0 });
  try {
    const cartId = await getOrCreateCart(session_id || `user_${userId}`, userId);
    const [items] = await pool.query(
      `SELECT ci.cart_item_id, ci.book_id, ci.quantity, b.title, b.author, b.price, b.stock, b.image_url,
              (ci.quantity * b.price) AS subtotal
       FROM CartItems ci
       JOIN Books b ON ci.book_id = b.book_id
       WHERE ci.cart_id = ?`,
      [cartId]
    );
    const total_items = items.reduce((sum, i) => sum + i.quantity, 0);
    const items_total = items.reduce((sum, i) => sum + Number(i.subtotal), 0);
    res.json({ cart_id: cartId, items, total_items, items_total });
  } catch (err) {
    res.status(500).json({ message: 'Lỗi tải giỏ hàng: ' + err.message });
  }
});

app.post('/api/cart/items', optionalAuth, async (req, res) => {
  const { session_id, book_id, quantity = 1 } = req.body;
  const userId = req.user?.user_id || null;
  try {
    const [books] = await pool.query('SELECT stock, title FROM Books WHERE book_id = ? AND is_active = TRUE', [book_id]);
    if (books.length === 0) return res.status(404).json({ message: 'Sách không tồn tại' });
    if (books[0].stock <= 0) return res.status(400).json({ message: 'Sách đã hết hàng' });

    const cartId = await getOrCreateCart(session_id || `user_${userId}`, userId);
    const [existing] = await pool.query(
      'SELECT cart_item_id, quantity FROM CartItems WHERE cart_id = ? AND book_id = ?',
      [cartId, book_id]
    );

    if (existing.length > 0) {
      const newQty = existing[0].quantity + Number(quantity);
      if (newQty > books[0].stock) {
        return res.status(400).json({ message: `Chỉ còn ${books[0].stock} cuốn trong kho` });
      }
      await pool.query('UPDATE CartItems SET quantity = ? WHERE cart_item_id = ?', [newQty, existing[0].cart_item_id]);
    } else {
      if (Number(quantity) > books[0].stock) {
        return res.status(400).json({ message: `Chỉ còn ${books[0].stock} cuốn trong kho` });
      }
      await pool.query('INSERT INTO CartItems (cart_id, book_id, quantity) VALUES (?, ?, ?)', [cartId, book_id, Number(quantity)]);
    }
    res.json({ message: `Đã thêm "${books[0].title}" vào giỏ hàng` });
  } catch (err) {
    res.status(500).json({ message: 'Lỗi thêm giỏ hàng: ' + err.message });
  }
});

app.put('/api/cart/items/:id', async (req, res) => {
  const { quantity } = req.body;
  try {
    const [rows] = await pool.query(
      `SELECT ci.cart_item_id, b.stock FROM CartItems ci
       JOIN Books b ON ci.book_id = b.book_id WHERE ci.cart_item_id = ?`,
      [req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy sản phẩm trong giỏ' });
    if (Number(quantity) > rows[0].stock) {
      return res.status(400).json({ message: `Vượt quá tồn kho hiện có (${rows[0].stock} cuốn)` });
    }
    await pool.query('UPDATE CartItems SET quantity = ? WHERE cart_item_id = ?', [Number(quantity), req.params.id]);
    res.json({ message: 'Cập nhật số lượng thành công' });
  } catch (err) {
    res.status(500).json({ message: 'Lỗi cập nhật số lượng: ' + err.message });
  }
});

app.delete('/api/cart/items/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM CartItems WHERE cart_item_id = ?', [req.params.id]);
    res.json({ message: 'Đã xóa sản phẩm khỏi giỏ hàng' });
  } catch (err) {
    res.status(500).json({ message: 'Lỗi xóa sản phẩm: ' + err.message });
  }
});

// ==================== 4. ĐẶT HÀNG & QUẢN LÝ ĐƠN HÀNG (V1.0 + V2.0 + V3.0) ====================
app.post('/api/orders', optionalAuth, async (req, res) => {
  const { session_id, receiver_name, receiver_phone, shipping_address, payment_method = 'COD' } = req.body;
  const userId = req.user?.user_id || null;

  if (!receiver_name || !receiver_phone || !shipping_address) {
    return res.status(400).json({ message: 'Vui lòng điền đầy đủ thông tin giao hàng' });
  }
  if (!/^0\d{9}$/.test(receiver_phone.trim())) {
    return res.status(400).json({ message: 'Số điện thoại phải gồm 10 chữ số và bắt đầu bằng số 0' });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    let carts = [];
    if (userId) {
      [carts] = await conn.query('SELECT cart_id FROM Carts WHERE user_id = ?', [userId]);
    }
    if (carts.length === 0 && session_id) {
      [carts] = await conn.query('SELECT cart_id FROM Carts WHERE session_id = ?', [session_id]);
    }
    if (carts.length === 0) {
      await conn.rollback();
      return res.status(400).json({ message: 'Giỏ hàng trống' });
    }

    const cartId = carts[0].cart_id;
    const [items] = await conn.query(
      `SELECT ci.book_id, ci.quantity, b.title, b.price, b.stock
       FROM CartItems ci JOIN Books b ON ci.book_id = b.book_id WHERE ci.cart_id = ?`,
      [cartId]
    );
    if (items.length === 0) {
      await conn.rollback();
      return res.status(400).json({ message: 'Giỏ hàng không có sản phẩm' });
    }

    for (const item of items) {
      if (item.quantity > item.stock) {
        await conn.rollback();
        return res.status(400).json({ message: `Sách "${item.title}" chỉ còn ${item.stock} cuốn` });
      }
    }

    const itemsTotal = items.reduce((sum, i) => sum + i.quantity * Number(i.price), 0);
    const shippingFee = itemsTotal >= 300000 ? 0 : 30000;
    const totalAmount = itemsTotal + shippingFee;

    const [orderRes] = await conn.query(
      `INSERT INTO Orders (user_id, session_id, receiver_name, receiver_phone, shipping_address, shipping_fee, total_amount, payment_method, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Chờ xác nhận')`,
      [userId, session_id || null, receiver_name.trim(), receiver_phone.trim(), shipping_address.trim(), shippingFee, totalAmount, payment_method]
    );
    const orderId = orderRes.insertId;

    for (const item of items) {
      await conn.query(
        'INSERT INTO OrderItems (order_id, book_id, quantity, unit_price) VALUES (?, ?, ?, ?)',
        [orderId, item.book_id, item.quantity, item.price]
      );
      await conn.query('UPDATE Books SET stock = stock - ? WHERE book_id = ?', [item.quantity, item.book_id]);
    }

    await conn.query(
      'INSERT INTO OrderStatusHistory (order_id, status, note, updated_by) VALUES (?, ?, ?, ?)',
      [orderId, 'Chờ xác nhận', 'Khách hàng đặt đơn thành công', userId]
    );

    await conn.query('DELETE FROM CartItems WHERE cart_id = ?', [cartId]);
    await conn.commit();

    res.status(201).json({
      message: 'Đặt hàng thành công!',
      order_id: orderId,
      total_amount: totalAmount,
      shipping_fee: shippingFee,
    });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ message: 'Lỗi đặt hàng: ' + err.message });
  } finally {
    conn.release();
  }
});

// Lấy danh sách đơn hàng (Hỗ trợ cả user_id khi đăng nhập, session_id, hoặc keyword)
app.get('/api/orders', optionalAuth, async (req, res) => {
  const { status = '', keyword = '', session_id = '', mine = '' } = req.query;
  try {
    let sql = 'SELECT * FROM Orders WHERE 1=1';
    const params = [];

    if (mine === 'true' && req.user) {
      sql += ' AND user_id = ?';
      params.push(req.user.user_id);
    } else if (session_id) {
      sql += ' AND session_id = ?';
      params.push(session_id);
    }

    if (status) {
      sql += ' AND status = ?';
      params.push(status);
    }
    if (keyword.trim()) {
      const cleanId = keyword.trim().replace(/^#?DH/i, '');
      sql += ' AND (order_id = ? OR receiver_phone LIKE ? OR receiver_name LIKE ?)';
      params.push(cleanId, `%${keyword.trim()}%`, `%${keyword.trim()}%`);
    }

    sql += ' ORDER BY created_at DESC, order_id DESC';
    const [orders] = await pool.query(sql, params);
    res.json(orders);
  } catch (err) {
    res.status(500).json({ message: 'Lỗi tải danh sách đơn hàng: ' + err.message });
  }
});

// Chi tiết đơn hàng
app.get('/api/orders/:id', async (req, res) => {
  try {
    const [orders] = await pool.query('SELECT * FROM Orders WHERE order_id = ?', [req.params.id]);
    if (orders.length === 0) return res.status(404).json({ message: 'Không tìm thấy đơn hàng' });

    const [items] = await pool.query(
      `SELECT oi.*, b.title, b.author, b.image_url, (oi.quantity * oi.unit_price) AS subtotal
       FROM OrderItems oi
       JOIN Books b ON oi.book_id = b.book_id
       WHERE oi.order_id = ?`,
      [req.params.id]
    );

    const [history] = await pool.query(
      `SELECT h.*, u.full_name AS updated_by_name
       FROM OrderStatusHistory h
       LEFT JOIN Users u ON h.updated_by = u.user_id
       WHERE h.order_id = ?
       ORDER BY h.updated_at ASC, h.history_id ASC`,
      [req.params.id]
    );

    res.json({ ...orders[0], items, history });
  } catch (err) {
    res.status(500).json({ message: 'Lỗi tải chi tiết đơn hàng: ' + err.message });
  }
});

// Khách hàng tự hủy đơn hàng
app.patch('/api/orders/:id/cancel', requireAuth, async (req, res) => {
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    // Chỉ lấy đơn hàng thuộc tài khoản đang đăng nhập
    const [orders] = await conn.query(
      'SELECT * FROM Orders WHERE order_id = ? AND user_id = ? FOR UPDATE',
      [req.params.id, req.user.user_id]
    );

    if (orders.length === 0) {
      await conn.rollback();
      return res.status(404).json({
        message: 'Không tìm thấy đơn hàng của bạn'
      });
    }

    const order = orders[0];

    // Khách hàng chỉ được hủy khi đơn còn chờ xác nhận
    if (order.status !== 'Chờ xác nhận') {
      await conn.rollback();
      return res.status(400).json({
        message: 'Chỉ có thể hủy đơn hàng đang chờ xác nhận'
      });
    }

    // Hoàn lại số lượng sách vào kho
    const [items] = await conn.query(
      'SELECT book_id, quantity FROM OrderItems WHERE order_id = ?',
      [req.params.id]
    );

    for (const item of items) {
      await conn.query(
        'UPDATE Books SET stock = stock + ? WHERE book_id = ?',
        [item.quantity, item.book_id]
      );
    }

    // Cập nhật trạng thái đơn hàng
    await conn.query(
      'UPDATE Orders SET status = ? WHERE order_id = ?',
      ['Đã hủy', req.params.id]
    );

    // Lưu lịch sử hủy đơn
    await conn.query(
      `INSERT INTO OrderStatusHistory
       (order_id, status, note, updated_by)
       VALUES (?, ?, ?, ?)`,
      [
        req.params.id,
        'Đã hủy',
        'Khách hàng tự hủy đơn hàng',
        req.user.user_id
      ]
    );

    await conn.commit();

    res.json({
      message: 'Hủy đơn hàng thành công!'
    });

  } catch (err) {
    await conn.rollback();

    res.status(500).json({
      message: 'Lỗi hủy đơn hàng: ' + err.message
    });
  } finally {
    conn.release();
  }
});

// Cập nhật trạng thái đơn hàng (Yêu cầu quyền ADMIN)
app.patch('/api/orders/:id/status', requireAdmin, async (req, res) => {
  const { status, note = '' } = req.body;
  const validStatuses = ['Chờ xác nhận', 'Đang chuẩn bị hàng', 'Đang giao', 'Hoàn thành', 'Đã hủy'];
  if (!validStatuses.includes(status)) {
    return res.status(400).json({ message: 'Trạng thái đơn hàng không hợp lệ' });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [orders] = await conn.query('SELECT * FROM Orders WHERE order_id = ?', [req.params.id]);
    if (orders.length === 0) {
      await conn.rollback();
      return res.status(404).json({ message: 'Không tìm thấy đơn hàng' });
    }

    const currentStatus = orders[0].status;
    if (currentStatus === 'Hoàn thành' || currentStatus === 'Đã hủy') {
      await conn.rollback();
      return res.status(400).json({ message: `Đơn hàng đã ở trạng thái "${currentStatus}", không thể thay đổi thêm` });
    }
    if (currentStatus === status) {
      await conn.rollback();
      return res.status(400).json({ message: 'Đơn hàng đang ở trạng thái này rồi' });
    }

    if (status === 'Đã hủy') {
      const [items] = await conn.query('SELECT book_id, quantity FROM OrderItems WHERE order_id = ?', [req.params.id]);
      for (const item of items) {
        await conn.query('UPDATE Books SET stock = stock + ? WHERE book_id = ?', [item.quantity, item.book_id]);
      }
    }

    await conn.query('UPDATE Orders SET status = ? WHERE order_id = ?', [status, req.params.id]);
    const defaultNote =
      status === 'Đã hủy'
        ? note || 'Đơn hàng đã bị hủy và hoàn trả tồn kho'
        : note || `Cập nhật trạng thái sang "${status}"`;
    await conn.query(
      'INSERT INTO OrderStatusHistory (order_id, status, note, updated_by) VALUES (?, ?, ?, ?)',
      [req.params.id, status, defaultNote, req.user.user_id]
    );

    await conn.commit();
    res.json({ message: `Đã cập nhật đơn #DH${req.params.id} sang "${status}"` });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ message: 'Lỗi cập nhật trạng thái đơn: ' + err.message });
  } finally {
    conn.release();
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server Backend V3.0 (Hoàn chỉnh) đang chạy tại http://localhost:${PORT}`);
  console.log(`✅ Kết nối MySQL (${process.env.DB_NAME}) thành công!`);
});
