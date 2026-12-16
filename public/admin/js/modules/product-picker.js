// ======================================================
// public/admin/js/modules/product-picker.js
// Modal seletor de produtos (modos select e edit)
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado');

    const { API, Utils, Toast, ModalStack, CONFIG } = Admin;

    Admin.ProductPicker = {
        modal: null,
        mode: 'select',
        onSelect: null,
        filters: { q: '', min_price: '', max_price: '', stock: 'all', sort: 'date_desc', page: 1 },
        limit: 20,

        init() {
            this.modal = document.getElementById('productPickerModal');
            if (!this.modal) return;

            document.getElementById('closeProductPicker')?.addEventListener('click', () => this.close());
            this.modal.addEventListener('click', (e) => {
                if (e.target === this.modal) this.close();
            });
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && this.modal.classList.contains('active')) this.close();
            });

            const toggleBtn = document.getElementById('pickerToggleFilters');
            const filtersPanel = document.getElementById('pickerFilters');
            toggleBtn?.addEventListener('click', () => {
                const isOpen = toggleBtn.classList.contains('open');
                toggleBtn.classList.toggle('open', !isOpen);
                filtersPanel.style.display = isOpen ? 'none' : 'flex';
            });

            document.getElementById('pickerApplyFilters')?.addEventListener('click', () => {
                this.readFilters();
                this.filters.page = 1;
                this.load();
                this.updateFiltersBadge();
            });

            document.getElementById('pickerClearFilters')?.addEventListener('click', () => {
                this.clearFilters();
                this.updateFiltersBadge();
                this.load();
            });

            document.getElementById('pickerSearch')?.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    this.readFilters();
                    this.filters.page = 1;
                    this.load();
                    this.updateFiltersBadge();
                }
            });

            document.getElementById('pickerStock')?.addEventListener('change', () => {
                this.readFilters();
                this.filters.page = 1;
                this.load();
                this.updateFiltersBadge();
            });

            document.getElementById('pickerSort')?.addEventListener('change', () => {
                this.readFilters();
                this.filters.page = 1;
                this.load();
                this.updateFiltersBadge();
            });
        },

        readFilters() {
            this.filters.q = document.getElementById('pickerSearch').value.trim();
            this.filters.min_price = document.getElementById('pickerMinPrice').value;
            this.filters.max_price = document.getElementById('pickerMaxPrice').value;
            this.filters.stock = document.getElementById('pickerStock').value;
            this.filters.sort = document.getElementById('pickerSort').value;
        },

        clearFilters() {
            document.getElementById('pickerSearch').value = '';
            document.getElementById('pickerMinPrice').value = '';
            document.getElementById('pickerMaxPrice').value = '';
            document.getElementById('pickerStock').value = 'all';
            document.getElementById('pickerSort').value = 'date_desc';
            this.filters = { q: '', min_price: '', max_price: '', stock: 'all', sort: 'date_desc', page: 1 };
        },

        updateFiltersBadge() {
            let count = 0;
            if (this.filters.q) count++;
            if (this.filters.min_price) count++;
            if (this.filters.max_price) count++;
            if (this.filters.stock && this.filters.stock !== 'all') count++;
            if (this.filters.sort && this.filters.sort !== 'date_desc') count++;

            const badge = document.getElementById('pickerFiltersBadge');
            if (badge) {
                if (count > 0) {
                    badge.textContent = count;
                    badge.style.display = 'inline-block';
                } else {
                    badge.style.display = 'none';
                }
            }
        },

        openSelectMode(callback) {
            this.mode = 'select';
            this.onSelect = callback;
            document.getElementById('pickerTitle').textContent = 'Selecionar Produto';
            document.getElementById('pickerSubtitle').textContent = 'Clique em um produto para selecioná-lo';
            this.filters.page = 1;
            this.open();
        },

        openEditMode() {
            this.mode = 'edit';
            this.onSelect = null;
            document.getElementById('pickerTitle').textContent = 'Todos os Produtos';
            document.getElementById('pickerSubtitle').textContent = 'Clique em um produto para editá-lo';
            this.filters.page = 1;
            this.open();
        },

        open() {
            this.modal.classList.add('active');
            ModalStack.push('productPicker', this.modal);
            document.body.style.overflow = 'hidden';
            this.readFilters();
            this.load();
            this.updateFiltersBadge();

            const toggleBtn = document.getElementById('pickerToggleFilters');
            const filtersPanel = document.getElementById('pickerFilters');
            if (toggleBtn && filtersPanel) {
                toggleBtn.classList.remove('open');
                filtersPanel.style.display = 'none';
            }
        },

        close() {
            this.modal.classList.remove('active');
            ModalStack.remove('productPicker');
            document.body.style.overflow = ModalStack.size() > 0 ? 'hidden' : '';
        },

        async load() {
            const list = document.getElementById('pickerList');
            list.innerHTML = '<div class="loading"><i class="fas fa-spinner fa-spin"></i><span>Carregando...</span></div>';
            document.getElementById('pickerPagination').innerHTML = '';

            try {
                const params = new URLSearchParams({
                    q: this.filters.q,
                    min_price: this.filters.min_price,
                    max_price: this.filters.max_price,
                    stock: this.filters.stock,
                    sort: this.filters.sort,
                    page: this.filters.page,
                    limit: this.limit,
                });
                const data = await API.get(`/products/admin/list?${params.toString()}`);
                this.render(data);
            } catch (error) {
                console.error(error);
                list.innerHTML = '<div class="picker-empty"><i class="fas fa-exclamation-triangle"></i>Erro ao carregar produtos</div>';
            }
        },

        render(data) {
            const list = document.getElementById('pickerList');
            const { products, pagination } = data;

            if (!products || products.length === 0) {
                list.innerHTML = '<div class="picker-empty"><i class="fas fa-box-open"></i>Nenhum produto encontrado</div>';
                document.getElementById('pickerPagination').innerHTML = '';
                return;
            }

            list.innerHTML = products.map((p) => {
                let stockClass = 'ok';
                let stockLabel = 'Em estoque';
                if (p.stock_quantity === 0) { stockClass = 'out'; stockLabel = 'Sem estoque'; }
                else if (p.stock_quantity <= CONFIG.lowStockThreshold) { stockClass = 'low'; stockLabel = 'Estoque baixo'; }

                return `
                    <div class="picker-item" data-product-id="${p.id}">
                        <span class="picker-item-id">#${p.id}</span>
                        <div class="picker-item-info">
                            <div class="picker-item-name">${Utils.escapeHtml(p.name)}</div>
                            <div class="picker-item-meta">
                                SKU: ${Utils.escapeHtml(p.sku)} · ${Utils.formatPrice(p.price)}
                                ${p.category_name ? ' · ' + Utils.escapeHtml(p.category_name) : ''}
                            </div>
                        </div>
                        <span class="picker-item-stock ${stockClass}">${stockLabel}: ${p.stock_quantity}</span>
                        <i class="fas fa-arrow-right picker-item-action"></i>
                    </div>
                `;
            }).join('');

            list.querySelectorAll('.picker-item').forEach((item) => {
                item.addEventListener('click', () => {
                    const id = parseInt(item.dataset.productId);
                    const product = products.find((p) => p.id === id);
                    this.handleSelect(product);
                });
            });

            this.renderPagination(pagination);
        },

        renderPagination(pagination) {
            const container = document.getElementById('pickerPagination');
            const { page, pages } = pagination;
            if (pages <= 1) { container.innerHTML = ''; return; }

            const buttons = [];
            buttons.push(`<button ${page === 1 ? 'disabled' : ''} data-page="${page - 1}">«</button>`);

            const start = Math.max(1, page - 2);
            const end = Math.min(pages, page + 2);

            if (start > 1) {
                buttons.push(`<button data-page="1">1</button>`);
                if (start > 2) buttons.push('<span style="padding: 0 .3rem; color: var(--gray-400); align-self: center;">...</span>');
            }
            for (let i = start; i <= end; i++) {
                buttons.push(`<button class="${i === page ? 'active' : ''}" data-page="${i}">${i}</button>`);
            }
            if (end < pages) {
                if (end < pages - 1) buttons.push('<span style="padding: 0 .3rem; color: var(--gray-400); align-self: center;">...</span>');
                buttons.push(`<button data-page="${pages}">${pages}</button>`);
            }
            buttons.push(`<button ${page === pages ? 'disabled' : ''} data-page="${page + 1}">»</button>`);

            container.innerHTML = buttons.join('');
            container.querySelectorAll('button[data-page]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    this.filters.page = parseInt(btn.dataset.page);
                    this.load();
                    document.getElementById('pickerList').scrollTop = 0;
                });
            });
        },

        handleSelect(product) {
            if (this.mode === 'select') {
                if (typeof this.onSelect === 'function') this.onSelect(product);
                this.close();
            } else {
                this.close();
                document.getElementById('editSearchView').style.display = 'none';
                document.getElementById('editProductView').style.display = 'block';
                Admin.EditProduct.openProduct(product.id);
            }
        },
    };
})();