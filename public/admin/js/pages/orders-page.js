// ======================================================
// public/admin/js/pages/orders-page.js
// Bootstrap da página Pedidos (orders.html)
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado');

    document.addEventListener('DOMContentLoaded', () => {
        if (!Admin.AdminAuth.requireAuth()) return;

        Admin.Toast.init();
        Admin.Layout.init();

        Admin.OrderDetailModal.init();
        Admin.OrdersPage.init();

        console.log('✅ Pedidos carregado');
    });
})();