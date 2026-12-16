// ======================================================
// public/admin/js/pages/edit-product-page.js
// Bootstrap da página Alterar Produto
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado');

    document.addEventListener('DOMContentLoaded', () => {
        if (!Admin.AdminAuth.requireAuth()) return;

        Admin.Toast.init();
        Admin.Layout.init();

        if (!Admin.DetailModal || !Admin.ProductPicker || !Admin.EditProduct) {
            console.error('Módulos de edição não carregados:', {
                DetailModal: !!Admin.DetailModal,
                ProductPicker: !!Admin.ProductPicker,
                EditProduct: !!Admin.EditProduct,
            });
            Admin.Toast.error('Erro ao carregar módulos de edição.');
            return;
        }

        Admin.DetailModal.init();
        Admin.ProductPicker.init();
        Admin.EditProduct.onEnter();

        console.log('✅ Alterar Produto carregado');
    });
})();