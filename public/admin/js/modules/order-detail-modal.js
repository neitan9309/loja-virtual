// ======================================================
// public/admin/js/modules/order-detail-modal.js
// Modal de detalhe do pedido + mudança de status + cancelamento
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado');

    const { API, Utils, Toast, ModalStack, TableLoader } = Admin;

    Admin.OrderDetailModal = {
        ctrl: null,
        currentOrderId: null,

        STATUS_LABEL: {
            pending: 'Pendente', paid: 'Pago', shipped: 'Enviado',
            delivered: 'Entregue', cancelled: 'Cancelado',
        },

        PAYMENT_LABEL: { pix: 'PIX', credit_card: 'Cartão', boleto: 'Boleto' },

        init() {
            this.ctrl = {
                modal: document.getElementById('orderDetailModal'),
                body: document.getElementById('orderDetailBody'),
                closeBtn: document.getElementById('closeOrderDetail'),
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

        async open(orderId) {
            this.currentOrderId = orderId;

            const { modal } = this.ctrl;
            if (!modal) return;

            ModalStack.push('orderDetail', modal);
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
                const data = await API.get(`/orders/admin/${this.currentOrderId}`);
                this.render(data);
            } catch (error) {
                console.error('Erro ao carregar pedido:', error);
                body.innerHTML = '<div class="table-empty">Erro ao carregar pedido</div>';
            } finally {
                TableLoader.stop(body);
            }
        },

        render(o) {
            const { body } = this.ctrl;
            const fmtCur = (v) => Utils.formatPrice(v);
            const fmtDate = (d) => Utils.formatDate(d);

            const statusLabel = this.STATUS_LABEL[o.status] || o.status;
            const paymentLabel = this.PAYMENT_LABEL[o.payment_method] || o.payment_method || '—';

            const addressLines = [
                [o.shipping_street, o.shipping_number, o.shipping_complement].filter(Boolean).join(', '),
                o.shipping_neighborhood,
                [o.shipping_city, o.shipping_state].filter(Boolean).join(' - '),
                o.shipping_cep ? `CEP: ${o.shipping_cep}` : null,
            ].filter(Boolean);

            const itemsHtml = (o.items || []).length === 0
                ? '<div class="table-empty">Nenhum item</div>'
                : `<div class="order-detail-items">
                    ${o.items.map((it) => {
                        const img = it.image_url
                            ? `<img src="${Utils.escapeAttr(it.image_url)}" alt="${Utils.escapeAttr(it.name)}">`
                            : '<i class="fas fa-image"></i>';
                        return `
                            <div class="order-detail-item">
                                <div class="order-detail-item-image">${img}</div>
                                <div class="order-detail-item-info">
                                    <div class="order-detail-item-name">${Utils.escapeHtml(it.name)}</div>
                                    <div class="order-detail-item-qty">${it.quantity}x ${fmtCur(it.unit_price)}</div>
                                </div>
                                <div class="order-detail-item-subtotal">${fmtCur(it.subtotal)}</div>
                            </div>
                        `;
                    }).join('')}
                </div>`;

            const headerHtml = `
                <div class="detail-header">
                    <button class="back-modal" aria-label="Voltar" data-action="back"><i class="fas fa-arrow-left"></i></button>
                    <div class="detail-header-icon"><i class="fas fa-receipt"></i></div>
                    <div class="detail-header-info">
                        <h2>Pedido #${o.id}</h2>
                        <p>${fmtDate(o.created_at)} · ${Utils.escapeHtml(o.user_name || '—')} (${Utils.escapeHtml(o.user_email || '—')})</p>
                    </div>
                </div>
            `;

            const statusBarHtml = `
                <div class="order-detail-status-bar">
                    <span class="label">Status atual:</span>
                    <span class="badge-status ${o.status}">${statusLabel}</span>
                    <span style="margin-left: auto; color: var(--gray-500); font-size: 0.85rem;">
                        Pagamento: <strong>${paymentLabel}</strong>
                    </span>
                </div>
            `;

            const itemsSectionHtml = `
                <div class="detail-section">
                    <h3>📦 Itens (${(o.items || []).length})</h3>
                    ${itemsHtml}
                </div>
            `;

            const summaryHtml = `
                <div class="detail-section">
                    <h3>💰 Resumo</h3>
                    <div class="detail-grid">
                        <div class="detail-item"><span class="detail-item-label">Subtotal</span><span class="detail-item-value">${fmtCur(o.subtotal)}</span></div>
                        <div class="detail-item"><span class="detail-item-label">Frete</span><span class="detail-item-value">${parseFloat(o.shipping_cost) === 0 ? 'Grátis' : fmtCur(o.shipping_cost)}</span></div>
                        <div class="detail-item"><span class="detail-item-label">Desconto</span><span class="detail-item-value">${fmtCur(o.discount || 0)}</span></div>
                        <div class="detail-item"><span class="detail-item-label">Total</span><span class="detail-item-value accent">${fmtCur(o.total)}</span></div>
                    </div>
                </div>
            `;

            const addressHtml = addressLines.length > 0
                ? `
                    <div class="detail-section">
                        <h3>📍 Endereço de entrega</h3>
                        <div class="order-detail-address">
                            <strong>${Utils.escapeHtml(o.user_name || '—')}</strong>
                            ${addressLines.map((l) => `<div>${Utils.escapeHtml(l)}</div>`).join('')}
                        </div>
                    </div>
                `
                : '';

            const notesHtml = o.notes
                ? `
                    <div class="detail-section">
                        <h3>📝 Observações</h3>
                        <p style="color: var(--gray-700); font-size: 0.9rem; line-height: 1.6;">${Utils.escapeHtml(o.notes)}</p>
                    </div>
                `
                : '';

            const actionsHtml = this.buildActionsHtml(o);

            body.innerHTML = headerHtml + statusBarHtml + itemsSectionHtml + summaryHtml + addressHtml + notesHtml + actionsHtml;

            body.querySelector('[data-action="back"]')?.addEventListener('click', () => this.handleBack());

            this.bindActions(o);
            this.updateBackVisibility();
        },

        buildActionsHtml(o) {
            const isFinal = o.status === 'cancelled' || o.status === 'delivered';

            const STATUS_TRANSITIONS = {
                pending: [
                    { value: 'paid', label: 'Marcar como Pago' },
                    { value: 'cancelled', label: 'Cancelar' },
                ],
                paid: [
                    { value: 'shipped', label: 'Marcar como Enviado' },
                    { value: 'cancelled', label: 'Cancelar' },
                ],
                shipped: [
                    { value: 'delivered', label: 'Marcar como Entregue' },
                ],
                delivered: [],
                cancelled: [],
            };

            const transitions = STATUS_TRANSITIONS[o.status] || [];

            if (isFinal || transitions.length === 0) {
                return `
                    <div class="order-detail-actions">
                        <h4>Ações</h4>
                        <p style="color: var(--gray-500); font-size: 0.85rem; margin: 0;">
                            ${o.status === 'cancelled' ? 'Este pedido foi cancelado. Nenhuma ação disponível.' : ''}
                            ${o.status === 'delivered' ? 'Este pedido foi entregue. Nenhuma ação disponível.' : ''}
                        </p>
                    </div>
                `;
            }

            const optionsHtml = transitions
                .map((t) => `<option value="${t.value}">${t.label}</option>`)
                .join('');

            const hasCancelOption = transitions.some((t) => t.value === 'cancelled');

            const cancelBtnHtml = hasCancelOption
                ? `<button type="button" class="order-detail-cancel-btn" id="orderDetailCancelBtn">
                       <i class="fas fa-times"></i> Cancelar pedido
                   </button>`
                : '';

            return `
                <div class="order-detail-actions">
                    <h4>Ações</h4>
                    <div class="order-detail-status-changer">
                        <select id="orderStatusSelect" aria-label="Novo status">
                            ${optionsHtml}
                        </select>
                        <button type="button" id="orderStatusApplyBtn">
                            <i class="fas fa-check"></i> Aplicar
                        </button>
                    </div>
                    ${cancelBtnHtml}
                </div>
            `;
        },

        bindActions(o) {
            const { body } = this.ctrl;

            const applyBtn = body.querySelector('#orderStatusApplyBtn');
            const statusSelect = body.querySelector('#orderStatusSelect');

            if (applyBtn && statusSelect) {
                applyBtn.addEventListener('click', async () => {
                    const newStatus = statusSelect.value;

                    if (newStatus === 'cancelled') {
                        this.confirmCancel();
                        return;
                    }

                    await this.changeStatus(newStatus);
                });
            }

            const cancelBtn = body.querySelector('#orderDetailCancelBtn');
            if (cancelBtn) {
                cancelBtn.addEventListener('click', () => this.confirmCancel());
            }
        },

        async changeStatus(newStatus) {
            const { body } = this.ctrl;
            const btn = body.querySelector('#orderStatusApplyBtn');
            const originalText = btn?.innerHTML;

            if (btn) {
                btn.disabled = true;
                btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Aplicando...';
            }

            try {
                await API.patch(`/orders/admin/${this.currentOrderId}/status`, { status: newStatus });

                Toast.success('Status atualizado com sucesso!');

                await this.load();
                if (Admin.OrdersPage.initialized) {
                    await Admin.OrdersPage.loadAll();
                }
            } catch (error) {
                console.error('Erro ao alterar status:', error);
                Toast.error(error.data?.error || 'Erro ao alterar status');
                if (btn) {
                    btn.disabled = false;
                    btn.innerHTML = originalText;
                }
            }
        },

        confirmCancel() {
            const modal = document.createElement('div');
            modal.className = 'modal active';
            modal.innerHTML = `
                <div class="modal-content" style="max-width: 460px;">
                    <button class="close-modal" aria-label="Fechar">&times;</button>
                    <div class="modal-icon" style="color: #dc2626;">
                        <i class="fas fa-exclamation-triangle"></i>
                    </div>
                    <h2 style="text-transform: uppercase; letter-spacing: 1px; margin-bottom: 0.75rem;">
                        Cancelar pedido #${this.currentOrderId}?
                    </h2>
                    <p style="color: var(--gray-600); margin-bottom: 1.25rem;">
                        Esta ação <strong>não pode ser desfeita</strong>. Os itens voltarão ao estoque e o pagamento (se pago) será marcado como reembolsado.
                    </p>

                    <div class="form-group" style="margin-bottom: 1rem;">
                        <label for="cancelReason" style="display:block; margin-bottom: 0.4rem; font-size: 0.85rem; font-weight: 600; color: var(--gray-700);">
                            Motivo do cancelamento (opcional)
                        </label>
                        <input type="text" id="cancelReason" maxlength="255" placeholder="ex: Cliente solicitou, produto indisponível..."
                            style="width: 100%; padding: 0.7rem 0.9rem; border: 1px solid var(--gray-300); border-radius: 6px; font-family: inherit; font-size: 0.9rem;">
                    </div>

                    <div style="display: flex; gap: 0.75rem; justify-content: flex-end;">
                        <button type="button" class="btn btn-secondary" id="keepOrderBtn">Manter pedido</button>
                        <button type="button" class="btn" id="confirmCancelBtn"
                                style="background: #dc2626; color: white; border-color: #dc2626;">
                            <i class="fas fa-times"></i> Cancelar pedido
                        </button>
                    </div>
                </div>
            `;
            document.body.appendChild(modal);
            document.body.style.overflow = 'hidden';

            const close = () => {
                modal.remove();
                document.body.style.overflow = ModalStack.size() > 0 ? 'hidden' : '';
            };

            modal.querySelector('.close-modal').addEventListener('click', close);
            modal.querySelector('#keepOrderBtn').addEventListener('click', close);
            modal.addEventListener('click', (e) => { if (e.target === modal) close(); });

            modal.querySelector('#confirmCancelBtn').addEventListener('click', async () => {
                const btn = modal.querySelector('#confirmCancelBtn');
                const reasonInput = modal.querySelector('#cancelReason');
                const reason = reasonInput.value.trim();

                btn.disabled = true;
                btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Cancelando...';

                try {
                    await API.patch(`/orders/admin/${this.currentOrderId}/status`, {
                        status: 'cancelled',
                        reason: reason || 'Cancelado pelo administrador',
                    });

                    close();
                    Toast.success('Pedido cancelado');
                    await this.load();
                    if (Admin.OrdersPage.initialized) {
                        await Admin.OrdersPage.loadAll();
                    }
                } catch (error) {
                    console.error('Erro ao cancelar:', error);
                    Toast.error(error.data?.error || 'Erro ao cancelar pedido');
                    btn.disabled = false;
                    btn.innerHTML = '<i class="fas fa-times"></i> Cancelar pedido';
                }
            });
        },

        updateBackVisibility() {
            const { modal, body } = this.ctrl;
            if (!modal || !modal.classList.contains('active')) return;

            const isTop = ModalStack.isTop('orderDetail');
            const hasParent = ModalStack.size() > 1;
            const backBtn = body?.querySelector('.back-modal');
            if (backBtn) backBtn.classList.toggle('visible', isTop && hasParent);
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
            ModalStack.remove('orderDetail');
            if (modal) modal.classList.remove('active');
            document.body.style.overflow = ModalStack.size() > 0 ? 'hidden' : '';
        },
    };
})();