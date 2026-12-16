// ======================================================
// public/admin/js/pages/banners-page.js
// Bootstrap da página Banners (banners.html)
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado');

    document.addEventListener('DOMContentLoaded', () => {
        if (!Admin.AdminAuth.requireAuth()) return;

        Admin.Toast.init();
        Admin.Layout.init();

        if (!Admin.BannersPage || !Admin.BannerModal) {
            console.error('Módulos de banners não carregados:', {
                BannersPage: !!Admin.BannersPage,
                BannerModal: !!Admin.BannerModal,
            });
            Admin.Toast.error('Erro ao carregar módulos de banners.');
            return;
        }

        Admin.BannerModal.init();
        Admin.BannersPage.init();

        console.log('✅ Banners carregado');
    });
})();