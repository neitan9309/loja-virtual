// ======================================================
// public/admin/js/modules/product-form.js
// Cadastro de produto + adições recentes
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado');

    const { API, Uploader, Utils, Toast, SortableTable, CONFIG } = Admin;

    Admin.ProductForm = {
        treeData: [],
        sortState: { sort: 'created_at', order: 'desc' },

        async init() {
            const form = document.getElementById('productForm');
            if (!form) return;

            await Promise.all([this.loadCategoriesTree(), this.loadBrands()]);

            const nameInput = document.getElementById('prodName');
            const slugInput = document.getElementById('prodSlug');
            nameInput?.addEventListener('input', () => {
                if (!slugInput.dataset.manual) slugInput.value = this.slugify(nameInput.value);
            });
            slugInput?.addEventListener('input', () => { slugInput.dataset.manual = 'true'; });

            const rootSelect = document.getElementById('prodCategoryRoot');
            const genderSelect = document.getElementById('prodCategoryGender');
            const typeSelect = document.getElementById('prodCategoryType');

            rootSelect?.addEventListener('change', () => {
                const rootId = parseInt(rootSelect.value);
                const root = this.treeData.find((c) => c.id === rootId);
                genderSelect.innerHTML = '<option value="">Selecione o gênero</option>';
                typeSelect.innerHTML = '<option value="">Selecione o gênero primeiro</option>';
                typeSelect.disabled = true;

                if (root && root.children?.length) {
                    root.children.forEach((g) => {
                        const opt = document.createElement('option');
                        opt.value = g.id;
                        opt.textContent = g.name;
                        genderSelect.appendChild(opt);
                    });
                    genderSelect.disabled = false;
                } else {
                    genderSelect.disabled = true;
                }
            });

            genderSelect?.addEventListener('change', () => {
                const rootId = parseInt(rootSelect.value);
                const genderId = parseInt(genderSelect.value);
                const root = this.treeData.find((c) => c.id === rootId);
                const gender = root?.children?.find((g) => g.id === genderId);

                typeSelect.innerHTML = '<option value="">Selecione o tipo</option>';
                if (gender && gender.children?.length) {
                    gender.children.forEach((t) => {
                        const opt = document.createElement('option');
                        opt.value = t.id;
                        opt.textContent = t.name;
                        typeSelect.appendChild(opt);
                    });
                    typeSelect.disabled = false;
                } else {
                    typeSelect.disabled = true;
                }
            });

            this.setupImageInputs();
            form.addEventListener('submit', (e) => this.handleSubmit(e));
            document.getElementById('refreshRecentProducts')?.addEventListener('click', () => this.loadRecentProducts());
        },

        slugify(text) {
            return text.toString().toLowerCase()
                .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
                .replace(/[^a-z0-9\s-]/g, '').trim()
                .replace(/\s+/g, '-').replace(/-+/g, '-');
        },

        setupImageInputs() {
            const urlInput = document.getElementById('prodImageUrl');
            const fileInput = document.getElementById('prodImageFile');
            const previewBtn = document.getElementById('btnPreviewUrl');
            const uploadBtn = document.getElementById('btnUploadImage');
            const clearBtn = document.getElementById('btnClearImage');
            const hidden = document.getElementById('prodImageFinal');
            const preview = document.getElementById('newProductPreview');
            const status = document.getElementById('uploadStatus');

            const setPreview = (url) => {
                if (url) {
                    preview.classList.add('has-image');
                    preview.innerHTML = `<img src="${url}" alt="Preview">`;
                    hidden.value = url;
                } else {
                    preview.classList.remove('has-image');
                    preview.innerHTML = '<i class="fas fa-image"></i><span>Sem imagem</span>';
                    hidden.value = '';
                }
            };

            previewBtn?.addEventListener('click', () => {
                const url = urlInput.value.trim();
                if (url) setPreview(url);
            });

            uploadBtn?.addEventListener('click', async () => {
                const file = fileInput.files?.[0];
                if (!file) {
                    status.textContent = 'Selecione um arquivo primeiro.';
                    status.style.color = '#dc2626';
                    return;
                }
                status.textContent = 'Enviando...';
                status.style.color = '#737373';
                try {
                    const url = await Uploader.upload(file);
                    setPreview(url);
                    status.textContent = 'Upload concluído!';
                    status.style.color = '#22c55e';
                } catch (err) {
                    status.textContent = err.message;
                    status.style.color = '#dc2626';
                }
            });

            clearBtn?.addEventListener('click', () => {
                setPreview('');
                urlInput.value = '';
                fileInput.value = '';
                status.textContent = '';
            });
        },

        async loadCategoriesTree() {
            const rootSelect = document.getElementById('prodCategoryRoot');
            if (!rootSelect) return;
            try {
                const tree = await API.get('/categories/tree-full');
                this.treeData = tree;
                rootSelect.innerHTML = '<option value="">Selecione...</option>';
                tree.forEach((c) => {
                    const opt = document.createElement('option');
                    opt.value = c.id;
                    opt.textContent = c.name;
                    rootSelect.appendChild(opt);
                });
            } catch (error) { console.error(error); }
        },

        async loadBrands() {
            const select = document.getElementById('prodBrand');
            if (!select) return;
            try {
                const brands = await API.get('/brands');
                select.innerHTML = '<option value="">Sem marca</option>' +
                    brands.map((b) => `<option value="${b.id}">${Utils.escapeHtml(b.name)}</option>`).join('');
            } catch (error) { console.error(error); }
        },

        async handleSubmit(e) {
            e.preventDefault();
            const form = e.target;
            const btn = document.getElementById('submitProduct');
            const originalText = btn.innerHTML;
            btn.disabled = true;
            btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Cadastrando...';

            try {
                const formData = new FormData(form);
                const imageUrl = formData.get('uploaded_image_url') || formData.get('image_url');

                const data = {
                    name: formData.get('name'),
                    slug: formData.get('slug'),
                    sku: formData.get('sku'),
                    description: formData.get('description'),
                    short_description: formData.get('short_description') || null,
                    category_id: parseInt(formData.get('category_id')),
                    brand_id: formData.get('brand_id') ? parseInt(formData.get('brand_id')) : null,
                    price: parseFloat(formData.get('price')),
                    cost_price: formData.get('cost_price') ? parseFloat(formData.get('cost_price')) : null,
                    stock_quantity: parseInt(formData.get('stock_quantity')) || 0,
                    weight: formData.get('weight') ? parseFloat(formData.get('weight')) : null,
                    dimensions: formData.get('dimensions') || null,
                    is_featured: formData.get('is_featured') === 'on',
                    is_new: formData.get('is_new') === 'on',
                    is_best_seller: formData.get('is_best_seller') === 'on',
                    is_active: formData.get('is_active') === 'on',
                    image_url: imageUrl || null,
                };

                const product = await API.post('/products', data);

                if (data.stock_quantity > 0) {
                    try {
                        await API.post('/inventory', {
                            product_id: product.id,
                            quantity: data.stock_quantity,
                            min_quantity: 5,
                        });
                    } catch (err) { console.warn(err); }
                }

                Toast.success(`Produto "${product.name}" cadastrado!`);
                form.reset();
                document.getElementById('prodSlug').dataset.manual = '';
                document.getElementById('newProductPreview').innerHTML = '<i class="fas fa-image"></i><span>Sem imagem</span>';
                document.getElementById('newProductPreview').classList.remove('has-image');
                document.getElementById('prodImageFinal').value = '';
                document.getElementById('prodCategoryGender').disabled = true;
                document.getElementById('prodCategoryType').disabled = true;

                await this.loadRecentProducts();
            } catch (error) {
                Toast.error(error.data?.error || 'Erro ao cadastrar produto');
            } finally {
                btn.disabled = false;
                btn.innerHTML = originalText;
            }
        },

        async loadRecentProducts() {
            const tbody = document.querySelector('#recentProductsTable tbody');
            if (!tbody) return;
            tbody.innerHTML = '<tr><td colspan="7" class="table-empty">Carregando...</td></tr>';
            try {
                const data = await API.get('/products?sort=created_at&order=DESC&limit=10');
                const products = data.products || [];
                if (products.length === 0) {
                    tbody.innerHTML = '<tr><td colspan="7" class="table-empty">Nenhum produto cadastrado ainda.</td></tr>';
                    return;
                }
                tbody.innerHTML = products.map((p) => {
                    let stockClass = 'ok', stockIcon = 'fa-check-circle';
                    if (p.stock_quantity === 0) { stockClass = 'out'; stockIcon = 'fa-times-circle'; }
                    else if (p.stock_quantity <= CONFIG.lowStockThreshold) { stockClass = 'low'; stockIcon = 'fa-exclamation-triangle'; }
                    return `
                        <tr data-product-id="${p.id}">
                            <td>#${p.id}</td>
                            <td>${Utils.escapeHtml(p.name)}</td>
                            <td><code>${Utils.escapeHtml(p.sku)}</code></td>
                            <td>${Utils.formatPrice(p.price)}</td>
                            <td><span class="stock-indicator ${stockClass}"><i class="fas ${stockIcon}"></i> ${p.stock_quantity}</span></td>
                            <td class="category-cell">${Utils.buildCategoryBreadcrumb(p)}</td>
                            <td>${Utils.formatDate(p.created_at)}</td>
                        </tr>
                    `;
                }).join('');

                tbody.querySelectorAll('tr[data-product-id]').forEach((row) => {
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
            } catch (error) {
                console.error(error);
                tbody.innerHTML = '<tr><td colspan="7" class="table-empty">Erro ao carregar produtos.</td></tr>';
            }
        },
    };
})();