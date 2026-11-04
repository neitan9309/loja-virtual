// ======================================================
// src/routes/banners.js
// ======================================================
const express = require('express');
const router = express.Router();
const { param } = require('express-validator');
const { homeBannerController } = require('../controllers');
const { authenticate, requireAdmin } = require('../middleware/auth');

// ======================================================
// ROTAS PÚBLICAS
// ======================================================
router.get('/', homeBannerController.listActive);

// ======================================================
// ROTAS ADMIN
// ======================================================
router.get('/admin/list', authenticate, requireAdmin, homeBannerController.adminList);
router.post('/', authenticate, requireAdmin, homeBannerController.adminCreate);
router.put(
    '/:id',
    authenticate,
    requireAdmin,
    param('id').isInt({ min: 1 }).withMessage('ID inválido'),
    homeBannerController.adminUpdate
);
router.delete(
    '/:id',
    authenticate,
    requireAdmin,
    param('id').isInt({ min: 1 }).withMessage('ID inválido'),
    homeBannerController.adminDelete
);

module.exports = router;