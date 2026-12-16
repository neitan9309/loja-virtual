// ======================================================
// public/admin/js/modules/client-detail-modal.js
// Modal de detalhe do cliente (dados, estatísticas, endereço, pedidos)
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado');

    const { API, Utils, ModalStack } = Admin;

    Admin.ClientDetailModal = {
        ctrl: null,

        init() {
            this.ctrl = {
                modal: document.getElementById('clientDetailModal'),
                body: document.getElementById('clientDetailBody'),
                closeBtn: document.getElementById('closeClientDetail'),
            };

            const { modal, closeBtn } = this.ctrl;
            if (!modal) return;

            closeBtn?.addEventListener('click', () => this.close());
            modal?.addEventListener('click', (e) => { if (e.target === modal) this.close(); });
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && modal?.classList.contains('active')) this.close();
            });
        },

        async open(id) {
            const { modal, body } = this.ctrl;
            if (!modal || !body) return;

            ModalStack.push('clientDetail', modal);
            modal.classList.add('active');
            document.body.style.overflow = 'hidden';
            body.innerHTML = '<div class="loading"><i class="fas fa-spinner fa-spin"></i> Carregando...</div>';

            try {
                const client = await API.get(`/clients/${id}`);
                this.render(client);
            } catch (error) {
                console.error(error);
                body.innerHTML = '<div class="table-empty">Erro ao carregar cliente.</div>';
            }
        },

        render(c) {
            const { body } = this.ctrl;

            const addressLines = [
                [c.street, c.number, c.complement].filter(Boolean).join(', '),
                c.neighborhood,
                [c.city, c.state].filter(Boolean).join(' - '),
                c.cep ? `CEP: ${c.cep}` : null,
            ].filter(Boolean);

            const ordersHtml = (c.recent_orders || []).length === 0
                ? '<div class="table-empty">Nenhum pedido registrado.</div>'
                : `<div class="table-wrapper"><table class="data-table">
                    <thead><tr><th>Pedido</th><th>Data</th><th>Status</th><th>Itens</th><th class="col-money">Total</th></tr></thead>
                    <tbody>
                        ${c.recent_orders.map((o) => `
                            <tr>
                                <td><strong>#${o.id}</strong></td>
                                <td>${Utils.formatDate(o.created_at)}</td>
                                <td><span class="badge-status ${o.status}">${o.status}</span></td>
                                <td>${o.items_count} (${Utils.escapeHtml(o.first_item_name || '—')})</td>
                                <td class="col-money"><strong>${Utils.formatPrice(o.total)}</strong></td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table></div>`;

            body.innerHTML = `
                <div class="detail-header">
                    <div class="detail-header-icon"><i class="fas fa-user"></i></div>
                    <div class="detail-header-info">
                        <h2>${Utils.escapeHtml(c.full_name)}</h2>
                        <p>${Utils.escapeHtml(c.email)} · ID #${c.id}</p>
                    </div>
                    <span class="banner-item-status ${c.is_active ? 'active' : 'inactive'}" style="margin-left: auto;">
                        ${c.is_active ? 'Ativo' : 'Inativo'}
                    </span>
                </div>

                <div class="detail-section">
                    <h3>📊 Estatísticas</h3>
                    <div class="metrics-detail-summary">
                        <div class="detail-item"><span class="detail-item-label">Pedidos</span><span class="detail-item-value accent">${c.orders_count}</span></div>
                        <div class="detail-item"><span class="detail-item-label">Total Gasto</span><span class="detail-item-value accent">${Utils.formatPrice(c.total_spent)}</span></div>
                        <div class="detail-item"><span class="detail-item-label">Ticket Médio</span><span class="detail-item-value">${Utils.formatPrice(c.avg_ticket)}</span></div>
                        <div class="detail-item"><span class="detail-item-label">Cancelados</span><span class="detail-item-value">${c.cancelled_count}</span></div>
                    </div>
                </div>

                <div class="detail-section">
                    <h3>👤 Dados Pessoais</h3>
                    <div class="detail-grid">
                        <div class="detail-item"><span class="detail-item-label">CPF</span><span class="detail-item-value">${Utils.escapeHtml(c.cpf || '—')}</span></div>
                        <div class="detail-item"><span class="detail-item-label">Telefone</span><span class="detail-item-value">${Utils.escapeHtml(c.phone || '—')}</span></div>
                        <div class="detail-item"><span class="detail-item-label">Nascimento</span><span class="detail-item-value">${c.birth_date ? Utils.formatDate(c.birth_date) : '—'}</span></div>
                        <div class="detail-item"><span class="detail-item-label">Gênero</span><span class="detail-item-value">${Utils.escapeHtml(c.gender || '—')}</span></div>
                        <div class="detail-item"><span class="detail-item-label">Cadastro</span><span class="detail-item-value">${Utils.formatDate(c.created_at)}</span></div>
                        <div class="detail-item"><span class="detail-item-label">Último Login</span><span class="detail-item-value">${c.last_login_at ? Utils.formatDate(c.last_login_at) : '—'}</span></div>
                    </div>
                </div>

                ${addressLines.length > 0 ? `
                    <div class="detail-section">
                        <h3>📍 Endereço</h3>
                        <div class="order-detail-address">
                            ${addressLines.map((l) => `<div>${Utils.escapeHtml(l)}</div>`).join('')}
                        </div>
                    </div>
                ` : ''}

                <div class="detail-section">
                    <h3>🛒 Últimos Pedidos</h3>
                    ${ordersHtml}
                </div>
            `;
        },

        close() {
            const { modal } = this.ctrl;
            if (!modal) return;
            ModalStack.remove('clientDetail');
            modal.classList.remove('active');
            document.body.style.overflow = ModalStack.size() > 0 ? 'hidden' : '';
        },
    };
})();