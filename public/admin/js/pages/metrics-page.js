// ======================================================
// public/admin/js/pages/metrics-page.js
// Bootstrap da página Métricas (metrics.html)
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado');

    document.addEventListener('DOMContentLoaded', () => {
        if (!Admin.AdminAuth.requireAuth()) return;

        Admin.Toast.init();
        Admin.Layout.init();

        if (!Admin.MetricsPage || !Admin.MetricsDetailModal) {
            console.error('Módulos de métricas não carregados:', {
                MetricsPage: !!Admin.MetricsPage,
                MetricsDetailModal: !!Admin.MetricsDetailModal,
            });
            Admin.Toast.error('Erro ao carregar módulos de métricas.');
            return;
        }

        Admin.MetricsDetailModal.init();
        Admin.MetricsPage.init();

        console.log('✅ Métricas carregado');
    });
})();