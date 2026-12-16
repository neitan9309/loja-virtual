// ======================================================
// public/admin/js/core/api.js
// Wrapper de fetch autenticado + Uploader
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado (config.js)');

    const { CONFIG, AdminAuth } = Admin;

    Admin.API = {
        async request(path, options = {}) {
            const url = `${CONFIG.api.baseUrl}${path}`;
            const token = AdminAuth.getToken();
            const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
            if (token) headers['Authorization'] = `Bearer ${token}`;

            const response = await fetch(url, { ...options, headers });

            if (response.status === 401) {
                AdminAuth.handleAuthError(401);
                throw new Error('Sessão expirada');
            }

            const data = await response.json().catch(() => ({}));

            if (!response.ok) {
                const error = new Error(data.error || `Erro HTTP ${response.status}`);
                error.status = response.status;
                error.data = data;
                throw error;
            }

            return data;
        },

        get(path) { return this.request(path); },
        post(path, body) { return this.request(path, { method: 'POST', body: JSON.stringify(body) }); },
        put(path, body) { return this.request(path, { method: 'PUT', body: JSON.stringify(body) }); },
        patch(path, body) { return this.request(path, { method: 'PATCH', body: JSON.stringify(body) }); },
        delete(path) { return this.request(path, { method: 'DELETE' }); },
    };

    Admin.Uploader = {
        async upload(file) {
            const formData = new FormData();
            formData.append('image', file);

            const token = AdminAuth.getToken();
            const headers = {};
            if (token) headers['Authorization'] = `Bearer ${token}`;

            const response = await fetch(`${CONFIG.api.baseUrl}/upload`, {
                method: 'POST',
                headers,
                body: formData,
            });

            if (response.status === 401) {
                AdminAuth.handleAuthError(401);
                throw new Error('Sessão expirada');
            }

            const data = await response.json().catch(() => ({}));

            if (!response.ok) throw new Error(data.error || 'Erro no upload');

            return data.url;
        },
    };
})();