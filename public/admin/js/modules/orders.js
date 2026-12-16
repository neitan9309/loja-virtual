// ======================================================
// public/admin/js/modules/orders.js
// Listagem, filtros, ordenação e paginação de pedidos
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado');

    const { API, Utils, Toast, TableLoader } = Admin;

    Admin.OrdersPage = {
        filters: { q: '', status: null, from: '', to: '' },
        sortState: { sort: 'created_at', order: 'desc' },
        currentPage: 1,
        limit: 20,
        stats: null,
        initialized: false,

        init() {
            this.bindKpiCards();
            this.bindRefresh();
            this.bindTableSort();
            this.bindPaginationDelegation();

            if (!this.initialized) {
                this.initialized = true;
                this.loadAll();
            } else {
                this.loadStats();
            }
        },

        async loadAll() {
            await Promise.all([this.loadStats(), this.loadOrders()]);
        },

        async loadStats() {
            try {
                const data = await API.get('/orders/admin/stats');
                this.stats = data;

                document.getElementById('ordersKpiTotal').textContent = data.total ?? '—';
                document.getElementById('ordersKpiPending').textContent = data.pending ?? '—';
                document.getElementById('ordersKpiPaid').textContent = data.paid ?? '—';
                document.getElementById('ordersKpiShipped').textContent = data.shipped ?? '—';
                document.getElementById('ordersKpiDelivered').textContent = data.delivered ?? '—';
                document.getElementById('ordersKpiCancelled').textContent = data.cancelled ?? '—';
            } catch (error) {
                console.error('Erro ao carregar stats de pedidos:', error);
                Toast.error('Erro ao carregar resumo de pedidos');
            }
        },

        async loadOrders() {
            const table = document.getElementById('ordersTable');
            if (!table) return;

            const tbodies = table.querySelectorAll('tbody');
            tbodies.forEach((tb, i) => { if (i > 0) tb.remove(); });

            const tbody = table.querySelector('tbody');
            const wrapper = table.closest('.table-wrapper');
            const countHint = document.getElementById('ordersCountHint');
            if (!tbody) return;

            TableLoader.start(wrapper);

            try {
                const params = new URLSearchParams({
                    page: this.currentPage,
                    limit: this.limit,
                    sort: this.sortState.sort,
                    order: this.sortState.order,
                });
                if (this.filters.q) params.set('q', this.filters.q);
                if (this.filters.status) params.set('status', this.filters.status);
                if (this.filters.from) params.set('from', this.filters.from);
                if (this.filters.to) params.set('to', this.filters.to);

                const data = await API.get(`/orders/admin/list?${params.toString()}`);
                const orders = data.orders || [];

                if (orders.length === 0) {
                    tbody.innerHTML = '<tr><td colspan="8" class="table-empty">Nenhum pedido encontrado com os filtros atuais.</td></tr>';
                } else {
                    tbody.innerHTML = orders.map((o) => this.buildOrderRow(o)).join('');

                    tbody.querySelectorAll('tr[data-order-id]').forEach((row) => {
                        row.addEventListener('click', () => {
                            Admin.OrderDetailModal.open(row.dataset.orderId);
                        });
                    });
                }

                if (countHint) {
                    countHint.textContent = `${data.pagination.total} pedido${data.pagination.total === 1 ? '' : 's'}`;
                }

                this.renderPagination(data.pagination);
            } catch (error) {
                console.error('Erro ao carregar pedidos:', error);
                tbody.innerHTML = '<tr><td colspan="8" class="table-empty">Erro ao carregar pedidos.</td></tr>';
                Toast.error('Erro ao carregar pedidos');
            } finally {
                TableLoader.stop(wrapper);
            }
        },

        buildOrderRow(o) {
            const STATUS_LABEL = {
                pending: 'Pendente', paid: 'Pago', shipped: 'Enviado',
                delivered: 'Entregue', cancelled: 'Cancelado',
            };

            const SHIPPING_LABEL = {
                not_applicable:  { label: '—',                  icon: 'fa-minus',           color: 'gray' },
                awaiting_shipment: { label: 'Aguardando envio', icon: 'fa-box',             color: 'warning' },
                in_transit:      { label: 'Em transporte',      icon: 'fa-truck',           color: 'info' },
                delivered:       { label: 'Entregue',           icon: 'fa-check-circle',    color: 'success' },
                cancelled:       { label: '—',                  icon: 'fa-times-circle',    color: 'danger' },
            };

            const PAYMENT_LABEL = { pix: 'PIX', credit_card: 'Cartão', boleto: 'Boleto' };
            const fmtCur = (v) => Utils.formatPrice(v);
            const fmtDate = (d) => Utils.formatDate(d);
            const shipping = SHIPPING_LABEL[o.shipping_status] || SHIPPING_LABEL.not_applicable;

            return `
                <tr data-order-id="${o.id}">
                    <td data-value="${o.id}"><strong>#${o.id}</strong></td>
                    <td data-value="${o.created_at}" class="col-center">${fmtDate(o.created_at)}</td>
                    <td data-value="${Utils.escapeHtml(o.user_name || '')}">
                        <div class="metrics-detail-customer-name">${Utils.escapeHtml(o.user_name || '—')}</div>
                        <div class="metrics-detail-customer-email">${Utils.escapeHtml(o.user_email || '')}</div>
                    </td>
                    <td data-value="${o.items_count}" class="col-center">${o.items_count}</td>
                    <td data-value="${o.status}" class="col-center">
                        <span class="badge-status ${o.status}">${STATUS_LABEL[o.status] || o.status}</span>
                    </td>
                    <td data-value="${o.shipping_status}" class="col-center">
                        <span class="shipping-pill shipping-${shipping.color}">
                            <i class="fas ${shipping.icon}"></i> ${shipping.label}
                        </span>
                    </td>
                    <td data-value="${o.payment_method || ''}" class="col-center">
                        ${PAYMENT_LABEL[o.payment_method] || o.payment_method || '—'}
                    </td>
                    <td data-value="${o.total}" class="col-money">
                        <strong>${fmtCur(o.total)}</strong>
                    </td>
                </tr>
            `;
        },

        renderPagination(pagination) {
            const container = document.getElementById('ordersPagination');
            if (!container) return;

            if (!pagination || pagination.pages <= 1) {
                container.innerHTML = '';
                return;
            }

            const { page, pages } = pagination;
            const buttons = [];

            buttons.push(`<button ${page === 1 ? 'disabled' : ''} data-page="${page - 1}">« Anterior</button>`);

            const start = Math.max(1, page - 2);
            const end = Math.min(pages, page + 2);

            if (start > 1) {
                buttons.push(`<button data-page="1">1</button>`);
                if (start > 2) buttons.push('<span style="padding: 0 .5rem; color: var(--gray-400);">...</span>');
            }
            for (let i = start; i <= end; i++) {
                buttons.push(`<button class="${i === page ? 'active' : ''}" data-page="${i}">${i}</button>`);
            }
            if (end < pages) {
                if (end < pages - 1) buttons.push('<span style="padding: 0 .5rem; color: var(--gray-400);">...</span>');
                buttons.push(`<button data-page="${pages}">${pages}</button>`);
            }

            buttons.push(`<button ${page === pages ? 'disabled' : ''} data-page="${page + 1}">Próxima »</button>`);

            container.innerHTML = buttons.join('');
        },

        bindKpiCards() {
            document.querySelectorAll('.orders-kpi-card[data-order-filter]').forEach((card) => {
                if (card.dataset.bound === 'true') return;
                card.dataset.bound = 'true';

                card.addEventListener('click', () => {
                    const filter = card.dataset.orderFilter;

                    document.querySelectorAll('.orders-kpi-card').forEach((c) => c.classList.remove('active'));
                    card.classList.add('active');

                    this.filters.status = filter === 'all' ? null : filter;
                    this.currentPage = 1;
                    this.loadOrders();
                });
            });
        },

        bindRefresh() {
            const btn = document.getElementById('refreshOrders');
            if (!btn || btn.dataset.bound === 'true') return;
            btn.dataset.bound = 'true';

            btn.addEventListener('click', async () => {
                btn.classList.add('loading');
                await this.loadAll();
                btn.classList.remove('loading');
                Toast.info('Pedidos atualizados');
            });
        },

        bindTableSort() {
            const table = document.getElementById('ordersTable');
            if (!table) return;

            const thead = table.querySelector('thead');
            if (!thead) return;

            const ths = thead.querySelectorAll('th[data-sort]');

            ths.forEach((th) => {
                const key = th.dataset.sort;
                if (!key) return;

                th.classList.add('sortable');
                if (th.dataset.sortBound === 'true') return;
                th.dataset.sortBound = 'true';

                th.addEventListener('click', () => {
                    if (this.sortState.sort === key) {
                        this.sortState.order = this.sortState.order === 'asc' ? 'desc' : 'asc';
                    } else {
                        this.sortState.sort = key;
                        this.sortState.order = 'asc';
                    }

                    ths.forEach((other) => {
                        other.classList.remove('sort-asc', 'sort-desc');
                        if (other.dataset.sort === this.sortState.sort) {
                            other.classList.add(this.sortState.order === 'asc' ? 'sort-asc' : 'sort-desc');
                        }
                    });

                    this.currentPage = 1;
                    this.loadOrders();
                });
            });

            ths.forEach((th) => {
                if (th.dataset.sort === this.sortState.sort) {
                    th.classList.add(this.sortState.order === 'asc' ? 'sort-asc' : 'sort-desc');
                }
            });
        },

        bindPaginationDelegation() {
            const container = document.getElementById('ordersPagination');
            if (!container || container.dataset.bound === 'true') return;
            container.dataset.bound = 'true';

            container.addEventListener('click', (e) => {
                const btn = e.target.closest('button[data-page]');
                if (!btn || btn.disabled) return;

                this.currentPage = parseInt(btn.dataset.page);
                this.loadOrders();
            });
        },
    };
})();