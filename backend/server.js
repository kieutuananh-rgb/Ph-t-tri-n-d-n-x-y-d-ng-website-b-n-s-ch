require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise');

const app = express();
app.use(cors());
app.use(express.json());

const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'bookstore_db',
  waitForConnections: true,
  connectionLimit: 10,
});

// Kiểm tra kết nối MySQL khi khởi động
pool.getConnection()
  .then((conn) => {
    console.log('✅ Kết nối MySQL (bookstore_db) thành công!');
    conn.release();
  })
  .catch((err) => {
    console.error('❌ Lỗi kết nối MySQL:', err.message);
  });

// ==========================================
// EPIC 01: QUẢN LÝ DANH MỤC (US01.01, US01.02)
// ==========================================

// Lấy danh sách danh mục đang hoạt động
app.get('/api/categories', async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT c.category_id, c.category_name, c.description,
             COUNT(b.book_id) AS book_count
      FROM Categories c
      LEFT JOIN Books b ON c.category_id = b.category_id AND b.is_active = 1
      WHERE c.is_active = 1
      GROUP BY c.category_id
      ORDER BY c.category_id ASC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: 'Lỗi tải danh mục: ' + err.message });
  }
});

// US01.01: Thêm mới danh mục sách
app.post('/api/categories', async (req, res) => {
  try {
    const category_name = (req.body.category_name || '').trim();
    const description = (req.body.description || '').trim();

    if (!category_name) {
      return res.status(400).json({ message: 'Tên danh mục không được để trống' });
    }
    if (category_name.length > 100) {
      return res.status(400).json({ message: 'Tên danh mục tối đa 100 ký tự' });
    }

    // Kiểm tra trùng tên không phân biệt hoa/thường
    const [existing] = await pool.query(
      'SELECT category_id, is_active FROM Categories WHERE LOWER(category_name) = LOWER(?)',
      [category_name]
    );

    if (existing.length > 0) {
      if (existing[0].is_active) {
        return res.status(400).json({ message: 'Tên danh mục đã tồn tại' });
      } else {
        // Kích hoạt lại danh mục đã xóa mềm trước đó
        await pool.query(
          'UPDATE Categories SET is_active = 1, description = ? WHERE category_id = ?',
          [description, existing[0].category_id]
        );
        return res.status(201).json({
          message: 'Thêm danh mục thành công',
          category_id: existing[0].category_id,
        });
      }
    }

    const [result] = await pool.query(
      'INSERT INTO Categories (category_name, description, is_active) VALUES (?, ?, 1)',
      [category_name, description]
    );
    res.status(201).json({
      message: 'Thêm danh mục thành công',
      category_id: result.insertId,
    });
  } catch (err) {
    res.status(500).json({ message: 'Lỗi thêm danh mục: ' + err.message });
  }
});

// US01.02: Xóa danh mục sách (chặn xóa nếu đang chứa sách)
app.delete('/api/categories/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const [books] = await pool.query(
      'SELECT COUNT(*) AS total FROM Books WHERE category_id = ? AND is_active = 1',
      [id]
    );

    if (books[0].total > 0) {
      return res.status(400).json({
        message: `Không thể xóa danh mục đang chứa ${books[0].total} đầu sách`,
      });
    }

    const [result] = await pool.query(
      'UPDATE Categories SET is_active = 0 WHERE category_id = ?',
      [id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Không tìm thấy danh mục' });
    }

    res.json({ message: 'Xóa danh mục thành công' });
  } catch (err) {
    res.status(500).json({ message: 'Lỗi xóa danh mục: ' + err.message });
  }
});

// =======================================================
// EPIC 02 & 03: QUẢN LÝ SÁCH, TỒN KHO, TÌM KIẾM & XEM SÁCH
// =======================================================

// US03.01 & US03.02: Xem danh sách sách đang bán & Tìm kiếm theo tên/tác giả
app.get('/api/books', async (req, res) => {
  try {
    const search = (req.query.search || '').trim().toLowerCase();
    const categoryId = req.query.category_id;

    let sql = `
      SELECT b.book_id, b.category_id, c.category_name, b.title, b.author,
             b.price, b.stock, b.image_url, b.description
      FROM Books b
      JOIN Categories c ON b.category_id = c.category_id
      WHERE b.is_active = 1 AND c.is_active = 1
    `;
    const params = [];

    if (categoryId) {
      sql += ' AND b.category_id = ?';
      params.push(categoryId);
    }

    if (search) {
      sql += ' AND (LOWER(b.title) LIKE ? OR LOWER(b.author) LIKE ?)';
      params.push(`%${search}%`, `%${search}%`);
    }

    sql += ' ORDER BY b.book_id DESC';

    const [rows] = await pool.query(sql, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: 'Lỗi tải danh sách sách: ' + err.message });
  }
});

// US03.03: Xem chi tiết thông tin sách
app.get('/api/books/:id', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT b.*, c.category_name
       FROM Books b
       JOIN Categories c ON b.category_id = c.category_id
       WHERE b.book_id = ? AND b.is_active = 1`,
      [req.params.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: 'Không tìm thấy sách yêu cầu' });
    }
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ message: 'Lỗi tải chi tiết sách: ' + err.message });
  }
});

// US02.01: Thêm thông tin sách mới
app.post('/api/books', async (req, res) => {
  try {
    const title = (req.body.title || '').trim();
    const author = (req.body.author || '').trim();
    const price = Number(req.body.price);
    const stock = Number(req.body.stock);
    const category_id = Number(req.body.category_id);
    const image_url =
      (req.body.image_url || '').trim() ||
      'https://images.unsplash.com/photo-1544947950-fa07a98d237f?auto=format&fit=crop&w=500&q=80';
    const description = (req.body.description || '').trim();

    if (!title) {
      return res.status(400).json({ message: 'Tên sách không được để trống' });
    }
    if (!author) {
      return res.status(400).json({ message: 'Tên tác giả không được để trống' });
    }
    if (isNaN(price) || price <= 0) {
      return res.status(400).json({ message: 'Giá bán phải lớn hơn 0' });
    }
    if (!Number.isInteger(stock) || stock < 0) {
      return res.status(400).json({ message: 'Số lượng tồn kho phải là số nguyên không âm' });
    }
    if (!category_id) {
      return res.status(400).json({ message: 'Vui lòng chọn danh mục hợp lệ' });
    }

    const [cats] = await pool.query(
      'SELECT category_id FROM Categories WHERE category_id = ? AND is_active = 1',
      [category_id]
    );
    if (cats.length === 0) {
      return res.status(400).json({ message: 'Danh mục không tồn tại' });
    }

    const [result] = await pool.query(
      `INSERT INTO Books (category_id, title, author, price, stock, image_url, description, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
      [category_id, title, author, price, stock, image_url, description]
    );

    res.status(201).json({
      message: 'Thêm sách thành công',
      book_id: result.insertId,
    });
  } catch (err) {
    res.status(500).json({ message: 'Lỗi thêm sách: ' + err.message });
  }
});

// US02.02: Điều chỉnh số lượng tồn kho
app.patch('/api/books/:id/stock', async (req, res) => {
  try {
    const stock = Number(req.body.stock);
    if (!Number.isInteger(stock) || stock < 0) {
      return res.status(400).json({ message: 'Số lượng tồn kho phải là số nguyên không âm' });
    }

    const [result] = await pool.query(
      'UPDATE Books SET stock = ? WHERE book_id = ? AND is_active = 1',
      [stock, req.params.id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Không tìm thấy sách' });
    }

    res.json({ message: 'Cập nhật tồn kho thành công' });
  } catch (err) {
    res.status(500).json({ message: 'Lỗi cập nhật tồn kho: ' + err.message });
  }
});

// US02.03: Chỉnh sửa thông tin sách
app.put('/api/books/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const [existingRows] = await pool.query(
      'SELECT * FROM Books WHERE book_id = ? AND is_active = 1',
      [id]
    );
    if (existingRows.length === 0) {
      return res.status(404).json({ message: 'Không tìm thấy sách' });
    }
    const oldBook = existingRows[0];

    const title = (req.body.title || '').trim();
    const author = (req.body.author || '').trim();
    const price = Number(req.body.price);
    const stock = req.body.stock !== undefined ? Number(req.body.stock) : oldBook.stock;
    const category_id = Number(req.body.category_id) || oldBook.category_id;
    const image_url = (req.body.image_url || '').trim() || oldBook.image_url;
    const description = req.body.description !== undefined ? req.body.description.trim() : oldBook.description;

    if (!title) {
      return res.status(400).json({ message: 'Tên sách không được để trống' });
    }
    if (!author) {
      return res.status(400).json({ message: 'Tác giả không được để trống' });
    }
    if (isNaN(price) || price <= 0) {
      return res.status(400).json({ message: 'Giá bán phải lớn hơn 0' });
    }
    if (!Number.isInteger(stock) || stock < 0) {
      return res.status(400).json({ message: 'Tồn kho phải là số nguyên không âm' });
    }

    await pool.query(
      `UPDATE Books
       SET category_id = ?, title = ?, author = ?, price = ?, stock = ?, image_url = ?, description = ?
       WHERE book_id = ?`,
      [category_id, title, author, price, stock, image_url, description, id]
    );

    res.json({ message: 'Cập nhật thông tin sách thành công' });
  } catch (err) {
    res.status(500).json({ message: 'Lỗi cập nhật sách: ' + err.message });
  }
});

// ===================================================
// EPIC 04: QUẢN LÝ GIỎ HÀNG (US04.01, US04.02, US04.03)
// ===================================================

async function getOrCreateCart(sessionId) {
  const [carts] = await pool.query('SELECT cart_id FROM Carts WHERE session_id = ?', [sessionId]);
  if (carts.length > 0) return carts[0].cart_id;
  const [result] = await pool.query('INSERT INTO Carts (session_id) VALUES (?)', [sessionId]);
  return result.insertId;
}

// Lấy thông tin giỏ hàng theo session_id
app.get('/api/cart', async (req, res) => {
  try {
    const sessionId = req.query.session_id || 'guest_default';
    const cartId = await getOrCreateCart(sessionId);

    const [items] = await pool.query(
      `SELECT ci.cart_item_id, ci.book_id, ci.quantity,
              b.title, b.author, b.price, b.stock, b.image_url,
              (ci.quantity * b.price) AS subtotal
       FROM CartItems ci
       JOIN Books b ON ci.book_id = b.book_id
       WHERE ci.cart_id = ? AND b.is_active = 1`,
      [cartId]
    );

    const totalItems = items.reduce((sum, item) => sum + item.quantity, 0);
    const itemsTotal = items.reduce((sum, item) => sum + Number(item.subtotal), 0);

    res.json({
      cart_id: cartId,
      items,
      total_items: totalItems,
      items_total: itemsTotal,
    });
  } catch (err) {
    res.status(500).json({ message: 'Lỗi tải giỏ hàng: ' + err.message });
  }
});

// US04.01: Thêm sách vào giỏ hàng
app.post('/api/cart/items', async (req, res) => {
  try {
    const sessionId = req.body.session_id || 'guest_default';
    const book_id = Number(req.body.book_id);
    const quantity = Number(req.body.quantity) || 1;

    if (!Number.isInteger(quantity) || quantity <= 0) {
      return res.status(400).json({ message: 'Số lượng phải là số nguyên lớn hơn 0' });
    }

    const [books] = await pool.query(
      'SELECT book_id, title, stock, is_active FROM Books WHERE book_id = ? AND is_active = 1',
      [book_id]
    );
    if (books.length === 0) {
      return res.status(404).json({ message: 'Sách không tồn tại hoặc đã ngừng bán' });
    }
    const book = books[0];
    if (book.stock <= 0) {
      return res.status(400).json({ message: 'Sách đã hết hàng' });
    }

    const cartId = await getOrCreateCart(sessionId);
    const [existing] = await pool.query(
      'SELECT cart_item_id, quantity FROM CartItems WHERE cart_id = ? AND book_id = ?',
      [cartId, book_id]
    );

    const currentQty = existing.length > 0 ? existing[0].quantity : 0;
    if (currentQty + quantity > book.stock) {
      return res.status(400).json({
        message: `Số lượng vượt quá tồn kho hiện có (${book.stock} cuốn)`,
      });
    }

    if (existing.length > 0) {
      await pool.query(
        'UPDATE CartItems SET quantity = quantity + ? WHERE cart_item_id = ?',
        [quantity, existing[0].cart_item_id]
      );
    } else {
      await pool.query(
        'INSERT INTO CartItems (cart_id, book_id, quantity) VALUES (?, ?, ?)',
        [cartId, book_id, quantity]
      );
    }

    res.status(201).json({ message: 'Đã thêm vào giỏ hàng' });
  } catch (err) {
    res.status(500).json({ message: 'Lỗi thêm vào giỏ hàng: ' + err.message });
  }
});

// US04.02: Thay đổi số lượng sách trong giỏ hàng
app.put('/api/cart/items/:itemId', async (req, res) => {
  try {
    const { itemId } = req.params;
    const quantity = Number(req.body.quantity);

    if (!Number.isInteger(quantity) || quantity <= 0) {
      return res.status(400).json({ message: 'Số lượng phải là số nguyên lớn hơn 0' });
    }

    const [rows] = await pool.query(
      `SELECT ci.cart_item_id, b.stock
       FROM CartItems ci
       JOIN Books b ON ci.book_id = b.book_id
       WHERE ci.cart_item_id = ?`,
      [itemId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: 'Không tìm thấy sản phẩm trong giỏ' });
    }

    if (quantity > rows[0].stock) {
      return res.status(400).json({
        message: `Số lượng vượt quá tồn kho hiện có (${rows[0].stock} cuốn)`,
      });
    }

    await pool.query('UPDATE CartItems SET quantity = ? WHERE cart_item_id = ?', [quantity, itemId]);
    res.json({ message: 'Cập nhật số lượng thành công' });
  } catch (err) {
    res.status(500).json({ message: 'Lỗi cập nhật giỏ hàng: ' + err.message });
  }
});

// US04.03: Xóa sản phẩm khỏi giỏ hàng
app.delete('/api/cart/items/:itemId', async (req, res) => {
  try {
    await pool.query('DELETE FROM CartItems WHERE cart_item_id = ?', [req.params.itemId]);
    res.json({ message: 'Đã xóa sản phẩm khỏi giỏ hàng' });
  } catch (err) {
    res.status(500).json({ message: 'Lỗi xóa sản phẩm: ' + err.message });
  }
});

// ===========================================================
// EPIC 05: ĐẶT HÀNG & GIAO HÀNG (US05.01, US05.02, US05.03)
// ===========================================================

// Quy tắc tính phí ship: Miễn phí cho đơn >= 300.000đ, dưới ngưỡng phí 30.000đ
function calculateShippingFee(itemsTotal) {
  if (itemsTotal <= 0) return 0;
  return itemsTotal >= 300000 ? 0 : 30000;
}

// US05.01, US05.02, US05.03: Xác nhận đặt hàng (Transaction ACID trừ tồn kho)
app.post('/api/orders', async (req, res) => {
  const connection = await pool.getConnection();
  try {
    const sessionId = req.body.session_id || 'guest_default';
    const receiver_name = (req.body.receiver_name || '').trim();
    const receiver_phone = (req.body.receiver_phone || '').trim();
    const shipping_address = (req.body.shipping_address || '').trim();
    const payment_method = (req.body.payment_method || '').trim();

    // Validate US05.01
    if (receiver_name.length < 2 || receiver_name.length > 100) {
      return res.status(400).json({ message: 'Họ tên người nhận phải từ 2 đến 100 ký tự' });
    }
    if (!/^0[0-9]{9}$/.test(receiver_phone)) {
      return res.status(400).json({ message: 'Số điện thoại phải bao gồm đúng 10 chữ số (bắt đầu bằng 0)' });
    }
    if (shipping_address.length < 10) {
      return res.status(400).json({ message: 'Địa chỉ giao hàng phải chi tiết (tối thiểu 10 ký tự)' });
    }
    if (!['COD', 'BANK_TRANSFER'].includes(payment_method)) {
      return res.status(400).json({ message: 'Phương thức thanh toán không hợp lệ' });
    }

    await connection.beginTransaction();

    // Lấy giỏ hàng hiện tại
    const [carts] = await connection.query('SELECT cart_id FROM Carts WHERE session_id = ?', [sessionId]);
    if (carts.length === 0) {
      await connection.rollback();
      return res.status(400).json({ message: 'Giỏ hàng trống, không thể đặt hàng' });
    }
    const cartId = carts[0].cart_id;

    const [cartItems] = await connection.query(
      `SELECT ci.book_id, ci.quantity, b.title, b.price, b.stock
       FROM CartItems ci
       JOIN Books b ON ci.book_id = b.book_id
       WHERE ci.cart_id = ? FOR UPDATE`,
      [cartId]
    );

    if (cartItems.length === 0) {
      await connection.rollback();
      return res.status(400).json({ message: 'Giỏ hàng trống, không thể đặt hàng' });
    }

    // Kiểm tra tồn kho từng cuốn sách
    let itemsTotal = 0;
    for (const item of cartItems) {
      if (item.quantity > item.stock) {
        await connection.rollback();
        return res.status(400).json({
          message: `Sách "${item.title}" chỉ còn ${item.stock} cuốn trong kho`,
        });
      }
      itemsTotal += Number(item.price) * item.quantity;
    }

    // US05.02: Tính phí vận chuyển tự động
    const shipping_fee = calculateShippingFee(itemsTotal);
    const total_amount = itemsTotal + shipping_fee;
    const paymentLabel =
      payment_method === 'COD'
        ? 'Thanh toán khi nhận hàng (COD)'
        : 'Chuyển khoản ngân hàng (demo)';

    // Tạo đơn hàng mới
    const [orderResult] = await connection.query(
      `INSERT INTO Orders (user_id, receiver_name, receiver_phone, shipping_address, shipping_fee, total_amount, payment_method, status)
       VALUES (NULL, ?, ?, ?, ?, ?, ?, 'Chờ xác nhận')`,
      [receiver_name, receiver_phone, shipping_address, shipping_fee, total_amount, paymentLabel]
    );
    const orderId = orderResult.insertId;

    // Lưu chi tiết đơn hàng & trừ tồn kho
    for (const item of cartItems) {
      await connection.query(
        'INSERT INTO OrderItems (order_id, book_id, quantity, unit_price) VALUES (?, ?, ?, ?)',
        [orderId, item.book_id, item.quantity, item.price]
      );

      const [stockRes] = await connection.query(
        'UPDATE Books SET stock = stock - ? WHERE book_id = ? AND stock >= ?',
        [item.quantity, item.book_id, item.quantity]
      );
      if (stockRes.affectedRows === 0) {
        await connection.rollback();
        return res.status(400).json({ message: `Không đủ tồn kho cho sách "${item.title}"` });
      }
    }

    // Ghi lịch sử trạng thái khởi tạo
    await connection.query(
      "INSERT INTO OrderStatusHistory (order_id, status, updated_by) VALUES (?, 'Chờ xác nhận', NULL)",
      [orderId]
    );

    // Làm trống giỏ hàng
    await connection.query('DELETE FROM CartItems WHERE cart_id = ?', [cartId]);

    await connection.commit();
    res.status(201).json({
      message: 'Đặt hàng thành công!',
      order_id: orderId,
      items_total: itemsTotal,
      shipping_fee,
      total_amount,
    });
  } catch (err) {
    await connection.rollback();
    res.status(500).json({ message: 'Lỗi tạo đơn hàng: ' + err.message });
  } finally {
    connection.release();
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server Backend V1.0 đang chạy tại http://localhost:${PORT}`);
});
