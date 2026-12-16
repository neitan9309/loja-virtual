// ======================================================
// public/admin/js/modules/top-sellers-modal.js
// Modal de produtos mais vendidos (lista + detalhe)
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado');

    const { API, Utils, ModalStack, FilterBar } = Admin;

    Admin.TopSellersModal = {
        ctrl: null,
        mode: 'list',
        currentProductId: null,
        currentPage: 1,
        limit: 20,
        filters: { q: '' },
        filterKeys: ['q'],
        filtersOpen: false,

        init() {
            this.ctrl = {
                modal: document.getElementById('topSellersModal'),
                body: document.getElementById('topSellersBody'),
                closeBtn: document.getElementById('closeTopSellers'),
            };

            const { modal, closeBtn } = this.ctrl;
            if (!modal) return;

            closeBtn?.addEventListener('click', () => this.close());
            modal?.addEventListener('click', (e) => { if (e.target === modal) this.close(); });
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && modal?.classList.contains('active')) this.close();
            });

            document.getElementById('viewAllTopSellers')?.addEventListener('click', (e) => {
                e.stopPropagation();
                this.openFullList();
            });

            document.getElementById('topProductsList')?.addEventListener('click', (e) => {
                const item = e.target.closest('.ranking-item');
                if (!item) return;
                const productId = item.dataset.productId;
                if (productId) this.openDetail(productId);
            });

            document.addEventListener('modalstack:change', () => this.updateBackVisibility());
        },

        updateBackVisibility() {
            const { modal, body } = this.ctrl;
            if (!modal || !modal.classList.contains('active')) return;

            const isTop = ModalStack.isTop('topSellers');
            const backBtn = body?.querySelector('.back-modal');
            if (backBtn) backBtn.classList.toggle('visible', isTop && this.mode === 'detail');
        },

        async openDetail(productId) {
            this.mode = 'detail';
            this.currentProductId = productId;

            const { modal } = this.ctrl;
            if (!modal) return;

            if (!ModalStack.items.some((it) => it.name === 'topSellers')) {
                ModalStack.push('topSellers', modal);
            } else {
                ModalStack.items = ModalStack.items.filter((it) => it.name !== 'topSellers');
                ModalStack.push('topSellers', modal);
            }

            modal.classList.add('active');
            document.body.style.overflow = 'hidden';
            this.updateBackVisibility();

            const { body } = this.ctrl;
            body.innerHTML = '<div class="loading"><i class="fas fa-spinner fa-spin"></i><span>Carregando...</span></div>';

            try {
                const stats = await API.get(`/products/admin/top-sellers/${productId}/stats`);
                this.renderDetail(stats);
            } catch (error) {
                console.error(error);
                body.innerHTML = '<div class="table-empty">Erro ao carregar detalhes</div>';
            }
        },

        async openFullList(page = 1) {
            this.mode = 'list';
            this.currentPage = page;

            const { modal } = this.ctrl;
            if (!modal) return;

            if (!ModalStack.items.some((it) => it.name === 'topSellers')) {
                ModalStack.push('topSellers', modal);
            }

            modal.classList.add('active');
            document.body.style.overflow = 'hidden';
            this.updateBackVisibility();

            const { body } = this.ctrl;
            body.innerHTML = '<div class="loading"><i class="fas fa-spinner fa-spin"></i><span>Carregando...</span></div>';

            try {
                const offset = (page - 1) * this.limit;
                const params = new URLSearchParams({ limit: this.limit, offset });
                if (this.filters.q) params.set('q', this.filters.q);

                const data = await API.get(`/products/admin/top-sellers?${params.toString()}`);
                const products = data.products || [];
                const hasMore = products.length === this.limit;
                const totalPages = hasMore ? this.currentPage + 1 : this.currentPage;

                this.renderList(products, { page: this.currentPage, pages: totalPages });
            } catch (error) {
                console.error(error);
                body.innerHTML = '<div class="table-empty">Erro ao carregar lista</div>';
            }
        },

        renderDetail(p) {
            const { body } = this.ctrl;
            const lastSaleText = p.last_sale_at ? Utils.formatDate(p.last_sale_at) : 'Nenhuma venda registrada';

            body.innerHTML = `
                <div class="detail-header">
                    <button class="back-modal" aria-label="Voltar" data-action="back"><i class="fas fa-arrow-left"></i></button>
                    <div class="detail-header-icon" style="background: #fef3c7; color: #f59e0b;"><i class="fas fa-trophy"></i></div>
                    <div class="detail-header-info">
                        <h2>${Utils.escapeHtml(p.name)}</h2>
                        <p>#${p.id} · SKU: ${Utils.escapeHtml(p.sku)}</p>
                    </div>
                </div>

                <div class="detail-section">
                    <h3>📊 Vendas</h3>
                    <div class="detail-grid">
                        <div class="detail-item"><span class="detail-item-label">Unidades vendidas</span><span class="detail-item-value accent">${p.sales_count}</span></div>
                        <div class="detail-item"><span class="detail-item-label">Receita total</span><span class="detail-item-value accent">${Utils.formatPrice(p.revenue)}</span></div>
                        <div class="detail-item"><span class="detail-item-label">Preço unitário</span><span class="detail-item-value">${Utils.formatPrice(p.price)}</span></div>
                        <div class="detail-item"><span class="detail-item-label">Estoque atual</span><span class="detail-item-value">${p.stock_quantity}</span></div>
                    </div>
                </div>

                <div class="detail-section">
                    <h3>🏷️ Ranking</h3>
                    <div class="detail-grid">
                        <div class="detail-item"><span class="detail-item-label">Posição</span><span class="detail-item-value accent">#${p.rank} de ${p.total_ranked}</span></div>
                        <div class="detail-item"><span class="detail-item-label">Última venda</span><span class="detail-item-value">${lastSaleText}</span></div>
                    </div>
                </div>

                <div class="detail-actions">
                    <a href="/produto/${Utils.escapeHtml(p.slug)}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">
                        <i class="fas fa-external-link-alt"></i> Ver na loja
                    </a>
                </div>
            `;

            body.querySelector('[data-action="back"]')?.addEventListener('click', () => this.handleBack());
            this.updateBackVisibility();
        },

        renderList(products, pagination) {
            const { body } = this.ctrl;

            const itemsHtml = products.length === 0
                ? '<div class="table-empty">Nenhum produto vendido ainda.</div>'
                : products.map((p, i) => {
                    const position = (pagination.page - 1) * this.limit + i + 1;
                    const positionClass = position === 1 ? 'gold' : position === 2 ? 'silver' : position === 3 ? 'bronze' : '';
                    return `
                        <div class="ranking-item" data-product-id="${p.id}">
                            <div class="ranking-position ${positionClass}">${position}</div>
                            <div class="ranking-info">
                                <div class="ranking-name">${Utils.escapeHtml(p.name)}</div>
                                <div class="ranking-meta">SKU: ${Utils.escapeHtml(p.sku)} · ${p.sales_count} vendas</div>
                            </div>
                            <div class="ranking-value">${Utils.formatPrice(p.revenue)}</div>
                            <i class="fas fa-arrow-right" style="color: var(--gray-300); margin-left: 0.5rem;"></i>
                        </div>
                    `;
                }).join('');

            let paginationHtml = '';
            if (pagination.pages > 1) {
                paginationHtml = '<div class="pagination">';
                paginationHtml += `<button ${pagination.page === 1 ? 'disabled' : ''} data-page="${pagination.page - 1}">«</button>`;
                for (let i = 1; i <= pagination.pages; i++) {
                    paginationHtml += `<button class="${i === pagination.page ? 'active' : ''}" data-page="${i}">${i}</button>`;
                }
                paginationHtml += `<button ${pagination.page === pagination.pages ? 'disabled' : ''} data-page="${pagination.page + 1}">»</button>`;
                paginationHtml += '</div>';
            }

            const filterBody = `
                <div class="table-filters-row">
                    <input type="text" class="table-filter-input table-filter-input--md" data-filter="q" placeholder="Buscar por nome..." value="${Utils.escapeHtml(this.filters.q)}">
                </div>
                <div class="table-filters-row">
                    <div class="table-filter-actions">
                        <button class="table-filter-btn table-filter-btn--apply" data-action="apply"><i class="fas fa-search"></i> Aplicar</button>
                        <button class="table-filter-btn table-filter-btn--clear" data-action="clear"><i class="fas fa-times"></i> Limpar</button>
                    </div>
                </div>
            `;

            const activeCount = FilterBar.countActive(this.filters, this.filterKeys);
            const filtersHtml = FilterBar.render({ id: 'topSellers', activeCount, isOpen: this.filtersOpen, body: filterBody });

            body.innerHTML = `
                <div class="detail-header">
                    <button class="back-modal" aria-label="Voltar" data-action="back"><i class="fas fa-arrow-left"></i></button>
                    <div class="detail-header-icon" style="background: #fef3c7; color: #f59e0b;"><i class="fas fa-trophy"></i></div>
                    <div class="detail-header-info">
                        <h2>Produtos Mais Vendidos</h2>
                        <p>Ordenados por total de vendas</p>
                    </div>
                </div>
                ${filtersHtml}
                <div class="ranking-list">${itemsHtml}</div>
                ${paginationHtml}
            `;

            FilterBar.bind(body, 'topSellers', this.filters, this.filterKeys);
            if (this.filtersOpen) {
                body.querySelector('[data-filters-toggle="topSellers"]')?.classList.add('open');
                body.querySelector('[data-filters-panel="topSellers"]')?.classList.add('open');
            }
            const toggle = body.querySelector('[data-filters-toggle="topSellers"]');
            toggle?.addEventListener('click', () => { this.filtersOpen = !this.filtersOpen; });

            body.querySelector('[data-action="back"]')?.addEventListener('click', () => this.handleBack());

            body.querySelectorAll('.ranking-item').forEach((item) => {
                item.addEventListener('click', () => {
                    const id = item.dataset.productId;
                    if (id) this.openDetail(id);
                });
            });

            body.querySelectorAll('button[data-page]').forEach((btn) => {
                btn.addEventListener('click', () => this.openFullList(parseInt(btn.dataset.page)));
            });

            body.querySelectorAll('[data-action="apply"]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const inp = body.querySelector('[data-filter="q"]');
                    this.filters.q = inp ? inp.value.trim() : '';
                    this.openFullList(1);
                });
            });

            body.querySelectorAll('[data-action="clear"]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    this.filters.q = '';
                    this.openFullList(1);
                });
            });

            const inp = body.querySelector('[data-filter="q"]');
            inp?.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    this.filters.q = inp.value.trim();
                    this.openFullList(1);
                }
            });

            this.updateBackVisibility();
        },

        handleBack() {
            if (this.mode === 'detail') {
                this.openFullList();
                ModalStack.items = ModalStack.items.filter((it) => it.name !== 'topSellers');
                ModalStack.push('topSellers', this.ctrl.modal);
                return;
            }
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
            ModalStack.closeFrom('topSellers');
            if (modal) modal.classList.remove('active');
            document.body.style.overflow = '';
        },
    };
})();