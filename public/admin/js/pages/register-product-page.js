// ======================================================
// public/admin/js/pages/register-product-page.js
// Bootstrap da página Registrar Novo Produto
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado');

    document.addEventListener('DOMContentLoaded', async () => {
        if (!Admin.AdminAuth.requireAuth()) return;

        Admin.Toast.init();
        Admin.Layout.init();

        if (!Admin.DetailModal || !Admin.ProductForm) {
            console.error('Módulos de produto não carregados:', {
                DetailModal: !!Admin.DetailModal,
                ProductForm: !!Admin.ProductForm,
            });
            Admin.Toast.error('Erro ao carregar módulos de produto.');
            return;
        }

        Admin.DetailModal.init();
        await Admin.ProductForm.init();

        // Ordenação da tabela de adições recentes
        const recentProductsTable = document.getElementById('recentProductsTable');
        if (recentProductsTable) {
            Admin.SortableTable.apply(recentProductsTable, Admin.ProductForm.sortState, () => {
                Admin.ProductForm.loadRecentProducts();
            });
        }

        // Carrega adições recentes
        await Admin.ProductForm.loadRecentProducts();

        console.log('✅ Registrar Produto carregado');
    });
})();