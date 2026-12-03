const express = require("express");
const router = express.Router();

const {
    getBooks,
    getBookById,
    createBook,
    updateBook,
    deleteBook
} = require("../controllers/bookController");

const { verifyToken, requireAdmin } = require("../middleware/authMiddleware");

// Xem danh sách sách: công khai
router.get("/", getBooks);

// Xem chi tiết sách: công khai
router.get("/:id", getBookById);

// Các chức năng quản lý sách: yêu cầu đăng nhập và quyền Admin
router.post("/", verifyToken, requireAdmin, createBook);
router.put("/:id", verifyToken, requireAdmin, updateBook);
router.delete("/:id", verifyToken, requireAdmin, deleteBook);

module.exports = router;