// ======================================================
// public/admin/js/modules/dashboard-detail-modal.js
// Drill-down dos KPIs do Dashboard
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado');

    const { API, Utils, Toast, ModalStack, TableLoader, SortableTable, FilterBar, CONFIG } = Admin;

    Admin.DashboardDetailModal = {
        ctrl: null,
        currentType: 'total',
        currentPage: 1,
        sortState: { sort: null, order: 'asc' },
        filters: { q: '', category: '', stock: 'all', min_price: '', max_price: '' },
        filterKeys: ['q', 'category', 'stock', 'min_price', 'max_price'],
        filterDefaults: { stock: 'all' },
        filtersOpen: false,
        limit: 20,

        KPI_CONFIG: {
            totalProducts: { type: 'total',        title: 'Total de Produtos',  icon: 'fa-box',                  color: 'blue' },
            totalStock:    { type: 'in_stock',     title: 'Itens em Estoque',   icon: 'fa-warehouse',            color: 'green' },
            lowStock:      { type: 'low_stock',    title: 'Estoque Baixo',      icon: 'fa-exclamation-triangle', color: 'orange' },
            outOfStock:    { type: 'out_of_stock', title: 'Sem Estoque',        icon: 'fa-times-circle',         color: 'red' },
        },

        init() {
            this.ctrl = {
                modal: document.getElementById('dashboardDetailModal'),
                body: document.getElementById('dashboardDetailBody'),
                closeBtn: document.getElementById('closeDashboardDetail'),
            };

            const { modal, closeBtn } = this.ctrl;
            if (!modal) return;

            closeBtn?.addEventListener('click', () => this.close());
            modal?.addEventListener('click', (e) => { if (e.target === modal) this.close(); });
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && modal?.classList.contains('active')) this.close();
            });

            document.querySelectorAll('.kpi-card[data-kpi]').forEach((card) => {
                card.addEventListener('click', () => this.open(card.dataset.kpi));
            });

            document.addEventListener('modalstack:change', () => this.updateBackVisibility());
        },

        updateBackVisibility() {
            const { modal, body } = this.ctrl;
            if (!modal || !modal.classList.contains('active')) return;

            const isTop = ModalStack.isTop('dashboardDetail');
            const hasParent = ModalStack.size() > 1;
            const backBtn = body?.querySelector('.back-modal');
            if (backBtn) backBtn.classList.toggle('visible', isTop && hasParent);
        },

        async open(kpiKey) {
            const cfg = this.KPI_CONFIG[kpiKey];
            if (!cfg) return;

            this.currentType = cfg.type;
            this.currentPage = 1;
            this.sortState = { sort: null, order: 'asc' };
            this.filters = { q: '', category: '', stock: 'all', min_price: '', max_price: '' };

            const { modal } = this.ctrl;
            if (!modal) return;

            ModalStack.push('dashboardDetail', modal);
            modal.classList.add('active');
            document.body.style.overflow = 'hidden';
            this.updateBackVisibility();

            await this.load();
        },

        async load() {
            const { body } = this.ctrl;
            if (!body) return;

            TableLoader.start(body);

            try {
                const cfg = Object.values(this.KPI_CONFIG).find((c) => c.type === this.currentType);
                const params = new URLSearchParams({
                    type: this.currentType,
                    page: this.currentPage,
                    limit: this.limit,
                });
                if (this.sortState.sort) {
                    params.set('sort', this.sortState.sort);
                    params.set('order', this.sortState.order);
                }
                if (this.filters.q) params.set('q', this.filters.q);
                if (this.filters.category) params.set('category', this.filters.category);
                if (this.filters.stock && this.filters.stock !== 'all') params.set('stock', this.filters.stock);
                if (this.filters.min_price) params.set('min_price', this.filters.min_price);
                if (this.filters.max_price) params.set('max_price', this.filters.max_price);

                const data = await API.get(`/products/admin/stats?${params.toString()}`);
                this.render(cfg, data);
            } catch (error) {
                console.error(error);
                body.innerHTML = '<div class="table-empty">Erro ao carregar detalhes</div>';
            } finally {
                TableLoader.stop(body);
            }
        },

        render(cfg, data) {
            const { body } = this.ctrl;
            const { products, pagination, summary } = data;

            let summaryHtml = '';
            if (this.currentType === 'total') {
                summaryHtml = `
                    <div class="detail-grid">
                        <div class="detail-item"><span class="detail-item-label">Total</span><span class="detail-item-value accent">${summary.total}</span></div>
                        <div class="detail-item"><span class="detail-item-label">Ativos</span><span class="detail-item-value">${summary.active}</span></div>
                        <div class="detail-item"><span class="detail-item-label">Inativos</span><span class="detail-item-value">${summary.inactive}</span></div>
                    </div>
                `;
            } else if (this.currentType === 'in_stock') {
                summaryHtml = `
                    <div class="detail-grid">
                        <div class="detail-item"><span class="detail-item-label">Total em Estoque</span><span class="detail-item-value accent">${(summary.total_items || 0).toLocaleString('pt-BR')}</span></div>
                        <div class="detail-item"><span class="detail-item-label">Produtos com Estoque</span><span class="detail-item-value">${summary.products_with_stock || 0}</span></div>
                    </div>
                `;
            } else if (this.currentType === 'low_stock') {
                summaryHtml = `
                    <p class="detail-hint"><i class="fas fa-info-circle"></i> Produtos com estoque entre 1 e ${summary.threshold} unidades.</p>
                `;
            } else if (this.currentType === 'out_of_stock') {
                summaryHtml = `
                    <p class="detail-hint"><i class="fas fa-info-circle"></i> Produtos sem unidades disponíveis.</p>
                `;
            }

            let listHtml = '';
            if (products.length === 0) {
                listHtml = `
                    <div class="table-empty">
                        <i class="fas fa-check-circle" style="color: var(--success); font-size: 2rem; display: block; margin-bottom: 0.5rem;"></i>
                        ${this.currentType === 'out_of_stock' ? 'Nenhum produto sem estoque. Ótimo!' : 'Nenhum produto encontrado.'}
                    </div>
                `;
            } else {
                listHtml = `
                    <div class="table-wrapper">
                        <table class="data-table" id="dashboardDetailTable">
                            <thead>
                                <tr>
                                    <th data-sort="id">ID</th>
                                    <th data-sort="name">Nome</th>
                                    <th data-sort="sku">SKU</th>
                                    <th data-sort="price">Preço</th>
                                    <th data-sort="stock_quantity">Estoque</th>
                                    <th data-sort="category_name">Categoria</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${products.map((p) => `
                                    <tr data-product-id="${p.id}">
                                        <td>#${p.id}</td>
                                        <td>${Utils.escapeHtml(p.name)}</td>
                                        <td><code>${Utils.escapeHtml(p.sku)}</code></td>
                                        <td>${Utils.formatPrice(p.price)}</td>
                                        <td>
                                            <span class="stock-indicator ${
                                                p.stock_quantity === 0 ? 'out'
                                                : p.stock_quantity <= CONFIG.lowStockThreshold ? 'low'
                                                : 'ok'
                                            }">${p.stock_quantity}</span>
                                        </td>
                                        <td class="category-cell">${Utils.escapeHtml(p.category_name || '—')}</td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                `;
            }

            let paginationHtml = '';
            if (pagination.pages > 1) {
                paginationHtml = '<div class="pagination">';
                paginationHtml += `<button ${pagination.page === 1 ? 'disabled' : ''} data-page="${pagination.page - 1}">« Anterior</button>`;
                for (let i = 1; i <= pagination.pages; i++) {
                    paginationHtml += `<button class="${i === pagination.page ? 'active' : ''}" data-page="${i}">${i}</button>`;
                }
                paginationHtml += `<button ${pagination.page === pagination.pages ? 'disabled' : ''} data-page="${pagination.page + 1}">Próxima »</button>`;
                paginationHtml += '</div>';
            }

            const filterBody = `
                <div class="table-filters-row">
                    <input type="text" class="table-filter-input table-filter-input--md" data-filter="q" placeholder="Buscar nome/SKU..." value="${Utils.escapeHtml(this.filters.q)}">
                    <input type="text" class="table-filter-input table-filter-input--md" data-filter="category" placeholder="Categoria..." value="${Utils.escapeHtml(this.filters.category)}">
                </div>
                <div class="table-filters-row">
                    <select class="table-filter-select" data-filter="stock">
                        <option value="all" ${this.filters.stock === 'all' ? 'selected' : ''}>Estoque: Todos</option>
                        <option value="in" ${this.filters.stock === 'in' ? 'selected' : ''}>Em estoque</option>
                        <option value="low" ${this.filters.stock === 'low' ? 'selected' : ''}>Baixo</option>
                        <option value="out" ${this.filters.stock === 'out' ? 'selected' : ''}>Sem estoque</option>
                    </select>
                    <input type="number" class="table-filter-input table-filter-input--sm" data-filter="min_price" placeholder="Min R$" value="${Utils.escapeHtml(this.filters.min_price)}">
                    <input type="number" class="table-filter-input table-filter-input--sm" data-filter="max_price" placeholder="Max R$" value="${Utils.escapeHtml(this.filters.max_price)}">
                </div>
                <div class="table-filters-row">
                    <div class="table-filter-actions">
                        <button class="table-filter-btn table-filter-btn--apply" data-action="apply"><i class="fas fa-search"></i> Aplicar</button>
                        <button class="table-filter-btn table-filter-btn--clear" data-action="clear"><i class="fas fa-times"></i> Limpar</button>
                    </div>
                </div>
            `;

            const activeCount = FilterBar.countActive(this.filters, this.filterKeys, this.filterDefaults);
            const filtersHtml = FilterBar.render({ id: 'dashboardDetail', activeCount, isOpen: this.filtersOpen, body: filterBody });

            body.innerHTML = `
                <div class="detail-header">
                    <button class="back-modal" aria-label="Voltar" data-action="back"><i class="fas fa-arrow-left"></i></button>
                    <div class="detail-header-icon kpi-icon-${cfg.color}"><i class="fas ${cfg.icon}"></i></div>
                    <div class="detail-header-info">
                        <h2>${cfg.title}</h2>
                        <p>${pagination.total} ${pagination.total === 1 ? 'registro' : 'registros'}</p>
                    </div>
                </div>
                ${summaryHtml}
                ${filtersHtml}
                ${listHtml}
                ${paginationHtml}
            `;

            FilterBar.bind(body, 'dashboardDetail', this.filters, this.filterKeys, this.filterDefaults);

            if (this.filtersOpen) {
                body.querySelector('[data-filters-toggle="dashboardDetail"]')?.classList.add('open');
                body.querySelector('[data-filters-panel="dashboardDetail"]')?.classList.add('open');
            }

            const table = body.querySelector('#dashboardDetailTable');
            if (table) {
                SortableTable.apply(table, this.sortState, () => {
                    this.currentPage = 1;
                    this.load();
                });
            }

            body.querySelectorAll('[data-action="apply"]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    this.readFiltersFromBody(body);
                    this.currentPage = 1;
                    this.load();
                });
            });

            body.querySelectorAll('[data-action="clear"]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    this.filters = { q: '', category: '', stock: 'all', min_price: '', max_price: '' };
                    this.currentPage = 1;
                    this.load();
                });
            });

            body.querySelectorAll('.table-filter-input').forEach((input) => {
                input.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        this.readFiltersFromBody(body);
                        this.currentPage = 1;
                        this.load();
                    }
                });
            });

            body.querySelectorAll('.table-filter-select').forEach((sel) => {
                sel.addEventListener('change', () => {
                    this.readFiltersFromBody(body);
                    this.currentPage = 1;
                    this.load();
                });
            });

            const toggle = body.querySelector('[data-filters-toggle="dashboardDetail"]');
            toggle?.addEventListener('click', () => { this.filtersOpen = !this.filtersOpen; });

            body.querySelector('[data-action="back"]')?.addEventListener('click', () => this.handleBack());

            body.querySelectorAll('tr[data-product-id]').forEach((row) => {
                row.addEventListener('click', async () => {
                    const id = row.dataset.productId;
                    try {
                        const product = await API.get(`/products/admin/${id}`);
                        Admin.DetailModal.showProduct(product);
                    } catch (err) {
                        Toast.error('Erro ao carregar produto');
                    }
                });
            });

            body.querySelectorAll('button[data-page]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    this.currentPage = parseInt(btn.dataset.page);
                    this.load();
                });
            });

            this.updateBackVisibility();
        },

        readFiltersFromBody(body) {
            const getVal = (name) => {
                const el = body.querySelector(`[data-filter="${name}"]`);
                return el ? el.value : '';
            };
            this.filters.q = getVal('q').trim();
            this.filters.category = getVal('category').trim();
            this.filters.stock = getVal('stock') || 'all';
            this.filters.min_price = getVal('min_price');
            this.filters.max_price = getVal('max_price');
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
            ModalStack.closeFrom('dashboardDetail');
            if (modal) modal.classList.remove('active');
            document.body.style.overflow = '';
        },
    };
})();