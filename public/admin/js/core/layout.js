// ======================================================
// public/admin/js/core/layout.js
// Comportamento de layout MPA: sidebar mobile, logout,
// link ativo, guard de auth e submenu "Registro".
// Substitui o antigo Navigation (SPA por hash).
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado (config.js)');

    const { AdminAuth, Toast } = Admin;

    Admin.Layout = {
        init() {
            this.bindSidebarMobile();
            this.bindNavGroup();
            this.bindLogout();
            this.markActiveLink();
            this.showFlashIfAny();
        },

        bindSidebarMobile() {
            const mobileToggle = document.getElementById('mobileToggle');
            const sidebar = document.getElementById('sidebar');
            const overlay = document.getElementById('sidebarOverlay');

            if (!sidebar || !overlay) return;

            const openSidebar = () => {
                sidebar.classList.add('open');
                overlay.classList.add('active');
                document.body.classList.add('sidebar-open');
            };
            const closeSidebar = () => {
                sidebar.classList.remove('open');
                overlay.classList.remove('active');
                document.body.classList.remove('sidebar-open');
            };

            mobileToggle?.addEventListener('click', () => {
                if (sidebar.classList.contains('open')) closeSidebar();
                else openSidebar();
            });

            overlay.addEventListener('click', closeSidebar);

            // Fecha ao clicar em um link de navegação em telas pequenas
            sidebar.querySelectorAll('a.nav-item, a.nav-subitem').forEach((link) => {
                link.addEventListener('click', () => {
                    if (window.innerWidth <= 768) closeSidebar();
                });
            });
        },

        bindNavGroup() {
            const parentBtn = document.querySelector('.nav-item-parent');
            if (!parentBtn || parentBtn.dataset.toggleBound === 'true') return;
            parentBtn.dataset.toggleBound = 'true';

            parentBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                const group = parentBtn.closest('.nav-group');
                if (!group) return;
                group.classList.toggle('open');
                parentBtn.setAttribute('aria-expanded', group.classList.contains('open'));
            });
        },

        bindLogout() {
            const btn = document.getElementById('adminLogoutBtn');
            if (!btn || btn.dataset.bound === 'true') return;
            btn.dataset.bound = 'true';

            btn.addEventListener('click', () => {
                if (confirm('Deseja realmente sair?')) {
                    AdminAuth.logout();
                }
            });
        },

        markActiveLink() {
            const path = window.location.pathname;
            const filename = path.split('/').pop() || 'index.html';

            document.querySelectorAll('.sidebar a.nav-item, .sidebar a.nav-subitem').forEach((link) => {
                const href = link.getAttribute('href') || '';
                const linkFile = href.split('/').pop();
                if (linkFile && linkFile === filename) {
                    link.classList.add('active');

                    // Se for subitem, abre o grupo pai
                    const group = link.closest('.nav-group');
                    if (group) {
                        group.classList.add('open');
                        const parentBtn = group.querySelector('.nav-item-parent');
                        if (parentBtn) parentBtn.setAttribute('aria-expanded', 'true');
                    }
                } else {
                    link.classList.remove('active');
                }
            });
        },

        showFlashIfAny() {
            const flash = sessionStorage.getItem('luxury_admin_flash');
            if (flash) {
                Toast.warning(flash);
                sessionStorage.removeItem('luxury_admin_flash');
            }
        },
    };

    // Guard de auth — roda imediatamente no carregamento do script
    // (equivalente ao guard inline do <head> do HTML original)
    AdminAuth.requireAuth();
})();