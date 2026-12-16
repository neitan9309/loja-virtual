// ======================================================
// public/admin/js/pages/coupons-page.js
// Bootstrap da página Cupons (coupons.html)
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado');

    document.addEventListener('DOMContentLoaded', () => {
        if (!Admin.AdminAuth.requireAuth()) return;

        Admin.Toast.init();
        Admin.Layout.init();

        // Checagem defensiva (ajuda a diagnosticar ordem/caminho errado)
        if (!Admin.CouponsPage || !Admin.CouponModal || !Admin.CouponUsagesModal) {
            console.error('Módulos de cupom não carregados. Verifique a ordem dos <script> no coupons.html:', {
                CouponsPage: !!Admin.CouponsPage,
                CouponModal: !!Admin.CouponModal,
                CouponUsagesModal: !!Admin.CouponUsagesModal,
            });
            Admin.Toast.error('Erro ao carregar módulos de cupom.');
            return;
        }

        Admin.CouponModal.init();
        Admin.CouponUsagesModal.init();
        Admin.CouponsPage.init();

        console.log('✅ Cupons carregado');
    });
})();