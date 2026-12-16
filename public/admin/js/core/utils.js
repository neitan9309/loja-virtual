// ======================================================
// public/admin/js/core/utils.js
// Helpers de formatação e escape
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado (config.js)');

    Admin.Utils = {
        formatPrice(value) {
            if (value === null || value === undefined) return 'R$ 0,00';
            return `R$ ${parseFloat(value).toFixed(2).replace('.', ',')}`;
        },

        formatDate(dateString) {
            if (!dateString) return '—';
            const date = new Date(dateString);
            return date.toLocaleDateString('pt-BR', {
                day: '2-digit', month: '2-digit', year: 'numeric',
                hour: '2-digit', minute: '2-digit',
            });
        },

        formatDateShort(dateString) {
            if (!dateString) return '—';
            const date = new Date(dateString);
            return date.toLocaleDateString('pt-BR', {
                day: '2-digit', month: '2-digit', year: 'numeric',
            });
        },

        toInputDate(dateString) {
            if (!dateString) return '';
            const date = new Date(dateString);
            if (isNaN(date.getTime())) return '';
            return date.toISOString().split('T')[0];
        },

        escapeHtml(text) {
            const div = document.createElement('div');
            div.textContent = text || '';
            return div.innerHTML;
        },

        escapeAttr(text) {
            if (text === null || text === undefined) return '';
            return String(text)
                .replace(/&/g, '&amp;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;');
        },

        buildCategoryBreadcrumb(product, separator = ' › ') {
            if (product.category_path && Array.isArray(product.category_path) && product.category_path.length > 0) {
                const sorted = [...product.category_path].sort((a, b) => a.level - b.level);
                return sorted.map((c) => Admin.Utils.escapeHtml(c.name)).join(separator);
            }
            return Admin.Utils.escapeHtml(product.category_name || '—');
        },
    };
})();