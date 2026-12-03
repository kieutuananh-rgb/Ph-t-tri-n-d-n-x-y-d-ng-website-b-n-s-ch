const db = require("../config/database");

// Lấy danh sách danh mục sách
const getCategories = async (req, res) => {
    try {
        const [categories] = await db.query(
            "SELECT * FROM categories ORDER BY id ASC"
        );

        res.json(categories);
    } catch (error) {
        console.error("Loi lay danh muc:", error.message);

        res.status(500).json({
            message: "Khong the lay danh sach danh muc"
        });
    }
};

// Thêm danh mục sách
const addCategory = async (req, res) => {
    try {
        const name = req.body.name?.trim();

        if (!name) {
            return res.status(400).json({
                message: "Vui long nhap ten danh muc"
            });
        }

        const [existing] = await db.query(
            "SELECT id FROM categories WHERE LOWER(name) = LOWER(?)",
            [name]
        );

        if (existing.length > 0) {
            return res.status(409).json({
                message: "Danh muc nay da ton tai"
            });
        }

        const [result] = await db.query(
            "INSERT INTO categories (name) VALUES (?)",
            [name]
        );

        res.status(201).json({
            message: "Them danh muc thanh cong",
            category: {
                id: result.insertId,
                name
            }
        });
    } catch (error) {
        console.error("Loi them danh muc:", error.message);

        res.status(500).json({
            message: "Khong the them danh muc"
        });
    }
};

// Xóa danh mục sách
const deleteCategory = async (req, res) => {
    try {
        const categoryId = Number(req.params.id);

        if (!Number.isInteger(categoryId) || categoryId <= 0) {
            return res.status(400).json({
                message: "ID danh muc khong hop le"
            });
        }

        const [categories] = await db.query(
            "SELECT id FROM categories WHERE id = ?",
            [categoryId]
        );

        if (categories.length === 0) {
            return res.status(404).json({
                message: "Khong tim thay danh muc"
            });
        }

        // Không xóa nếu vẫn còn sách thuộc danh mục này
        const [books] = await db.query(
            "SELECT id FROM books WHERE category_id = ? LIMIT 1",
            [categoryId]
        );

        if (books.length > 0) {
            return res.status(409).json({
                message: "Danh muc dang co sach, khong the xoa"
            });
        }

        await db.query(
            "DELETE FROM categories WHERE id = ?",
            [categoryId]
        );

        res.json({
            message: "Xoa danh muc thanh cong"
        });
    } catch (error) {
        console.error("Loi xoa danh muc:", error.message);

        res.status(500).json({
            message: "Khong the xoa danh muc"
        });
    }
};

module.exports = {
    getCategories,
    addCategory,
    deleteCategory
};