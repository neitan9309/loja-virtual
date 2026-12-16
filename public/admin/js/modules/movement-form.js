// ======================================================
// public/admin/js/modules/movement-form.js
// Registro de movimentação + recentes (usa ProductPicker e MovementsModal)
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado');

    const { API, Utils, Toast, SortableTable } = Admin;

    Admin.MovementForm = {
        sortState: { sort: 'created_at', order: 'desc' },

        async init() {
            const form = document.getElementById('movementForm');
            if (!form) return;

            const display = document.getElementById('movProductDisplay');
            if (display) {
                display.addEventListener('click', (e) => {
                    if (e.target.closest('.product-picker-btn')) return;
                    this.openProductPicker();
                });

                display.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        if (e.target.closest('.product-picker-btn')) return;
                        this.openProductPicker();
                    }
                });
            }

            const selectBtn = document.getElementById('movSelectProductBtn');
            if (selectBtn) {
                selectBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    this.openProductPicker();
                });
            }

            form.addEventListener('submit', (e) => this.handleSubmit(e));
            document.getElementById('refreshRecentMovements')?.addEventListener('click', () => this.loadRecentMovements());
        },

        openProductPicker() {
            Admin.ProductPicker.openSelectMode((product) => {
                document.getElementById('movProduct').value = product.id;
                document.getElementById('movProductName').textContent = product.name;
                document.getElementById('movProductDisplay').classList.add('selected');
                document.getElementById('movProductStock').innerHTML =
                    `Estoque atual: <strong>${product.stock_quantity}</strong> unidade(s)`;
            });
        },

        async handleSubmit(e) {
            e.preventDefault();
            const form = e.target;
            const btn = document.getElementById('submitMovement');
            const originalText = btn.innerHTML;
            btn.disabled = true;
            btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Registrando...';

            try {
                const formData = new FormData(form);
                const productId = parseInt(formData.get('product_id'));

                if (!productId) {
                    Toast.error('Selecione um produto primeiro');
                    btn.disabled = false;
                    btn.innerHTML = originalText;
                    return;
                }

                const inventoryList = await API.get(`/inventory/product/${productId}`);

                if (!inventoryList || inventoryList.length === 0) {
                    await API.post('/inventory', { product_id: productId, quantity: 0, min_quantity: 5 });
                    const newList = await API.get(`/inventory/product/${productId}`);
                    if (!newList || newList.length === 0) throw new Error('Não foi possível criar estoque');
                    return this.registerMovement(newList[0].id, formData, btn, originalText);
                }
                await this.registerMovement(inventoryList[0].id, formData, btn, originalText);
            } catch (error) {
                Toast.error(error.message || 'Erro ao registrar movimentação');
                btn.disabled = false;
                btn.innerHTML = originalText;
            }
        },

        async registerMovement(inventoryId, formData, btn, originalText) {
            try {
                const data = {
                    movement_type: formData.get('movement_type'),
                    quantity: parseInt(formData.get('quantity')),
                    reason: formData.get('reason') || null,
                    reference_type: formData.get('reference_type') || null,
                    reference_id: formData.get('reference_id') ? parseInt(formData.get('reference_id')) : null,
                    notes: formData.get('notes') || null,
                };

                await API.post(`/inventory/${inventoryId}/movement`, data);
                const typeLabel = { in: 'Entrada', out: 'Saída', adjustment: 'Ajuste', return: 'Devolução' }[data.movement_type];
                Toast.success(`${typeLabel} de ${data.quantity} unidade(s) registrada!`);

                document.getElementById('movementForm').reset();
                document.getElementById('movProduct').value = '';
                document.getElementById('movProductName').textContent = 'Nenhum produto selecionado';
                document.getElementById('movProductDisplay').classList.remove('selected');
                document.getElementById('movProductStock').textContent = '';

                await this.loadRecentMovements();
            } catch (error) {
                Toast.error(error.message || 'Erro ao registrar movimentação');
            } finally {
                btn.disabled = false;
                btn.innerHTML = originalText;
            }
        },

        async loadRecentMovements() {
            const tbody = document.querySelector('#recentMovementsTable tbody');
            if (!tbody) return;
            tbody.innerHTML = '<tr><td colspan="7" class="table-empty">Carregando...</td></tr>';

            try {
                const params = new URLSearchParams({
                    page: 1,
                    limit: 15,
                    sort: 'created_at',
                    order: 'desc',
                });

                const data = await API.get(`/inventory/movements?${params.toString()}`);
                const movements = data.movements || [];

                if (movements.length === 0) {
                    tbody.innerHTML = '<tr><td colspan="7" class="table-empty">Nenhuma movimentação registrada.</td></tr>';
                    return;
                }

                tbody.innerHTML = movements.map((m) => {
                    const typeLabel = { in: 'Entrada', out: 'Saída', adjustment: 'Ajuste', return: 'Devolução' }[m.movement_type] || m.movement_type;
                    return `
                        <tr data-movement-id="${m.id}">
                            <td>${Utils.formatDate(m.created_at)}</td>
                            <td>${Utils.escapeHtml(m.product_name)}</td>
                            <td><span class="badge badge-${m.movement_type}">${typeLabel}</span></td>
                            <td>${m.quantity}</td>
                            <td>${m.previous_quantity}</td>
                            <td><strong>${m.new_quantity}</strong></td>
                            <td>${Utils.escapeHtml(m.reason || '—')}</td>
                        </tr>
                    `;
                }).join('');

                tbody.querySelectorAll('tr[data-movement-id]').forEach((row) => {
                    row.addEventListener('click', () => {
                        Admin.MovementsModal.openDetail(row.dataset.movementId);
                    });
                });
            } catch (error) {
                console.error(error);
                tbody.innerHTML = '<tr><td colspan="7" class="table-empty">Erro ao carregar movimentações.</td></tr>';
            }
        },
    };
})();