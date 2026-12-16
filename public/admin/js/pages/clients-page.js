// ======================================================
// public/admin/js/pages/clients-page.js
// Bootstrap da página Clientes (clients.html)
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado');

    document.addEventListener('DOMContentLoaded', () => {
        if (!Admin.AdminAuth.requireAuth()) return;

        Admin.Toast.init();
        Admin.Layout.init();

        if (!Admin.ClientsPage || !Admin.ClientDetailModal) {
            console.error('Módulos de clientes não carregados:', {
                ClientsPage: !!Admin.ClientsPage,
                ClientDetailModal: !!Admin.ClientDetailModal,
            });
            Admin.Toast.error('Erro ao carregar módulos de clientes.');
            return;
        }

        Admin.ClientDetailModal.init();
        Admin.ClientsPage.init();

        console.log('✅ Clientes carregado');
    });
})();