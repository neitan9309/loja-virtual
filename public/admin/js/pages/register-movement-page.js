// ======================================================
// public/admin/js/pages/register-movement-page.js
// Bootstrap da página Registrar Movimentação
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado');

    document.addEventListener('DOMContentLoaded', async () => {
        if (!Admin.AdminAuth.requireAuth()) return;

        Admin.Toast.init();
        Admin.Layout.init();

        if (!Admin.DetailModal || !Admin.MovementsModal || !Admin.ProductPicker || !Admin.MovementForm) {
            console.error('Módulos de movimentação não carregados:', {
                DetailModal: !!Admin.DetailModal,
                MovementsModal: !!Admin.MovementsModal,
                ProductPicker: !!Admin.ProductPicker,
                MovementForm: !!Admin.MovementForm,
            });
            Admin.Toast.error('Erro ao carregar módulos de movimentação.');
            return;
        }

        Admin.DetailModal.init();
        Admin.MovementsModal.init();
        Admin.ProductPicker.init();
        await Admin.MovementForm.init();

        // Ordenação da tabela de recentes
        const recentMovementsTable = document.getElementById('recentMovementsTable');
        if (recentMovementsTable) {
            Admin.SortableTable.apply(recentMovementsTable, Admin.MovementForm.sortState, () => {
                Admin.MovementForm.loadRecentMovements();
            });
        }

        // Carrega recentes
        await Admin.MovementForm.loadRecentMovements();

        console.log('✅ Registrar Movimentação carregado');
    });
})();