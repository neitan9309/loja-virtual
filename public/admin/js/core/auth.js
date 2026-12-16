// ======================================================
// public/admin/js/core/auth.js
// Autenticação do admin (token + user no localStorage)
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado (config.js)');

    Admin.AdminAuth = {
        TOKEN_KEY: 'luxury_admin_token',
        USER_KEY: 'luxury_admin_user',

        getToken() {
            return localStorage.getItem(this.TOKEN_KEY);
        },

        getUser() {
            try {
                return JSON.parse(localStorage.getItem(this.USER_KEY) || 'null');
            } catch {
                return null;
            }
        },

        save(token, user) {
            localStorage.setItem(this.TOKEN_KEY, token);
            localStorage.setItem(this.USER_KEY, JSON.stringify(user));
        },

        clear() {
            localStorage.removeItem(this.TOKEN_KEY);
            localStorage.removeItem(this.USER_KEY);
        },

        requireAuth() {
            if (!this.getToken()) {
                window.location.replace('/admin/login');
                return false;
            }
            return true;
        },

        handleAuthError(status) {
            if (status === 401) {
                this.clear();
                sessionStorage.setItem('luxury_admin_flash', 'Sua sessão expirou. Faça login novamente.');
                window.location.replace('/admin/login');
                return true;
            }
            return false;
        },

        async logout() {
            const token = this.getToken();
            try {
                if (token) {
                    await fetch('/api/auth/logout', {
                        method: 'POST',
                        headers: { Authorization: `Bearer ${token}` },
                    });
                }
            } catch { /* ignora */ }
            this.clear();
            window.location.replace('/admin/login');
        },
    };
})();