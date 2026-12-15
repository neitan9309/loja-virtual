// ======================================================
// src/routes/clients.js
// ======================================================
const express = require('express');
const router = express.Router();
const { param } = require('express-validator');
const { clientController } = require('../controllers');
const { authenticate, requireAdmin } = require('../middleware/auth');

// Todas as rotas exigem admin
router.use(authenticate, requireAdmin);

router.get('/', clientController.list);

router.get(
    '/:id',
    param('id').isInt({ min: 1 }).withMessage('ID inválido'),
    clientController.getById
);

router.patch(
    '/:id/toggle',
    param('id').isInt({ min: 1 }).withMessage('ID inválido'),
    clientController.toggleActive
);

module.exports = router;