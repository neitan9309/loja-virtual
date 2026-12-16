// ======================================================
// public/admin/js/modules/qna.js
// Perguntas e Respostas (admin): listagem, filtros, responder, excluir
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado');

    const { API, Utils, Toast } = Admin;

    Admin.QnAPage = {
        filters: { q: '', status: 'all' },
        allQuestions: [],
        currentPage: 1,
        itemsPerPage: 20,

        init() {
            this.bindFilters();
            this.bindRefresh();
            this.bindPagination();
            this.load();
        },

        bindFilters() {
            const toggle = document.getElementById('qnaFiltersToggle');
            const panel = document.getElementById('qnaFiltersPanel');
            const searchInput = document.getElementById('qnaSearch');
            const statusSelect = document.getElementById('qnaStatusFilter');
            const clearBtn = document.getElementById('clearQnaFilters');

            toggle?.addEventListener('click', () => {
                const isOpen = toggle.classList.toggle('open');
                panel.classList.toggle('open', isOpen);
            });

            let debounceTimer;
            searchInput?.addEventListener('input', (e) => {
                clearTimeout(debounceTimer);
                debounceTimer = setTimeout(() => {
                    this.filters.q = e.target.value.trim().toLowerCase();
                    this.currentPage = 1;
                    this.render();
                    this.updateBadge();
                }, 300);
            });

            statusSelect?.addEventListener('change', (e) => {
                this.filters.status = e.target.value;
                this.currentPage = 1;
                this.render();
                this.updateBadge();
            });

            clearBtn?.addEventListener('click', () => {
                this.filters = { q: '', status: 'all' };
                if (searchInput) searchInput.value = '';
                if (statusSelect) statusSelect.value = 'all';
                this.currentPage = 1;
                this.render();
                this.updateBadge();
            });
        },

        updateBadge() {
            const badge = document.getElementById('qnaFiltersBadge');
            if (!badge) return;

            let count = 0;
            if (this.filters.q) count++;
            if (this.filters.status !== 'all') count++;

            if (count > 0) {
                badge.textContent = count;
                badge.style.display = '';
            } else {
                badge.style.display = 'none';
            }
        },

        bindRefresh() {
            const btn = document.getElementById('refreshQna');
            if (btn && !btn.dataset.bound) {
                btn.dataset.bound = 'true';
                btn.addEventListener('click', async () => {
                    btn.classList.add('loading');
                    await this.load();
                    btn.classList.remove('loading');
                    Toast.info('Perguntas atualizadas');
                });
            }
        },

        bindPagination() {
            const container = document.getElementById('qnaPagination');
            if (container && !container.dataset.bound) {
                container.dataset.bound = 'true';
                container.addEventListener('click', (e) => {
                    const btn = e.target.closest('button[data-page]');
                    if (!btn || btn.disabled) return;
                    this.currentPage = parseInt(btn.dataset.page);
                    this.render();
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                });
            }
        },

        async load() {
            const container = document.getElementById('qnaListContainer');
            if (!container) return;

            container.innerHTML = '<div class="loading"><i class="fas fa-spinner fa-spin"></i> Carregando...</div>';

            try {
                const questions = await API.get('/qna/admin/list');
                this.allQuestions = questions || [];
                await this.render();
            } catch (error) {
                console.error(error);
                container.innerHTML = '<div class="table-empty">Erro ao carregar perguntas.</div>';
            }
        },

        async render() {
            const container = document.getElementById('qnaListContainer');
            const hint = document.getElementById('qnaCountHint');
            const paginationContainer = document.getElementById('qnaPagination');

            const filtered = this.allQuestions.filter((q) => {
                if (this.filters.q) {
                    const searchStr = `${q.user_name || ''} ${q.product_name || ''} ${q.question || ''}`.toLowerCase();
                    if (!searchStr.includes(this.filters.q)) return false;
                }
                if (this.filters.status === 'answered' && !q.is_answered) return false;
                if (this.filters.status === 'unanswered' && q.is_answered) return false;
                return true;
            });

            if (hint) hint.textContent = `${filtered.length} pergunta(s)`;

            if (filtered.length === 0) {
                container.innerHTML = '<div class="table-empty">Nenhuma pergunta encontrada com os filtros atuais.</div>';
                if (paginationContainer) paginationContainer.innerHTML = '';
                return;
            }

            const totalPages = Math.ceil(filtered.length / this.itemsPerPage);
            if (this.currentPage > totalPages) this.currentPage = totalPages;
            const start = (this.currentPage - 1) * this.itemsPerPage;
            const pageItems = filtered.slice(start, start + this.itemsPerPage);

            const questionsWithAnswers = await Promise.all(pageItems.map(async (q) => {
                if (q.is_answered) {
                    try {
                        const detail = await API.get(`/qna/admin/${q.id}`);
                        q.answers = detail.answers || [];
                    } catch (err) {
                        q.answers = [];
                    }
                } else {
                    q.answers = [];
                }
                return q;
            }));

            container.innerHTML = questionsWithAnswers.map((q) => `
                <div class="card" style="margin-bottom: 1rem; border-left: 4px solid ${q.is_answered ? 'var(--success)' : 'var(--warning)'};">
                    <div class="card-body">
                        <div style="display: flex; justify-content: space-between; align-items: flex-start;">
                            <div>
                                <strong>${Utils.escapeHtml(q.product_name)}</strong>
                                <span style="font-size: 0.8rem; color: var(--gray-500); margin-left: 0.5rem;">
                                    por ${Utils.escapeHtml(q.user_name)} em ${Utils.formatDate(q.created_at)}
                                </span>
                            </div>
                            <button class="btn-icon btn-delete-qna" data-id="${q.id}" title="Excluir"><i class="fas fa-trash-alt"></i></button>
                        </div>
                        <div style="margin: 1rem 0; padding: 1rem; background: var(--gray-50); border-radius: 8px;">${Utils.escapeHtml(q.question)}</div>
                        ${q.is_answered ? `
                            <div style="color: var(--success); font-size: 0.9rem; margin-bottom: 0.5rem;"><i class="fas fa-check-circle"></i> Respondida</div>
                            ${(q.answers || []).map((a) => `
                                <div class="detail-item" style="margin-top: 0.5rem; background: #fff; padding: 0.75rem; border-radius: 6px; border-left: 3px solid var(--accent);">
                                    <div style="font-size: 0.85rem; color: var(--gray-700);">${Utils.escapeHtml(a.answer)}</div>
                                    <div style="font-size: 0.7rem; color: var(--gray-400); margin-top: 0.25rem;">Respondido em ${Utils.formatDate(a.created_at)}</div>
                                </div>
                            `).join('')}
                        ` : `
                            <div style="margin-top: 1rem;">
                                <textarea id="answer-${q.id}" rows="3" placeholder="Digite sua resposta..." style="width: 100%; padding: 0.5rem; border-radius: 4px; border: 1px solid var(--gray-300);"></textarea>
                                <button class="btn btn-primary btn-answer-qna" data-id="${q.id}" style="margin-top: 0.5rem;"><i class="fas fa-reply"></i> Responder</button>
                            </div>
                        `}
                    </div>
                </div>
            `).join('');

            container.querySelectorAll('.btn-answer-qna').forEach((btn) => {
                btn.addEventListener('click', () => this.answerQuestion(btn.dataset.id));
            });

            container.querySelectorAll('.btn-delete-qna').forEach((btn) => {
                btn.addEventListener('click', () => this.deleteQuestion(btn.dataset.id));
            });

            this.renderPagination(paginationContainer, totalPages);
        },

        renderPagination(container, totalPages) {
            if (!container) return;
            if (totalPages <= 1) {
                container.innerHTML = '';
                return;
            }

            const page = this.currentPage;
            const buttons = [];
            buttons.push(`<button ${page === 1 ? 'disabled' : ''} data-page="${page - 1}">«</button>`);

            const start = Math.max(1, page - 2);
            const end = Math.min(totalPages, page + 2);

            if (start > 1) {
                buttons.push(`<button data-page="1">1</button>`);
                if (start > 2) buttons.push('<span style="padding: 0 .5rem; color: var(--gray-400);">...</span>');
            }
            for (let i = start; i <= end; i++) {
                buttons.push(`<button class="${i === page ? 'active' : ''}" data-page="${i}">${i}</button>`);
            }
            if (end < totalPages) {
                if (end < totalPages - 1) buttons.push('<span style="padding: 0 .5rem; color: var(--gray-400);">...</span>');
                buttons.push(`<button data-page="${totalPages}">${totalPages}</button>`);
            }

            buttons.push(`<button ${page === totalPages ? 'disabled' : ''} data-page="${page + 1}">»</button>`);
            container.innerHTML = buttons.join('');
        },

        async answerQuestion(id) {
            const answer = document.getElementById(`answer-${id}`).value.trim();
            if (!answer) return Toast.warning('Digite uma resposta');
            try {
                await API.post(`/qna/admin/${id}/answer`, { answer });
                Toast.success('Resposta enviada!');
                await this.load();
            } catch (error) {
                Toast.error('Erro ao responder');
            }
        },

        async deleteQuestion(id) {
            if (!confirm('Excluir esta pergunta e todas as suas respostas?')) return;
            try {
                await API.delete(`/qna/admin/question/${id}`);
                Toast.success('Pergunta removida');
                await this.load();
            } catch (error) {
                Toast.error('Erro ao remover pergunta');
            }
        },
    };
})();