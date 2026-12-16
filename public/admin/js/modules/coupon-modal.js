// ======================================================
// public/admin/js/modules/coupon-modal.js
// Modal de criar/editar cupom
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado');

    const { API, Utils, Toast, ModalStack } = Admin;

    Admin.CouponModal = {
        ctrl: null,
        isNew: true,
        currentId: null,
        categories: [],
        categoriesLoaded: false,

        init() {
            this.ctrl = {
                modal: document.getElementById('couponModal'),
                body: document.getElementById('couponModalBody'),
                closeBtn: document.getElementById('closeCouponModal'),
            };

            const { modal, closeBtn } = this.ctrl;
            if (!modal) return;

            closeBtn?.addEventListener('click', () => this.close());
            modal?.addEventListener('click', (e) => { if (e.target === modal) this.close(); });
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && modal?.classList.contains('active')) this.close();
            });
        },

        async loadCategories() {
            if (this.categoriesLoaded) return;
            try {
                const tree = await API.get('/categories/tree-full');
                this.categories = this.flattenCategories(tree);
                this.categoriesLoaded = true;
            } catch (error) {
                console.error('Erro ao carregar categorias:', error);
                this.categories = [];
            }
        },

        flattenCategories(nodes) {
            const result = [];
            const walk = (items, lvl) => {
                items.forEach((c) => {
                    result.push({ ...c, level: lvl });
                    if (c.children && c.children.length > 0) walk(c.children, lvl + 1);
                });
            };
            walk(nodes, 0);
            return result;
        },

        async openNew() {
            this.isNew = true;
            this.currentId = null;
            await this.loadCategories();
            this.renderForm(null);
            this.open();
        },

        async openEdit(promotion) {
            this.isNew = false;
            this.currentId = promotion.id;
            await this.loadCategories();
            this.renderForm(promotion);
            this.open();
        },

        open() {
            const { modal } = this.ctrl;
            if (!modal) return;
            ModalStack.push('coupon', modal);
            modal.classList.add('active');
            document.body.style.overflow = 'hidden';
        },

        close() {
            const { modal } = this.ctrl;
            if (!modal) return;
            ModalStack.remove('coupon');
            modal.classList.remove('active');
            document.body.style.overflow = ModalStack.size() > 0 ? 'hidden' : '';
        },

        renderForm(promo) {
            const { body } = this.ctrl;
            const isEdit = !!promo;

            const p = promo || {
                name: '', description: '', code: '', discount_type: 'percentage', discount_value: '',
                min_purchase: '', max_discount: '', usage_limit: '', start_date: new Date().toISOString(),
                end_date: '', is_active: true, applies_to_all: true, restricted_category_id: null, is_first_purchase_only: false,
            };

            const categoryOptions = this.categories.map((c) => {
                const indent = '— '.repeat(c.level);
                const selected = p.restricted_category_id === c.id ? 'selected' : '';
                return `<option value="${c.id}" ${selected}>${indent}${Utils.escapeHtml(c.name)}</option>`;
            }).join('');

            const isFirstPurchaseChecked = p.is_first_purchase_only === true ? 'checked' : '';

            body.innerHTML = `
                <div class="detail-header" style="margin-bottom: 1.25rem;">
                    <div class="detail-header-icon"><i class="fas fa-ticket-alt"></i></div>
                    <div class="detail-header-info">
                        <h2>${isEdit ? 'Editar cupom' : 'Novo cupom'}</h2>
                        <p>${isEdit ? `Editando: ${Utils.escapeHtml(p.code || '')}` : 'Preencha os dados do novo cupom'}</p>
                    </div>
                </div>
                <form class="coupon-form" id="couponForm">
                    <div class="form-grid">
                        <div class="form-group">
                            <label for="couponCode">Código <span class="required">*</span></label>
                            <input type="text" id="couponCode" name="code" required maxlength="50" placeholder="ESPORTE20" value="${Utils.escapeAttr(p.code || '')}" style="text-transform: uppercase;">
                            <small class="form-hint">Será convertido para maiúsculas automaticamente</small>
                        </div>
                        <div class="form-group">
                            <label for="couponName">Nome <span class="required">*</span></label>
                            <input type="text" id="couponName" name="name" required maxlength="100" placeholder="20% OFF em artigos esportivos" value="${Utils.escapeAttr(p.name || '')}">
                        </div>
                        <div class="form-group form-group-full">
                            <label for="couponDescription">Descrição</label>
                            <input type="text" id="couponDescription" name="description" maxlength="255" placeholder="Cupom exclusivo para artigos esportivos" value="${Utils.escapeAttr(p.description || '')}">
                        </div>
                        <div class="form-group">
                            <label for="couponType">Tipo de desconto <span class="required">*</span></label>
                            <select id="couponType" name="discount_type" required>
                                <option value="percentage" ${p.discount_type === 'percentage' ? 'selected' : ''}>% Percentual</option>
                                <option value="fixed" ${p.discount_type === 'fixed' ? 'selected' : ''}>R$ Valor fixo</option>
                                <option value="buy_x_get_y" disabled>Compre X leve Y (em breve)</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label for="couponValue">Valor do desconto <span class="required">*</span></label>
                            <input type="number" id="couponValue" name="discount_value" required step="0.01" min="0" placeholder="20" value="${p.discount_value || ''}">
                            <small class="form-hint">Percentual (ex: 20) ou valor em R$ (ex: 25.00)</small>
                        </div>
                        <div class="form-group">
                            <label for="couponMinPurchase">Compra mínima (R$)</label>
                            <input type="number" id="couponMinPurchase" name="min_purchase" step="0.01" min="0" placeholder="0,00" value="${p.min_purchase || ''}">
                            <small class="form-hint">Deixe vazio para não ter mínimo</small>
                        </div>
                        <div class="form-group">
                            <label for="couponMaxDiscount">Desconto máximo (R$)</label>
                            <input type="number" id="couponMaxDiscount" name="max_discount" step="0.01" min="0" placeholder="0,00" value="${p.max_discount || ''}">
                            <small class="form-hint">Teto do desconto (útil para %)</small>
                        </div>
                        <div class="form-group">
                            <label for="couponUsageLimit">Limite total de usos</label>
                            <input type="number" id="couponUsageLimit" name="usage_limit" min="1" step="1" placeholder="1000" value="${p.usage_limit || ''}">
                            <small class="form-hint">Quantas vezes o cupom pode ser usado no total</small>
                        </div>
                        <div class="form-group">
                            <label for="couponStartDate">Válido de <span class="required">*</span></label>
                            <input type="date" id="couponStartDate" name="start_date" required value="${Utils.toInputDate(p.start_date)}">
                        </div>
                        <div class="form-group">
                            <label for="couponEndDate">Válido até <span class="required">*</span></label>
                            <input type="date" id="couponEndDate" name="end_date" required value="${Utils.toInputDate(p.end_date)}">
                        </div>

                        <div class="form-group form-group-full">
                            <div class="coupon-toggle-row">
                                <div class="coupon-toggle-label">
                                    <strong>Cupom ativo</strong>
                                    <span>Se desativado, não pode ser aplicado no checkout</span>
                                </div>
                                <label class="coupon-toggle-switch">
                                    <input type="checkbox" id="couponActive" name="is_active" ${p.is_active ? 'checked' : ''}>
                                    <span class="coupon-toggle-slider"></span>
                                </label>
                            </div>
                        </div>

                        <div class="form-group form-group-full">
                            <div class="coupon-toggle-row">
                                <div class="coupon-toggle-label">
                                    <strong>Aplica a todos os produtos</strong>
                                    <span>Se desativado, restringe o cupom a uma categoria</span>
                                </div>
                                <label class="coupon-toggle-switch">
                                    <input type="checkbox" id="couponAppliesAll" name="applies_to_all" ${p.applies_to_all ? 'checked' : ''}>
                                    <span class="coupon-toggle-slider"></span>
                                </label>
                            </div>
                        </div>

                        <div class="form-group form-group-full coupon-category-field ${p.applies_to_all ? 'hidden' : ''}" id="couponCategoryField">
                            <label for="couponCategory">Categoria restrita <span class="required">*</span></label>
                            <select id="couponCategory" name="restricted_category_id">
                                <option value="">Selecione uma categoria...</option>
                                ${categoryOptions}
                            </select>
                            <small class="form-hint">O cupom só será aplicável a produtos desta categoria</small>
                        </div>

                        <div class="form-group form-group-full">
                            <div class="coupon-toggle-row">
                                <div class="coupon-toggle-label">
                                    <strong>Apenas primeira compra</strong>
                                    <span>Se ativado, o cupom só funciona para clientes que nunca compraram</span>
                                </div>
                                <label class="coupon-toggle-switch">
                                    <input type="checkbox" id="couponFirstPurchase" name="is_first_purchase_only" ${isFirstPurchaseChecked}>
                                    <span class="coupon-toggle-slider"></span>
                                </label>
                            </div>
                        </div>
                    </div>

                    <div class="form-actions" style="margin-top: 1.5rem;">
                        <button type="button" class="btn btn-secondary" id="cancelCouponBtn"><i class="fas fa-times"></i> Cancelar</button>
                        <button type="submit" class="btn btn-primary" id="saveCouponBtn"><i class="fas fa-check"></i> ${isEdit ? 'Salvar alterações' : 'Criar cupom'}</button>
                    </div>
                </form>
            `;

            const appliesAllCb = body.querySelector('#couponAppliesAll');
            const categoryField = body.querySelector('#couponCategoryField');
            appliesAllCb?.addEventListener('change', () => {
                categoryField?.classList.toggle('hidden', appliesAllCb.checked);
            });

            const codeInput = body.querySelector('#couponCode');
            codeInput?.addEventListener('input', (e) => {
                const start = e.target.selectionStart;
                e.target.value = e.target.value.toUpperCase();
                e.target.setSelectionRange(start, start);
            });

            body.querySelector('#cancelCouponBtn')?.addEventListener('click', () => this.close());
            body.querySelector('#couponForm')?.addEventListener('submit', (e) => {
                e.preventDefault();
                this.handleSubmit();
            });
        },

        async handleSubmit() {
            const { body } = this.ctrl;
            const form = body.querySelector('#couponForm');
            if (!form) return;

            const btn = body.querySelector('#saveCouponBtn');
            const originalHtml = btn.innerHTML;
            const formData = new FormData(form);

            const data = {
                code: (formData.get('code') || '').toString().trim().toUpperCase(),
                name: (formData.get('name') || '').toString().trim(),
                description: formData.get('description')?.toString().trim() || null,
                discount_type: formData.get('discount_type'),
                discount_value: parseFloat(formData.get('discount_value')),
                min_purchase: formData.get('min_purchase') ? parseFloat(formData.get('min_purchase')) : null,
                max_discount: formData.get('max_discount') ? parseFloat(formData.get('max_discount')) : null,
                usage_limit: formData.get('usage_limit') ? parseInt(formData.get('usage_limit')) : null,
                start_date: formData.get('start_date'),
                end_date: formData.get('end_date'),
                is_active: formData.get('is_active') === 'on',
                applies_to_all: formData.get('applies_to_all') === 'on',
                restricted_category_id: formData.get('applies_to_all') === 'on'
                    ? null
                    : (formData.get('restricted_category_id') ? parseInt(formData.get('restricted_category_id')) : null),
                is_first_purchase_only: formData.get('is_first_purchase_only') === 'on',
            };

            if (!data.code || data.code.length < 2) { Toast.error('Código deve ter ao menos 2 caracteres'); return; }
            if (!data.name) { Toast.error('Nome é obrigatório'); return; }
            if (isNaN(data.discount_value) || data.discount_value <= 0) { Toast.error('Valor do desconto inválido'); return; }
            if (!data.start_date || !data.end_date) { Toast.error('Datas de início e fim são obrigatórias'); return; }
            if (new Date(data.start_date) >= new Date(data.end_date)) { Toast.error('Data de início deve ser anterior à data de fim'); return; }
            if (!data.applies_to_all && !data.restricted_category_id) { Toast.error('Selecione a categoria restrita'); return; }

            btn.disabled = true;
            btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Salvando...';

            try {
                if (this.isNew) {
                    await API.post('/promotions', data);
                    Toast.success('Cupom criado com sucesso!');
                } else {
                    await API.put(`/promotions/${this.currentId}`, data);
                    Toast.success('Cupom atualizado com sucesso!');
                }
                this.close();
                await Admin.CouponsPage.load();
            } catch (error) {
                console.error('Erro ao salvar cupom:', error);
                Toast.error(error.data?.error || 'Erro ao salvar cupom');
                btn.disabled = false;
                btn.innerHTML = originalHtml;
            }
        },
    };
})();