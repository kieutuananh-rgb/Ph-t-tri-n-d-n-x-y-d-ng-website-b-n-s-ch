const express = require("express");
const router = express.Router();

const {
  getCategories,
  addCategory,
  deleteCategory,
} = require("../controllers/categoryController");

const { verifyToken, requireAdmin } = require("../middleware/authMiddleware");

router.get("/", getCategories);
router.post("/", verifyToken, requireAdmin, addCategory);
router.delete("/:id", verifyToken, requireAdmin, deleteCategory);

module.exports = router;