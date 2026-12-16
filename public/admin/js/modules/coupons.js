// ======================================================
// public/admin/js/modules/coupons.js
// Listagem, filtros, paginação e ações de cupons
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado');

    const { API, Utils, Toast } = Admin;

    Admin.CouponsPage = {
        filters: { q: '', status: 'all', sort: 'created_at' },
        allCoupons: [],
        currentPage: 1,
        itemsPerPage: 20,
        initialized: false,

        init() {
            this.bindFilters();
            this.bindNewCoupon();
            this.bindPagination();

            if (!this.initialized) {
                this.initialized = true;
                this.load();
            } else {
                this.load();
            }
        },

        bindFilters() {
            const toggle = document.getElementById('couponsFiltersToggle');
            const panel = document.getElementById('couponsFiltersPanel');
            const searchInput = document.getElementById('couponsSearch');
            const statusSelect = document.getElementById('couponsStatusFilter');
            const sortSelect = document.getElementById('couponsSort');
            const clearBtn = document.getElementById('clearCouponsFilters');
            const refreshBtn = document.getElementById('refreshCoupons');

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
                    this.render();
                    this.updateBadge();
                }, 300);
            });

            statusSelect?.addEventListener('change', (e) => {
                this.filters.status = e.target.value;
                this.currentPage = 1;
                this.render();
                this.updateBadge();
            });

            sortSelect?.addEventListener('change', (e) => {
                this.filters.sort = e.target.value;
                this.render();
            });

            clearBtn?.addEventListener('click', () => {
                this.filters = { q: '', status: 'all', sort: 'created_at' };
                if (searchInput) searchInput.value = '';
                if (statusSelect) statusSelect.value = 'all';
                if (sortSelect) sortSelect.value = 'created_at';
                this.currentPage = 1;
                this.render();
                this.updateBadge();
            });

            if (refreshBtn && !refreshBtn.dataset.bound) {
                refreshBtn.dataset.bound = 'true';
                refreshBtn.addEventListener('click', async () => {
                    refreshBtn.classList.add('loading');
                    await this.load();
                    refreshBtn.classList.remove('loading');
                    Toast.info('Cupons atualizados');
                });
            }
        },

        updateBadge() {
            const badge = document.getElementById('couponsFiltersBadge');
            if (!badge) return;

            let count = 0;
            if (this.filters.q) count++;
            if (this.filters.status !== 'all') count++;
            if (this.filters.sort !== 'created_at') count++;

            if (count > 0) {
                badge.textContent = count;
                badge.style.display = '';
            } else {
                badge.style.display = 'none';
            }
        },

        bindNewCoupon() {
            const btn = document.getElementById('btnNewCoupon');
            if (btn && !btn.dataset.bound) {
                btn.dataset.bound = 'true';
                btn.addEventListener('click', () => Admin.CouponModal.openNew());
            }
        },

        bindPagination() {
            const container = document.getElementById('couponsPagination');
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
            const container = document.getElementById('couponsList');
            if (!container) return;

            container.innerHTML = '<div class="loading"><i class="fas fa-spinner fa-spin"></i> Carregando...</div>';

            try {
                const params = new URLSearchParams({
                    q: this.filters.q || '',
                    status: this.filters.status || 'all',
                    sort: this.filters.sort || 'created_at',
                    order: 'desc',
                });

                const promotions = await API.get(`/promotions/admin/list?${params.toString()}`);
                this.allCoupons = promotions || [];
                this.render();
            } catch (error) {
                console.error('Erro ao carregar cupons:', error);
                container.innerHTML = '<div class="table-empty">Erro ao carregar cupons.</div>';
            }
        },

        render() {
            const container = document.getElementById('couponsList');
            const countHint = document.getElementById('couponsCountHint');
            const paginationContainer = document.getElementById('couponsPagination');
            if (!container) return;

            let list = this.allCoupons;

            if (this.filters.q) {
                const q = this.filters.q.toLowerCase();
                list = list.filter((p) =>
                    (p.code || '').toLowerCase().includes(q) ||
                    (p.name || '').toLowerCase().includes(q)
                );
            }

            if (this.filters.status !== 'all') {
                list = list.filter((p) => this.computeStatus(p) === this.filters.status);
            }

            if (countHint) countHint.textContent = `${list.length} ${list.length === 1 ? 'cupom' : 'cupons'}`;

            if (list.length === 0) {
                container.innerHTML = `
                    <div class="coupons-empty">
                        <i class="fas fa-ticket-alt"></i>
                        <h3>Nenhum cupom encontrado</h3>
                        <p>Ajuste os filtros ou crie um novo cupom.</p>
                    </div>
                `;
                if (paginationContainer) paginationContainer.innerHTML = '';
                return;
            }

            const totalPages = Math.ceil(list.length / this.itemsPerPage);
            if (this.currentPage > totalPages) this.currentPage = totalPages;

            const start = (this.currentPage - 1) * this.itemsPerPage;
            const pageItems = list.slice(start, start + this.itemsPerPage);

            container.innerHTML = pageItems.map((p) => this.buildCouponItem(p)).join('');

            container.querySelectorAll('[data-coupon-action]').forEach((btn) => {
                btn.addEventListener('click', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const action = btn.dataset.couponAction;
                    const id = btn.dataset.couponId;

                    if (action === 'edit') this.handleEdit(id);
                    else if (action === 'toggle') this.handleToggle(id);
                    else if (action === 'reset') this.handleReset(id);
                    else if (action === 'usages') this.handleUsages(id);
                    else if (action === 'delete') this.handleDelete(id);
                });
            });

            this.renderPagination(paginationContainer, totalPages);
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

        computeStatus(p) {
            if (p.is_active === false) return 'inactive';
            const now = new Date();
            if (new Date(p.end_date) < now) return 'expired';
            if (new Date(p.start_date) > now) return 'scheduled';
            return 'active';
        },

        buildCouponItem(p) {
            const status = this.computeStatus(p);
            const STATUS_LABEL = { active: 'Ativo', inactive: 'Inativo', expired: 'Expirado', scheduled: 'Agendado' };

            let discountText = '';
            if (p.discount_type === 'percentage') discountText = `${p.discount_value}% OFF`;
            else if (p.discount_type === 'fixed') discountText = `${Utils.formatPrice(p.discount_value)} OFF`;
            else discountText = 'Leve mais, pague menos';

            const chips = [];
            chips.push(`<span class="coupon-meta-chip"><i class="fas fa-tag"></i> ${discountText}</span>`);
            if (p.min_purchase) chips.push(`<span class="coupon-meta-chip"><i class="fas fa-shopping-cart"></i> Mín. ${Utils.formatPrice(p.min_purchase)}</span>`);
            if (p.max_discount) chips.push(`<span class="coupon-meta-chip"><i class="fas fa-arrow-down"></i> Máx. ${Utils.formatPrice(p.max_discount)}</span>`);

            if (p.usage_limit) chips.push(`<span class="coupon-meta-chip usage"><i class="fas fa-chart-bar"></i> ${p.usage_count || 0}/${p.usage_limit} usos</span>`);
            else chips.push(`<span class="coupon-meta-chip usage"><i class="fas fa-chart-bar"></i> ${p.usage_count || 0} usos</span>`);

            if (p.unique_users_used > 0) chips.push(`<span class="coupon-meta-chip"><i class="fas fa-users"></i> ${p.unique_users_used} usuário(s)</span>`);

            if (p.restricted_category_name) chips.push(`<span class="coupon-meta-chip category"><i class="fas fa-layer-group"></i> ${Utils.escapeHtml(p.restricted_category_name)}</span>`);
            else if (p.applies_to_all) chips.push(`<span class="coupon-meta-chip"><i class="fas fa-globe"></i> Todos os produtos</span>`);

            if (p.is_first_purchase_only) chips.push(`<span class="coupon-meta-chip" style="background: #fef3c7; color: #b45309;"><i class="fas fa-star"></i> 1ª Compra</span>`);
            chips.push(`<span class="coupon-meta-chip"><i class="fas fa-calendar"></i> Até ${Utils.formatDateShort(p.end_date)}</span>`);

            return `
                <div class="coupon-item">
                    <div class="coupon-item-left">
                        <div class="coupon-code-display"><i class="fas fa-ticket-alt"></i> ${Utils.escapeHtml(p.code || '—')}</div>
                        <span class="coupon-badge ${status}">${STATUS_LABEL[status]}</span>
                    </div>
                    <div class="coupon-item-center">
                        <h4 class="coupon-title">${Utils.escapeHtml(p.name)}</h4>
                        ${p.description ? `<p class="coupon-description">${Utils.escapeHtml(p.description)}</p>` : ''}
                        <div class="coupon-meta">${chips.join('')}</div>
                    </div>
                    <div class="coupon-item-right">
                        <button class="coupon-action-btn coupon-action-btn--edit" data-coupon-action="edit" data-coupon-id="${p.id}" title="Editar"><i class="fas fa-edit"></i><span class="btn-label">Editar</span></button>
                        <button class="coupon-action-btn coupon-action-btn--toggle" data-coupon-action="toggle" data-coupon-id="${p.id}" title="${p.is_active ? 'Desativar' : 'Ativar'}"><i class="fas ${p.is_active ? 'fa-toggle-on' : 'fa-toggle-off'}"></i><span class="btn-label">${p.is_active ? 'Desativar' : 'Ativar'}</span></button>
                        <button class="coupon-action-btn coupon-action-btn--usage" data-coupon-action="usages" data-coupon-id="${p.id}" title="Ver usos"><i class="fas fa-users"></i><span class="btn-label">Usos</span></button>
                        <button class="coupon-action-btn coupon-action-btn--reset" data-coupon-action="reset" data-coupon-id="${p.id}" title="Resetar contador de uso"><i class="fas fa-redo"></i><span class="btn-label">Reset</span></button>
                        <button class="coupon-action-btn coupon-action-btn--delete" data-coupon-action="delete" data-coupon-id="${p.id}" title="Deletar"><i class="fas fa-trash-alt"></i><span class="btn-label">Deletar</span></button>
                    </div>
                </div>
            `;
        },

        async handleEdit(id) {
            try {
                const promotion = await API.get(`/promotions/${id}`);
                Admin.CouponModal.openEdit(promotion);
            } catch (error) {
                Toast.error('Erro ao carregar cupom');
            }
        },

        async handleToggle(id) {
            try {
                await API.patch(`/promotions/admin/${id}/toggle`, {});
                Toast.success('Status alterado');
                await this.load();
            } catch (error) {
                Toast.error(error.data?.error || 'Erro ao alterar status');
            }
        },

        async handleReset(id) {
            if (!confirm('Resetar o contador de uso deste cupom?')) return;
            try {
                const result = await API.post(`/promotions/admin/${id}/reset`, {});
                Toast.success(`Contador zerado! ${result.history_kept} registros mantidos.`);
                await this.load();
            } catch (error) {
                Toast.error(error.data?.error || 'Erro ao resetar');
            }
        },

        async handleUsages(id) {
            Admin.CouponUsagesModal.open(id);
        },

        async handleDelete(id) {
            if (!confirm('Deletar este cupom permanentemente?')) return;
            try {
                await API.delete(`/promotions/${id}`);
                Toast.success('Cupom deletado');
                await this.load();
            } catch (error) {
                Toast.error(error.data?.error || 'Erro ao deletar');
            }
        },
    };
})();