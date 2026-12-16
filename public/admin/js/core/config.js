// ======================================================
// public/admin/js/core/config.js
// Configurações globais + namespace Admin
// ======================================================
(function () {
    'use strict';

    window.Admin = window.Admin || {};

    Admin.CONFIG = {
        api: { baseUrl: '/api' },
        lowStockThreshold: 10,
        recentLimit: 5,
        searchLimit: 20,
        modalZBase: 3000,
        modalZStep: 10,
    };
})();