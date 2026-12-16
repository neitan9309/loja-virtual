// ======================================================
// public/admin/js/pages/qna-page.js
// Bootstrap da página Perguntas e Respostas (qna.html)
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado');

    document.addEventListener('DOMContentLoaded', () => {
        if (!Admin.AdminAuth.requireAuth()) return;

        Admin.Toast.init();
        Admin.Layout.init();

        if (!Admin.QnAPage) {
            console.error('Módulo de perguntas não carregado.');
            Admin.Toast.error('Erro ao carregar módulo de perguntas.');
            return;
        }

        Admin.QnAPage.init();

        console.log('✅ Perguntas carregado');
    });
})();