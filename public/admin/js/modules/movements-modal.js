// ======================================================
// public/admin/js/modules/movements-modal.js
// Modal de movimentações (lista paginada + detalhe)
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado');

    const { API, Utils, ModalStack, FilterBar } = Admin;

    Admin.MovementsModal = {
        ctrl: null,
        mode: 'list',
        currentMovementId: null,
        currentPage: 1,
        limit: 20,
        sortState: { sort: 'created_at', order: 'desc' },
        filters: { q: '', type: '', from: '', to: '' },
        filterKeys: ['q', 'type', 'from', 'to'],
        filtersOpen: false,

        TYPE_LABELS: {
            in: { label: 'Entrada', icon: 'fa-arrow-down', color: 'success' },
            out: { label: 'Saída', icon: 'fa-arrow-up', color: 'danger' },
            adjustment: { label: 'Ajuste', icon: 'fa-sliders-h', color: 'info' },
            return: { label: 'Devolução', icon: 'fa-undo', color: 'warning' },
        },

        init() {
            this.ctrl = {
                modal: document.getElementById('movementsModal'),
                body: document.getElementById('movementsBody'),
                closeBtn: document.getElementById('closeMovements'),
            };

            const { modal, closeBtn } = this.ctrl;
            if (!modal) return;

            closeBtn?.addEventListener('click', () => this.close());
            modal?.addEventListener('click', (e) => { if (e.target === modal) this.close(); });
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && modal?.classList.contains('active')) this.close();
            });

            document.getElementById('viewAllMovements')?.addEventListener('click', (e) => {
                e.stopPropagation();
                this.openFullList();
            });

            document.getElementById('recentMovementsList')?.addEventListener('click', (e) => {
                const item = e.target.closest('.movement-item');
                if (!item) return;
                const movementId = item.dataset.movementId;
                if (movementId) this.openDetail(movementId);
            });

            document.addEventListener('modalstack:change', () => this.updateBackVisibility());
        },

        updateBackVisibility() {
            const { modal, body } = this.ctrl;
            if (!modal || !modal.classList.contains('active')) return;

            const isTop = ModalStack.isTop('movements');
            const backBtn = body?.querySelector('.back-modal');
            if (backBtn) backBtn.classList.toggle('visible', isTop && this.mode === 'detail');
        },

        async openDetail(movementId) {
            this.mode = 'detail';
            this.currentMovementId = movementId;

            const { modal } = this.ctrl;
            if (!modal) return;

            if (!ModalStack.items.some((it) => it.name === 'movements')) {
                ModalStack.push('movements', modal);
            } else {
                ModalStack.items = ModalStack.items.filter((it) => it.name !== 'movements');
                ModalStack.push('movements', modal);
            }

            modal.classList.add('active');
            document.body.style.overflow = 'hidden';
            this.updateBackVisibility();

            const { body } = this.ctrl;
            body.innerHTML = '<div class="loading"><i class="fas fa-spinner fa-spin"></i><span>Carregando...</span></div>';

            try {
                const m = await API.get(`/inventory/movements/${movementId}`);
                this.renderDetail(m);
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

            if (!ModalStack.items.some((it) => it.name === 'movements')) {
                ModalStack.push('movements', modal);
            }

            modal.classList.add('active');
            document.body.style.overflow = 'hidden';
            this.updateBackVisibility();

            const { body } = this.ctrl;
            body.innerHTML = '<div class="loading"><i class="fas fa-spinner fa-spin"></i><span>Carregando...</span></div>';

            try {
                const params = new URLSearchParams({
                    page,
                    limit: this.limit,
                    sort: this.sortState.sort,
                    order: this.sortState.order,
                });
                if (this.filters.q) params.set('q', this.filters.q);
                if (this.filters.type) params.set('type', this.filters.type);
                if (this.filters.from) params.set('from', this.filters.from);
                if (this.filters.to) params.set('to', this.filters.to);

                const data = await API.get(`/inventory/movements?${params.toString()}`);
                this.renderList(data.movements, data.pagination);
            } catch (error) {
                console.error(error);
                body.innerHTML = '<div class="table-empty">Erro ao carregar movimentações</div>';
            }
        },

        renderDetail(m) {
            const { body } = this.ctrl;
            const typeInfo = this.TYPE_LABELS[m.movement_type] || this.TYPE_LABELS.adjustment;
            const valueSign = m.movement_type === 'in' || m.movement_type === 'return'
                ? `+${m.quantity}`
                : m.movement_type === 'out' ? `-${m.quantity}` : m.quantity;

            const refText = m.reference_type && m.reference_id ? `${m.reference_type} #${m.reference_id}` : '—';

            body.innerHTML = `
                <div class="detail-header">
                    <button class="back-modal" aria-label="Voltar" data-action="back"><i class="fas fa-arrow-left"></i></button>
                    <div class="detail-header-icon" style="background: var(--${typeInfo.color}-bg); color: var(--${typeInfo.color});"><i class="fas ${typeInfo.icon}"></i></div>
                    <div class="detail-header-info">
                        <h2>${typeInfo.label} ${valueSign} unidade(s)</h2>
                        <p>${Utils.escapeHtml(m.product_name)}</p>
                    </div>
                </div>

                <div class="detail-section">
                    <h3>📅 Data</h3>
                    <div class="detail-grid">
                        <div class="detail-item"><span class="detail-item-label">Quando</span><span class="detail-item-value">${Utils.formatDate(m.created_at)}</span></div>
                    </div>
                </div>

                <div class="detail-section">
                    <h3>📦 Estoque</h3>
                    <div class="detail-grid">
                        <div class="detail-item"><span class="detail-item-label">Quantidade anterior</span><span class="detail-item-value">${m.previous_quantity}</span></div>
                        <div class="detail-item"><span class="detail-item-label">Quantidade atual</span><span class="detail-item-value accent">${m.new_quantity}</span></div>
                        <div class="detail-item"><span class="detail-item-label">Variação</span><span class="detail-item-value">${valueSign}</span></div>
                    </div>
                </div>

                <div class="detail-section">
                    <h3>📝 Detalhes</h3>
                    <div class="detail-grid">
                        <div class="detail-item"><span class="detail-item-label">Motivo</span><span class="detail-item-value">${Utils.escapeHtml(m.reason || '—')}</span></div>
                        <div class="detail-item"><span class="detail-item-label">Referência</span><span class="detail-item-value">${Utils.escapeHtml(refText)}</span></div>
                        ${m.user_name ? `<div class="detail-item"><span class="detail-item-label">Registrado por</span><span class="detail-item-value">${Utils.escapeHtml(m.user_name)}</span></div>` : ''}
                    </div>
                    ${m.notes ? `<div class="detail-item" style="margin-top: 1rem;"><span class="detail-item-label">Observações</span><span class="detail-item-value">${Utils.escapeHtml(m.notes)}</span></div>` : ''}
                </div>

                <div class="detail-actions">
                    <button class="btn btn-secondary btn-sm" id="viewProductFromMovementBtn" type="button"><i class="fas fa-box"></i> Ver produto</button>
                </div>
            `;

            body.querySelector('[data-action="back"]')?.addEventListener('click', () => this.handleBack());

            body.querySelector('#viewProductFromMovementBtn')?.addEventListener('click', async () => {
                try {
                    const product = await API.get(`/products/admin/${m.product_id}`);
                    Admin.DetailModal.showProduct(product);
                } catch (err) {
                    Admin.Toast.error('Erro ao carregar produto');
                }
            });

            this.updateBackVisibility();
        },

        renderList(movements, pagination) {
            const { body } = this.ctrl;

            const itemsHtml = movements.length === 0
                ? '<div class="table-empty">Nenhuma movimentação encontrada.</div>'
                : movements.map((m) => {
                    const typeInfo = this.TYPE_LABELS[m.movement_type] || this.TYPE_LABELS.adjustment;
                    const valueSign = m.movement_type === 'in' || m.movement_type === 'return' ? '+' : '-';
                    return `
                        <div class="movement-item ${m.movement_type}" data-movement-id="${m.id}">
                            <div class="movement-icon ${m.movement_type}"><i class="fas ${typeInfo.icon}"></i></div>
                            <div class="movement-info">
                                <div class="movement-title">${Utils.escapeHtml(m.product_name)}</div>
                                <div class="movement-meta">${typeInfo.label} · ${Utils.formatDate(m.created_at)}</div>
                            </div>
                            <div class="movement-value ${m.movement_type}">${valueSign}${m.quantity}</div>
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
                    <input type="text" class="table-filter-input table-filter-input--md" data-filter="q" placeholder="Buscar produto/SKU..." value="${Utils.escapeHtml(this.filters.q)}">
                    <select class="table-filter-select" data-filter="type">
                        <option value="" ${!this.filters.type ? 'selected' : ''}>Tipo: Todos</option>
                        <option value="in" ${this.filters.type === 'in' ? 'selected' : ''}>Entrada</option>
                        <option value="out" ${this.filters.type === 'out' ? 'selected' : ''}>Saída</option>
                        <option value="adjustment" ${this.filters.type === 'adjustment' ? 'selected' : ''}>Ajuste</option>
                        <option value="return" ${this.filters.type === 'return' ? 'selected' : ''}>Devolução</option>
                    </select>
                </div>
                <div class="table-filters-row">
                    <input type="date" class="table-filter-input table-filter-input--date" data-filter="from" value="${Utils.escapeHtml(this.filters.from)}" title="A partir de">
                    <input type="date" class="table-filter-input table-filter-input--date" data-filter="to" value="${Utils.escapeHtml(this.filters.to)}" title="Até">
                </div>
                <div class="table-filters-row">
                    <div class="table-filter-actions">
                        <button class="table-filter-btn table-filter-btn--apply" data-action="apply"><i class="fas fa-search"></i> Aplicar</button>
                        <button class="table-filter-btn table-filter-btn--clear" data-action="clear"><i class="fas fa-times"></i> Limpar</button>
                    </div>
                </div>
            `;

            const activeCount = FilterBar.countActive(this.filters, this.filterKeys);
            const filtersHtml = FilterBar.render({ id: 'movements', activeCount, isOpen: this.filtersOpen, body: filterBody });

            body.innerHTML = `
                <div class="detail-header">
                    <button class="back-modal" aria-label="Voltar" data-action="back"><i class="fas fa-arrow-left"></i></button>
                    <div class="detail-header-icon" style="background: var(--info-bg); color: var(--info);"><i class="fas fa-history"></i></div>
                    <div class="detail-header-info">
                        <h2>Movimentações de Estoque</h2>
                        <p>${pagination.total} ${pagination.total === 1 ? 'registro' : 'registros'}</p>
                    </div>
                </div>
                ${filtersHtml}
                <div class="movement-list">${itemsHtml}</div>
                ${paginationHtml}
            `;

            FilterBar.bind(body, 'movements', this.filters, this.filterKeys);
            if (this.filtersOpen) {
                body.querySelector('[data-filters-toggle="movements"]')?.classList.add('open');
                body.querySelector('[data-filters-panel="movements"]')?.classList.add('open');
            }
            const toggle = body.querySelector('[data-filters-toggle="movements"]');
            toggle?.addEventListener('click', () => { this.filtersOpen = !this.filtersOpen; });

            body.querySelector('[data-action="back"]')?.addEventListener('click', () => this.handleBack());

            body.querySelectorAll('.movement-item').forEach((item) => {
                item.addEventListener('click', () => {
                    const id = item.dataset.movementId;
                    if (id) this.openDetail(id);
                });
            });

            body.querySelectorAll('button[data-page]').forEach((btn) => {
                btn.addEventListener('click', () => this.openFullList(parseInt(btn.dataset.page)));
            });

            body.querySelectorAll('[data-action="apply"]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    this.readFiltersFromBody(body);
                    this.openFullList(1);
                });
            });

            body.querySelectorAll('[data-action="clear"]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    this.filters = { q: '', type: '', from: '', to: '' };
                    this.openFullList(1);
                });
            });

            body.querySelectorAll('.table-filter-input').forEach((inp) => {
                inp.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        this.readFiltersFromBody(body);
                        this.openFullList(1);
                    }
                });
            });

            body.querySelectorAll('.table-filter-select').forEach((sel) => {
                sel.addEventListener('change', () => {
                    this.readFiltersFromBody(body);
                    this.openFullList(1);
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
            this.filters.type = getVal('type');
            this.filters.from = getVal('from');
            this.filters.to = getVal('to');
        },

        handleBack() {
            if (this.mode === 'detail') {
                this.openFullList();
                ModalStack.items = ModalStack.items.filter((it) => it.name !== 'movements');
                ModalStack.push('movements', this.ctrl.modal);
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
            ModalStack.closeFrom('movements');
            if (modal) modal.classList.remove('active');
            document.body.style.overflow = '';
        },
    };
})();