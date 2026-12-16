// ======================================================
// public/admin/js/modules/metrics-detail-modal.js
// Drill-down dos KPIs de Métricas
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado');

    const { API, Utils, Toast, ModalStack, TableLoader } = Admin;

    Admin.MetricsDetailModal = {
        ctrl: null,
        currentType: 'revenue',
        currentPeriod: '30d',
        currentPage: 1,
        limit: 20,
        filters: { status: '' },
        sortState: { sort: null, order: 'asc' },

        init() {
            this.ctrl = {
                modal: document.getElementById('metricsDetailModal'),
                body: document.getElementById('metricsDetailBody'),
                closeBtn: document.getElementById('closeMetricsDetail'),
            };

            const { modal, closeBtn } = this.ctrl;
            if (!modal) return;

            closeBtn?.addEventListener('click', () => this.close());
            modal?.addEventListener('click', (e) => { if (e.target === modal) this.close(); });
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && modal?.classList.contains('active')) this.close();
            });
        },

        async open(type, period = '30d') {
            this.currentType = type;
            this.currentPeriod = period;
            this.currentPage = 1;
            this.filters.status = '';
            this.sortState = { sort: null, order: 'asc' };

            const { modal, body } = this.ctrl;
            if (!modal || !body) return;

            ModalStack.push('metricsDetail', modal);
            modal.classList.add('active');
            document.body.style.overflow = 'hidden';

            body.innerHTML = '<div class="loading"><i class="fas fa-spinner fa-spin"></i><span>Carregando...</span></div>';

            await this.load();
        },

        async load() {
            const { body } = this.ctrl;
            if (!body) return;

            TableLoader.start(body);

            try {
                const params = new URLSearchParams({
                    type: this.currentType,
                    period: this.currentPeriod,
                    page: this.currentPage,
                    limit: this.limit,
                });
                if (this.filters.status) params.set('status', this.filters.status);

                const data = await API.get(`/metrics/detail?${params.toString()}`);
                this.render(data);
            } catch (error) {
                console.error('Erro ao carregar detalhes da métrica:', error);
                body.innerHTML = '<div class="table-empty">Erro ao carregar detalhes. Tente novamente.</div>';
            } finally {
                TableLoader.stop(body);
            }
        },

        sortItems(items) {
            if (!this.sortState.sort) return items;

            const { sort, order } = this.sortState;
            const multiplier = order === 'asc' ? 1 : -1;

            return [...items].sort((a, b) => {
                const valA = a[sort];
                const valB = b[sort];

                if (valA === null || valA === undefined) return 1;
                if (valB === null || valB === undefined) return -1;

                if (typeof valA === 'number' && typeof valB === 'number') {
                    return (valA - valB) * multiplier;
                }

                if (sort.includes('_at') || sort === 'date') {
                    return (new Date(valA).getTime() - new Date(valB).getTime()) * multiplier;
                }

                return String(valA).localeCompare(String(valB), 'pt-BR', { sensitivity: 'base' }) * multiplier;
            });
        },

        handleSort(key) {
            if (this.sortState.sort === key) {
                this.sortState.order = this.sortState.order === 'asc' ? 'desc' : 'asc';
            } else {
                this.sortState.sort = key;
                this.sortState.order = 'asc';
            }
            this.load();
        },

        render(data) {
            const { body } = this.ctrl;

            const config = {
                revenue:   { title: 'Detalhes da Receita', icon: 'fa-dollar-sign', color: 'accent' },
                orders:    { title: 'Detalhes dos Pedidos', icon: 'fa-shopping-bag', color: 'blue' },
                customers: { title: 'Novos Clientes', icon: 'fa-user-plus', color: 'purple' },
                ticket:    { title: 'Detalhes do Ticket Médio', icon: 'fa-receipt', color: 'green' },
            };
            const cfg = config[this.currentType] || config.revenue;

            const headerHtml = `
                <div class="detail-header">
                    <button class="back-modal" aria-label="Voltar" data-action="back"><i class="fas fa-arrow-left"></i></button>
                    <div class="detail-header-icon metrics-kpi-icon-${cfg.color}"><i class="fas ${cfg.icon}"></i></div>
                    <div class="detail-header-info">
                        <h2>${cfg.title}</h2>
                        <p>Período: ${data.period || this.currentPeriod}</p>
                    </div>
                </div>
            `;

            let summaryHtml = '';
            if (data.summary) {
                const s = data.summary;
                const items = [];

                if (this.currentType === 'revenue') {
                    items.push({ label: 'Total de Pedidos', value: s.total });
                    items.push({ label: 'Receita Total', value: Utils.formatPrice(s.total_revenue), accent: true });
                    items.push({ label: 'Ticket Médio', value: Utils.formatPrice(s.avg_ticket) });
                } else if (this.currentType === 'customers') {
                    items.push({ label: 'Total de Novos Clientes', value: s.total });
                    items.push({ label: 'Desses, Compraram', value: s.buyers, accent: true });
                } else if (this.currentType === 'orders') {
                    items.push({ label: 'Total', value: s.total, accent: true });
                    items.push({ label: 'Pendentes', value: s.pending });
                    items.push({ label: 'Pagos', value: s.paid });
                    items.push({ label: 'Enviados', value: s.shipped });
                    items.push({ label: 'Entregues', value: s.delivered });
                    items.push({ label: 'Cancelados', value: s.cancelled });
                } else if (this.currentType === 'ticket') {
                    items.push({ label: 'Total de Pedidos', value: s.total_orders });
                    items.push({ label: 'Ticket Médio', value: Utils.formatPrice(s.avg_ticket), accent: true });
                    items.push({ label: 'Mediana', value: Utils.formatPrice(s.median_ticket) });
                    items.push({ label: 'Ticket Mínimo', value: Utils.formatPrice(s.min_ticket) });
                    items.push({ label: 'Ticket Máximo', value: Utils.formatPrice(s.max_ticket) });
                    items.push({ label: 'Receita Total', value: Utils.formatPrice(s.total_revenue) });
                }

                summaryHtml = `
                    <div class="metrics-detail-summary">
                        ${items.map((item) => `
                            <div class="detail-item">
                                <span class="detail-item-label">${item.label}</span>
                                <span class="detail-item-value ${item.accent ? 'accent' : ''}">${item.value}</span>
                            </div>
                        `).join('')}
                    </div>
                `;
            }

            let filtersHtml = '';
            if (this.currentType === 'orders') {
                filtersHtml = `
                    <div class="metrics-detail-filters">
                        <label for="metricStatusFilter">Filtrar por status:</label>
                        <select id="metricStatusFilter">
                            <option value="">Todos</option>
                            <option value="pending" ${this.filters.status === 'pending' ? 'selected' : ''}>Pendente</option>
                            <option value="paid" ${this.filters.status === 'paid' ? 'selected' : ''}>Pago</option>
                            <option value="shipped" ${this.filters.status === 'shipped' ? 'selected' : ''}>Enviado</option>
                            <option value="delivered" ${this.filters.status === 'delivered' ? 'selected' : ''}>Entregue</option>
                            <option value="cancelled" ${this.filters.status === 'cancelled' ? 'selected' : ''}>Cancelado</option>
                        </select>
                    </div>
                `;
            }

            const sortedItems = this.sortItems(data.items || []);

            let tableHtml = '';
            if (!sortedItems || sortedItems.length === 0) {
                tableHtml = '<div class="table-empty">Nenhum registro encontrado no período.</div>';
            } else {
                if (this.currentType === 'revenue') {
                    tableHtml = this.renderRevenueTable(sortedItems);
                } else if (this.currentType === 'orders') {
                    tableHtml = this.renderOrdersTable(sortedItems);
                } else if (this.currentType === 'customers') {
                    tableHtml = this.renderCustomersTable(sortedItems);
                } else if (this.currentType === 'ticket') {
                    tableHtml = this.renderTicketTable(data);
                }
            }

            let paginationHtml = '';
            if (data.pagination && data.pagination.pages > 1) {
                const { page, pages } = data.pagination;
                const buttons = [];
                buttons.push(`<button ${page === 1 ? 'disabled' : ''} data-page="${page - 1}">«</button>`);
                for (let i = 1; i <= pages; i++) {
                    buttons.push(`<button class="${i === page ? 'active' : ''}" data-page="${i}">${i}</button>`);
                }
                buttons.push(`<button ${page === pages ? 'disabled' : ''} data-page="${page + 1}">»</button>`);
                paginationHtml = `<div class="pagination">${buttons.join('')}</div>`;
            }

            body.innerHTML = headerHtml + summaryHtml + filtersHtml + tableHtml + paginationHtml;

            body.querySelector('[data-action="back"]')?.addEventListener('click', () => this.handleBack());

            if (this.currentType === 'orders') {
                body.querySelector('#metricStatusFilter')?.addEventListener('change', (e) => {
                    this.filters.status = e.target.value;
                    this.currentPage = 1;
                    this.load();
                });
            }

            body.querySelectorAll('th[data-sort]').forEach((th) => {
                th.addEventListener('click', () => {
                    this.handleSort(th.dataset.sort);
                });
            });

            body.querySelectorAll('button[data-page]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    this.currentPage = parseInt(btn.dataset.page);
                    this.load();
                });
            });
        },

        buildSortableHeader(label, key) {
            const isActive = this.sortState.sort === key;
            const arrow = isActive
                ? (this.sortState.order === 'asc' ? 'fa-sort-up' : 'fa-sort-down')
                : 'fa-sort';
            return `<th data-sort="${key}" class="sortable ${isActive ? 'sort-' + this.sortState.order : ''}">${label} <i class="fas ${arrow}" style="font-size: 0.7em; opacity: 0.7; margin-left: 4px;"></i></th>`;
        },

        renderRevenueTable(items) {
            return `<div class="table-wrapper"><table class="data-table metrics-detail-table">
                <thead><tr>
                    ${this.buildSortableHeader('Pedido', 'id')}
                    ${this.buildSortableHeader('Data', 'created_at')}
                    ${this.buildSortableHeader('Cliente', 'user_name')}
                    ${this.buildSortableHeader('Pagamento', 'payment_method')}
                    ${this.buildSortableHeader('Status', 'status')}
                    ${this.buildSortableHeader('Total', 'total')}
                </tr></thead>
                <tbody>
                    ${items.map((o) => `
                        <tr>
                            <td><strong>#${o.id}</strong></td>
                            <td>${Utils.formatDate(o.created_at)}</td>
                            <td>
                                <div class="metrics-detail-customer-name">${Utils.escapeHtml(o.user_name || '—')}</div>
                                <div class="metrics-detail-customer-email">${Utils.escapeHtml(o.user_email || '')}</div>
                            </td>
                            <td class="col-center">${o.payment_method || '—'}</td>
                            <td class="col-status"><span class="badge-status ${o.status}">${o.status}</span></td>
                            <td class="col-money"><strong>${Utils.formatPrice(o.total)}</strong></td>
                        </tr>
                    `).join('')}
                </tbody>
            </table></div>`;
        },

        renderOrdersTable(items) {
            return `<div class="table-wrapper"><table class="data-table metrics-detail-table">
                <thead><tr>
                    ${this.buildSortableHeader('Pedido', 'id')}
                    ${this.buildSortableHeader('Data', 'created_at')}
                    ${this.buildSortableHeader('Cliente', 'user_name')}
                    ${this.buildSortableHeader('Pagamento', 'payment_method')}
                    ${this.buildSortableHeader('Status', 'status')}
                    ${this.buildSortableHeader('Total', 'total')}
                </tr></thead>
                <tbody>
                    ${items.map((o) => `
                        <tr>
                            <td><strong>#${o.id}</strong></td>
                            <td>${Utils.formatDate(o.created_at)}</td>
                            <td>
                                <div class="metrics-detail-customer-name">${Utils.escapeHtml(o.user_name || '—')}</div>
                                <div class="metrics-detail-customer-email">${Utils.escapeHtml(o.user_email || '')}</div>
                            </td>
                            <td class="col-center">${o.payment_method || '—'}</td>
                            <td class="col-status"><span class="badge-status ${o.status}">${o.status}</span></td>
                            <td class="col-money"><strong>${Utils.formatPrice(o.total)}</strong></td>
                        </tr>
                    `).join('')}
                </tbody>
            </table></div>`;
        },

        renderCustomersTable(items) {
            return `<div class="table-wrapper"><table class="data-table metrics-detail-table">
                <thead><tr>
                    ${this.buildSortableHeader('Cliente', 'full_name')}
                    ${this.buildSortableHeader('E-mail', 'email')}
                    ${this.buildSortableHeader('Registro', 'registered_at')}
                    ${this.buildSortableHeader('Pedidos', 'orders_count')}
                    ${this.buildSortableHeader('Total Gasto', 'total_spent')}
                </tr></thead>
                <tbody>
                    ${items.map((c) => `
                        <tr>
                            <td><strong>${Utils.escapeHtml(c.full_name)}</strong></td>
                            <td>${Utils.escapeHtml(c.email)}</td>
                            <td>${Utils.formatDate(c.registered_at)}</td>
                            <td class="col-center">${c.orders_count}</td>
                            <td class="col-money"><strong>${Utils.formatPrice(c.total_spent)}</strong></td>
                        </tr>
                    `).join('')}
                </tbody>
            </table></div>`;
        },

        renderTicketTable(data) {
            return `
                <div class="detail-section">
                    <h3>Distribuição de Tickets</h3>
                    <div class="ticket-bars">
                        ${(data.distribution || []).map((d) => {
                            const maxCount = Math.max(...(data.distribution || []).map((x) => x.count), 1);
                            const width = (d.count / maxCount) * 100;
                            return `
                                <div class="ticket-bar-row">
                                    <span class="ticket-bar-label">${d.range}</span>
                                    <div class="ticket-bar-track">
                                        <div class="ticket-bar-fill" style="width: ${width}%;"></div>
                                    </div>
                                    <span class="ticket-bar-value">${d.count} <small>pedidos</small></span>
                                </div>
                            `;
                        }).join('')}
                    </div>
                </div>
                <div class="detail-section">
                    <h3>Top 5 Pedidos Acima da Média</h3>
                    <div class="ranking-list">
                        ${(data.top_above_avg || []).map((o) => `
                            <div class="ranking-item">
                                <div class="ranking-position">#${o.id}</div>
                                <div class="ranking-info">
                                    <div class="ranking-name">${Utils.escapeHtml(o.user_name || '—')}</div>
                                    <div class="ranking-meta">${Utils.formatDate(o.created_at)}</div>
                                </div>
                                <div class="ranking-value">${Utils.formatPrice(o.total)}</div>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `;
        },

        handleBack() {
            ModalStack.back();
            this._deactivate();
        },

        _deactivate() {
            const { modal } = this.ctrl;
            if (!modal) return;
            modal.classList.remove('active');
            document.body.style.overflow = ModalStack.size() > 0 ? 'hidden' : '';
        },

        close() {
            const { modal } = this.ctrl;
            ModalStack.closeFrom('metricsDetail');
            if (modal) modal.classList.remove('active');
            document.body.style.overflow = '';
        },
    };
})();