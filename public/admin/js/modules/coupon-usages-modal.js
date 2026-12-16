// ======================================================
// public/admin/js/modules/coupon-usages-modal.js
// Modal de histórico de usos de um cupom
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado');

    const { API, Utils, ModalStack } = Admin;

    Admin.CouponUsagesModal = {
        ctrl: null,

        init() {
            this.ctrl = {
                modal: document.getElementById('couponUsagesModal'),
                body: document.getElementById('couponUsagesBody'),
                closeBtn: document.getElementById('closeCouponUsages'),
            };

            const { modal, closeBtn } = this.ctrl;
            if (!modal) return;

            closeBtn?.addEventListener('click', () => this.close());
            modal?.addEventListener('click', (e) => { if (e.target === modal) this.close(); });
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && modal?.classList.contains('active')) this.close();
            });
        },

        async open(promotionId) {
            const { modal, body } = this.ctrl;
            if (!modal || !body) return;

            ModalStack.push('couponUsages', modal);
            modal.classList.add('active');
            document.body.style.overflow = 'hidden';
            body.innerHTML = '<div class="loading"><i class="fas fa-spinner fa-spin"></i><span>Carregando...</span></div>';

            try {
                const [promo, usagesData] = await Promise.all([
                    API.get(`/promotions/${promotionId}`),
                    API.get(`/promotions/admin/${promotionId}/usages`),
                ]);
                this.render(promo, usagesData.usages || []);
            } catch (error) {
                console.error('Erro ao carregar usos:', error);
                body.innerHTML = '<div class="table-empty">Erro ao carregar usos</div>';
            }
        },

        render(promo, usages) {
            const { body } = this.ctrl;

            const totalUsages = usages.length;
            const uniqueUsers = new Set(usages.map((u) => u.user_id)).size;

            const headerHtml = `
                <div class="detail-header">
                    <div class="detail-header-icon" style="background: var(--info-bg); color: var(--info);"><i class="fas fa-users"></i></div>
                    <div class="detail-header-info">
                        <h2>Histórico de Usos</h2>
                        <p>${Utils.escapeHtml(promo.code)} · ${Utils.escapeHtml(promo.name)}</p>
                    </div>
                </div>
                <div class="coupon-usages-summary">
                    <div class="detail-item"><span class="detail-item-label">Total de Usos</span><span class="detail-item-value accent">${totalUsages}</span></div>
                    <div class="detail-item"><span class="detail-item-label">Usuários Únicos</span><span class="detail-item-value">${uniqueUsers}</span></div>
                    <div class="detail-item"><span class="detail-item-label">Contador Atual (Teto)</span><span class="detail-item-value">${promo.usage_count || 0} / ${promo.usage_limit || '∞'}</span></div>
                </div>
            `;

            if (usages.length === 0) {
                body.innerHTML = headerHtml + `<div class="table-empty"><i class="fas fa-inbox" style="color: var(--gray-300); font-size: 2rem; display: block; margin-bottom: 0.5rem;"></i>Nenhum uso registrado para este cupom.</div>`;
                return;
            }

            const listHtml = `
                <div class="table-wrapper">
                    <table class="data-table">
                        <thead><tr><th>Data</th><th>Usuário</th><th>E-mail</th><th class="col-center">Pedido</th></tr></thead>
                        <tbody>
                            ${usages.map((u) => `
                                <tr>
                                    <td>${Utils.formatDate(u.used_at)}</td>
                                    <td>${Utils.escapeHtml(u.full_name || '—')}</td>
                                    <td>${Utils.escapeHtml(u.email || '—')}</td>
                                    <td class="col-center">${u.order_id ? `<a href="/admin/orders.html">#${u.order_id}</a>` : '—'}</td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            `;

            body.innerHTML = headerHtml + listHtml;
        },

        close() {
            const { modal } = this.ctrl;
            if (!modal) return;
            ModalStack.remove('couponUsages');
            modal.classList.remove('active');
            document.body.style.overflow = ModalStack.size() > 0 ? 'hidden' : '';
        },
    };
})();