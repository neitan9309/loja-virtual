// ======================================================
// public/admin/js/modules/edit-product.js
// Busca e edição de produto (galeria, field editor, danger zone)
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado');

    const { API, Uploader, Utils, Toast, CONFIG } = Admin;

    Admin.EditProduct = {
        currentProduct: null,
        searchPage: 1,
        searchQuery: '',

        onEnter() {
            this.resetView();
            this.setupSearchHandlers();
            this.setupBackButton();
            this.setupDeleteButton();
            this.setupViewAllButton();
        },

        setupViewAllButton() {
            const viewAllBtn = document.getElementById('editViewAllBtn');
            if (viewAllBtn && !viewAllBtn.dataset.bound) {
                viewAllBtn.addEventListener('click', () => {
                    Admin.ProductPicker.openEditMode();
                });
                viewAllBtn.dataset.bound = 'true';
            }
        },

        resetView() {
            document.getElementById('editSearchView').style.display = 'block';
            document.getElementById('editProductView').style.display = 'none';
            document.getElementById('editSearchInput').value = '';
            document.getElementById('editSearchResults').innerHTML = `
                <p class="search-hint">
                    <i class="fas fa-info-circle"></i>
                    Digite o nome, SKU ou ID de um produto e clique em buscar, ou clique em "Ver Todos"
                </p>
            `;
            document.getElementById('editPagination').innerHTML = '';
        },

        setupSearchHandlers() {
            const input = document.getElementById('editSearchInput');
            const btn = document.getElementById('editSearchBtn');

            if (input && !input.dataset.bound) {
                input.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter') { e.preventDefault(); this.search(1); }
                });
                input.dataset.bound = 'true';
            }
            if (btn && !btn.dataset.bound) {
                btn.addEventListener('click', () => this.search(1));
                btn.dataset.bound = 'true';
            }
        },

        setupBackButton() {
            const btn = document.getElementById('backToSearchBtn');
            if (btn && !btn.dataset.bound) {
                btn.addEventListener('click', () => {
                    document.getElementById('editSearchView').style.display = 'block';
                    document.getElementById('editProductView').style.display = 'none';
                });
                btn.dataset.bound = 'true';
            }
        },

        setupDeleteButton() {
            const btn = document.getElementById('editDeleteProductBtn');
            if (btn && !btn.dataset.bound) {
                btn.addEventListener('click', () => this.confirmDelete());
                btn.dataset.bound = 'true';
            }
        },

        async search(page = 1) {
            const input = document.getElementById('editSearchInput');
            const query = input.value.trim();
            if (!query) { Toast.warning('Digite algo para buscar'); return; }

            this.searchQuery = query;
            this.searchPage = page;

            const results = document.getElementById('editSearchResults');
            results.innerHTML = '<div class="loading"><i class="fas fa-spinner fa-spin"></i><span>Buscando...</span></div>';
            document.getElementById('editPagination').innerHTML = '';

            try {
                const data = await API.get(`/products/search?q=${encodeURIComponent(query)}&page=${page}&limit=${CONFIG.searchLimit}`);
                this.renderSearchResults(data);
            } catch (error) {
                console.error(error);
                results.innerHTML = '<p class="table-empty">Erro ao buscar produtos</p>';
            }
        },

        renderSearchResults(data) {
            const results = document.getElementById('editSearchResults');
            const { products, pagination } = data;
            if (!products || products.length === 0) {
                results.innerHTML = '<p class="table-empty">Nenhum produto encontrado.</p>';
                return;
            }
            results.innerHTML = products.map((p) => `
                <div class="search-result-item" data-product-id="${p.id}">
                    <div class="search-result-info">
                        <div class="search-result-name">
                            <span class="search-result-id">#${p.id}</span>
                            ${Utils.escapeHtml(p.name)}
                        </div>
                        <div class="search-result-meta">
                            SKU: ${Utils.escapeHtml(p.sku)} · Estoque: ${p.stock_quantity} · ${Utils.escapeHtml(p.category_name || '—')}
                        </div>
                    </div>
                    <div class="search-result-price">${Utils.formatPrice(p.price)}</div>
                    <i class="fas fa-arrow-right search-result-arrow"></i>
                </div>
            `).join('');

            results.querySelectorAll('.search-result-item').forEach((item) => {
                item.addEventListener('click', () => this.openProduct(parseInt(item.dataset.productId)));
            });

            this.renderPagination(pagination);
        },

        renderPagination(pagination) {
            const container = document.getElementById('editPagination');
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
            container.querySelectorAll('button[data-page]').forEach((btn) => {
                btn.addEventListener('click', () => this.search(parseInt(btn.dataset.page)));
            });
        },

        async openProduct(productId) {
            try {
                const product = await API.get(`/products/admin/${productId}`);
                this.currentProduct = product;

                document.getElementById('editSearchView').style.display = 'none';
                document.getElementById('editProductView').style.display = 'block';
                document.getElementById('editProductName').textContent = product.name;

                this.renderImages(product);
                this.renderFieldEditors(product);
                window.scrollTo({ top: 0, behavior: 'smooth' });
            } catch (error) {
                Toast.error('Erro ao carregar produto');
                console.error(error);
            }
        },

        renderImages(product) {
            const gallery = document.getElementById('editImageGallery');
            const images = product.images || [];

            if (images.length === 0) {
                gallery.innerHTML = `
                    <div class="image-gallery-empty">
                        <i class="fas fa-image"></i>
                        <p>Nenhuma imagem cadastrada</p>
                    </div>
                `;
                this.setupAddImageHandlers();
                return;
            }

            gallery.innerHTML = images.map((img) => `
                <div class="image-gallery-item ${img.primary ? 'primary' : ''}" data-image-id="${img.id}">
                    ${img.primary ? '<span class="image-gallery-badge">Principal</span>' : ''}
                    <img src="${img.url}" alt="${Utils.escapeHtml(img.alt || product.name)}">
                    <div class="image-gallery-actions">
                        ${!img.primary ? `<button data-action="primary" data-image-id="${img.id}" title="Definir como principal"><i class="fas fa-star"></i></button>` : ''}
                        <button class="delete" data-action="delete" data-image-id="${img.id}" title="Remover"><i class="fas fa-trash-alt"></i></button>
                    </div>
                </div>
            `).join('');

            gallery.querySelectorAll('button[data-action]').forEach((btn) => {
                btn.addEventListener('click', async (e) => {
                    e.stopPropagation();
                    const action = btn.dataset.action;
                    const imageId = btn.dataset.imageId;

                    if (action === 'delete') {
                        if (!confirm('Remover esta imagem?')) return;
                        try {
                            await API.delete(`/products/${product.id}/images/${imageId}`);
                            Toast.success('Imagem removida');
                            this.openProduct(product.id);
                        } catch (err) { Toast.error('Erro ao remover imagem'); }
                    } else if (action === 'primary') {
                        try {
                            await API.put(`/products/${product.id}/images/${imageId}/primary`, {});
                            Toast.success('Imagem principal atualizada');
                            this.openProduct(product.id);
                        } catch (err) { Toast.error('Erro ao atualizar imagem'); }
                    }
                });
            });

            this.setupAddImageHandlers();
        },

        setupAddImageHandlers() {
            const addBtn = document.getElementById('editAddImageBtn');
            const uploadBtn = document.getElementById('editUploadImageBtn');
            const fileInput = document.getElementById('editNewImageFile');
            const urlInput = document.getElementById('editNewImageUrl');
            const status = document.getElementById('editUploadStatus');

            if (addBtn && !addBtn.dataset.bound) {
                addBtn.addEventListener('click', async () => {
                    const url = urlInput.value.trim();
                    if (!url) { Toast.warning('Informe a URL ou envie um arquivo'); return; }
                    try {
                        await API.post(`/products/${this.currentProduct.id}/images`, {
                            image_url: url,
                            alt_text: this.currentProduct.name,
                        });
                        Toast.success('Imagem adicionada');
                        urlInput.value = '';
                        this.openProduct(this.currentProduct.id);
                    } catch (err) { Toast.error('Erro ao adicionar imagem'); }
                });
                addBtn.dataset.bound = 'true';
            }

            if (uploadBtn && !uploadBtn.dataset.bound) {
                uploadBtn.addEventListener('click', async () => {
                    const file = fileInput.files?.[0];
                    if (!file) {
                        status.textContent = 'Selecione um arquivo';
                        status.style.color = '#dc2626';
                        return;
                    }
                    status.textContent = 'Enviando...';
                    status.style.color = '#737373';
                    try {
                        const url = await Uploader.upload(file);
                        urlInput.value = url;
                        status.textContent = 'Upload concluído! Clique em "Adicionar imagem"';
                        status.style.color = '#22c55e';
                    } catch (err) {
                        status.textContent = err.message;
                        status.style.color = '#dc2626';
                    }
                });
                uploadBtn.dataset.bound = 'true';
            }
        },

        renderFieldEditors(product) {
            const container = document.getElementById('fieldEditorList');
            const fields = [
                { key: 'name', label: 'Nome', type: 'text', value: product.name },
                { key: 'slug', label: 'Slug', type: 'text', value: product.slug },
                { key: 'sku', label: 'SKU', type: 'text', value: product.sku },
                { key: 'short_description', label: 'Descrição Curta', type: 'text', value: product.short_description || '' },
                { key: 'description', label: 'Descrição Completa', type: 'textarea', value: product.description || '' },
                { key: 'price', label: 'Preço (R$)', type: 'number', step: '0.01', value: product.price },
                { key: 'cost_price', label: 'Preço de Custo (R$)', type: 'number', step: '0.01', value: product.cost_price || '' },
                { key: 'discount_percent', label: 'Desconto (%)', type: 'number', step: '0.01', value: product.discount_percent || 0 },
                { key: 'stock_quantity', label: 'Estoque', type: 'number', value: product.stock_quantity },
                { key: 'weight', label: 'Peso (kg)', type: 'number', step: '0.01', value: product.weight || '' },
                { key: 'dimensions', label: 'Dimensões', type: 'text', value: product.dimensions || '' },
                { key: 'is_active', label: 'Produto Ativo', type: 'checkbox', value: product.is_active },
                { key: 'is_featured', label: 'Em Destaque', type: 'checkbox', value: product.is_featured },
                { key: 'is_new', label: 'Novo', type: 'checkbox', value: product.is_new },
                { key: 'is_best_seller', label: 'Mais Vendido', type: 'checkbox', value: product.is_best_seller },
            ];

            container.innerHTML = fields.map((f) => this.buildFieldEditor(f)).join('');

            container.querySelectorAll('.btn-save-field').forEach((btn) => {
                btn.addEventListener('click', () => this.saveField(btn.dataset.field));
            });

            container.querySelectorAll('input[type="text"], input[type="number"]').forEach((input) => {
                input.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter') { e.preventDefault(); this.saveField(input.dataset.field); }
                });
            });
        },

        buildFieldEditor(field) {
            const id = `edit-field-${field.key}`;
            let inputHtml = '';
            if (field.type === 'checkbox') {
                inputHtml = `<input type="checkbox" id="${id}" data-field="${field.key}" ${field.value ? 'checked' : ''}>`;
            } else if (field.type === 'textarea') {
                inputHtml = `<textarea id="${id}" data-field="${field.key}" rows="3">${Utils.escapeHtml(field.value)}</textarea>`;
            } else if (field.type === 'number') {
                inputHtml = `<input type="number" id="${id}" data-field="${field.key}" step="${field.step || '1'}" value="${field.value}">`;
            } else {
                inputHtml = `<input type="text" id="${id}" data-field="${field.key}" value="${Utils.escapeHtml(field.value)}">`;
            }
            return `
                <div class="field-editor" data-field-container="${field.key}">
                    <div class="field-editor-label">
                        ${field.label}
                        <small>ID do campo: ${field.key}</small>
                    </div>
                    <div class="field-editor-input">${inputHtml}</div>
                    <button class="btn-save-field" data-field="${field.key}">
                        <i class="fas fa-save"></i> Salvar
                    </button>
                </div>
            `;
        },

        async saveField(field) {
            const input = document.querySelector(`[data-field="${field}"]`);
            if (!input) return;

            let value;
            if (input.type === 'checkbox') value = input.checked;
            else if (input.type === 'number') value = input.value === '' ? null : parseFloat(input.value);
            else value = input.value;

            const btn = document.querySelector(`.btn-save-field[data-field="${field}"]`);
            const originalText = btn.innerHTML;
            btn.disabled = true;
            btn.classList.add('saving');
            btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';

            const container = document.querySelector(`[data-field-container="${field}"]`);

            try {
                await API.patch(`/products/${this.currentProduct.id}`, { field, value });
                Toast.success(`Campo "${field}" atualizado`);
                container.classList.add('saved');
                setTimeout(() => container.classList.remove('saved'), 1500);
                await this.openProduct(this.currentProduct.id);
            } catch (error) {
                console.error(error);
                Toast.error(error.data?.error || `Erro ao salvar "${field}"`);
                container.classList.add('error');
                setTimeout(() => container.classList.remove('error'), 2000);
            } finally {
                btn.disabled = false;
                btn.classList.remove('saving');
                btn.innerHTML = originalText;
            }
        },

        async confirmDelete() {
            if (!this.currentProduct) return;
            const confirmed = confirm(
                `Tem certeza que deseja deletar o produto "${this.currentProduct.name}"?\n\nEsta ação remove o produto da loja (soft delete).`
            );
            if (!confirmed) return;
            try {
                await API.delete(`/products/${this.currentProduct.id}`);
                Toast.success('Produto deletado com sucesso');
                this.resetView();
            } catch (error) {
                Toast.error('Erro ao deletar produto');
            }
        },
    };
})();