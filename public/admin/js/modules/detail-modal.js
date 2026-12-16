// ======================================================
// public/admin/js/modules/detail-modal.js
// Modal de detalhes de produto (usado no Dashboard, Register Product,
// Movement e Edit Product)
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado');

    const { Utils, ModalStack } = Admin;

    Admin.DetailModal = {
        ctrl: null,

        init() {
            this.ctrl = {
                modal: document.getElementById('detailModal'),
                body: document.getElementById('detailBody'),
                closeBtn: document.getElementById('closeDetailModal'),
                loading: document.getElementById('detailLoading'),
            };

            const { modal, closeBtn } = this.ctrl;
            if (!modal) return;

            closeBtn?.addEventListener('click', () => this.close());
            modal?.addEventListener('click', (e) => { if (e.target === modal) this.close(); });
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && modal?.classList.contains('active')) this.close();
            });
            document.addEventListener('modalstack:change', () => this.updateBackVisibility());
        },

        updateBackVisibility() {
            const { modal } = this.ctrl;
            if (!modal || !modal.classList.contains('active')) return;

            const isTop = ModalStack.isTop('detail');
            const hasParent = ModalStack.size() > 1;
            const backBtn = this.ctrl.body?.querySelector('.back-modal');
            if (backBtn) backBtn.classList.toggle('visible', isTop && hasParent);
        },

        open() {
            const { modal } = this.ctrl;
            if (!modal) return;
            ModalStack.push('detail', modal);
            modal.classList.add('active');
            document.body.style.overflow = 'hidden';
        },

        _deactivate() {
            const { modal } = this.ctrl;
            if (!modal) return;
            modal.classList.remove('active');
            document.body.style.overflow = ModalStack.size() > 0 ? 'hidden' : '';
        },

        close() {
            const { modal } = this.ctrl;
            ModalStack.closeFrom('detail');
            if (modal) modal.classList.remove('active');
            document.body.style.overflow = '';
        },

        render(html) {
            const { loading, body } = this.ctrl;
            if (loading) loading.style.display = 'none';
            if (body) {
                body.style.display = 'block';
                body.innerHTML = html;
            }
        },

        showProduct(product) {
            this.open();
            const { loading, body } = this.ctrl;
            if (loading) loading.style.display = 'flex';
            if (body) {
                body.style.display = 'none';
                body.innerHTML = '';
            }

            setTimeout(() => {
                const html = `
                    <div class="detail-header">
                        <button class="back-modal" aria-label="Voltar" data-action="back"><i class="fas fa-arrow-left"></i></button>
                        <div class="detail-header-icon"><i class="fas fa-box"></i></div>
                        <div class="detail-header-info">
                            <h2>${Utils.escapeHtml(product.name)}</h2>
                            <p>SKU: ${Utils.escapeHtml(product.sku)} · ID #${product.id}</p>
                        </div>
                    </div>
                    <div class="detail-section">
                        <h3>Informações</h3>
                        <div class="detail-grid">
                            <div class="detail-item"><span class="detail-item-label">Preço</span><span class="detail-item-value accent">${Utils.formatPrice(product.price)}</span></div>
                            <div class="detail-item"><span class="detail-item-label">Estoque</span><span class="detail-item-value">${product.stock_quantity}</span></div>
                            <div class="detail-item"><span class="detail-item-label">Categoria</span><span class="detail-item-value">${Utils.escapeHtml(product.category_name || '—')}</span></div>
                            <div class="detail-item"><span class="detail-item-label">Marca</span><span class="detail-item-value">${Utils.escapeHtml(product.brand_name || '—')}</span></div>
                        </div>
                    </div>
                `;
                this.render(html);
                body.querySelector('[data-action="back"]')?.addEventListener('click', () => this.handleBack());
                this.updateBackVisibility();
            }, 250);
        },

        handleBack() {
            ModalStack.back();
            this._deactivate();
        },
    };
})();