// ======================================================
// public/admin/js/pages/dashboard-page.js
// Bootstrap da página Dashboard (index.html)
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado');

    document.addEventListener('DOMContentLoaded', async () => {
        // Guard de auth já rodou no layout.js, mas garantimos aqui também
        if (!Admin.AdminAuth.requireAuth()) return;

        Admin.Toast.init();
        Admin.Layout.init();

        // Modais específicos do dashboard
        Admin.DetailModal.init();
        Admin.DashboardDetailModal.init();
        Admin.TopSellersModal.init();
        Admin.MovementsModal.init();

        // Botão de refresh do dashboard
        document.getElementById('refreshDashboard')?.addEventListener('click', async (e) => {
            const btn = e.currentTarget;
            btn.classList.add('loading');
            await Admin.Dashboard.loadAll();
            setTimeout(() => btn.classList.remove('loading'), 500);
            Admin.Toast.info('Dashboard atualizado');
        });

        // Carrega dados
        await Admin.Dashboard.loadAll();

        console.log('✅ Dashboard carregado');
    });
})();