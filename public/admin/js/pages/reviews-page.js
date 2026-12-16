// ======================================================
// public/admin/js/pages/reviews-page.js
// Bootstrap da página Avaliações (reviews.html)
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado');

    document.addEventListener('DOMContentLoaded', () => {
        if (!Admin.AdminAuth.requireAuth()) return;

        Admin.Toast.init();
        Admin.Layout.init();

        if (!Admin.ReviewsPage) {
            console.error('Módulo de avaliações não carregado.');
            Admin.Toast.error('Erro ao carregar módulo de avaliações.');
            return;
        }

        Admin.ReviewsPage.init();

        console.log('✅ Avaliações carregado');
    });
})();