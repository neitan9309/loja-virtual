// ======================================================
// public/admin/js/modules/clients.js
// Listagem de clientes (admin): filtros, paginação, toggle
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado');

    const { API, Utils, Toast } = Admin;

    Admin.ClientsPage = {
        filters: { q: '', status: 'all' },
        allClients: [],
        currentPage: 1,
        itemsPerPage: 20,

        init() {
            this.bindFilters();
            this.bindRefresh();
            this.bindPagination();
            this.load();
        },

        bindFilters() {
            const toggle = document.getElementById('clientsFiltersToggle');
            const panel = document.getElementById('clientsFiltersPanel');
            const searchInput = document.getElementById('clientsSearch');
            const statusSelect = document.getElementById('clientsStatusFilter');
            const clearBtn = document.getElementById('clearClientsFilters');

            toggle?.addEventListener('click', () => {
                const isOpen = toggle.classList.toggle('open');
                panel.classList.toggle('open', isOpen);
            });

            let debounceTimer;
            searchInput?.addEventListener('input', (e) => {
                clearTimeout(debounceTimer);
                debounceTimer = setTimeout(() => {
                    this.filters.q = e.target.value.trim();
                    this.currentPage = 1;
                    this.load();
                }, 400);
            });

            statusSelect?.addEventListener('change', (e) => {
                this.filters.status = e.target.value;
                this.currentPage = 1;
                this.load();
            });

            clearBtn?.addEventListener('click', () => {
                this.filters = { q: '', status: 'all' };
                if (searchInput) searchInput.value = '';
                if (statusSelect) statusSelect.value = 'all';
                this.currentPage = 1;
                this.load();
            });
        },

        bindRefresh() {
            const btn = document.getElementById('refreshClients');
            if (btn && !btn.dataset.bound) {
                btn.dataset.bound = 'true';
                btn.addEventListener('click', async () => {
                    btn.classList.add('loading');
                    await this.load();
                    btn.classList.remove('loading');
                    Toast.info('Clientes atualizados');
                });
            }
        },

        bindPagination() {
            const container = document.getElementById('clientsPagination');
            if (container && !container.dataset.bound) {
                container.dataset.bound = 'true';
                container.addEventListener('click', (e) => {
                    const btn = e.target.closest('button[data-page]');
                    if (!btn || btn.disabled) return;
                    this.currentPage = parseInt(btn.dataset.page);
                    this.render();
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                });
            }
        },

        async load() {
            const container = document.getElementById('clientsList');
            if (!container) return;

            container.innerHTML = '<div class="loading"><i class="fas fa-spinner fa-spin"></i> Carregando...</div>';

            try {
                const params = new URLSearchParams({
                    q: this.filters.q || '',
                    status: this.filters.status || 'all',
                });
                const clients = await API.get(`/clients?${params.toString()}`);
                this.allClients = clients || [];
                this.render();
            } catch (error) {
                console.error(error);
                container.innerHTML = '<div class="table-empty">Erro ao carregar clientes.</div>';
            }
        },

        render() {
            const container = document.getElementById('clientsList');
            const hint = document.getElementById('clientsCountHint');
            const paginationContainer = document.getElementById('clientsPagination');

            if (hint) hint.textContent = `${this.allClients.length} cliente(s)`;

            if (this.allClients.length === 0) {
                container.innerHTML = '<div class="table-empty">Nenhum cliente encontrado.</div>';
                if (paginationContainer) paginationContainer.innerHTML = '';
                return;
            }

            const totalPages = Math.ceil(this.allClients.length / this.itemsPerPage);
            if (this.currentPage > totalPages) this.currentPage = totalPages;
            const start = (this.currentPage - 1) * this.itemsPerPage;
            const pageItems = this.allClients.slice(start, start + this.itemsPerPage);

            container.innerHTML = pageItems.map((c) => this.buildClientItem(c)).join('');

            container.querySelectorAll('[data-action]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const action = btn.dataset.action;
                    const id = btn.dataset.id;
                    if (action === 'view') Admin.ClientDetailModal.open(id);
                    if (action === 'toggle') this.toggle(id);
                });
            });

            this.renderPagination(paginationContainer, totalPages);
        },

        buildClientItem(c) {
            const initial = (c.full_name || 'C').charAt(0).toUpperCase();
            return `
                <div class="client-item">
                    <div class="client-avatar">${initial}</div>
                    <div class="client-info">
                        <div class="client-name-row">
                            <span class="client-name">${Utils.escapeHtml(c.full_name)}</span>
                            <span class="banner-item-status ${c.is_active ? 'active' : 'inactive'}">${c.is_active ? 'Ativo' : 'Inativo'}</span>
                        </div>
                        <span class="client-email">${Utils.escapeHtml(c.email)}</span>
                        <div class="client-stats">
                            <span class="client-stat"><i class="fas fa-shopping-bag"></i> <strong>${c.orders_count}</strong> pedidos</span>
                            <span class="client-stat"><i class="fas fa-dollar-sign"></i> <strong>${Utils.formatPrice(c.total_spent)}</strong> gastos</span>
                            <span class="client-stat"><i class="fas fa-receipt"></i> Ticket: <strong>${Utils.formatPrice(c.avg_ticket)}</strong></span>
                        </div>
                    </div>
                    <div class="client-actions">
                        <button class="coupon-action-btn coupon-action-btn--usage" data-action="view" data-id="${c.id}" title="Ver detalhes">
                            <i class="fas fa-eye"></i> <span class="btn-label">Detalhes</span>
                        </button>
                        <button class="coupon-action-btn ${c.is_active ? 'coupon-action-btn--delete' : 'coupon-action-btn--edit'}" data-action="toggle" data-id="${c.id}" title="${c.is_active ? 'Desativar' : 'Ativar'}">
                            <i class="fas ${c.is_active ? 'fa-user-slash' : 'fa-user-check'}"></i>
                        </button>
                    </div>
                </div>
            `;
        },

        renderPagination(container, totalPages) {
            if (!container) return;
            if (totalPages <= 1) {
                container.innerHTML = '';
                return;
            }

            const page = this.currentPage;
            const buttons = [];
            buttons.push(`<button ${page === 1 ? 'disabled' : ''} data-page="${page - 1}">«</button>`);

            const start = Math.max(1, page - 2);
            const end = Math.min(totalPages, page + 2);

            if (start > 1) {
                buttons.push(`<button data-page="1">1</button>`);
                if (start > 2) buttons.push('<span style="padding: 0 .5rem; color: var(--gray-400);">...</span>');
            }
            for (let i = start; i <= end; i++) {
                buttons.push(`<button class="${i === page ? 'active' : ''}" data-page="${i}">${i}</button>`);
            }
            if (end < totalPages) {
                if (end < totalPages - 1) buttons.push('<span style="padding: 0 .5rem; color: var(--gray-400);">...</span>');
                buttons.push(`<button data-page="${totalPages}">${totalPages}</button>`);
            }

            buttons.push(`<button ${page === totalPages ? 'disabled' : ''} data-page="${page + 1}">»</button>`);
            container.innerHTML = buttons.join('');
        },

        async toggle(id) {
            if (!confirm('Deseja realmente alterar o status deste cliente?')) return;
            try {
                const result = await API.patch(`/clients/${id}/toggle`, {});
                Toast.success(result.message);
                await this.load();
            } catch (error) {
                Toast.error(error.data?.error || 'Erro ao alterar status');
            }
        },
    };
})();