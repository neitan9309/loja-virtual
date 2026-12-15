// ======================================================
// ADMIN.JS - Painel administrativo (Parte 1 de 2)
// ======================================================
(function () {
    'use strict';

    const CONFIG = {
        api: { baseUrl: '/api' },
        lowStockThreshold: 10,
        recentLimit: 5,
        searchLimit: 20,
        modalZBase: 3000,
        modalZStep: 10,
    };

    const AdminAuth = {
        TOKEN_KEY: 'luxury_admin_token',
        USER_KEY: 'luxury_admin_user',
        getToken() { return localStorage.getItem(this.TOKEN_KEY); },
        getUser() {
            try { return JSON.parse(localStorage.getItem(this.USER_KEY) || 'null'); } 
            catch { return null; }
        },
        save(token, user) {
            localStorage.setItem(this.TOKEN_KEY, token);
            localStorage.setItem(this.USER_KEY, JSON.stringify(user));
        },
        clear() {
            localStorage.removeItem(this.TOKEN_KEY);
            localStorage.removeItem(this.USER_KEY);
        },
        requireAuth() {
            if (!this.getToken()) {
                window.location.replace('/admin/login');
                return false;
            }
            return true;
        },
        handleAuthError(status) {
            if (status === 401) {
                this.clear();
                sessionStorage.setItem('luxury_admin_flash', 'Sua sessão expirou. Faça login novamente.');
                window.location.replace('/admin/login');
                return true;
            }
            return false;
        },
        async logout() {
            const token = this.getToken();
            try {
                if (token) {
                    await fetch('/api/auth/logout', {
                        method: 'POST',
                        headers: { Authorization: `Bearer ${token}` },
                    });
                }
            } catch { /* ignora */ }
            this.clear();
            window.location.replace('/admin/login');
        },
    };

    const Utils = {
        formatPrice(value) {
            if (value === null || value === undefined) return 'R$ 0,00';
            return `R$ ${parseFloat(value).toFixed(2).replace('.', ',')}`;
        },
        formatDate(dateString) {
            if (!dateString) return '—';
            const date = new Date(dateString);
            return date.toLocaleDateString('pt-BR', {
                day: '2-digit', month: '2-digit', year: 'numeric',
                hour: '2-digit', minute: '2-digit',
            });
        },
        formatDateShort(dateString) {
            if (!dateString) return '—';
            const date = new Date(dateString);
            return date.toLocaleDateString('pt-BR', {
                day: '2-digit', month: '2-digit', year: 'numeric',
            });
        },
        toInputDate(dateString) {
            if (!dateString) return '';
            const date = new Date(dateString);
            if (isNaN(date.getTime())) return '';
            return date.toISOString().split('T')[0];
        },
        escapeHtml(text) {
            const div = document.createElement('div');
            div.textContent = text || '';
            return div.innerHTML;
        },
        escapeAttr(text) {
            if (text === null || text === undefined) return '';
            return String(text).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        },
        buildCategoryBreadcrumb(product, separator = ' › ') {
            if (product.category_path && Array.isArray(product.category_path) && product.category_path.length > 0) {
                const sorted = [...product.category_path].sort((a, b) => a.level - b.level);
                return sorted.map((c) => Utils.escapeHtml(c.name)).join(separator);
            }
            return Utils.escapeHtml(product.category_name || '—');
        },
    };

    const Toast = {
        container: null,
        init() { this.container = document.getElementById('toastContainer'); },
        show(message, type = 'info', duration = 3500) {
            if (!this.container) this.init();
            const icons = { success: 'fa-check-circle', error: 'fa-times-circle', warning: 'fa-exclamation-triangle', info: 'fa-info-circle' };
            const toast = document.createElement('div');
            toast.className = `toast ${type}`;
            toast.innerHTML = `<div class="toast-icon"><i class="fas ${icons[type] || icons.info}"></i></div><div class="toast-message">${Utils.escapeHtml(message)}</div>`;
            this.container.appendChild(toast);
            setTimeout(() => { toast.classList.add('hiding'); setTimeout(() => toast.remove(), 300); }, duration);
        },
        success(msg) { this.show(msg, 'success'); },
        error(msg) { this.show(msg, 'error'); },
        warning(msg) { this.show(msg, 'warning'); },
        info(msg) { this.show(msg, 'info'); },
    };

    const API = {
        async request(path, options = {}) {
            const url = `${CONFIG.api.baseUrl}${path}`;
            const token = AdminAuth.getToken();
            const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
            if (token) headers['Authorization'] = `Bearer ${token}`;
            const response = await fetch(url, { ...options, headers });
            if (response.status === 401) { AdminAuth.handleAuthError(401); throw new Error('Sessão expirada'); }
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                const error = new Error(data.error || `Erro HTTP ${response.status}`);
                error.status = response.status; error.data = data; throw error;
            }
            return data;
        },
        get(path) { return this.request(path); },
        post(path, body) { return this.request(path, { method: 'POST', body: JSON.stringify(body) }); },
        put(path, body) { return this.request(path, { method: 'PUT', body: JSON.stringify(body) }); },
        patch(path, body) { return this.request(path, { method: 'PATCH', body: JSON.stringify(body) }); },
        delete(path) { return this.request(path, { method: 'DELETE' }); },
    };

    const Uploader = {
        async upload(file) {
            const formData = new FormData();
            formData.append('image', file);
            const token = AdminAuth.getToken();
            const headers = {};
            if (token) headers['Authorization'] = `Bearer ${token}`;
            const response = await fetch(`${CONFIG.api.baseUrl}/upload`, { method: 'POST', headers, body: formData });
            if (response.status === 401) { AdminAuth.handleAuthError(401); throw new Error('Sessão expirada'); }
            const data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(data.error || 'Erro no upload');
            return data.url;
        },
    };

    const ModalStack = {
        items: [],
        push(name, element) { this.items = this.items.filter((it) => it.name !== name); this.items.push({ name, element }); this.reflow(); document.dispatchEvent(new CustomEvent('modalstack:change')); },
        pop() { const item = this.items.pop(); this.reflow(); document.dispatchEvent(new CustomEvent('modalstack:change')); return item; },
        back() { if (this.items.length < 2) { this.items = []; this.reflow(); document.dispatchEvent(new CustomEvent('modalstack:change')); return null; } this.items.pop(); this.reflow(); document.dispatchEvent(new CustomEvent('modalstack:change')); return this.top()?.name || null; },
        closeFrom(name) { const idx = this.items.findIndex((it) => it.name === name); if (idx < 0) { this.items = []; } else { this.items = this.items.slice(0, idx); } this.reflow(); document.dispatchEvent(new CustomEvent('modalstack:change')); },
        remove(name) { this.items = this.items.filter((it) => it.name !== name); this.reflow(); document.dispatchEvent(new CustomEvent('modalstack:change')); },
        reflow() { this.items.forEach((item, idx) => { if (item.element) { item.element.style.zIndex = String(CONFIG.modalZBase + idx * CONFIG.modalZStep); } }); },
        top() { return this.items[this.items.length - 1] || null; },
        size() { return this.items.length; },
        isTop(name) { return this.top()?.name === name; },
    };

    const SortableTable = {
        apply(table, state, onSort) {
            if (!table) return;
            const thead = table.querySelector('thead');
            if (!thead) return;
            const ths = thead.querySelectorAll('th[data-sort]');
            ths.forEach((th) => {
                const key = th.dataset.sort;
                if (!key) return;
                th.classList.add('sortable');
                if (th.dataset.sortBound === 'true') return;
                th.dataset.sortBound = 'true';
                th.addEventListener('click', () => {
                    if (state.sort === key) { state.order = state.order === 'asc' ? 'desc' : 'asc'; }
                    else { state.sort = key; state.order = 'asc'; }
                    ths.forEach((other) => {
                        other.classList.remove('sort-asc', 'sort-desc');
                        if (other.dataset.sort === state.sort) { other.classList.add(state.order === 'asc' ? 'sort-asc' : 'sort-desc'); }
                    });
                    if (typeof onSort === 'function') onSort(state);
                });
            });
            ths.forEach((th) => {
                th.classList.remove('sort-asc', 'sort-desc');
                if (th.dataset.sort === state.sort) { th.classList.add(state.order === 'asc' ? 'sort-asc' : 'sort-desc'); }
            });
        },
    };

    const TableLoader = {
        start(container) { if (!container) return; container.classList.add('loading-overlay', 'is-loading'); },
        stop(container) { if (!container) return; container.classList.remove('is-loading'); setTimeout(() => { if (!container.classList.contains('is-loading')) { container.classList.remove('loading-overlay'); } }, 200); },
    };

    const FilterBar = {
        render({ id, activeCount = 0, isOpen = false, body = '' }) {
            const badge = activeCount > 0 ? `<span class="table-filters-badge">${activeCount}</span>` : '';
            const openClass = isOpen ? 'open' : '';
            const panelOpenClass = isOpen ? 'open' : '';
            return `
                <button type="button" class="table-filters-toggle ${openClass}" data-filters-toggle="${id}">
                    <span><i class="fas fa-filter"></i> Filtros</span>
                    ${badge}
                    <i class="fas fa-chevron-down table-filters-arrow"></i>
                </button>
                <div class="table-filters-panel ${panelOpenClass}" data-filters-panel="${id}">${body}</div>
            `;
        },
        bind(root, id, state, filterKeys, defaults = {}) {
            if (!root) return;
            const toggle = root.querySelector(`[data-filters-toggle="${id}"]`);
            const panel = root.querySelector(`[data-filters-panel="${id}"]`);
            const badge = toggle?.querySelector('.table-filters-badge');
            if (toggle && panel) {
                toggle.addEventListener('click', () => {
                    const isOpen = toggle.classList.toggle('open');
                    panel.classList.toggle('open', isOpen);
                });
            }
            const refreshBadge = () => {
                if (!badge) return;
                const count = this.countActive(state, filterKeys, defaults);
                if (count > 0) { badge.textContent = count; badge.style.display = ''; }
                else { badge.textContent = '0'; badge.style.display = 'none'; }
            };
            root._refreshFilterBadge = refreshBadge;
            refreshBadge();
            return refreshBadge;
        },
        countActive(state, keys, defaults = {}) {
            let count = 0;
            keys.forEach((k) => {
                const val = state[k];
                const def = defaults[k];
                if (val === undefined || val === null || val === '') return;
                if (def !== undefined && val === def) return;
                count++;
            });
            return count;
        },
    };

    const DetailModal = {
        ctrl: null,
        init() {
            this.ctrl = {
                modal: document.getElementById('detailModal'),
                body: document.getElementById('detailBody'),
                closeBtn: document.getElementById('closeDetailModal'),
                loading: document.getElementById('detailLoading'),
            };
            const { modal, closeBtn } = this.ctrl;
            closeBtn?.addEventListener('click', () => this.close());
            modal?.addEventListener('click', (e) => { if (e.target === modal) this.close(); });
            document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && modal?.classList.contains('active')) this.close(); });
            document.addEventListener('modalstack:change', () => this.updateBackVisibility());
        },
        updateBackVisibility() {
            const { modal } = this.ctrl;
            if (!modal || !modal.classList.contains('active')) return;
            const isTop = ModalStack.isTop('detail');
            const hasParent = ModalStack.size() > 1;
            const backBtn = this.ctrl.body?.querySelector('.back-modal');
            if (backBtn) { backBtn.classList.toggle('visible', isTop && hasParent); }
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
            if (ModalStack.size() > 0) { document.body.style.overflow = 'hidden'; }
            else { document.body.style.overflow = ''; }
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
            if (body) { body.style.display = 'block'; body.innerHTML = html; }
        },
        showProduct(product) {
            this.open();
            const { loading, body } = this.ctrl;
            if (loading) loading.style.display = 'flex';
            if (body) { body.style.display = 'none'; body.innerHTML = ''; }
            setTimeout(() => {
                const html = `
                    <div class="detail-header">
                        <button class="back-modal" aria-label="Voltar" data-action="back"><i class="fas fa-arrow-left"></i></button>
                        <div class="detail-header-icon"><i class="fas fa-box"></i></div>
                        <div class="detail-header-info"><h2>${Utils.escapeHtml(product.name)}</h2><p>SKU: ${Utils.escapeHtml(product.sku)} · ID #${product.id}</p></div>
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
                body.querySelector('[data-action="back"]')?.addEventListener('click', () => { this.handleBack(); });
                this.updateBackVisibility();
            }, 250);
        },
        handleBack() { ModalStack.back(); this._deactivate(); },
    };

    const Navigation = {
        SECTION_SLUGS: {
            'section-dashboard': 'inicio', 'section-orders': 'pedidos', 'section-coupons': 'cupons',
            'section-metrics': 'metricas', 'section-register-product': 'registrar-produto',
            'section-register-movement': 'registrar-movimentacao', 'section-edit-product': 'alterar-produto',
        },
        SLUG_SECTIONS: null,
        init() {
            this.SLUG_SECTIONS = {};
            Object.entries(this.SECTION_SLUGS).forEach(([section, slug]) => { this.SLUG_SECTIONS[slug] = section; });
            document.querySelectorAll('.nav-item[data-target], .nav-subitem[data-target]').forEach((btn) => {
                if (btn.dataset.navBound === 'true') return;
                btn.dataset.navBound = 'true';
                btn.addEventListener('click', () => {
                    const targetId = btn.dataset.target;
                    if (targetId) this.goTo(targetId, btn);
                });
            });
            const parentBtn = document.querySelector('.nav-item-parent');
            if (parentBtn && parentBtn.dataset.toggleBound !== 'true') {
                parentBtn.dataset.toggleBound = 'true';
                parentBtn.addEventListener('click', (e) => {
                    e.preventDefault(); e.stopPropagation();
                    const group = parentBtn.closest('.nav-group');
                    if (!group) return;
                    group.classList.toggle('open');
                    parentBtn.setAttribute('aria-expanded', group.classList.contains('open'));
                });
            }
            const mobileToggle = document.getElementById('mobileToggle');
            const sidebar = document.getElementById('sidebar');
            const overlay = document.getElementById('sidebarOverlay');
            const openSidebar = () => { sidebar.classList.add('open'); overlay.classList.add('active'); document.body.classList.add('sidebar-open'); };
            const closeSidebar = () => { sidebar.classList.remove('open'); overlay.classList.remove('active'); document.body.classList.remove('sidebar-open'); };
            mobileToggle?.addEventListener('click', () => { if (sidebar.classList.contains('open')) { closeSidebar(); } else { openSidebar(); } });
            overlay?.addEventListener('click', closeSidebar);
            document.querySelectorAll('.nav-item[data-target], .nav-subitem[data-target]').forEach((btn) => {
                if (btn.dataset.closeBound === 'true') return;
                btn.dataset.closeBound = 'true';
                btn.addEventListener('click', () => { if (window.innerWidth <= 768) { closeSidebar(); } });
            });
            this.restoreFromHash();
            if (!this._hashBound) {
                this._hashBound = true;
                window.addEventListener('hashchange', () => {
                    const slug = this.currentSlug();
                    const sectionId = this.SLUG_SECTIONS[slug];
                    if (sectionId) { this.goTo(sectionId, null, { updateHash: false }); }
                });
            }
        },
        currentSlug() { const hash = window.location.hash || ''; return hash.replace(/^#\/?/, ''); },
        restoreFromHash() {
            const slug = this.currentSlug();
            const sectionId = this.SLUG_SECTIONS[slug];
            if (sectionId) { this.goTo(sectionId, null, { updateHash: false }); }
            else { this.setHash('section-dashboard', true); }
        },
        setHash(sectionId, replace = false) {
            const slug = this.SECTION_SLUGS[sectionId];
            if (!slug) return;
            const newHash = `#/${slug}`;
            if (window.location.hash === newHash) return;
            if (replace) { window.history.replaceState(null, '', newHash); }
            else { window.location.hash = newHash; }
        },
        goTo(sectionId, btnElement, options = {}) {
            const { updateHash = true } = options;
            document.querySelectorAll('.section').forEach((s) => s.classList.remove('active'));
            const target = document.getElementById(sectionId);
            if (target) target.classList.add('active');
            document.querySelectorAll('.nav-item, .nav-subitem').forEach((b) => b.classList.remove('active'));
            let activeBtn = btnElement;
            if (!activeBtn) { activeBtn = document.querySelector(`.nav-item[data-target="${sectionId}"], .nav-subitem[data-target="${sectionId}"]`); }
            if (activeBtn) activeBtn.classList.add('active');
            if (activeBtn && activeBtn.classList.contains('nav-subitem')) {
                const group = activeBtn.closest('.nav-group');
                if (group) {
                    group.classList.add('open');
                    const parentBtn = group.querySelector('.nav-item-parent');
                    if (parentBtn) parentBtn.setAttribute('aria-expanded', 'true');
                }
            }
            if (updateHash) { this.setHash(sectionId); }
            window.scrollTo({ top: 0, behavior: 'smooth' });
            this.loadSectionData(sectionId);
        },
        loadSectionData(sectionId) {
            switch (sectionId) {
                case 'section-dashboard': Dashboard.loadAll(); break;
                case 'section-orders': OrdersPage.init(); break;
                case 'section-coupons': CouponsPage.init(); break;
                case 'section-metrics': MetricsPage.init(); break;
                case 'section-register-product': ProductForm.loadRecentProducts(); break;
                case 'section-register-movement': MovementForm.loadRecentMovements(); break;
                case 'section-edit-product': EditProduct.onEnter(); break;
                case 'section-reviews': ReviewsPage.init(); break;
                case 'section-qna': QnAPage.init(); break;
                case 'section-banners': BannersPage.init(); break;
                case 'section-clients': ClientsPage.init(); break;
            }
        },
    };

    const Dashboard = {
        async loadAll() { await Promise.all([this.loadKPIs(), this.loadTopProducts(), this.loadRecentMovements()]); },
        async loadKPIs() {
            try {
                const [total, inStock, lowStock, outOfStock] = await Promise.all([
                    API.get('/products/admin/stats?type=total&limit=1'),
                    API.get('/products/admin/stats?type=in_stock&limit=1'),
                    API.get('/products/admin/stats?type=low_stock&limit=1'),
                    API.get('/products/admin/stats?type=out_of_stock&limit=1'),
                ]);
                document.getElementById('kpiTotalProducts').textContent = total.pagination.total;
                document.getElementById('kpiTotalStock').textContent = (inStock.summary.total_items || 0).toLocaleString('pt-BR');
                document.getElementById('kpiLowStock').textContent = lowStock.pagination.total;
                document.getElementById('kpiOutOfStock').textContent = outOfStock.pagination.total;
            } catch (error) { console.error('Erro ao carregar KPIs:', error); Toast.error('Erro ao carregar indicadores'); }
        },
        async loadTopProducts() {
            const container = document.getElementById('topProductsList');
            if (!container) return;
            container.innerHTML = '<div class="loading"><i class="fas fa-spinner fa-spin"></i><span>Carregando...</span></div>';
            try {
                const data = await API.get('/products/admin/top-sellers?limit=5');
                const products = data.products || [];
                if (products.length === 0) { container.innerHTML = '<p class="table-empty">Nenhum produto vendido ainda.</p>'; return; }
                container.innerHTML = `<div class="ranking-list">${products.map((p, i) => {
                    const positionClass = i === 0 ? 'gold' : i === 1 ? 'silver' : i === 2 ? 'bronze' : '';
                    return `<div class="ranking-item" data-product-id="${p.id}"><div class="ranking-position ${positionClass}">${i + 1}</div><div class="ranking-info"><div class="ranking-name">${Utils.escapeHtml(p.name)}</div><div class="ranking-meta">${Utils.buildCategoryBreadcrumb(p)} · ${p.sales_count || 0} vendas</div></div><div class="ranking-value">${Utils.formatPrice(p.price)}</div></div>`;
                }).join('')}</div>`;
            } catch (error) { console.error(error); container.innerHTML = '<p class="table-empty">Erro ao carregar ranking.</p>'; }
        },
        async loadRecentMovements() {
            const container = document.getElementById('recentMovementsList');
            if (!container) return;
            container.innerHTML = '<div class="loading"><i class="fas fa-spinner fa-spin"></i><span>Carregando...</span></div>';
            try {
                const movements = await API.get(`/inventory/movements/recent?limit=${CONFIG.recentLimit}`);
                if (!movements || movements.length === 0) { container.innerHTML = '<p class="table-empty">Nenhuma movimentação registrada ainda.</p>'; return; }
                const iconMap = { in: 'fa-arrow-down', out: 'fa-arrow-up', adjustment: 'fa-sliders-h', return: 'fa-undo' };
                container.innerHTML = `<div class="movement-list">${movements.map((m) => {
                    const type = m.movement_type || 'adjustment';
                    const typeLabel = { in: 'Entrada', out: 'Saída', adjustment: 'Ajuste', return: 'Devolução' }[type] || type;
                    const valueSign = type === 'in' || type === 'return' ? '+' : type === 'out' ? '-' : '';
                    return `<div class="movement-item ${type}" data-movement-id="${m.id}"><div class="movement-icon ${type}"><i class="fas ${iconMap[type]}"></i></div><div class="movement-info"><div class="movement-title">${Utils.escapeHtml(m.product_name)}</div><div class="movement-meta">${typeLabel} · ${Utils.formatDate(m.created_at)}</div></div><div class="movement-value ${type}">${valueSign}${m.quantity}</div></div>`;
                }).join('')}</div>`;
            } catch (error) { console.error('Erro ao carregar movimentações:', error); container.innerHTML = '<p class="table-empty">Erro ao carregar movimentações.</p>'; }
        },
    };

    // ======================================================
    // COUPONS PAGE (ADMIN) - COM FILTROS E PAGINAÇÃO
    // ======================================================
    const CouponsPage = {
        filters: { q: '', status: 'all', sort: 'created_at' },
        allCoupons: [],
        currentPage: 1,
        itemsPerPage: 20,
        initialized: false,

        init() {
            this.bindFilters();
            this.bindNewCoupon();
            this.bindPagination();
            if (!this.initialized) { this.initialized = true; this.load(); } else { this.load(); }
        },

        bindFilters() {
            const toggle = document.getElementById('couponsFiltersToggle');
            const panel = document.getElementById('couponsFiltersPanel');
            const searchInput = document.getElementById('couponsSearch');
            const statusSelect = document.getElementById('couponsStatusFilter');
            const sortSelect = document.getElementById('couponsSort');
            const clearBtn = document.getElementById('clearCouponsFilters');
            const refreshBtn = document.getElementById('refreshCoupons');

            // Toggle colapsável
            toggle?.addEventListener('click', () => {
                const isOpen = toggle.classList.toggle('open');
                panel.classList.toggle('open', isOpen);
            });

            // Busca com debounce
            let debounceTimer;
            searchInput?.addEventListener('input', (e) => {
                clearTimeout(debounceTimer);
                debounceTimer = setTimeout(() => {
                    this.filters.q = e.target.value.trim();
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

            sortSelect?.addEventListener('change', (e) => {
                this.filters.sort = e.target.value;
                this.render();
            });

            clearBtn?.addEventListener('click', () => {
                this.filters = { q: '', status: 'all', sort: 'created_at' };
                if (searchInput) searchInput.value = '';
                if (statusSelect) statusSelect.value = 'all';
                if (sortSelect) sortSelect.value = 'created_at';
                this.currentPage = 1;
                this.render();
                this.updateBadge();
            });

            if (refreshBtn && !refreshBtn.dataset.bound) {
                refreshBtn.dataset.bound = 'true';
                refreshBtn.addEventListener('click', async () => {
                    refreshBtn.classList.add('loading');
                    await this.load();
                    refreshBtn.classList.remove('loading');
                    Toast.info('Cupons atualizados');
                });
            }
        },

        updateBadge() {
            const badge = document.getElementById('couponsFiltersBadge');
            if (!badge) return;
            let count = 0;
            if (this.filters.q) count++;
            if (this.filters.status !== 'all') count++;
            if (this.filters.sort !== 'created_at') count++;
            if (count > 0) { badge.textContent = count; badge.style.display = ''; }
            else { badge.style.display = 'none'; }
        },

        bindNewCoupon() {
            const btn = document.getElementById('btnNewCoupon');
            if (btn && !btn.dataset.bound) {
                btn.dataset.bound = 'true';
                btn.addEventListener('click', () => CouponModal.openNew());
            }
        },

        bindPagination() {
            const container = document.getElementById('couponsPagination');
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
            const container = document.getElementById('couponsList');
            if (!container) return;
            container.innerHTML = '<div class="loading"><i class="fas fa-spinner fa-spin"></i> Carregando...</div>';
            try {
                const params = new URLSearchParams({
                    q: this.filters.q || '',
                    status: this.filters.status || 'all',
                    sort: this.filters.sort || 'created_at',
                    order: 'desc',
                });
                const promotions = await API.get(`/promotions/admin/list?${params.toString()}`);
                this.allCoupons = promotions || [];
                this.render();
            } catch (error) {
                console.error('Erro ao carregar cupons:', error);
                container.innerHTML = '<div class="table-empty">Erro ao carregar cupons.</div>';
            }
        },

        render() {
            const container = document.getElementById('couponsList');
            const countHint = document.getElementById('couponsCountHint');
            const paginationContainer = document.getElementById('couponsPagination');
            if (!container) return;

            // Aplica os filtros (o backend já filtra, mas garantimos aqui por segurança)
            let list = this.allCoupons;
            if (this.filters.q) {
                const q = this.filters.q.toLowerCase();
                list = list.filter(p => 
                    (p.code || '').toLowerCase().includes(q) || 
                    (p.name || '').toLowerCase().includes(q)
                );
            }
            if (this.filters.status !== 'all') {
                list = list.filter(p => this.computeStatus(p) === this.filters.status);
            }

            if (countHint) countHint.textContent = `${list.length} ${list.length === 1 ? 'cupom' : 'cupons'}`;

            if (list.length === 0) {
                container.innerHTML = `
                    <div class="coupons-empty">
                        <i class="fas fa-ticket-alt"></i>
                        <h3>Nenhum cupom encontrado</h3>
                        <p>Ajuste os filtros ou crie um novo cupom.</p>
                    </div>
                `;
                if (paginationContainer) paginationContainer.innerHTML = '';
                return;
            }

            // Paginação
            const totalPages = Math.ceil(list.length / this.itemsPerPage);
            if (this.currentPage > totalPages) this.currentPage = totalPages;
            const start = (this.currentPage - 1) * this.itemsPerPage;
            const pageItems = list.slice(start, start + this.itemsPerPage);

            container.innerHTML = pageItems.map((p) => this.buildCouponItem(p)).join('');

            container.querySelectorAll('[data-coupon-action]').forEach((btn) => {
                btn.addEventListener('click', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const action = btn.dataset.couponAction;
                    const id = btn.dataset.couponId;
                    if (action === 'edit') this.handleEdit(id);
                    else if (action === 'toggle') this.handleToggle(id);
                    else if (action === 'reset') this.handleReset(id);
                    else if (action === 'usages') this.handleUsages(id);
                    else if (action === 'delete') this.handleDelete(id);
                });
            });

            this.renderPagination(paginationContainer, totalPages);
        },

        renderPagination(container, totalPages) {
            if (!container) return;
            if (totalPages <= 1) { container.innerHTML = ''; return; }

            const page = this.currentPage;
            const buttons = [];
            buttons.push(`<button ${page === 1 ? 'disabled' : ''} data-page="${page - 1}">«</button>`);
            const start = Math.max(1, page - 2);
            const end = Math.min(totalPages, page + 2);
            if (start > 1) { buttons.push(`<button data-page="1">1</button>`); if (start > 2) buttons.push('<span style="padding: 0 .5rem; color: var(--gray-400);">...</span>'); }
            for (let i = start; i <= end; i++) buttons.push(`<button class="${i === page ? 'active' : ''}" data-page="${i}">${i}</button>`);
            if (end < totalPages) { if (end < totalPages - 1) buttons.push('<span style="padding: 0 .5rem; color: var(--gray-400);">...</span>'); buttons.push(`<button data-page="${totalPages}">${totalPages}</button>`); }
            buttons.push(`<button ${page === totalPages ? 'disabled' : ''} data-page="${page + 1}">»</button>`);
            container.innerHTML = buttons.join('');
        },

        computeStatus(p) {
            if (p.is_active === false) return 'inactive';
            const now = new Date();
            if (new Date(p.end_date) < now) return 'expired';
            if (new Date(p.start_date) > now) return 'scheduled';
            return 'active';
        },

        buildCouponItem(p) {
            const status = this.computeStatus(p);
            const STATUS_LABEL = { active: 'Ativo', inactive: 'Inativo', expired: 'Expirado', scheduled: 'Agendado' };
            let discountText = '';
            if (p.discount_type === 'percentage') discountText = `${p.discount_value}% OFF`;
            else if (p.discount_type === 'fixed') discountText = `${Utils.formatPrice(p.discount_value)} OFF`;
            else discountText = 'Leve mais, pague menos';

            const chips = [];
            chips.push(`<span class="coupon-meta-chip"><i class="fas fa-tag"></i> ${discountText}</span>`);
            if (p.min_purchase) chips.push(`<span class="coupon-meta-chip"><i class="fas fa-shopping-cart"></i> Mín. ${Utils.formatPrice(p.min_purchase)}</span>`);
            if (p.max_discount) chips.push(`<span class="coupon-meta-chip"><i class="fas fa-arrow-down"></i> Máx. ${Utils.formatPrice(p.max_discount)}</span>`);
            if (p.usage_limit) chips.push(`<span class="coupon-meta-chip usage"><i class="fas fa-chart-bar"></i> ${p.usage_count || 0}/${p.usage_limit} usos</span>`);
            else chips.push(`<span class="coupon-meta-chip usage"><i class="fas fa-chart-bar"></i> ${p.usage_count || 0} usos</span>`);
            if (p.unique_users_used > 0) chips.push(`<span class="coupon-meta-chip"><i class="fas fa-users"></i> ${p.unique_users_used} usuário(s)</span>`);
            if (p.restricted_category_name) chips.push(`<span class="coupon-meta-chip category"><i class="fas fa-layer-group"></i> ${Utils.escapeHtml(p.restricted_category_name)}</span>`);
            else if (p.applies_to_all) chips.push(`<span class="coupon-meta-chip"><i class="fas fa-globe"></i> Todos os produtos</span>`);
            if (p.is_first_purchase_only) chips.push(`<span class="coupon-meta-chip" style="background: #fef3c7; color: #b45309;"><i class="fas fa-star"></i> 1ª Compra</span>`);
            chips.push(`<span class="coupon-meta-chip"><i class="fas fa-calendar"></i> Até ${Utils.formatDateShort(p.end_date)}</span>`);

            return `
                <div class="coupon-item">
                    <div class="coupon-item-left">
                        <div class="coupon-code-display"><i class="fas fa-ticket-alt"></i> ${Utils.escapeHtml(p.code || '—')}</div>
                        <span class="coupon-badge ${status}">${STATUS_LABEL[status]}</span>
                    </div>
                    <div class="coupon-item-center">
                        <h4 class="coupon-title">${Utils.escapeHtml(p.name)}</h4>
                        ${p.description ? `<p class="coupon-description">${Utils.escapeHtml(p.description)}</p>` : ''}
                        <div class="coupon-meta">${chips.join('')}</div>
                    </div>
                    <div class="coupon-item-right">
                        <button class="coupon-action-btn coupon-action-btn--edit" data-coupon-action="edit" data-coupon-id="${p.id}" title="Editar"><i class="fas fa-edit"></i><span class="btn-label">Editar</span></button>
                        <button class="coupon-action-btn coupon-action-btn--toggle" data-coupon-action="toggle" data-coupon-id="${p.id}" title="${p.is_active ? 'Desativar' : 'Ativar'}"><i class="fas ${p.is_active ? 'fa-toggle-on' : 'fa-toggle-off'}"></i><span class="btn-label">${p.is_active ? 'Desativar' : 'Ativar'}</span></button>
                        <button class="coupon-action-btn coupon-action-btn--usage" data-coupon-action="usages" data-coupon-id="${p.id}" title="Ver usos"><i class="fas fa-users"></i><span class="btn-label">Usos</span></button>
                        <button class="coupon-action-btn coupon-action-btn--reset" data-coupon-action="reset" data-coupon-id="${p.id}" title="Resetar contador de uso"><i class="fas fa-redo"></i><span class="btn-label">Reset</span></button>
                        <button class="coupon-action-btn coupon-action-btn--delete" data-coupon-action="delete" data-coupon-id="${p.id}" title="Deletar"><i class="fas fa-trash-alt"></i><span class="btn-label">Deletar</span></button>
                    </div>
                </div>
            `;
        },

        async handleEdit(id) {
            try { const promotion = await API.get(`/promotions/${id}`); CouponModal.openEdit(promotion); } 
            catch (error) { Toast.error('Erro ao carregar cupom'); }
        },
        async handleToggle(id) {
            try { await API.patch(`/promotions/admin/${id}/toggle`, {}); Toast.success('Status alterado'); await this.load(); } 
            catch (error) { Toast.error(error.data?.error || 'Erro ao alterar status'); }
        },
        async handleReset(id) {
            if (!confirm('Resetar o contador de uso deste cupom?')) return;
            try { const result = await API.post(`/promotions/admin/${id}/reset`, {}); Toast.success(`Contador zerado! ${result.history_kept} registros mantidos.`); await this.load(); } 
            catch (error) { Toast.error(error.data?.error || 'Erro ao resetar'); }
        },
        async handleUsages(id) { CouponUsagesModal.open(id); },
        async handleDelete(id) {
            if (!confirm('Deletar este cupom permanentemente?')) return;
            try { await API.delete(`/promotions/${id}`); Toast.success('Cupom deletado'); await this.load(); } 
            catch (error) { Toast.error(error.data?.error || 'Erro ao deletar'); }
        },
    };

    const CouponModal = {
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
            document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && modal?.classList.contains('active')) this.close(); });
        },
        async loadCategories() {
            if (this.categoriesLoaded) return;
            try {
                const tree = await API.get('/categories/tree-full', { useCache: true });
                this.categories = this.flattenCategories(tree);
                this.categoriesLoaded = true;
            } catch (error) { console.error('Erro ao carregar categorias:', error); this.categories = []; }
        },
        flattenCategories(nodes, level = 0) {
            const result = [];
            const walk = (items, lvl) => {
                items.forEach((c) => {
                    result.push({ ...c, level: lvl });
                    if (c.children && c.children.length > 0) { walk(c.children, lvl + 1); }
                });
            };
            walk(nodes, 0);
            return result;
        },
        async openNew() {
            this.isNew = true; this.currentId = null;
            await this.loadCategories();
            this.renderForm(null);
            this.open();
        },
        async openEdit(promotion) {
            this.isNew = false; this.currentId = promotion.id;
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
            appliesAllCb?.addEventListener('change', () => { categoryField?.classList.toggle('hidden', appliesAllCb.checked); });
            const codeInput = body.querySelector('#couponCode');
            codeInput?.addEventListener('input', (e) => {
                const start = e.target.selectionStart;
                e.target.value = e.target.value.toUpperCase();
                e.target.setSelectionRange(start, start);
            });
            body.querySelector('#cancelCouponBtn')?.addEventListener('click', () => this.close());
            body.querySelector('#couponForm')?.addEventListener('submit', (e) => { e.preventDefault(); this.handleSubmit(); });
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
                restricted_category_id: formData.get('applies_to_all') === 'on' ? null : (formData.get('restricted_category_id') ? parseInt(formData.get('restricted_category_id')) : null),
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
                if (this.isNew) { await API.post('/promotions', data); Toast.success('Cupom criado com sucesso!'); }
                else { await API.put(`/promotions/${this.currentId}`, data); Toast.success('Cupom atualizado com sucesso!'); }
                this.close();
                await CouponsPage.load();
            } catch (error) {
                console.error('Erro ao salvar cupom:', error);
                Toast.error(error.data?.error || 'Erro ao salvar cupom');
                btn.disabled = false;
                btn.innerHTML = originalHtml;
            }
        },
    };

    const CouponUsagesModal = {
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
            document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && modal?.classList.contains('active')) this.close(); });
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
            const uniqueUsers = new Set(usages.map(u => u.user_id)).size;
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
                                    <td class="col-center">${u.order_id ? `<a href="#/pedidos" onclick="event.preventDefault(); document.querySelector('[data-target=section-orders]').click();">#${u.order_id}</a>` : '—'}</td>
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

        // ======================================================
    // (continuação do arquivo admin.js)
    // ======================================================

    // ======================================================
    // PRODUCT FORM (cadastro)
    // ======================================================
    const ProductForm = {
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
                        opt.value = g.id; opt.textContent = g.name;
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
                        opt.value = t.id; opt.textContent = t.name;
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
                    opt.value = c.id; opt.textContent = c.name;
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
                            DetailModal.showProduct(product);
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

    // ======================================================
    // MOVEMENT FORM
    // ======================================================
    const MovementForm = {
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
            ProductPicker.openSelectMode((product) => {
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
                        MovementsModal.openDetail(row.dataset.movementId);
                    });
                });
            } catch (error) {
                console.error(error);
                tbody.innerHTML = '<tr><td colspan="7" class="table-empty">Erro ao carregar movimentações.</td></tr>';
            }
        },
    };

    // ======================================================
    // EDIT PRODUTO
    // ======================================================
    const EditProduct = {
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
                    ProductPicker.openEditMode();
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
                if (start > 2) buttons.push(`<span style="padding: 0 .5rem; color: var(--gray-400);">...</span>`);
            }
            for (let i = start; i <= end; i++) {
                buttons.push(`<button class="${i === page ? 'active' : ''}" data-page="${i}">${i}</button>`);
            }
            if (end < pages) {
                if (end < pages - 1) buttons.push(`<span style="padding: 0 .5rem; color: var(--gray-400);">...</span>`);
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

    // ======================================================
    // PRODUCT PICKER
    // ======================================================
    const ProductPicker = {
        modal: null,
        mode: 'select',
        onSelect: null,
        filters: { q: '', min_price: '', max_price: '', stock: 'all', sort: 'date_desc', page: 1 },
        limit: 20,

        init() {
            this.modal = document.getElementById('productPickerModal');
            if (!this.modal) return;

            document.getElementById('closeProductPicker')?.addEventListener('click', () => this.close());
            this.modal.addEventListener('click', (e) => {
                if (e.target === this.modal) this.close();
            });
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && this.modal.classList.contains('active')) this.close();
            });

            const toggleBtn = document.getElementById('pickerToggleFilters');
            const filtersPanel = document.getElementById('pickerFilters');
            toggleBtn?.addEventListener('click', () => {
                const isOpen = toggleBtn.classList.contains('open');
                toggleBtn.classList.toggle('open', !isOpen);
                filtersPanel.style.display = isOpen ? 'none' : 'flex';
            });

            document.getElementById('pickerApplyFilters')?.addEventListener('click', () => {
                this.readFilters();
                this.filters.page = 1;
                this.load();
                this.updateFiltersBadge();
            });

            document.getElementById('pickerClearFilters')?.addEventListener('click', () => {
                this.clearFilters();
                this.updateFiltersBadge();
                this.load();
            });

            document.getElementById('pickerSearch')?.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    this.readFilters();
                    this.filters.page = 1;
                    this.load();
                    this.updateFiltersBadge();
                }
            });

            document.getElementById('pickerStock')?.addEventListener('change', () => {
                this.readFilters();
                this.filters.page = 1;
                this.load();
                this.updateFiltersBadge();
            });

            document.getElementById('pickerSort')?.addEventListener('change', () => {
                this.readFilters();
                this.filters.page = 1;
                this.load();
                this.updateFiltersBadge();
            });
        },

        readFilters() {
            this.filters.q = document.getElementById('pickerSearch').value.trim();
            this.filters.min_price = document.getElementById('pickerMinPrice').value;
            this.filters.max_price = document.getElementById('pickerMaxPrice').value;
            this.filters.stock = document.getElementById('pickerStock').value;
            this.filters.sort = document.getElementById('pickerSort').value;
        },

        clearFilters() {
            document.getElementById('pickerSearch').value = '';
            document.getElementById('pickerMinPrice').value = '';
            document.getElementById('pickerMaxPrice').value = '';
            document.getElementById('pickerStock').value = 'all';
            document.getElementById('pickerSort').value = 'date_desc';
            this.filters = { q: '', min_price: '', max_price: '', stock: 'all', sort: 'date_desc', page: 1 };
        },

        updateFiltersBadge() {
            let count = 0;
            if (this.filters.q) count++;
            if (this.filters.min_price) count++;
            if (this.filters.max_price) count++;
            if (this.filters.stock && this.filters.stock !== 'all') count++;
            if (this.filters.sort && this.filters.sort !== 'date_desc') count++;

            const badge = document.getElementById('pickerFiltersBadge');
            if (badge) {
                if (count > 0) {
                    badge.textContent = count;
                    badge.style.display = 'inline-block';
                } else {
                    badge.style.display = 'none';
                }
            }
        },

        openSelectMode(callback) {
            this.mode = 'select';
            this.onSelect = callback;
            document.getElementById('pickerTitle').textContent = 'Selecionar Produto';
            document.getElementById('pickerSubtitle').textContent = 'Clique em um produto para selecioná-lo';
            this.filters.page = 1;
            this.open();
        },

        openEditMode() {
            this.mode = 'edit';
            this.onSelect = null;
            document.getElementById('pickerTitle').textContent = 'Todos os Produtos';
            document.getElementById('pickerSubtitle').textContent = 'Clique em um produto para editá-lo';
            this.filters.page = 1;
            this.open();
        },

        open() {
            this.modal.classList.add('active');
            document.body.style.overflow = 'hidden';
            this.readFilters();
            this.load();
            this.updateFiltersBadge();

            const toggleBtn = document.getElementById('pickerToggleFilters');
            const filtersPanel = document.getElementById('pickerFilters');
            if (toggleBtn && filtersPanel) {
                toggleBtn.classList.remove('open');
                filtersPanel.style.display = 'none';
            }
        },

        close() {
            this.modal.classList.remove('active');
            document.body.style.overflow = '';
        },

        async load() {
            const list = document.getElementById('pickerList');
            list.innerHTML = '<div class="loading"><i class="fas fa-spinner fa-spin"></i><span>Carregando...</span></div>';
            document.getElementById('pickerPagination').innerHTML = '';

            try {
                const params = new URLSearchParams({
                    q: this.filters.q,
                    min_price: this.filters.min_price,
                    max_price: this.filters.max_price,
                    stock: this.filters.stock,
                    sort: this.filters.sort,
                    page: this.filters.page,
                    limit: this.limit,
                });
                const data = await API.get(`/products/admin/list?${params.toString()}`);
                this.render(data);
            } catch (error) {
                console.error(error);
                list.innerHTML = '<div class="picker-empty"><i class="fas fa-exclamation-triangle"></i>Erro ao carregar produtos</div>';
            }
        },

        render(data) {
            const list = document.getElementById('pickerList');
            const { products, pagination } = data;

            if (!products || products.length === 0) {
                list.innerHTML = '<div class="picker-empty"><i class="fas fa-box-open"></i>Nenhum produto encontrado</div>';
                document.getElementById('pickerPagination').innerHTML = '';
                return;
            }

            list.innerHTML = products.map((p) => {
                let stockClass = 'ok';
                let stockLabel = 'Em estoque';
                if (p.stock_quantity === 0) { stockClass = 'out'; stockLabel = 'Sem estoque'; }
                else if (p.stock_quantity <= CONFIG.lowStockThreshold) { stockClass = 'low'; stockLabel = 'Estoque baixo'; }

                return `
                    <div class="picker-item" data-product-id="${p.id}">
                        <span class="picker-item-id">#${p.id}</span>
                        <div class="picker-item-info">
                            <div class="picker-item-name">${Utils.escapeHtml(p.name)}</div>
                            <div class="picker-item-meta">
                                SKU: ${Utils.escapeHtml(p.sku)} · ${Utils.formatPrice(p.price)}
                                ${p.category_name ? ' · ' + Utils.escapeHtml(p.category_name) : ''}
                            </div>
                        </div>
                        <span class="picker-item-stock ${stockClass}">${stockLabel}: ${p.stock_quantity}</span>
                        <i class="fas fa-arrow-right picker-item-action"></i>
                    </div>
                `;
            }).join('');

            list.querySelectorAll('.picker-item').forEach((item) => {
                item.addEventListener('click', () => {
                    const id = parseInt(item.dataset.productId);
                    const product = products.find((p) => p.id === id);
                    this.handleSelect(product);
                });
            });

            this.renderPagination(pagination);
        },

        renderPagination(pagination) {
            const container = document.getElementById('pickerPagination');
            const { page, pages } = pagination;
            if (pages <= 1) { container.innerHTML = ''; return; }

            const buttons = [];
            buttons.push(`<button ${page === 1 ? 'disabled' : ''} data-page="${page - 1}">«</button>`);

            const start = Math.max(1, page - 2);
            const end = Math.min(pages, page + 2);

            if (start > 1) {
                buttons.push(`<button data-page="1">1</button>`);
                if (start > 2) buttons.push('<span style="padding: 0 .3rem; color: var(--gray-400); align-self: center;">...</span>');
            }
            for (let i = start; i <= end; i++) {
                buttons.push(`<button class="${i === page ? 'active' : ''}" data-page="${i}">${i}</button>`);
            }
            if (end < pages) {
                if (end < pages - 1) buttons.push('<span style="padding: 0 .3rem; color: var(--gray-400); align-self: center;">...</span>');
                buttons.push(`<button data-page="${pages}">${pages}</button>`);
            }
            buttons.push(`<button ${page === pages ? 'disabled' : ''} data-page="${page + 1}">»</button>`);

            container.innerHTML = buttons.join('');
            container.querySelectorAll('button[data-page]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    this.filters.page = parseInt(btn.dataset.page);
                    this.load();
                    document.getElementById('pickerList').scrollTop = 0;
                });
            });
        },

        handleSelect(product) {
            if (this.mode === 'select') {
                if (typeof this.onSelect === 'function') this.onSelect(product);
                this.close();
            } else {
                this.close();
                document.getElementById('editSearchView').style.display = 'none';
                document.getElementById('editProductView').style.display = 'block';
                EditProduct.openProduct(product.id);
            }
        },
    };

    // ======================================================
    // DASHBOARD DETAIL MODAL (KPIs)
    // ======================================================
    const DashboardDetailModal = {
        ctrl: null,
        currentType: 'total',
        currentPage: 1,
        sortState: { sort: null, order: 'asc' },
        filters: { q: '', category: '', stock: 'all', min_price: '', max_price: '' },
        filterKeys: ['q', 'category', 'stock', 'min_price', 'max_price'],
        filterDefaults: { stock: 'all' },
        filtersOpen: false,
        limit: 20,

        KPI_CONFIG: {
            totalProducts: { type: 'total',        title: 'Total de Produtos',  icon: 'fa-box',                  color: 'blue' },
            totalStock:    { type: 'in_stock',     title: 'Itens em Estoque',   icon: 'fa-warehouse',            color: 'green' },
            lowStock:      { type: 'low_stock',    title: 'Estoque Baixo',      icon: 'fa-exclamation-triangle', color: 'orange' },
            outOfStock:    { type: 'out_of_stock', title: 'Sem Estoque',        icon: 'fa-times-circle',         color: 'red' },
        },

        init() {
            this.ctrl = {
                modal: document.getElementById('dashboardDetailModal'),
                body: document.getElementById('dashboardDetailBody'),
                closeBtn: document.getElementById('closeDashboardDetail'),
            };

            const { modal, closeBtn } = this.ctrl;

            closeBtn?.addEventListener('click', () => this.close());
            modal?.addEventListener('click', (e) => {
                if (e.target === modal) this.close();
            });
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && modal?.classList.contains('active')) this.close();
            });

            document.querySelectorAll('.kpi-card[data-kpi]').forEach((card) => {
                card.addEventListener('click', () => this.open(card.dataset.kpi));
            });

            document.addEventListener('modalstack:change', () => this.updateBackVisibility());
        },

        updateBackVisibility() {
            const { modal, body } = this.ctrl;
            if (!modal || !modal.classList.contains('active')) return;

            const isTop = ModalStack.isTop('dashboardDetail');
            const hasParent = ModalStack.size() > 1;
            const backBtn = body?.querySelector('.back-modal');
            if (backBtn) {
                backBtn.classList.toggle('visible', isTop && hasParent);
            }
        },

        async open(kpiKey) {
            const cfg = this.KPI_CONFIG[kpiKey];
            if (!cfg) return;

            this.currentType = cfg.type;
            this.currentPage = 1;
            this.sortState = { sort: null, order: 'asc' };
            this.filters = { q: '', category: '', stock: 'all', min_price: '', max_price: '' };

            const { modal } = this.ctrl;

            ModalStack.push('dashboardDetail', modal);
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
                const cfg = Object.values(this.KPI_CONFIG).find(c => c.type === this.currentType);
                const params = new URLSearchParams({
                    type: this.currentType,
                    page: this.currentPage,
                    limit: this.limit,
                });
                if (this.sortState.sort) {
                    params.set('sort', this.sortState.sort);
                    params.set('order', this.sortState.order);
                }
                if (this.filters.q) params.set('q', this.filters.q);
                if (this.filters.category) params.set('category', this.filters.category);
                if (this.filters.stock && this.filters.stock !== 'all') params.set('stock', this.filters.stock);
                if (this.filters.min_price) params.set('min_price', this.filters.min_price);
                if (this.filters.max_price) params.set('max_price', this.filters.max_price);

                const data = await API.get(`/products/admin/stats?${params.toString()}`);
                this.render(cfg, data);
            } catch (error) {
                console.error(error);
                body.innerHTML = '<div class="table-empty">Erro ao carregar detalhes</div>';
            } finally {
                TableLoader.stop(body);
            }
        },

        render(cfg, data) {
            const { body } = this.ctrl;
            const { products, pagination, summary } = data;

            let summaryHtml = '';
            if (this.currentType === 'total') {
                summaryHtml = `
                    <div class="detail-grid">
                        <div class="detail-item">
                            <span class="detail-item-label">Total</span>
                            <span class="detail-item-value accent">${summary.total}</span>
                        </div>
                        <div class="detail-item">
                            <span class="detail-item-label">Ativos</span>
                            <span class="detail-item-value">${summary.active}</span>
                        </div>
                        <div class="detail-item">
                            <span class="detail-item-label">Inativos</span>
                            <span class="detail-item-value">${summary.inactive}</span>
                        </div>
                    </div>
                `;
            } else if (this.currentType === 'in_stock') {
                summaryHtml = `
                    <div class="detail-grid">
                        <div class="detail-item">
                            <span class="detail-item-label">Total em Estoque</span>
                            <span class="detail-item-value accent">${(summary.total_items || 0).toLocaleString('pt-BR')}</span>
                        </div>
                        <div class="detail-item">
                            <span class="detail-item-label">Produtos com Estoque</span>
                            <span class="detail-item-value">${summary.products_with_stock || 0}</span>
                        </div>
                    </div>
                `;
            } else if (this.currentType === 'low_stock') {
                summaryHtml = `
                    <p class="detail-hint">
                        <i class="fas fa-info-circle"></i>
                        Produtos com estoque entre 1 e ${summary.threshold} unidades.
                    </p>
                `;
            } else if (this.currentType === 'out_of_stock') {
                summaryHtml = `
                    <p class="detail-hint">
                        <i class="fas fa-info-circle"></i>
                        Produtos sem unidades disponíveis.
                    </p>
                `;
            }

            let listHtml = '';
            if (products.length === 0) {
                listHtml = `
                    <div class="table-empty">
                        <i class="fas fa-check-circle" style="color: var(--success); font-size: 2rem; display: block; margin-bottom: 0.5rem;"></i>
                        ${this.currentType === 'out_of_stock'
                            ? 'Nenhum produto sem estoque. Ótimo!'
                            : 'Nenhum produto encontrado.'}
                    </div>
                `;
            } else {
                listHtml = `
                    <div class="table-wrapper">
                        <table class="data-table" id="dashboardDetailTable">
                            <thead>
                                <tr>
                                    <th data-sort="id">ID</th>
                                    <th data-sort="name">Nome</th>
                                    <th data-sort="sku">SKU</th>
                                    <th data-sort="price">Preço</th>
                                    <th data-sort="stock_quantity">Estoque</th>
                                    <th data-sort="category_name">Categoria</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${products.map((p) => `
                                    <tr data-product-id="${p.id}">
                                        <td>#${p.id}</td>
                                        <td>${Utils.escapeHtml(p.name)}</td>
                                        <td><code>${Utils.escapeHtml(p.sku)}</code></td>
                                        <td>${Utils.formatPrice(p.price)}</td>
                                        <td>
                                            <span class="stock-indicator ${
                                                p.stock_quantity === 0 ? 'out'
                                                : p.stock_quantity <= CONFIG.lowStockThreshold ? 'low'
                                                : 'ok'
                                            }">
                                                ${p.stock_quantity}
                                            </span>
                                        </td>
                                        <td class="category-cell">${Utils.escapeHtml(p.category_name || '—')}</td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                `;
            }

            let paginationHtml = '';
            if (pagination.pages > 1) {
                paginationHtml = '<div class="pagination">';
                paginationHtml += `<button ${pagination.page === 1 ? 'disabled' : ''} data-page="${pagination.page - 1}">« Anterior</button>`;
                for (let i = 1; i <= pagination.pages; i++) {
                    paginationHtml += `<button class="${i === pagination.page ? 'active' : ''}" data-page="${i}">${i}</button>`;
                }
                paginationHtml += `<button ${pagination.page === pagination.pages ? 'disabled' : ''} data-page="${pagination.page + 1}">Próxima »</button>`;
                paginationHtml += '</div>';
            }

            const filterBody = `
                <div class="table-filters-row">
                    <input type="text" class="table-filter-input table-filter-input--md"
                        data-filter="q" placeholder="Buscar nome/SKU..." value="${Utils.escapeHtml(this.filters.q)}">
                    <input type="text" class="table-filter-input table-filter-input--md"
                        data-filter="category" placeholder="Categoria..." value="${Utils.escapeHtml(this.filters.category)}">
                </div>
                <div class="table-filters-row">
                    <select class="table-filter-select" data-filter="stock">
                        <option value="all" ${this.filters.stock === 'all' ? 'selected' : ''}>Estoque: Todos</option>
                        <option value="in" ${this.filters.stock === 'in' ? 'selected' : ''}>Em estoque</option>
                        <option value="low" ${this.filters.stock === 'low' ? 'selected' : ''}>Baixo</option>
                        <option value="out" ${this.filters.stock === 'out' ? 'selected' : ''}>Sem estoque</option>
                    </select>
                    <input type="number" class="table-filter-input table-filter-input--sm"
                        data-filter="min_price" placeholder="Min R$" value="${Utils.escapeHtml(this.filters.min_price)}">
                    <input type="number" class="table-filter-input table-filter-input--sm"
                        data-filter="max_price" placeholder="Max R$" value="${Utils.escapeHtml(this.filters.max_price)}">
                </div>
                <div class="table-filters-row">
                    <div class="table-filter-actions">
                        <button class="table-filter-btn table-filter-btn--apply" data-action="apply">
                            <i class="fas fa-search"></i> Aplicar
                        </button>
                        <button class="table-filter-btn table-filter-btn--clear" data-action="clear">
                            <i class="fas fa-times"></i> Limpar
                        </button>
                    </div>
                </div>
            `;

            const activeCount = FilterBar.countActive(this.filters, this.filterKeys, this.filterDefaults);
            const filtersHtml = FilterBar.render({
                id: 'dashboardDetail',
                activeCount,
                isOpen: this.filtersOpen,
                body: filterBody,
            });

            body.innerHTML = `
                <div class="detail-header">
                    <button class="back-modal" aria-label="Voltar" data-action="back">
                        <i class="fas fa-arrow-left"></i>
                    </button>
                    <div class="detail-header-icon kpi-icon-${cfg.color}">
                        <i class="fas ${cfg.icon}"></i>
                    </div>
                    <div class="detail-header-info">
                        <h2>${cfg.title}</h2>
                        <p>${pagination.total} ${pagination.total === 1 ? 'registro' : 'registros'}</p>
                    </div>
                </div>

                ${summaryHtml}
                ${filtersHtml}
                ${listHtml}
                ${paginationHtml}
            `;

            FilterBar.bind(
                body,
                'dashboardDetail',
                this.filters,
                this.filterKeys,
                this.filterDefaults
            );

            if (this.filtersOpen) {
                body.querySelector('[data-filters-toggle="dashboardDetail"]')?.classList.add('open');
                body.querySelector('[data-filters-panel="dashboardDetail"]')?.classList.add('open');
            }

            const table = body.querySelector('#dashboardDetailTable');
            if (table) {
                SortableTable.apply(table, this.sortState, () => {
                    this.currentPage = 1;
                    this.load();
                });
            }

            body.querySelectorAll('[data-action="apply"]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    this.readFiltersFromBody(body);
                    this.currentPage = 1;
                    this.load();
                });
            });

            body.querySelectorAll('[data-action="clear"]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    this.filters = { q: '', category: '', stock: 'all', min_price: '', max_price: '' };
                    this.currentPage = 1;
                    this.load();
                });
            });

            body.querySelectorAll('.table-filter-input').forEach((input) => {
                input.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        this.readFiltersFromBody(body);
                        this.currentPage = 1;
                        this.load();
                    }
                });
            });

            body.querySelectorAll('.table-filter-select').forEach((sel) => {
                sel.addEventListener('change', () => {
                    this.readFiltersFromBody(body);
                    this.currentPage = 1;
                    this.load();
                });
            });

            const toggle = body.querySelector('[data-filters-toggle="dashboardDetail"]');
            toggle?.addEventListener('click', () => {
                this.filtersOpen = !this.filtersOpen;
            });

            body.querySelector('[data-action="back"]')?.addEventListener('click', () => {
                this.handleBack();
            });

            body.querySelectorAll('tr[data-product-id]').forEach((row) => {
                row.addEventListener('click', async () => {
                    const id = row.dataset.productId;
                    try {
                        const product = await API.get(`/products/admin/${id}`);
                        DetailModal.showProduct(product);
                    } catch (err) {
                        Toast.error('Erro ao carregar produto');
                    }
                });
            });

            body.querySelectorAll('button[data-page]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    this.currentPage = parseInt(btn.dataset.page);
                    this.load();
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
            this.filters.category = getVal('category').trim();
            this.filters.stock = getVal('stock') || 'all';
            this.filters.min_price = getVal('min_price');
            this.filters.max_price = getVal('max_price');
        },

        handleBack() {
            ModalStack.back();
            this._deactivate();
        },

        _deactivate() {
            const { modal } = this.ctrl;
            if (!modal) return;
            modal.classList.remove('active');
            if (ModalStack.size() > 0) {
                document.body.style.overflow = 'hidden';
            } else {
                document.body.style.overflow = '';
            }
        },

        close() {
            const { modal } = this.ctrl;
            ModalStack.closeFrom('dashboardDetail');
            if (modal) modal.classList.remove('active');
            document.body.style.overflow = '';
        },
    };

    // ======================================================
    // TOP SELLERS MODAL
    // ======================================================
    const TopSellersModal = {
        ctrl: null,
        mode: 'list',
        currentProductId: null,
        currentPage: 1,
        limit: 20,
        filters: { q: '' },
        filterKeys: ['q'],
        filtersOpen: false,

        init() {
            this.ctrl = {
                modal: document.getElementById('topSellersModal'),
                body: document.getElementById('topSellersBody'),
                closeBtn: document.getElementById('closeTopSellers'),
            };

            const { modal, closeBtn } = this.ctrl;

            closeBtn?.addEventListener('click', () => this.close());
            modal?.addEventListener('click', (e) => {
                if (e.target === modal) this.close();
            });
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && modal?.classList.contains('active')) this.close();
            });

            document.getElementById('viewAllTopSellers')?.addEventListener('click', (e) => {
                e.stopPropagation();
                this.openFullList();
            });

            document.getElementById('topProductsList')?.addEventListener('click', (e) => {
                const item = e.target.closest('.ranking-item');
                if (!item) return;
                const productId = item.dataset.productId;
                if (productId) this.openDetail(productId);
            });

            document.addEventListener('modalstack:change', () => this.updateBackVisibility());
        },

        updateBackVisibility() {
            const { modal, body } = this.ctrl;
            if (!modal || !modal.classList.contains('active')) return;

            const isTop = ModalStack.isTop('topSellers');
            const backBtn = body?.querySelector('.back-modal');
            if (backBtn) {
                backBtn.classList.toggle('visible', isTop && this.mode === 'detail');
            }
        },

        async openDetail(productId) {
            this.mode = 'detail';
            this.currentProductId = productId;

            const { modal } = this.ctrl;

            if (!ModalStack.items.some((it) => it.name === 'topSellers')) {
                ModalStack.push('topSellers', modal);
            } else {
                ModalStack.items = ModalStack.items.filter((it) => it.name !== 'topSellers');
                ModalStack.push('topSellers', modal);
            }

            modal.classList.add('active');
            document.body.style.overflow = 'hidden';
            this.updateBackVisibility();

            const { body } = this.ctrl;
            body.innerHTML = '<div class="loading"><i class="fas fa-spinner fa-spin"></i><span>Carregando...</span></div>';

            try {
                const stats = await API.get(`/products/admin/top-sellers/${productId}/stats`);
                this.renderDetail(stats);
            } catch (error) {
                console.error(error);
                body.innerHTML = '<div class="table-empty">Erro ao carregar detalhes</div>';
            }
        },

        async openFullList(page = 1) {
            this.mode = 'list';
            this.currentPage = page;

            const { modal } = this.ctrl;

            if (!ModalStack.items.some((it) => it.name === 'topSellers')) {
                ModalStack.push('topSellers', modal);
            }

            modal.classList.add('active');
            document.body.style.overflow = 'hidden';
            this.updateBackVisibility();

            const { body } = this.ctrl;
            body.innerHTML = '<div class="loading"><i class="fas fa-spinner fa-spin"></i><span>Carregando...</span></div>';

            try {
                const offset = (page - 1) * this.limit;
                const params = new URLSearchParams({
                    limit: this.limit,
                    offset,
                });
                if (this.filters.q) params.set('q', this.filters.q);

                const data = await API.get(`/products/admin/top-sellers?${params.toString()}`);

                const products = data.products || [];
                const hasMore = products.length === this.limit;
                const totalPages = hasMore ? this.currentPage + 1 : this.currentPage;

                this.renderList(products, { page: this.currentPage, pages: totalPages });
            } catch (error) {
                console.error(error);
                body.innerHTML = '<div class="table-empty">Erro ao carregar lista</div>';
            }
        },

        renderDetail(p) {
            const { body } = this.ctrl;
            const lastSaleText = p.last_sale_at
                ? Utils.formatDate(p.last_sale_at)
                : 'Nenhuma venda registrada';

            body.innerHTML = `
                <div class="detail-header">
                    <button class="back-modal" aria-label="Voltar" data-action="back">
                        <i class="fas fa-arrow-left"></i>
                    </button>
                    <div class="detail-header-icon" style="background: #fef3c7; color: #f59e0b;">
                        <i class="fas fa-trophy"></i>
                    </div>
                    <div class="detail-header-info">
                        <h2>${Utils.escapeHtml(p.name)}</h2>
                        <p>#${p.id} · SKU: ${Utils.escapeHtml(p.sku)}</p>
                    </div>
                </div>

                <div class="detail-section">
                    <h3>📊 Vendas</h3>
                    <div class="detail-grid">
                        <div class="detail-item">
                            <span class="detail-item-label">Unidades vendidas</span>
                            <span class="detail-item-value accent">${p.sales_count}</span>
                        </div>
                        <div class="detail-item">
                            <span class="detail-item-label">Receita total</span>
                            <span class="detail-item-value accent">${Utils.formatPrice(p.revenue)}</span>
                        </div>
                        <div class="detail-item">
                            <span class="detail-item-label">Preço unitário</span>
                            <span class="detail-item-value">${Utils.formatPrice(p.price)}</span>
                        </div>
                        <div class="detail-item">
                            <span class="detail-item-label">Estoque atual</span>
                            <span class="detail-item-value">${p.stock_quantity}</span>
                        </div>
                    </div>
                </div>

                <div class="detail-section">
                    <h3>🏷️ Ranking</h3>
                    <div class="detail-grid">
                        <div class="detail-item">
                            <span class="detail-item-label">Posição</span>
                            <span class="detail-item-value accent">#${p.rank} de ${p.total_ranked}</span>
                        </div>
                        <div class="detail-item">
                            <span class="detail-item-label">Última venda</span>
                            <span class="detail-item-value">${lastSaleText}</span>
                        </div>
                    </div>
                </div>

                <div class="detail-actions">
                    <a href="/produto/${Utils.escapeHtml(p.slug)}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">
                        <i class="fas fa-external-link-alt"></i> Ver na loja
                    </a>
                </div>
            `;

            body.querySelector('[data-action="back"]')?.addEventListener('click', () => {
                this.handleBack();
            });

            this.updateBackVisibility();
        },

        renderList(products, pagination) {
            const { body } = this.ctrl;

            const itemsHtml = products.length === 0
                ? '<div class="table-empty">Nenhum produto vendido ainda.</div>'
                : products.map((p, i) => {
                    const position = (pagination.page - 1) * this.limit + i + 1;
                    const positionClass = position === 1 ? 'gold' : position === 2 ? 'silver' : position === 3 ? 'bronze' : '';
                    return `
                        <div class="ranking-item" data-product-id="${p.id}">
                            <div class="ranking-position ${positionClass}">${position}</div>
                            <div class="ranking-info">
                                <div class="ranking-name">${Utils.escapeHtml(p.name)}</div>
                                <div class="ranking-meta">SKU: ${Utils.escapeHtml(p.sku)} · ${p.sales_count} vendas</div>
                            </div>
                            <div class="ranking-value">${Utils.formatPrice(p.revenue)}</div>
                            <i class="fas fa-arrow-right" style="color: var(--gray-300); margin-left: 0.5rem;"></i>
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
                    <input type="text" class="table-filter-input table-filter-input--md"
                        data-filter="q" placeholder="Buscar por nome..." value="${Utils.escapeHtml(this.filters.q)}">
                </div>
                <div class="table-filters-row">
                    <div class="table-filter-actions">
                        <button class="table-filter-btn table-filter-btn--apply" data-action="apply">
                            <i class="fas fa-search"></i> Aplicar
                        </button>
                        <button class="table-filter-btn table-filter-btn--clear" data-action="clear">
                            <i class="fas fa-times"></i> Limpar
                        </button>
                    </div>
                </div>
            `;

            const activeCount = FilterBar.countActive(this.filters, this.filterKeys);
            const filtersHtml = FilterBar.render({
                id: 'topSellers',
                activeCount,
                isOpen: this.filtersOpen,
                body: filterBody,
            });

            body.innerHTML = `
                <div class="detail-header">
                    <button class="back-modal" aria-label="Voltar" data-action="back">
                        <i class="fas fa-arrow-left"></i>
                    </button>
                    <div class="detail-header-icon" style="background: #fef3c7; color: #f59e0b;">
                        <i class="fas fa-trophy"></i>
                    </div>
                    <div class="detail-header-info">
                        <h2>Produtos Mais Vendidos</h2>
                        <p>Ordenados por total de vendas</p>
                    </div>
                </div>

                ${filtersHtml}
                <div class="ranking-list">${itemsHtml}</div>
                ${paginationHtml}
            `;

            FilterBar.bind(body, 'topSellers', this.filters, this.filterKeys);
            if (this.filtersOpen) {
                body.querySelector('[data-filters-toggle="topSellers"]')?.classList.add('open');
                body.querySelector('[data-filters-panel="topSellers"]')?.classList.add('open');
            }
            const toggle = body.querySelector('[data-filters-toggle="topSellers"]');
            toggle?.addEventListener('click', () => {
                this.filtersOpen = !this.filtersOpen;
            });

            body.querySelector('[data-action="back"]')?.addEventListener('click', () => {
                this.handleBack();
            });

            body.querySelectorAll('.ranking-item').forEach((item) => {
                item.addEventListener('click', () => {
                    const id = item.dataset.productId;
                    if (id) this.openDetail(id);
                });
            });

            body.querySelectorAll('button[data-page]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    this.openFullList(parseInt(btn.dataset.page));
                });
            });

            body.querySelectorAll('[data-action="apply"]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const inp = body.querySelector('[data-filter="q"]');
                    this.filters.q = inp ? inp.value.trim() : '';
                    this.openFullList(1);
                });
            });

            body.querySelectorAll('[data-action="clear"]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    this.filters.q = '';
                    this.openFullList(1);
                });
            });

            const inp = body.querySelector('[data-filter="q"]');
            inp?.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    this.filters.q = inp.value.trim();
                    this.openFullList(1);
                }
            });

            this.updateBackVisibility();
        },

        handleBack() {
            if (this.mode === 'detail') {
                this.openFullList();
                ModalStack.items = ModalStack.items.filter((it) => it.name !== 'topSellers');
                ModalStack.push('topSellers', this.ctrl.modal);
                return;
            }
            ModalStack.back();
            this._deactivate();
        },

        _deactivate() {
            const { modal } = this.ctrl;
            if (!modal) return;
            modal.classList.remove('active');
            if (ModalStack.size() > 0) {
                document.body.style.overflow = 'hidden';
            } else {
                document.body.style.overflow = '';
            }
        },

        close() {
            const { modal } = this.ctrl;
            ModalStack.closeFrom('topSellers');
            if (modal) modal.classList.remove('active');
            document.body.style.overflow = '';
        },
    };

    // ======================================================
    // MOVEMENTS MODAL
    // ======================================================
    const MovementsModal = {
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

            closeBtn?.addEventListener('click', () => this.close());
            modal?.addEventListener('click', (e) => {
                if (e.target === modal) this.close();
            });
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
            if (backBtn) {
                backBtn.classList.toggle('visible', isTop && this.mode === 'detail');
            }
        },

        async openDetail(movementId) {
            this.mode = 'detail';
            this.currentMovementId = movementId;

            const { modal } = this.ctrl;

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
                : m.movement_type === 'out'
                    ? `-${m.quantity}`
                    : m.quantity;

            const refText = m.reference_type && m.reference_id
                ? `${m.reference_type} #${m.reference_id}`
                : '—';

            body.innerHTML = `
                <div class="detail-header">
                    <button class="back-modal" aria-label="Voltar" data-action="back">
                        <i class="fas fa-arrow-left"></i>
                    </button>
                    <div class="detail-header-icon" style="background: var(--${typeInfo.color}-bg); color: var(--${typeInfo.color});">
                        <i class="fas ${typeInfo.icon}"></i>
                    </div>
                    <div class="detail-header-info">
                        <h2>${typeInfo.label} ${valueSign} unidade(s)</h2>
                        <p>${Utils.escapeHtml(m.product_name)}</p>
                    </div>
                </div>

                <div class="detail-section">
                    <h3>📅 Data</h3>
                    <div class="detail-grid">
                        <div class="detail-item">
                            <span class="detail-item-label">Quando</span>
                            <span class="detail-item-value">${Utils.formatDate(m.created_at)}</span>
                        </div>
                    </div>
                </div>

                <div class="detail-section">
                    <h3>📦 Estoque</h3>
                    <div class="detail-grid">
                        <div class="detail-item">
                            <span class="detail-item-label">Quantidade anterior</span>
                            <span class="detail-item-value">${m.previous_quantity}</span>
                        </div>
                        <div class="detail-item">
                            <span class="detail-item-label">Quantidade atual</span>
                            <span class="detail-item-value accent">${m.new_quantity}</span>
                        </div>
                        <div class="detail-item">
                            <span class="detail-item-label">Variação</span>
                            <span class="detail-item-value">${valueSign}</span>
                        </div>
                    </div>
                </div>

                <div class="detail-section">
                    <h3>📝 Detalhes</h3>
                    <div class="detail-grid">
                        <div class="detail-item">
                            <span class="detail-item-label">Motivo</span>
                            <span class="detail-item-value">${Utils.escapeHtml(m.reason || '—')}</span>
                        </div>
                        <div class="detail-item">
                            <span class="detail-item-label">Referência</span>
                            <span class="detail-item-value">${Utils.escapeHtml(refText)}</span>
                        </div>
                        ${m.user_name ? `
                            <div class="detail-item">
                                <span class="detail-item-label">Registrado por</span>
                                <span class="detail-item-value">${Utils.escapeHtml(m.user_name)}</span>
                            </div>
                        ` : ''}
                    </div>
                    ${m.notes ? `
                        <div class="detail-item" style="margin-top: 1rem;">
                            <span class="detail-item-label">Observações</span>
                            <span class="detail-item-value">${Utils.escapeHtml(m.notes)}</span>
                        </div>
                    ` : ''}
                </div>

                <div class="detail-actions">
                    <button class="btn btn-secondary btn-sm" id="viewProductFromMovementBtn" type="button">
                        <i class="fas fa-box"></i> Ver produto
                    </button>
                </div>
            `;

            body.querySelector('[data-action="back"]')?.addEventListener('click', () => {
                this.handleBack();
            });

            body.querySelector('#viewProductFromMovementBtn')?.addEventListener('click', async () => {
                try {
                    const product = await API.get(`/products/admin/${m.product_id}`);
                    DetailModal.showProduct(product);
                } catch (err) {
                    Toast.error('Erro ao carregar produto');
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
                            <div class="movement-icon ${m.movement_type}">
                                <i class="fas ${typeInfo.icon}"></i>
                            </div>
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
                    <input type="text" class="table-filter-input table-filter-input--md"
                        data-filter="q" placeholder="Buscar produto/SKU..." value="${Utils.escapeHtml(this.filters.q)}">
                    <select class="table-filter-select" data-filter="type">
                        <option value="" ${!this.filters.type ? 'selected' : ''}>Tipo: Todos</option>
                        <option value="in" ${this.filters.type === 'in' ? 'selected' : ''}>Entrada</option>
                        <option value="out" ${this.filters.type === 'out' ? 'selected' : ''}>Saída</option>
                        <option value="adjustment" ${this.filters.type === 'adjustment' ? 'selected' : ''}>Ajuste</option>
                        <option value="return" ${this.filters.type === 'return' ? 'selected' : ''}>Devolução</option>
                    </select>
                </div>
                <div class="table-filters-row">
                    <input type="date" class="table-filter-input table-filter-input--date"
                        data-filter="from" value="${Utils.escapeHtml(this.filters.from)}" title="A partir de">
                    <input type="date" class="table-filter-input table-filter-input--date"
                        data-filter="to" value="${Utils.escapeHtml(this.filters.to)}" title="Até">
                </div>
                <div class="table-filters-row">
                    <div class="table-filter-actions">
                        <button class="table-filter-btn table-filter-btn--apply" data-action="apply">
                            <i class="fas fa-search"></i> Aplicar
                        </button>
                        <button class="table-filter-btn table-filter-btn--clear" data-action="clear">
                            <i class="fas fa-times"></i> Limpar
                        </button>
                    </div>
                </div>
            `;

            const activeCount = FilterBar.countActive(this.filters, this.filterKeys);
            const filtersHtml = FilterBar.render({
                id: 'movements',
                activeCount,
                isOpen: this.filtersOpen,
                body: filterBody,
            });

            body.innerHTML = `
                <div class="detail-header">
                    <button class="back-modal" aria-label="Voltar" data-action="back">
                        <i class="fas fa-arrow-left"></i>
                    </button>
                    <div class="detail-header-icon" style="background: var(--info-bg); color: var(--info);">
                        <i class="fas fa-history"></i>
                    </div>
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
            toggle?.addEventListener('click', () => {
                this.filtersOpen = !this.filtersOpen;
            });

            body.querySelector('[data-action="back"]')?.addEventListener('click', () => {
                this.handleBack();
            });

            body.querySelectorAll('.movement-item').forEach((item) => {
                item.addEventListener('click', () => {
                    const id = item.dataset.movementId;
                    if (id) this.openDetail(id);
                });
            });

            body.querySelectorAll('button[data-page]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    this.openFullList(parseInt(btn.dataset.page));
                });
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
            if (ModalStack.size() > 0) {
                document.body.style.overflow = 'hidden';
            } else {
                document.body.style.overflow = '';
            }
        },

        close() {
            const { modal } = this.ctrl;
            ModalStack.closeFrom('movements');
            if (modal) modal.classList.remove('active');
            document.body.style.overflow = '';
        },
    };

    // ======================================================
    // MÉTRICAS — Dashboard analítico com Chart.js
    // ======================================================
    const MetricsPage = {
        period: '30d',
        loading: false,
        data: null,
        charts: {},
        renderedCharts: {},
        expandedCards: {},
        initialized: false,

        CARD_MAP: {
            'metrics-card-revenue':         'revenue',
            'metrics-card-orders-status':   'ordersStatus',
            'metrics-card-payment-methods': 'paymentMethods',
            'metrics-card-top-categories':  'topCategories',
            'metrics-card-stock-movements': 'stockMovements',
            'metrics-card-new-customers':   'newCustomers',
            'metrics-card-price-dist':      'priceDistribution',
            'metrics-card-top-customers':   'topCustomers',
        },

        COLORS: {
            accent: '#c9a96e',
            accentSoft: 'rgba(201, 169, 110, 0.15)',
            success: '#22c55e',
            successSoft: 'rgba(34, 197, 94, 0.15)',
            danger: '#ef4444',
            dangerSoft: 'rgba(239, 68, 68, 0.15)',
            info: '#3b82f6',
            infoSoft: 'rgba(59, 130, 246, 0.15)',
            warning: '#f59e0b',
            warningSoft: 'rgba(245, 158, 11, 0.15)',
            purple: '#8b5cf6',
            purpleSoft: 'rgba(139, 92, 246, 0.15)',
            gray: '#737373',
            graySoft: 'rgba(115, 115, 115, 0.15)',
        },

        DONUT_PALETTE: [
            '#c9a96e', '#3b82f6', '#22c55e', '#f59e0b',
            '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899',
        ],

        init() {
            this.setupAccordions();
            this.bindPeriodSelector();
            this.bindRefresh();
            this.load();
            this.initialized = true;
        },

        setupAccordions() {
            const section = document.getElementById('section-metrics');
            if (!section) return;

            const cards = section.querySelectorAll('.metrics-card');

            cards.forEach((card, index) => {
                if (card.dataset.accordionReady === 'true') return;
                card.dataset.accordionReady = 'true';

                const id = this.inferCardId(card, index);
                if (!id) return;

                card.dataset.cardId = id;

                if (id === 'metrics-card-top-customers') {
                    card.classList.add('metrics-card-tall');
                }

                const header = card.querySelector('.card-header');
                if (header) {
                    header.setAttribute('role', 'button');
                    header.setAttribute('tabindex', '0');
                    header.setAttribute('aria-expanded', 'false');

                    header.addEventListener('click', () => this.toggleCard(id));
                    header.addEventListener('keydown', (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            this.toggleCard(id);
                        }
                    });
                }
            });
        },

        inferCardId(card, fallbackIndex) {
            const canvas = card.querySelector('canvas');
            if (canvas && canvas.id) {
                const map = {
                    chartRevenue:          'metrics-card-revenue',
                    chartOrdersStatus:     'metrics-card-orders-status',
                    chartPaymentMethods:   'metrics-card-payment-methods',
                    chartTopCategories:    'metrics-card-top-categories',
                    chartStockMovements:   'metrics-card-stock-movements',
                    chartNewCustomers:     'metrics-card-new-customers',
                    chartPriceDistribution:'metrics-card-price-dist',
                };
                if (map[canvas.id]) return map[canvas.id];
            }

            if (card.querySelector('#topCustomersTable')) {
                return 'metrics-card-top-customers';
            }

            return `metrics-card-${fallbackIndex}`;
        },

        toggleCard(id) {
            const card = document.querySelector(`[data-card-id="${id}"]`);
            if (!card) return;

            const header = card.querySelector('.card-header');
            const isExpanded = card.classList.contains('expanded');

            if (isExpanded) {
                card.classList.remove('expanded');
                header?.setAttribute('aria-expanded', 'false');
                this.expandedCards[id] = false;
            } else {
                card.classList.add('expanded');
                header?.setAttribute('aria-expanded', 'true');
                this.expandedCards[id] = true;

                const chartKey = this.CARD_MAP[id];
                if (chartKey && !this.renderedCharts[chartKey] && this.data) {
                    setTimeout(() => this.renderOneChart(chartKey), 80);
                }
            }
        },

        bindPeriodSelector() {
            const selector = document.getElementById('periodSelector');
            if (!selector || selector.dataset.bound === 'true') return;
            selector.dataset.bound = 'true';

            selector.querySelectorAll('.period-btn').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const period = btn.dataset.period;
                    if (!period || period === this.period) return;

                    selector.querySelectorAll('.period-btn').forEach((b) => b.classList.remove('active'));
                    btn.classList.add('active');

                    this.period = period;
                    this.load();
                });
            });
        },

        bindRefresh() {
            const btn = document.getElementById('refreshMetrics');
            if (!btn || btn.dataset.bound === 'true') return;
            btn.dataset.bound = 'true';

            btn.addEventListener('click', async () => {
                if (this.loading) return;
                btn.classList.add('loading');
                await this.load();
                btn.classList.remove('loading');
                Toast.info('Métricas atualizadas');
            });
        },

        async load() {
            if (this.loading) return;
            this.loading = true;

            try {
                const data = await API.get(`/metrics?period=${this.period}`);
                this.data = data;

                this.renderedCharts = {};
                this.destroyAllCharts();

                this.render();
            } catch (error) {
                console.error('Erro ao carregar métricas:', error);
                Toast.error('Erro ao carregar métricas');
            } finally {
                this.loading = false;
            }
        },

        render() {
            const d = this.data;
            if (!d) return;

            this.renderKPIs(d.overview);
            this.renderTopCustomersTable(d.top_customers);
            this.renderFooter(d);

            Object.keys(this.expandedCards).forEach((id) => {
                if (this.expandedCards[id]) {
                    const chartKey = this.CARD_MAP[id];
                    if (chartKey && chartKey !== 'topCustomers') {
                        this.renderOneChart(chartKey);
                    }
                }
            });
        },

        renderOneChart(key) {
            const d = this.data;
            if (!d) return;

            switch (key) {
                case 'revenue': this.renderRevenueChart(d.revenue_timeseries); break;
                case 'ordersStatus': this.renderOrdersStatusChart(d.orders_by_status); break;
                case 'paymentMethods': this.renderPaymentMethodsChart(d.payment_methods); break;
                case 'topCategories': this.renderTopCategoriesChart(d.top_categories); break;
                case 'stockMovements': this.renderStockMovementsChart(d.stock_movements); break;
                case 'newCustomers': this.renderNewCustomersChart(d.new_customers); break;
                case 'priceDistribution': this.renderPriceDistributionChart(d.price_distribution); break;
            }

            this.renderedCharts[key] = true;
        },

        destroyChart(key) {
            if (this.charts[key]) {
                this.charts[key].destroy();
                this.charts[key] = null;
            }
        },

        destroyAllCharts() {
            Object.keys(this.charts).forEach((k) => this.destroyChart(k));
        },

        formatShortDate(dateStr) {
            if (!dateStr) return '';
            const d = new Date(dateStr);
            if (isNaN(d.getTime())) return dateStr;
            return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
        },

        formatShortMonth(dateStr) {
            if (!dateStr) return '';
            const d = new Date(dateStr);
            if (isNaN(d.getTime())) return dateStr;
            return d.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' });
        },

        formatLabel(dateStr) {
            if (this.period === '12m') return this.formatShortMonth(dateStr);
            return this.formatShortDate(dateStr);
        },

        ensureChartAvailable() {
            if (typeof Chart === 'undefined') {
                console.warn('Chart.js não carregado — gráficos não serão renderizados');
                return false;
            }
            Chart.defaults.font.family = "'Segoe UI', system-ui, -apple-system, sans-serif";
            Chart.defaults.font.size = 12;
            Chart.defaults.color = '#737373';
            return true;
        },

        renderKPIs(overview) {
            if (!overview) return;

            const fmtCurrency = (v) => Utils.formatPrice(v);
            const fmtNumber = (v) => Number(v || 0).toLocaleString('pt-BR');
            const fmtPct = (v) => {
                const n = parseFloat(v) || 0;
                const sign = n > 0 ? '+' : '';
                return `${sign}${n.toFixed(1)}%`;
            };

            const applyDelta = (el, pct) => {
                if (!el) return;
                el.classList.remove('positive', 'negative');
                const n = parseFloat(pct) || 0;
                if (n > 0) {
                    el.classList.add('positive');
                    el.innerHTML = `<i class="fas fa-arrow-up"></i> ${fmtPct(n)}`;
                } else if (n < 0) {
                    el.classList.add('negative');
                    el.innerHTML = `<i class="fas fa-arrow-down"></i> ${fmtPct(n)}`;
                } else {
                    el.innerHTML = `<i class="fas fa-minus"></i> 0%`;
                }
            };

            document.getElementById('metricsRevenue').textContent = fmtCurrency(overview.revenue.value);
            document.getElementById('metricsOrders').textContent = fmtNumber(overview.orders.value);
            document.getElementById('metricsTicketAvg').textContent = fmtCurrency(overview.ticket_avg.value);
            document.getElementById('metricsCustomers').textContent = fmtNumber(overview.customers.value);

            applyDelta(document.getElementById('metricsRevenueDelta'), overview.revenue.delta_pct);
            applyDelta(document.getElementById('metricsOrdersDelta'), overview.orders.delta_pct);
            applyDelta(document.getElementById('metricsTicketAvgDelta'), overview.ticket_avg.delta_pct);
            applyDelta(document.getElementById('metricsCustomersDelta'), overview.customers.delta_pct);

            this.bindKpiClick('metricsRevenue', 'revenue');
            this.bindKpiClick('metricsOrders', 'orders');
            this.bindKpiClick('metricsTicketAvg', 'ticket');
            this.bindKpiClick('metricsCustomers', 'customers');
        },

        bindKpiClick(valueId, type) {
            const el = document.getElementById(valueId);
            if (!el) return;

            const card = el.closest('.metrics-kpi-card');
            if (!card) return;

            card.classList.add('metrics-kpi-clickable');
            card.setAttribute('role', 'button');
            card.setAttribute('tabindex', '0');
            card.setAttribute('title', 'Ver detalhes');

            const trigger = () => {
                MetricsDetailModal.open(type, this.period);
            };

            if (card.dataset.kpiClickBound === 'true') return;
            card.dataset.kpiClickBound = 'true';

            card.addEventListener('click', trigger);
            card.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    trigger();
                }
            });
        },

        renderRevenueChart(data) {
            if (!this.ensureChartAvailable()) return;
            const canvas = document.getElementById('chartRevenue');
            if (!canvas) return;

            this.destroyChart('revenue');

            const labels = data.map((d) => this.formatLabel(d.date));
            const values = data.map((d) => d.revenue);

            const ctx = canvas.getContext('2d');
            const gradient = ctx.createLinearGradient(0, 0, 0, 300);
            gradient.addColorStop(0, 'rgba(201, 169, 110, 0.35)');
            gradient.addColorStop(1, 'rgba(201, 169, 110, 0)');

            this.charts.revenue = new Chart(ctx, {
                type: 'line',
                data: {
                    labels,
                    datasets: [{
                        label: 'Receita (R$)',
                        data: values,
                        borderColor: this.COLORS.accent,
                        backgroundColor: gradient,
                        borderWidth: 2.5,
                        tension: 0.35,
                        fill: true,
                        pointRadius: 3,
                        pointHoverRadius: 6,
                        pointBackgroundColor: this.COLORS.accent,
                        pointBorderColor: '#fff',
                        pointBorderWidth: 2,
                    }],
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    interaction: { mode: 'index', intersect: false },
                    plugins: {
                        legend: { display: false },
                        tooltip: {
                            backgroundColor: '#171717',
                            padding: 12,
                            callbacks: { label: (ctx) => `Receita: ${Utils.formatPrice(ctx.parsed.y)}` },
                        },
                    },
                    scales: {
                        y: {
                            beginAtZero: true,
                            grid: { color: 'rgba(0,0,0,0.05)' },
                            ticks: { callback: (v) => `R$ ${Number(v).toLocaleString('pt-BR')}` },
                        },
                        x: { grid: { display: false } },
                    },
                },
            });
        },

        renderOrdersStatusChart(data) {
            if (!this.ensureChartAvailable()) return;
            const canvas = document.getElementById('chartOrdersStatus');
            if (!canvas) return;

            this.destroyChart('ordersStatus');

            const LABELS = {
                pending: 'Pendente', paid: 'Pago', shipped: 'Enviado',
                delivered: 'Entregue', cancelled: 'Cancelado',
            };

            const labels = data.map((d) => LABELS[d.status] || d.status);
            const values = data.map((d) => d.count);

            if (values.length === 0) {
                this.renderEmptyChart(canvas, 'Nenhum pedido no período');
                return;
            }

            this.charts.ordersStatus = new Chart(canvas.getContext('2d'), {
                type: 'doughnut',
                data: {
                    labels,
                    datasets: [{
                        data: values,
                        backgroundColor: this.DONUT_PALETTE,
                        borderWidth: 2,
                        borderColor: '#fff',
                    }],
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    cutout: '65%',
                    plugins: {
                        legend: {
                            position: 'bottom',
                            labels: { padding: 12, usePointStyle: true, pointStyle: 'circle', font: { size: 12 } },
                        },
                        tooltip: {
                            backgroundColor: '#171717',
                            padding: 12,
                            callbacks: {
                                label: (ctx) => {
                                    const total = ctx.dataset.data.reduce((a, b) => a + b, 0);
                                    const pct = ((ctx.parsed / total) * 100).toFixed(1);
                                    return `${ctx.label}: ${ctx.parsed} (${pct}%)`;
                                },
                            },
                        },
                    },
                },
            });
        },

        renderPaymentMethodsChart(data) {
            if (!this.ensureChartAvailable()) return;
            const canvas = document.getElementById('chartPaymentMethods');
            if (!canvas) return;

            this.destroyChart('paymentMethods');

            const LABELS = { pix: 'PIX', credit_card: 'Cartão', boleto: 'Boleto' };
            const labels = data.map((d) => LABELS[d.method] || d.method);
            const values = data.map((d) => d.count);

            if (values.length === 0) {
                this.renderEmptyChart(canvas, 'Nenhum pagamento no período');
                return;
            }

            this.charts.paymentMethods = new Chart(canvas.getContext('2d'), {
                type: 'doughnut',
                data: {
                    labels,
                    datasets: [{
                        data: values,
                        backgroundColor: this.DONUT_PALETTE.slice().reverse(),
                        borderWidth: 2,
                        borderColor: '#fff',
                    }],
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    cutout: '65%',
                    plugins: {
                        legend: {
                            position: 'bottom',
                            labels: { padding: 12, usePointStyle: true, pointStyle: 'circle', font: { size: 12 } },
                        },
                        tooltip: {
                            backgroundColor: '#171717',
                            padding: 12,
                            callbacks: {
                                label: (ctx) => {
                                    const total = ctx.dataset.data.reduce((a, b) => a + b, 0);
                                    const pct = ((ctx.parsed / total) * 100).toFixed(1);
                                    return `${ctx.label}: ${ctx.parsed} (${pct}%)`;
                                },
                            },
                        },
                    },
                },
            });
        },

        renderTopCategoriesChart(data) {
            if (!this.ensureChartAvailable()) return;
            const canvas = document.getElementById('chartTopCategories');
            if (!canvas) return;

            this.destroyChart('topCategories');

            if (!data || data.length === 0) {
                this.renderEmptyChart(canvas, 'Nenhuma venda no período');
                return;
            }

            const labels = data.map((d) => d.name);
            const values = data.map((d) => d.revenue);

            this.charts.topCategories = new Chart(canvas.getContext('2d'), {
                type: 'bar',
                data: {
                    labels,
                    datasets: [{
                        label: 'Receita (R$)',
                        data: values,
                        backgroundColor: this.COLORS.accent,
                        hoverBackgroundColor: '#b8944f',
                        borderRadius: 6,
                        barThickness: 22,
                    }],
                },
                options: {
                    indexAxis: 'y',
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: { display: false },
                        tooltip: {
                            backgroundColor: '#171717',
                            padding: 12,
                            callbacks: { label: (ctx) => `Receita: ${Utils.formatPrice(ctx.parsed.x)}` },
                        },
                    },
                    scales: {
                        x: {
                            beginAtZero: true,
                            grid: { color: 'rgba(0,0,0,0.05)' },
                            ticks: { callback: (v) => `R$ ${Number(v).toLocaleString('pt-BR')}` },
                        },
                        y: { grid: { display: false } },
                    },
                },
            });
        },

        renderStockMovementsChart(data) {
            if (!this.ensureChartAvailable()) return;
            const canvas = document.getElementById('chartStockMovements');
            if (!canvas) return;

            this.destroyChart('stockMovements');

            if (!data || data.length === 0) {
                this.renderEmptyChart(canvas, 'Nenhuma movimentação no período');
                return;
            }

            const labels = data.map((d) => this.formatLabel(d.date));
            const inQty = data.map((d) => d.in_qty);
            const outQty = data.map((d) => d.out_qty);

            this.charts.stockMovements = new Chart(canvas.getContext('2d'), {
                type: 'bar',
                data: {
                    labels,
                    datasets: [
                        {
                            label: 'Entradas',
                            data: inQty,
                            backgroundColor: this.COLORS.success,
                            borderRadius: 4,
                            stack: 'stock',
                        },
                        {
                            label: 'Saídas',
                            data: outQty,
                            backgroundColor: this.COLORS.danger,
                            borderRadius: 4,
                            stack: 'stock',
                        },
                    ],
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: {
                            position: 'bottom',
                            labels: { padding: 12, usePointStyle: true, pointStyle: 'circle' },
                        },
                        tooltip: { backgroundColor: '#171717', padding: 12, mode: 'index', intersect: false },
                    },
                    scales: {
                        x: { stacked: true, grid: { display: false } },
                        y: {
                            stacked: true,
                            beginAtZero: true,
                            grid: { color: 'rgba(0,0,0,0.05)' },
                            ticks: { precision: 0 },
                        },
                    },
                },
            });
        },

        renderNewCustomersChart(data) {
            if (!this.ensureChartAvailable()) return;
            const canvas = document.getElementById('chartNewCustomers');
            if (!canvas) return;

            this.destroyChart('newCustomers');

            if (!data || data.length === 0) {
                this.renderEmptyChart(canvas, 'Nenhum cliente no período');
                return;
            }

            const labels = data.map((d) => this.formatLabel(d.date));
            const values = data.map((d) => d.count);

            this.charts.newCustomers = new Chart(canvas.getContext('2d'), {
                type: 'bar',
                data: {
                    labels,
                    datasets: [{
                        label: 'Novos clientes',
                        data: values,
                        backgroundColor: this.COLORS.info,
                        hoverBackgroundColor: '#2563eb',
                        borderRadius: 6,
                    }],
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: { display: false },
                        tooltip: { backgroundColor: '#171717', padding: 12 },
                    },
                    scales: {
                        x: { grid: { display: false } },
                        y: {
                            beginAtZero: true,
                            grid: { color: 'rgba(0,0,0,0.05)' },
                            ticks: { precision: 0 },
                        },
                    },
                },
            });
        },

        renderPriceDistributionChart(data) {
            if (!this.ensureChartAvailable()) return;
            const canvas = document.getElementById('chartPriceDistribution');
            if (!canvas) return;

            this.destroyChart('priceDistribution');

            if (!data || data.length === 0) {
                this.renderEmptyChart(canvas, 'Nenhum produto cadastrado');
                return;
            }

            const labels = data.map((d) => `R$ ${d.range}`);
            const values = data.map((d) => d.count);

            this.charts.priceDistribution = new Chart(canvas.getContext('2d'), {
                type: 'bar',
                data: {
                    labels,
                    datasets: [{
                        label: 'Produtos',
                        data: values,
                        backgroundColor: this.COLORS.purple,
                        hoverBackgroundColor: '#7c3aed',
                        borderRadius: 6,
                    }],
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: { display: false },
                        tooltip: {
                            backgroundColor: '#171717',
                            padding: 12,
                            callbacks: { label: (ctx) => `${ctx.parsed.y} produto(s)` },
                        },
                    },
                    scales: {
                        x: { grid: { display: false } },
                        y: {
                            beginAtZero: true,
                            grid: { color: 'rgba(0,0,0,0.05)' },
                            ticks: { precision: 0 },
                        },
                    },
                },
            });
        },

        renderTopCustomersTable(customers) {
            const tbody = document.querySelector('#topCustomersTable tbody');
            if (!tbody) return;

            if (!customers || customers.length === 0) {
                tbody.innerHTML = '<tr><td colspan="5" class="table-empty">Nenhum cliente com compras no período.</td></tr>';
                return;
            }

            tbody.innerHTML = customers.map((c, i) => `
                <tr>
                    <td>${i + 1}º</td>
                    <td>${Utils.escapeHtml(c.full_name)}</td>
                    <td>${Utils.escapeHtml(c.email)}</td>
                    <td>${c.orders_count}</td>
                    <td>${Utils.formatPrice(c.revenue)}</td>
                </tr>
            `).join('');
        },

        renderFooter(data) {
            const el = document.getElementById('metricsGeneratedAt');
            if (!el || !data.generated_at) return;

            const date = new Date(data.generated_at);
            const formatted = date.toLocaleString('pt-BR', {
                day: '2-digit', month: '2-digit', year: 'numeric',
                hour: '2-digit', minute: '2-digit',
            });
            el.textContent = `Gerado em ${formatted} · Período: ${data.overview.label}`;
        },

        renderEmptyChart(canvas, message) {
            const ctx = canvas.getContext('2d');
            const w = canvas.width = canvas.offsetWidth || 300;
            const h = canvas.height = canvas.offsetHeight || 200;

            ctx.clearRect(0, 0, w, h);
            ctx.fillStyle = '#a3a3a3';
            ctx.font = '14px "Segoe UI", system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(message, w / 2, h / 2);
        },
    };

    // ======================================================
    // PEDIDOS — Página de listagem + gestão
    // ======================================================
    const OrdersPage = {
        filters: { q: '', status: null, from: '', to: '' },
        sortState: { sort: 'created_at', order: 'desc' },
        currentPage: 1,
        limit: 20,
        stats: null,
        initialized: false,

        init() {
            this.bindKpiCards();
            this.bindRefresh();
            this.bindTableSort();
            this.bindPaginationDelegation();

            if (!this.initialized) {
                this.initialized = true;
                this.loadAll();
            } else {
                this.loadStats();
            }
        },

        async loadAll() {
            await Promise.all([this.loadStats(), this.loadOrders()]);
        },

        async loadStats() {
            try {
                const data = await API.get('/orders/admin/stats');
                this.stats = data;

                document.getElementById('ordersKpiTotal').textContent = data.total ?? '—';
                document.getElementById('ordersKpiPending').textContent = data.pending ?? '—';
                document.getElementById('ordersKpiPaid').textContent = data.paid ?? '—';
                document.getElementById('ordersKpiShipped').textContent = data.shipped ?? '—';
                document.getElementById('ordersKpiDelivered').textContent = data.delivered ?? '—';
                document.getElementById('ordersKpiCancelled').textContent = data.cancelled ?? '—';
            } catch (error) {
                console.error('Erro ao carregar stats de pedidos:', error);
                Toast.error('Erro ao carregar resumo de pedidos');
            }
        },

        async loadOrders() {
            const table = document.getElementById('ordersTable');
            if (!table) return;

            const tbodies = table.querySelectorAll('tbody');
            tbodies.forEach((tb, i) => {
                if (i > 0) tb.remove();
            });

            const tbody = table.querySelector('tbody');
            const wrapper = table.closest('.table-wrapper');
            const countHint = document.getElementById('ordersCountHint');
            if (!tbody) return;

            TableLoader.start(wrapper);

            try {
                const params = new URLSearchParams({
                    page: this.currentPage,
                    limit: this.limit,
                    sort: this.sortState.sort,
                    order: this.sortState.order,
                });
                if (this.filters.q) params.set('q', this.filters.q);
                if (this.filters.status) params.set('status', this.filters.status);
                if (this.filters.from) params.set('from', this.filters.from);
                if (this.filters.to) params.set('to', this.filters.to);

                const data = await API.get(`/orders/admin/list?${params.toString()}`);
                const orders = data.orders || [];

                if (orders.length === 0) {
                    tbody.innerHTML = '<tr><td colspan="8" class="table-empty">Nenhum pedido encontrado com os filtros atuais.</td></tr>';
                } else {
                    tbody.innerHTML = orders.map((o) => this.buildOrderRow(o)).join('');

                    tbody.querySelectorAll('tr[data-order-id]').forEach((row) => {
                        row.addEventListener('click', () => {
                            OrderDetailModal.open(row.dataset.orderId);
                        });
                    });
                }

                if (countHint) {
                    countHint.textContent = `${data.pagination.total} pedido${data.pagination.total === 1 ? '' : 's'}`;
                }

                this.renderPagination(data.pagination);
            } catch (error) {
                console.error('Erro ao carregar pedidos:', error);
                tbody.innerHTML = '<tr><td colspan="8" class="table-empty">Erro ao carregar pedidos.</td></tr>';
                Toast.error('Erro ao carregar pedidos');
            } finally {
                TableLoader.stop(wrapper);
            }
        },

        buildOrderRow(o) {
            const STATUS_LABEL = {
                pending: 'Pendente', paid: 'Pago', shipped: 'Enviado',
                delivered: 'Entregue', cancelled: 'Cancelado',
            };

            const SHIPPING_LABEL = {
                not_applicable:  { label: '—',                  icon: 'fa-minus',           color: 'gray' },
                awaiting_shipment: { label: 'Aguardando envio', icon: 'fa-box',             color: 'warning' },
                in_transit:      { label: 'Em transporte',      icon: 'fa-truck',           color: 'info' },
                delivered:       { label: 'Entregue',           icon: 'fa-check-circle',    color: 'success' },
                cancelled:       { label: '—',                  icon: 'fa-times-circle',    color: 'danger' },
            };

            const PAYMENT_LABEL = { pix: 'PIX', credit_card: 'Cartão', boleto: 'Boleto' };

            const fmtCur = (v) => Utils.formatPrice(v);
            const fmtDate = (d) => Utils.formatDate(d);

            const shipping = SHIPPING_LABEL[o.shipping_status] || SHIPPING_LABEL.not_applicable;

            return `
                <tr data-order-id="${o.id}">
                    <td data-value="${o.id}"><strong>#${o.id}</strong></td>
                    <td data-value="${o.created_at}" class="col-center">${fmtDate(o.created_at)}</td>
                    <td data-value="${Utils.escapeHtml(o.user_name || '')}">
                        <div class="metrics-detail-customer-name">${Utils.escapeHtml(o.user_name || '—')}</div>
                        <div class="metrics-detail-customer-email">${Utils.escapeHtml(o.user_email || '')}</div>
                    </td>
                    <td data-value="${o.items_count}" class="col-center">${o.items_count}</td>
                    <td data-value="${o.status}" class="col-center">
                        <span class="badge-status ${o.status}">${STATUS_LABEL[o.status] || o.status}</span>
                    </td>
                    <td data-value="${o.shipping_status}" class="col-center">
                        <span class="shipping-pill shipping-${shipping.color}">
                            <i class="fas ${shipping.icon}"></i> ${shipping.label}
                        </span>
                    </td>
                    <td data-value="${o.payment_method || ''}" class="col-center">
                        ${PAYMENT_LABEL[o.payment_method] || o.payment_method || '—'}
                    </td>
                    <td data-value="${o.total}" class="col-money">
                        <strong>${fmtCur(o.total)}</strong>
                    </td>
                </tr>
            `;
        },

        renderPagination(pagination) {
            const container = document.getElementById('ordersPagination');
            if (!container) return;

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
        },

        bindKpiCards() {
            document.querySelectorAll('.orders-kpi-card[data-order-filter]').forEach((card) => {
                if (card.dataset.bound === 'true') return;
                card.dataset.bound = 'true';

                card.addEventListener('click', () => {
                    const filter = card.dataset.orderFilter;

                    document.querySelectorAll('.orders-kpi-card').forEach((c) => c.classList.remove('active'));
                    card.classList.add('active');

                    this.filters.status = filter === 'all' ? null : filter;
                    this.currentPage = 1;
                    this.loadOrders();
                });
            });
        },

        bindRefresh() {
            const btn = document.getElementById('refreshOrders');
            if (!btn || btn.dataset.bound === 'true') return;
            btn.dataset.bound = 'true';

            btn.addEventListener('click', async () => {
                btn.classList.add('loading');
                await this.loadAll();
                btn.classList.remove('loading');
                Toast.info('Pedidos atualizados');
            });
        },

        bindTableSort() {
            const table = document.getElementById('ordersTable');
            if (!table) return;

            const thead = table.querySelector('thead');
            if (!thead) return;

            const ths = thead.querySelectorAll('th[data-sort]');

            ths.forEach((th) => {
                const key = th.dataset.sort;
                if (!key) return;

                th.classList.add('sortable');
                if (th.dataset.sortBound === 'true') return;
                th.dataset.sortBound = 'true';

                th.addEventListener('click', () => {
                    if (this.sortState.sort === key) {
                        this.sortState.order = this.sortState.order === 'asc' ? 'desc' : 'asc';
                    } else {
                        this.sortState.sort = key;
                        this.sortState.order = 'asc';
                    }

                    ths.forEach((other) => {
                        other.classList.remove('sort-asc', 'sort-desc');
                        if (other.dataset.sort === this.sortState.sort) {
                            other.classList.add(this.sortState.order === 'asc' ? 'sort-asc' : 'sort-desc');
                        }
                    });

                    this.currentPage = 1;
                    this.loadOrders();
                });
            });

            ths.forEach((th) => {
                if (th.dataset.sort === this.sortState.sort) {
                    th.classList.add(this.sortState.order === 'asc' ? 'sort-asc' : 'sort-desc');
                }
            });
        },

        bindPaginationDelegation() {
            const container = document.getElementById('ordersPagination');
            if (!container || container.dataset.bound === 'true') return;
            container.dataset.bound = 'true';

            container.addEventListener('click', (e) => {
                const btn = e.target.closest('button[data-page]');
                if (!btn || btn.disabled) return;

                this.currentPage = parseInt(btn.dataset.page);
                this.loadOrders();
            });
        },
    };

    // ======================================================
    // PEDIDO — Modal de detalhe
    // ======================================================
    const OrderDetailModal = {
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
            modal?.addEventListener('click', (e) => {
                if (e.target === modal) this.close();
            });
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && modal?.classList.contains('active')) this.close();
            });

            document.addEventListener('modalstack:change', () => this.updateBackVisibility());
        },

        async open(orderId) {
            this.currentOrderId = orderId;

            const { modal } = this.ctrl;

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
                    <button class="back-modal" aria-label="Voltar" data-action="back">
                        <i class="fas fa-arrow-left"></i>
                    </button>
                    <div class="detail-header-icon">
                        <i class="fas fa-receipt"></i>
                    </div>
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
                        <div class="detail-item">
                            <span class="detail-item-label">Subtotal</span>
                            <span class="detail-item-value">${fmtCur(o.subtotal)}</span>
                        </div>
                        <div class="detail-item">
                            <span class="detail-item-label">Frete</span>
                            <span class="detail-item-value">${parseFloat(o.shipping_cost) === 0 ? 'Grátis' : fmtCur(o.shipping_cost)}</span>
                        </div>
                        <div class="detail-item">
                            <span class="detail-item-label">Desconto</span>
                            <span class="detail-item-value">${fmtCur(o.discount || 0)}</span>
                        </div>
                        <div class="detail-item">
                            <span class="detail-item-label">Total</span>
                            <span class="detail-item-value accent">${fmtCur(o.total)}</span>
                        </div>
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
                await API.patch(`/orders/admin/${this.currentOrderId}/status`, {
                    status: newStatus,
                });

                Toast.success('Status atualizado com sucesso!');

                await this.load();
                if (OrdersPage.initialized) {
                    await OrdersPage.loadAll();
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
                        <button type="button" class="btn btn-secondary" id="keepOrderBtn">
                            Manter pedido
                        </button>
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
            modal.addEventListener('click', (e) => {
                if (e.target === modal) close();
            });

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
                    if (OrdersPage.initialized) {
                        await OrdersPage.loadAll();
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
            if (backBtn) {
                backBtn.classList.toggle('visible', isTop && hasParent);
            }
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

    // ======================================================
    // REVIEWS PAGE (ADMIN) - COM FILTROS E PAGINAÇÃO
    // ======================================================
    const ReviewsPage = {
        filters: { q: '', rating: 'all', photo: 'all' },
        allReviews: [],
        currentPage: 1,
        itemsPerPage: 20,

        init() {
            this.bindFilters();
            this.bindRefresh();
            this.bindPagination();
            this.load();
        },

        bindFilters() {
            const toggle = document.getElementById('reviewsFiltersToggle');
            const panel = document.getElementById('reviewsFiltersPanel');
            const searchInput = document.getElementById('reviewsSearch');
            const ratingSelect = document.getElementById('reviewsRatingFilter');
            const photoSelect = document.getElementById('reviewsPhotoFilter');
            const clearBtn = document.getElementById('clearReviewsFilters');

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

            ratingSelect?.addEventListener('change', (e) => {
                this.filters.rating = e.target.value;
                this.currentPage = 1;
                this.render();
                this.updateBadge();
            });

            photoSelect?.addEventListener('change', (e) => {
                this.filters.photo = e.target.value;
                this.currentPage = 1;
                this.render();
                this.updateBadge();
            });

            clearBtn?.addEventListener('click', () => {
                this.filters = { q: '', rating: 'all', photo: 'all' };
                if (searchInput) searchInput.value = '';
                if (ratingSelect) ratingSelect.value = 'all';
                if (photoSelect) photoSelect.value = 'all';
                this.currentPage = 1;
                this.render();
                this.updateBadge();
            });
        },

        updateBadge() {
            const badge = document.getElementById('reviewsFiltersBadge');
            if (!badge) return;
            let count = 0;
            if (this.filters.q) count++;
            if (this.filters.rating !== 'all') count++;
            if (this.filters.photo !== 'all') count++;
            if (count > 0) { badge.textContent = count; badge.style.display = ''; }
            else { badge.style.display = 'none'; }
        },

        bindRefresh() {
            const btn = document.getElementById('refreshReviews');
            if (btn && !btn.dataset.bound) {
                btn.dataset.bound = 'true';
                btn.addEventListener('click', async () => { 
                    btn.classList.add('loading');
                    await this.load(); 
                    btn.classList.remove('loading');
                    Toast.info('Avaliações atualizadas'); 
                });
            }
        },

        bindPagination() {
            const container = document.getElementById('reviewsPagination');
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
            const container = document.getElementById('reviewsList');
            if (!container) return;
            container.innerHTML = '<div class="loading"><i class="fas fa-spinner fa-spin"></i> Carregando...</div>';
            try {
                const data = await API.get('/products/admin/reviews');
                this.allReviews = data.reviews || [];
                this.render();
            } catch (error) {
                console.error(error);
                container.innerHTML = '<div class="table-empty">Erro ao carregar avaliações.</div>';
            }
        },

        render() {
            const container = document.getElementById('reviewsList');
            const hint = document.getElementById('reviewsCountHint');
            const paginationContainer = document.getElementById('reviewsPagination');

            const filtered = this.allReviews.filter(r => {
                if (this.filters.q) {
                    const searchStr = `${r.user_name || ''} ${r.product_name || ''}`.toLowerCase();
                    if (!searchStr.includes(this.filters.q)) return false;
                }
                if (this.filters.rating !== 'all' && r.rating !== parseInt(this.filters.rating)) return false;
                if (this.filters.photo === 'with_photo' && !r.image_url) return false;
                if (this.filters.photo === 'without_photo' && r.image_url) return false;
                return true;
            });

            if (hint) hint.textContent = `${filtered.length} avaliação(ões)`;

            if (filtered.length === 0) {
                container.innerHTML = '<div class="table-empty">Nenhuma avaliação encontrada com os filtros atuais.</div>';
                if (paginationContainer) paginationContainer.innerHTML = '';
                return;
            }

            // Paginação
            const totalPages = Math.ceil(filtered.length / this.itemsPerPage);
            if (this.currentPage > totalPages) this.currentPage = totalPages;
            const start = (this.currentPage - 1) * this.itemsPerPage;
            const pageItems = filtered.slice(start, start + this.itemsPerPage);

            container.innerHTML = `<div class="table-wrapper"><table class="data-table">
                <thead><tr><th>Produto</th><th>Cliente</th><th>Nota</th><th>Comentário</th><th>Foto</th><th>Ações</th></tr></thead>
                <tbody>
                    ${pageItems.map(r => `
                        <tr>
                            <td><a href="/produto/${Utils.escapeAttr(r.product_slug)}" target="_blank">${Utils.escapeHtml(r.product_name)}</a></td>
                            <td>${Utils.escapeHtml(r.user_name)}</td>
                            <td>${'★'.repeat(r.rating)}${'☆'.repeat(5-r.rating)}</td>
                            <td style="max-width: 300px; white-space: normal;">${Utils.escapeHtml(r.comment || '—')}</td>
                            <td>${r.image_url ? `<a href="${r.image_url}" target="_blank"><img src="${r.image_url}" style="width: 40px; height: 40px; object-fit: cover; border-radius: 4px;"></a>` : '—'}</td>
                            <td><button class="btn-icon" data-review-id="${r.id}" title="Excluir"><i class="fas fa-trash-alt"></i></button></td>
                        </tr>
                    `).join('')}
                </tbody>
            </table></div>`;

            container.querySelectorAll('[data-review-id]').forEach(btn => {
                btn.addEventListener('click', () => this.deleteReview(btn.dataset.reviewId));
            });

            this.renderPagination(paginationContainer, totalPages);
        },

        renderPagination(container, totalPages) {
            if (!container) return;
            if (totalPages <= 1) { container.innerHTML = ''; return; }

            const page = this.currentPage;
            const buttons = [];
            buttons.push(`<button ${page === 1 ? 'disabled' : ''} data-page="${page - 1}">«</button>`);
            const start = Math.max(1, page - 2);
            const end = Math.min(totalPages, page + 2);
            if (start > 1) { buttons.push(`<button data-page="1">1</button>`); if (start > 2) buttons.push('<span style="padding: 0 .5rem; color: var(--gray-400);">...</span>'); }
            for (let i = start; i <= end; i++) buttons.push(`<button class="${i === page ? 'active' : ''}" data-page="${i}">${i}</button>`);
            if (end < totalPages) { if (end < totalPages - 1) buttons.push('<span style="padding: 0 .5rem; color: var(--gray-400);">...</span>'); buttons.push(`<button data-page="${totalPages}">${totalPages}</button>`); }
            buttons.push(`<button ${page === totalPages ? 'disabled' : ''} data-page="${page + 1}">»</button>`);
            container.innerHTML = buttons.join('');
        },

        async deleteReview(id) {
            if (!confirm('Excluir esta avaliação?')) return;
            try {
                await API.delete(`/products/admin/reviews/${id}`);
                Toast.success('Avaliação removida');
                await this.load();
            } catch (error) {
                Toast.error('Erro ao remover avaliação');
            }
        }
    };

    // ======================================================
    // QNA PAGE (ADMIN) - COM FILTROS E PAGINAÇÃO
    // ======================================================
    const QnAPage = {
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
            if (count > 0) { badge.textContent = count; badge.style.display = ''; }
            else { badge.style.display = 'none'; }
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

            const filtered = this.allQuestions.filter(q => {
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

            // Paginação
            const totalPages = Math.ceil(filtered.length / this.itemsPerPage);
            if (this.currentPage > totalPages) this.currentPage = totalPages;
            const start = (this.currentPage - 1) * this.itemsPerPage;
            const pageItems = filtered.slice(start, start + this.itemsPerPage);

            // Para cada pergunta respondida, buscamos o texto da resposta
            const questionsWithAnswers = await Promise.all(pageItems.map(async q => {
                if (q.is_answered) {
                    try {
                        const detail = await API.get(`/qna/admin/${q.id}`);
                        q.answers = detail.answers || [];
                    } catch (err) { q.answers = []; }
                } else { q.answers = []; }
                return q;
            }));

            container.innerHTML = questionsWithAnswers.map(q => `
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
                            ${(q.answers || []).map(a => `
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

            container.querySelectorAll('.btn-answer-qna').forEach(btn => {
                btn.addEventListener('click', () => this.answerQuestion(btn.dataset.id));
            });
            container.querySelectorAll('.btn-delete-qna').forEach(btn => {
                btn.addEventListener('click', () => this.deleteQuestion(btn.dataset.id));
            });

            this.renderPagination(paginationContainer, totalPages);
        },

        renderPagination(container, totalPages) {
            if (!container) return;
            if (totalPages <= 1) { container.innerHTML = ''; return; }

            const page = this.currentPage;
            const buttons = [];
            buttons.push(`<button ${page === 1 ? 'disabled' : ''} data-page="${page - 1}">«</button>`);
            const start = Math.max(1, page - 2);
            const end = Math.min(totalPages, page + 2);
            if (start > 1) { buttons.push(`<button data-page="1">1</button>`); if (start > 2) buttons.push('<span style="padding: 0 .5rem; color: var(--gray-400);">...</span>'); }
            for (let i = start; i <= end; i++) buttons.push(`<button class="${i === page ? 'active' : ''}" data-page="${i}">${i}</button>`);
            if (end < totalPages) { if (end < totalPages - 1) buttons.push('<span style="padding: 0 .5rem; color: var(--gray-400);">...</span>'); buttons.push(`<button data-page="${totalPages}">${totalPages}</button>`); }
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
        }
    };

    // ======================================================
    // BANNERS PAGE (ADMIN)
    // ======================================================
    const BannersPage = {
        init() {
            this.bindRefresh();
            this.bindNew();
            this.load();
        },
        bindRefresh() {
            const btn = document.getElementById('refreshBanners');
            if (btn && !btn.dataset.bound) {
                btn.dataset.bound = 'true';
                btn.addEventListener('click', async () => {
                    btn.classList.add('loading');
                    await this.load();
                    btn.classList.remove('loading');
                    Toast.info('Banners atualizados');
                });
            }
        },
        bindNew() {
            const btn = document.getElementById('btnNewBanner');
            if (btn && !btn.dataset.bound) {
                btn.dataset.bound = 'true';
                btn.addEventListener('click', () => BannerModal.open(null));
            }
        },
        async load() {
            const container = document.getElementById('bannersList');
            const hint = document.getElementById('bannersCountHint');
            if (!container) return;
            container.innerHTML = '<div class="loading"><i class="fas fa-spinner fa-spin"></i> Carregando...</div>';
            try {
                const banners = await API.get('/banners/admin/list');
                if (hint) hint.textContent = `${banners.length} banner(s)`;

                if (banners.length === 0) {
                    container.innerHTML = '<div class="table-empty">Nenhum banner cadastrado. Clique em "Novo Banner" para começar.</div>';
                    return;
                }

                container.innerHTML = `<div class="banner-list">${banners.map(b => {
                    // Se não tiver imagem mobile, usa um placeholder visual
                    const mobileImg = b.image_url_mobile || b.image_url;
                    const hasMobile = !!b.image_url_mobile;

                    return `
                    <div class="banner-item">
                        <div class="banner-item-images">
                            <!-- Imagem Desktop -->
                            <div class="banner-image-preview desktop">
                                <img src="${Utils.escapeAttr(b.image_url)}" alt="Desktop: ${Utils.escapeAttr(b.title)}">
                                <span>Desktop</span>
                            </div>
                            <!-- Imagem Mobile -->
                            <div class="banner-image-preview mobile">
                                <img src="${Utils.escapeAttr(mobileImg)}" alt="Mobile: ${Utils.escapeAttr(b.title)}" style="${!hasMobile ? 'opacity: 0.5;' : ''}">
                                <span>${hasMobile ? 'Mobile' : 'Fallback'}</span>
                            </div>
                        </div>
                        
                        <div class="banner-item-info">
                            <h4 class="banner-item-title">${Utils.escapeHtml(b.title)}</h4>
                            <p class="banner-item-subtitle">${Utils.escapeHtml(b.subtitle || 'Sem subtítulo')}</p>
                            <div class="banner-item-meta">
                                ${b.link ? `<span class="banner-item-link"><i class="fas fa-link"></i> ${Utils.escapeHtml(b.link)}</span>` : ''}
                                <span class="banner-item-order"><i class="fas fa-sort-numeric-up"></i> Posição: ${b.sort_order}</span>
                                <span class="banner-item-status ${b.is_active ? 'active' : 'inactive'}">${b.is_active ? 'Ativo' : 'Inativo'}</span>
                            </div>
                        </div>
                        
                        <div class="banner-item-actions">
                            <button class="coupon-action-btn coupon-action-btn--edit" data-action="edit" data-id="${b.id}" title="Editar">
                                <i class="fas fa-edit"></i>
                            </button>
                            <button class="coupon-action-btn coupon-action-btn--delete" data-action="delete" data-id="${b.id}" title="Excluir">
                                <i class="fas fa-trash-alt"></i>
                            </button>
                        </div>
                    </div>
                `}).join('')}</div>`;

                container.querySelectorAll('[data-action]').forEach(btn => {
                    btn.addEventListener('click', () => {
                        const action = btn.dataset.action;
                        const id = btn.dataset.id;
                        if (action === 'edit') {
                            const banner = banners.find(b => b.id == id);
                            BannerModal.open(banner);
                        }
                        if (action === 'delete') this.delete(id);
                    });
                });
            } catch (error) {
                console.error(error);
                container.innerHTML = '<div class="table-empty">Erro ao carregar banners.</div>';
            }
        },
        async delete(id) {
            if (!confirm('Excluir este banner permanentemente?')) return;
            try {
                await API.delete(`/banners/${id}`);
                Toast.success('Banner excluído');
                await this.load();
            } catch (error) {
                Toast.error('Erro ao excluir banner');
            }
        }
    };

    // ======================================================
    // BANNER MODAL (CRIAR/EDITAR)
    // ======================================================
    const BannerModal = {
        ctrl: null,
        isNew: true,
        currentId: null,
        init() {
            this.ctrl = {
                modal: document.getElementById('bannerModal'), // Precisamos criar este modal no HTML
                body: document.getElementById('bannerModalBody'),
                closeBtn: document.getElementById('closeBannerModal'),
            };
            const { modal, closeBtn } = this.ctrl;
            if (!modal) return;
            closeBtn?.addEventListener('click', () => this.close());
            modal?.addEventListener('click', (e) => { if (e.target === modal) this.close(); });
            document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && modal.classList.contains('active')) this.close(); });
        },
        open(banner = null) {
            this.isNew = !banner;
            this.currentId = banner?.id || null;
            this.renderForm(banner);
            this.ctrl.modal.classList.add('active');
            document.body.style.overflow = 'hidden';
        },
        close() {
            this.ctrl.modal.classList.remove('active');
            document.body.style.overflow = '';
        },
        renderForm(b) {
            const { body } = this.ctrl;
            const data = b || { title: '', subtitle: '', image_url: '', image_url_mobile: '', link: '', sort_order: 0, is_active: true };
            
            body.innerHTML = `
                <div class="detail-header" style="margin-bottom: 1.25rem;">
                    <div class="detail-header-icon"><i class="fas fa-images"></i></div>
                    <div class="detail-header-info">
                        <h2>${this.isNew ? 'Novo Banner' : 'Editar Banner'}</h2>
                        <p>Configure os dados do banner</p>
                    </div>
                </div>
                <form id="bannerForm" class="coupon-form">
                    <div class="form-grid">
                        <div class="form-group form-group-full">
                            <label for="bannerTitle">Título *</label>
                            <input type="text" id="bannerTitle" name="title" required maxlength="100" value="${Utils.escapeAttr(data.title)}" placeholder="Ex: Coleção de Verão">
                        </div>
                        <div class="form-group form-group-full">
                            <label for="bannerSubtitle">Subtítulo</label>
                            <input type="text" id="bannerSubtitle" name="subtitle" maxlength="255" value="${Utils.escapeAttr(data.subtitle || '')}" placeholder="Ex: Novidades exclusivas com 20% OFF">
                        </div>

                        <!-- ✅ IMAGENS AGRUPADAS -->
                        <div class="form-group form-group-full">
                            <label>Imagens do Banner</label>
                            <div class="banner-image-fields">
                                
                                <!-- IMAGEM DESKTOP -->
                                <div class="banner-image-field desktop">
                                    <div class="banner-image-preview-box ${data.image_url ? 'has-image' : ''}" id="bannerImagePreviewDesktop">
                                        ${data.image_url 
                                            ? `<img src="${Utils.escapeAttr(data.image_url)}" alt="Preview Desktop">` 
                                            : '<i class="fas fa-image"></i><span>Desktop</span>'}
                                    </div>
                                    <div class="banner-image-inputs">
                                        <div class="form-group">
                                            <label for="bannerImageUrl">URL da Imagem Desktop (Paisagem) *</label>
                                            <div class="input-with-btn">
                                                <input type="text" id="bannerImageUrl" name="image_url" value="${Utils.escapeAttr(data.image_url)}" placeholder="https://exemplo.com/imagem-horizontal.jpg">
                                                <button type="button" class="btn btn-secondary btn-sm" id="bannerPreviewUrlBtnDesktop"><i class="fas fa-eye"></i></button>
                                            </div>
                                        </div>
                                        <div class="form-group">
                                            <label for="bannerImageFile">Ou faça upload</label>
                                            <div class="input-with-btn">
                                                <input type="file" id="bannerImageFile" accept="image/*">
                                                <button type="button" class="btn btn-secondary btn-sm" id="bannerUploadBtnDesktop"><i class="fas fa-upload"></i></button>
                                            </div>
                                            <small class="form-hint" id="bannerUploadStatusDesktop"></small>
                                        </div>
                                    </div>
                                </div>

                                <!-- IMAGEM MOBILE -->
                                <div class="banner-image-field mobile">
                                    <div class="banner-image-preview-box ${data.image_url_mobile ? 'has-image' : ''}" id="bannerImagePreviewMobile">
                                        ${data.image_url_mobile 
                                            ? `<img src="${Utils.escapeAttr(data.image_url_mobile)}" alt="Preview Mobile">` 
                                            : '<i class="fas fa-mobile-alt"></i><span>Mobile</span>'}
                                    </div>
                                    <div class="banner-image-inputs">
                                        <div class="form-group">
                                            <label for="bannerImageUrlMobile">URL da Imagem Mobile (Retrato) - Opcional</label>
                                            <div class="input-with-btn">
                                                <input type="text" id="bannerImageUrlMobile" name="image_url_mobile" value="${Utils.escapeAttr(data.image_url_mobile || '')}" placeholder="https://exemplo.com/imagem-vertical.jpg">
                                                <button type="button" class="btn btn-secondary btn-sm" id="bannerPreviewUrlBtnMobile"><i class="fas fa-eye"></i></button>
                                            </div>
                                            <small class="form-hint">Se não informada, a imagem desktop será usada no mobile.</small>
                                        </div>
                                        <div class="form-group">
                                            <label for="bannerImageFileMobile">Ou faça upload</label>
                                            <div class="input-with-btn">
                                                <input type="file" id="bannerImageFileMobile" accept="image/*">
                                                <button type="button" class="btn btn-secondary btn-sm" id="bannerUploadBtnMobile"><i class="fas fa-upload"></i></button>
                                            </div>
                                            <small class="form-hint" id="bannerUploadStatusMobile"></small>
                                        </div>
                                    </div>
                                </div>

                            </div>
                        </div>

                        <div class="form-group form-group-full">
                            <label for="bannerLink">Link (destino ao clicar)</label>
                            <input type="text" id="bannerLink" name="link" value="${Utils.escapeAttr(data.link || '')}" placeholder="/categoria?category=vestuario">
                        </div>
                        <div class="form-group">
                            <label for="bannerSort">Posição no Carrossel</label>
                            <input type="number" id="bannerSort" name="sort_order" min="0" value="${data.sort_order || 0}">
                            <small class="form-hint">Menor número aparece primeiro.</small>
                        </div>
                        <div class="form-group">
                            <label for="bannerActive">Status</label>
                            <select id="bannerActive" name="is_active">
                                <option value="true" ${data.is_active ? 'selected' : ''}>Ativo</option>
                                <option value="false" ${!data.is_active ? 'selected' : ''}>Inativo</option>
                            </select>
                        </div>
                    </div>
                    <div class="form-actions" style="margin-top: 1.5rem;">
                        <button type="button" class="btn btn-secondary" id="cancelBannerBtn">Cancelar</button>
                        <button type="submit" class="btn btn-primary" id="saveBannerBtn">Salvar</button>
                    </div>
                </form>
            `;

            // Helper para configurar o preview e upload
            const setupImageField = (prefix) => {
                const urlInput = body.querySelector(`#bannerImageUrl${prefix === 'Desktop' ? '' : 'Mobile'}`);
                const fileInput = body.querySelector(`#bannerImageFile${prefix === 'Desktop' ? '' : 'Mobile'}`);
                const preview = body.querySelector(`#bannerImagePreview${prefix}`);
                const status = body.querySelector(`#bannerUploadStatus${prefix}`);
                const previewBtn = body.querySelector(`#bannerPreviewUrlBtn${prefix}`);
                const uploadBtn = body.querySelector(`#bannerUploadBtn${prefix}`);

                const updatePreview = (url) => {
                    if (url) {
                        preview.innerHTML = `<img src="${url}" alt="Preview ${prefix}">`;
                        preview.classList.add('has-image');
                    } else {
                        preview.innerHTML = prefix === 'Desktop' 
                            ? '<i class="fas fa-image"></i><span>Desktop</span>' 
                            : '<i class="fas fa-mobile-alt"></i><span>Mobile</span>';
                        preview.classList.remove('has-image');
                    }
                };

                previewBtn?.addEventListener('click', () => {
                    const url = urlInput.value.trim();
                    if (url) updatePreview(url);
                });

                uploadBtn?.addEventListener('click', async () => {
                    const file = fileInput.files?.[0];
                    if (!file) {
                        status.textContent = 'Selecione um arquivo.';
                        status.style.color = '#dc2626';
                        return;
                    }
                    status.textContent = 'Enviando...';
                    status.style.color = '#737373';
                    uploadBtn.disabled = true;
                    try {
                        const url = await Uploader.upload(file);
                        urlInput.value = url;
                        updatePreview(url);
                        status.textContent = 'Upload concluído!';
                        status.style.color = '#22c55e';
                    } catch (err) {
                        status.textContent = err.message;
                        status.style.color = '#dc2626';
                    } finally {
                        uploadBtn.disabled = false;
                    }
                });
            };

            setupImageField('Desktop');
            setupImageField('Mobile');

            body.querySelector('#cancelBannerBtn').addEventListener('click', () => this.close());
            body.querySelector('#bannerForm').addEventListener('submit', (e) => this.handleSubmit(e));
        },
        async handleSubmit(e) {
            e.preventDefault();
            const form = e.target;
            const btn = document.getElementById('saveBannerBtn');
            const original = btn.innerHTML;
            btn.disabled = true;
            btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Salvando...';

            const formData = new FormData(form);
            const data = {
                title: formData.get('title').trim(),
                subtitle: formData.get('subtitle').trim() || null,
                image_url: formData.get('image_url').trim(),
                image_url_mobile: formData.get('image_url_mobile').trim() || null, // <-- NOVO
                link: formData.get('link').trim() || null,
                sort_order: parseInt(formData.get('sort_order')) || 0,
                is_active: formData.get('is_active') === 'true',
            };

            if (!data.image_url) {
                Toast.error('A imagem desktop é obrigatória');
                btn.disabled = false;
                btn.innerHTML = original;
                return;
            }

            try {
                if (this.isNew) {
                    await API.post('/banners', data);
                    Toast.success('Banner criado!');
                } else {
                    await API.put(`/banners/${this.currentId}`, data);
                    Toast.success('Banner atualizado!');
                }
                this.close();
                await BannersPage.load();
            } catch (error) {
                Toast.error(error.data?.error || 'Erro ao salvar banner');
                btn.disabled = false;
                btn.innerHTML = original;
            }
        },
    };

    // ======================================================
    // METRICS DETAIL MODAL (Drill-down dos KPIs) - COM ORDENAÇÃO
    // ======================================================
    const MetricsDetailModal = {
        ctrl: null,
        currentType: 'revenue',
        currentPeriod: '30d',
        currentPage: 1,
        limit: 20,
        filters: { status: '' },
        sortState: { sort: null, order: 'asc' }, // ✅ NOVO ESTADO DE ORDENAÇÃO

        init() {
            this.ctrl = {
                modal: document.getElementById('metricsDetailModal'),
                body: document.getElementById('metricsDetailBody'),
                closeBtn: document.getElementById('closeMetricsDetail'),
            };
            const { modal, closeBtn } = this.ctrl;
            if (!modal) return;

            closeBtn?.addEventListener('click', () => this.close());
            modal?.addEventListener('click', (e) => {
                if (e.target === modal) this.close();
            });
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && modal?.classList.contains('active')) this.close();
            });
        },

        async open(type, period = '30d') {
            this.currentType = type;
            this.currentPeriod = period;
            this.currentPage = 1;
            this.filters.status = '';
            this.sortState = { sort: null, order: 'asc' }; // Reseta a ordenação

            const { modal, body } = this.ctrl;
            if (!modal || !body) return;

            ModalStack.push('metricsDetail', modal);
            modal.classList.add('active');
            document.body.style.overflow = 'hidden';

            body.innerHTML = '<div class="loading"><i class="fas fa-spinner fa-spin"></i><span>Carregando...</span></div>';

            await this.load();
        },

        async load() {
            const { body } = this.ctrl;
            if (!body) return;

            TableLoader.start(body);

            try {
                const params = new URLSearchParams({
                    type: this.currentType,
                    period: this.currentPeriod,
                    page: this.currentPage,
                    limit: this.limit,
                });
                if (this.filters.status) params.set('status', this.filters.status);

                const data = await API.get(`/metrics/detail?${params.toString()}`);
                this.render(data);
            } catch (error) {
                console.error('Erro ao carregar detalhes da métrica:', error);
                body.innerHTML = '<div class="table-empty">Erro ao carregar detalhes. Tente novamente.</div>';
            } finally {
                TableLoader.stop(body);
            }
        },

        // ✅ NOVO: Função genérica de ordenação
        sortItems(items) {
            if (!this.sortState.sort) return items;

            const { sort, order } = this.sortState;
            const multiplier = order === 'asc' ? 1 : -1;

            return [...items].sort((a, b) => {
                const valA = a[sort];
                const valB = b[sort];

                // Trata nulos/undefined
                if (valA === null || valA === undefined) return 1;
                if (valB === null || valB === undefined) return -1;

                // Números
                if (typeof valA === 'number' && typeof valB === 'number') {
                    return (valA - valB) * multiplier;
                }

                // Datas (comparação por timestamp)
                if (sort.includes('_at') || sort === 'date') {
                    return (new Date(valA).getTime() - new Date(valB).getTime()) * multiplier;
                }

                // Strings (case insensitive)
                return String(valA).localeCompare(String(valB), 'pt-BR', { sensitivity: 'base' }) * multiplier;
            });
        },

        // ✅ NOVO: Gerenciador de cliques no cabeçalho
        handleSort(key) {
            if (this.sortState.sort === key) {
                this.sortState.order = this.sortState.order === 'asc' ? 'desc' : 'asc';
            } else {
                this.sortState.sort = key;
                this.sortState.order = 'asc';
            }
            // Não precisamos recarregar da API, apenas re-renderizar
            // Mas precisamos do último `data` para não perder o resumo
            // Vamos re-renderizar usando o último `data` salvo (ou chamar load novamente por segurança)
            // Como os dados são paginados, o mais simples é chamar load() para manter a consistência
            // Mas para performance, vamos apenas re-renderizar se tivermos os dados em cache
            // Neste caso, vou chamar load() para garantir.
            this.load();
        },

        render(data) {
            const { body } = this.ctrl;
            
            const config = {
                revenue:   { title: 'Detalhes da Receita', icon: 'fa-dollar-sign', color: 'accent' },
                orders:    { title: 'Detalhes dos Pedidos', icon: 'fa-shopping-bag', color: 'blue' },
                customers: { title: 'Novos Clientes', icon: 'fa-user-plus', color: 'purple' },
                ticket:    { title: 'Detalhes do Ticket Médio', icon: 'fa-receipt', color: 'green' },
            };
            const cfg = config[this.currentType] || config.revenue;

            let headerHtml = `
                <div class="detail-header">
                    <button class="back-modal" aria-label="Voltar" data-action="back">
                        <i class="fas fa-arrow-left"></i>
                    </button>
                    <div class="detail-header-icon metrics-kpi-icon-${cfg.color}">
                        <i class="fas ${cfg.icon}"></i>
                    </div>
                    <div class="detail-header-info">
                        <h2>${cfg.title}</h2>
                        <p>Período: ${data.period || this.currentPeriod}</p>
                    </div>
                </div>
            `;

            let summaryHtml = '';
            if (data.summary) {
                const s = data.summary;
                const items = [];
                if (this.currentType === 'revenue') {
                    items.push({ label: 'Total de Pedidos', value: s.total });
                    items.push({ label: 'Receita Total', value: Utils.formatPrice(s.total_revenue), accent: true });
                    items.push({ label: 'Ticket Médio', value: Utils.formatPrice(s.avg_ticket) });
                } else if (this.currentType === 'customers') {
                    items.push({ label: 'Total de Novos Clientes', value: s.total });
                    items.push({ label: 'Desses, Compraram', value: s.buyers, accent: true });
                } else if (this.currentType === 'orders') {
                    items.push({ label: 'Total', value: s.total, accent: true });
                    items.push({ label: 'Pendentes', value: s.pending });
                    items.push({ label: 'Pagos', value: s.paid });
                    items.push({ label: 'Enviados', value: s.shipped });
                    items.push({ label: 'Entregues', value: s.delivered });
                    items.push({ label: 'Cancelados', value: s.cancelled });
                } else if (this.currentType === 'ticket') {
                    items.push({ label: 'Total de Pedidos', value: s.total_orders });
                    items.push({ label: 'Ticket Médio', value: Utils.formatPrice(s.avg_ticket), accent: true });
                    items.push({ label: 'Mediana', value: Utils.formatPrice(s.median_ticket) });
                    items.push({ label: 'Ticket Mínimo', value: Utils.formatPrice(s.min_ticket) });
                    items.push({ label: 'Ticket Máximo', value: Utils.formatPrice(s.max_ticket) });
                    items.push({ label: 'Receita Total', value: Utils.formatPrice(s.total_revenue) });
                }

                summaryHtml = `
                    <div class="metrics-detail-summary">
                        ${items.map(item => `
                            <div class="detail-item">
                                <span class="detail-item-label">${item.label}</span>
                                <span class="detail-item-value ${item.accent ? 'accent' : ''}">${item.value}</span>
                            </div>
                        `).join('')}
                    </div>
                `;
            }

            let filtersHtml = '';
            if (this.currentType === 'orders') {
                filtersHtml = `
                    <div class="metrics-detail-filters">
                        <label for="metricStatusFilter">Filtrar por status:</label>
                        <select id="metricStatusFilter">
                            <option value="">Todos</option>
                            <option value="pending" ${this.filters.status === 'pending' ? 'selected' : ''}>Pendente</option>
                            <option value="paid" ${this.filters.status === 'paid' ? 'selected' : ''}>Pago</option>
                            <option value="shipped" ${this.filters.status === 'shipped' ? 'selected' : ''}>Enviado</option>
                            <option value="delivered" ${this.filters.status === 'delivered' ? 'selected' : ''}>Entregue</option>
                            <option value="cancelled" ${this.filters.status === 'cancelled' ? 'selected' : ''}>Cancelado</option>
                        </select>
                    </div>
                `;
            }

            // ✅ APLICA A ORDENAÇÃO ANTES DE RENDERIZAR
            const sortedItems = this.sortItems(data.items || []);

            let tableHtml = '';
            if (!sortedItems || sortedItems.length === 0) {
                tableHtml = '<div class="table-empty">Nenhum registro encontrado no período.</div>';
            } else {
                if (this.currentType === 'revenue') {
                    tableHtml = this.renderRevenueTable(sortedItems);
                } else if (this.currentType === 'orders') {
                    tableHtml = this.renderOrdersTable(sortedItems);
                } else if (this.currentType === 'customers') {
                    tableHtml = this.renderCustomersTable(sortedItems);
                } else if (this.currentType === 'ticket') {
                    tableHtml = this.renderTicketTable(data); // Ticket não usa tabela clássica
                }
            }

            let paginationHtml = '';
            if (data.pagination && data.pagination.pages > 1) {
                const { page, pages } = data.pagination;
                const buttons = [];
                buttons.push(`<button ${page === 1 ? 'disabled' : ''} data-page="${page - 1}">«</button>`);
                for (let i = 1; i <= pages; i++) {
                    buttons.push(`<button class="${i === page ? 'active' : ''}" data-page="${i}">${i}</button>`);
                }
                buttons.push(`<button ${page === pages ? 'disabled' : ''} data-page="${page + 1}">»</button>`);
                paginationHtml = `<div class="pagination">${buttons.join('')}</div>`;
            }

            body.innerHTML = headerHtml + summaryHtml + filtersHtml + tableHtml + paginationHtml;

            // Eventos
            body.querySelector('[data-action="back"]')?.addEventListener('click', () => this.handleBack());
            
            if (this.currentType === 'orders') {
                body.querySelector('#metricStatusFilter')?.addEventListener('change', (e) => {
                    this.filters.status = e.target.value;
                    this.currentPage = 1;
                    this.load();
                });
            }

            // ✅ ADICIONA OS EVENTOS DE CLIQUE NOS CABEÇALHOS ORDENÁVEIS
            body.querySelectorAll('th[data-sort]').forEach(th => {
                th.addEventListener('click', () => {
                    this.handleSort(th.dataset.sort);
                });
            });

            body.querySelectorAll('button[data-page]').forEach(btn => {
                btn.addEventListener('click', () => {
                    this.currentPage = parseInt(btn.dataset.page);
                    this.load();
                });
            });
        },

        // ✅ Helper para renderizar o cabeçalho da tabela com setas de ordenação
        buildSortableHeader(label, key) {
            const isActive = this.sortState.sort === key;
            const arrow = isActive 
                ? (this.sortState.order === 'asc' ? 'fa-sort-up' : 'fa-sort-down') 
                : 'fa-sort';
            return `<th data-sort="${key}" class="sortable ${isActive ? 'sort-' + this.sortState.order : ''}">${label} <i class="fas ${arrow}" style="font-size: 0.7em; opacity: 0.7; margin-left: 4px;"></i></th>`;
        },

        renderRevenueTable(items) {
            return `<div class="table-wrapper"><table class="data-table metrics-detail-table">
                <thead><tr>
                    ${this.buildSortableHeader('Pedido', 'id')}
                    ${this.buildSortableHeader('Data', 'created_at')}
                    ${this.buildSortableHeader('Cliente', 'user_name')}
                    ${this.buildSortableHeader('Pagamento', 'payment_method')}
                    ${this.buildSortableHeader('Status', 'status')}
                    ${this.buildSortableHeader('Total', 'total')}
                </tr></thead>
                <tbody>
                    ${items.map(o => `
                        <tr>
                            <td><strong>#${o.id}</strong></td>
                            <td>${Utils.formatDate(o.created_at)}</td>
                            <td>
                                <div class="metrics-detail-customer-name">${Utils.escapeHtml(o.user_name || '—')}</div>
                                <div class="metrics-detail-customer-email">${Utils.escapeHtml(o.user_email || '')}</div>
                            </td>
                            <td class="col-center">${o.payment_method || '—'}</td>
                            <td class="col-status"><span class="badge-status ${o.status}">${o.status}</span></td>
                            <td class="col-money"><strong>${Utils.formatPrice(o.total)}</strong></td>
                        </tr>
                    `).join('')}
                </tbody>
            </table></div>`;
        },

        renderOrdersTable(items) {
            return `<div class="table-wrapper"><table class="data-table metrics-detail-table">
                <thead><tr>
                    ${this.buildSortableHeader('Pedido', 'id')}
                    ${this.buildSortableHeader('Data', 'created_at')}
                    ${this.buildSortableHeader('Cliente', 'user_name')}
                    ${this.buildSortableHeader('Pagamento', 'payment_method')}
                    ${this.buildSortableHeader('Status', 'status')}
                    ${this.buildSortableHeader('Total', 'total')}
                </tr></thead>
                <tbody>
                    ${items.map(o => `
                        <tr>
                            <td><strong>#${o.id}</strong></td>
                            <td>${Utils.formatDate(o.created_at)}</td>
                            <td>
                                <div class="metrics-detail-customer-name">${Utils.escapeHtml(o.user_name || '—')}</div>
                                <div class="metrics-detail-customer-email">${Utils.escapeHtml(o.user_email || '')}</div>
                            </td>
                            <td class="col-center">${o.payment_method || '—'}</td>
                            <td class="col-status"><span class="badge-status ${o.status}">${o.status}</span></td>
                            <td class="col-money"><strong>${Utils.formatPrice(o.total)}</strong></td>
                        </tr>
                    `).join('')}
                </tbody>
            </table></div>`;
        },

        renderCustomersTable(items) {
            return `<div class="table-wrapper"><table class="data-table metrics-detail-table">
                <thead><tr>
                    ${this.buildSortableHeader('Cliente', 'full_name')}
                    ${this.buildSortableHeader('E-mail', 'email')}
                    ${this.buildSortableHeader('Registro', 'registered_at')}
                    ${this.buildSortableHeader('Pedidos', 'orders_count')}
                    ${this.buildSortableHeader('Total Gasto', 'total_spent')}
                </tr></thead>
                <tbody>
                    ${items.map(c => `
                        <tr>
                            <td><strong>${Utils.escapeHtml(c.full_name)}</strong></td>
                            <td>${Utils.escapeHtml(c.email)}</td>
                            <td>${Utils.formatDate(c.registered_at)}</td>
                            <td class="col-center">${c.orders_count}</td>
                            <td class="col-money"><strong>${Utils.formatPrice(c.total_spent)}</strong></td>
                        </tr>
                    `).join('')}
                </tbody>
            </table></div>`;
        },

        renderTicketTable(data) {
            // Ticket não usa tabela clássica, mas mantém o layout existente
            return `
                <div class="detail-section">
                    <h3>Distribuição de Tickets</h3>
                    <div class="ticket-bars">
                        ${(data.distribution || []).map(d => {
                            const maxCount = Math.max(...(data.distribution || []).map(x => x.count), 1);
                            const width = (d.count / maxCount) * 100;
                            return `
                                <div class="ticket-bar-row">
                                    <span class="ticket-bar-label">${d.range}</span>
                                    <div class="ticket-bar-track">
                                        <div class="ticket-bar-fill" style="width: ${width}%;"></div>
                                    </div>
                                    <span class="ticket-bar-value">${d.count} <small>pedidos</small></span>
                                </div>
                            `;
                        }).join('')}
                    </div>
                </div>
                <div class="detail-section">
                    <h3>Top 5 Pedidos Acima da Média</h3>
                    <div class="ranking-list">
                        ${(data.top_above_avg || []).map(o => `
                            <div class="ranking-item">
                                <div class="ranking-position">#${o.id}</div>
                                <div class="ranking-info">
                                    <div class="ranking-name">${Utils.escapeHtml(o.user_name || '—')}</div>
                                    <div class="ranking-meta">${Utils.formatDate(o.created_at)}</div>
                                </div>
                                <div class="ranking-value">${Utils.formatPrice(o.total)}</div>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `;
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
            ModalStack.closeFrom('metricsDetail');
            if (modal) modal.classList.remove('active');
            document.body.style.overflow = '';
        },
    };

        // ======================================================
    // CLIENTS PAGE
    // ======================================================
    const ClientsPage = {
        filters: { q: '', status: 'all' },
        allClients: [],
        currentPage: 1,
        itemsPerPage: 20,

        init() {
            this.bindFilters();
            this.bindRefresh();
            this.bindPagination();
            this.load();
        },

        bindFilters() {
            const toggle = document.getElementById('clientsFiltersToggle');
            const panel = document.getElementById('clientsFiltersPanel');
            const searchInput = document.getElementById('clientsSearch');
            const statusSelect = document.getElementById('clientsStatusFilter');
            const clearBtn = document.getElementById('clearClientsFilters');

            toggle?.addEventListener('click', () => {
                const isOpen = toggle.classList.toggle('open');
                panel.classList.toggle('open', isOpen);
            });

            let debounceTimer;
            searchInput?.addEventListener('input', (e) => {
                clearTimeout(debounceTimer);
                debounceTimer = setTimeout(() => {
                    this.filters.q = e.target.value.trim();
                    this.currentPage = 1;
                    this.load();
                }, 400);
            });

            statusSelect?.addEventListener('change', (e) => {
                this.filters.status = e.target.value;
                this.currentPage = 1;
                this.load();
            });

            clearBtn?.addEventListener('click', () => {
                this.filters = { q: '', status: 'all' };
                if (searchInput) searchInput.value = '';
                if (statusSelect) statusSelect.value = 'all';
                this.currentPage = 1;
                this.load();
            });
        },

        bindRefresh() {
            const btn = document.getElementById('refreshClients');
            if (btn && !btn.dataset.bound) {
                btn.dataset.bound = 'true';
                btn.addEventListener('click', async () => {
                    btn.classList.add('loading');
                    await this.load();
                    btn.classList.remove('loading');
                    Toast.info('Clientes atualizados');
                });
            }
        },

        bindPagination() {
            const container = document.getElementById('clientsPagination');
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
            const container = document.getElementById('clientsList');
            if (!container) return;
            container.innerHTML = '<div class="loading"><i class="fas fa-spinner fa-spin"></i> Carregando...</div>';
            try {
                const params = new URLSearchParams({
                    q: this.filters.q || '',
                    status: this.filters.status || 'all',
                });
                const clients = await API.get(`/clients?${params.toString()}`);
                this.allClients = clients || [];
                this.render();
            } catch (error) {
                console.error(error);
                container.innerHTML = '<div class="table-empty">Erro ao carregar clientes.</div>';
            }
        },

        render() {
            const container = document.getElementById('clientsList');
            const hint = document.getElementById('clientsCountHint');
            const paginationContainer = document.getElementById('clientsPagination');

            if (hint) hint.textContent = `${this.allClients.length} cliente(s)`;

            if (this.allClients.length === 0) {
                container.innerHTML = '<div class="table-empty">Nenhum cliente encontrado.</div>';
                if (paginationContainer) paginationContainer.innerHTML = '';
                return;
            }

            const totalPages = Math.ceil(this.allClients.length / this.itemsPerPage);
            if (this.currentPage > totalPages) this.currentPage = totalPages;
            const start = (this.currentPage - 1) * this.itemsPerPage;
            const pageItems = this.allClients.slice(start, start + this.itemsPerPage);

            container.innerHTML = pageItems.map(c => this.buildClientItem(c)).join('');

            container.querySelectorAll('[data-action]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const action = btn.dataset.action;
                    const id = btn.dataset.id;
                    if (action === 'view') ClientDetailModal.open(id);
                    if (action === 'toggle') this.toggle(id);
                });
            });

            this.renderPagination(paginationContainer, totalPages);
        },

        buildClientItem(c) {
            const initial = (c.full_name || 'C').charAt(0).toUpperCase();
            return `
                <div class="client-item">
                    <div class="client-avatar">${initial}</div>
                    <div class="client-info">
                        <div class="client-name-row">
                            <span class="client-name">${Utils.escapeHtml(c.full_name)}</span>
                            <span class="banner-item-status ${c.is_active ? 'active' : 'inactive'}">${c.is_active ? 'Ativo' : 'Inativo'}</span>
                        </div>
                        <span class="client-email">${Utils.escapeHtml(c.email)}</span>
                        <div class="client-stats">
                            <span class="client-stat"><i class="fas fa-shopping-bag"></i> <strong>${c.orders_count}</strong> pedidos</span>
                            <span class="client-stat"><i class="fas fa-dollar-sign"></i> <strong>${Utils.formatPrice(c.total_spent)}</strong> gastos</span>
                            <span class="client-stat"><i class="fas fa-receipt"></i> Ticket: <strong>${Utils.formatPrice(c.avg_ticket)}</strong></span>
                        </div>
                    </div>
                    <div class="client-actions">
                        <button class="coupon-action-btn coupon-action-btn--usage" data-action="view" data-id="${c.id}" title="Ver detalhes">
                            <i class="fas fa-eye"></i> <span class="btn-label">Detalhes</span>
                        </button>
                        <button class="coupon-action-btn ${c.is_active ? 'coupon-action-btn--delete' : 'coupon-action-btn--edit'}" data-action="toggle" data-id="${c.id}" title="${c.is_active ? 'Desativar' : 'Ativar'}">
                            <i class="fas ${c.is_active ? 'fa-user-slash' : 'fa-user-check'}"></i>
                        </button>
                    </div>
                </div>
            `;
        },

        renderPagination(container, totalPages) {
            if (!container) return;
            if (totalPages <= 1) { container.innerHTML = ''; return; }

            const page = this.currentPage;
            const buttons = [];
            buttons.push(`<button ${page === 1 ? 'disabled' : ''} data-page="${page - 1}">«</button>`);
            const start = Math.max(1, page - 2);
            const end = Math.min(totalPages, page + 2);
            if (start > 1) { buttons.push(`<button data-page="1">1</button>`); if (start > 2) buttons.push('<span style="padding: 0 .5rem; color: var(--gray-400);">...</span>'); }
            for (let i = start; i <= end; i++) buttons.push(`<button class="${i === page ? 'active' : ''}" data-page="${i}">${i}</button>`);
            if (end < totalPages) { if (end < totalPages - 1) buttons.push('<span style="padding: 0 .5rem; color: var(--gray-400);">...</span>'); buttons.push(`<button data-page="${totalPages}">${totalPages}</button>`); }
            buttons.push(`<button ${page === totalPages ? 'disabled' : ''} data-page="${page + 1}">»</button>`);
            container.innerHTML = buttons.join('');
        },

        async toggle(id) {
            if (!confirm('Deseja realmente alterar o status deste cliente?')) return;
            try {
                const result = await API.patch(`/clients/${id}/toggle`, {});
                Toast.success(result.message);
                await this.load();
            } catch (error) {
                Toast.error(error.data?.error || 'Erro ao alterar status');
            }
        },
    };

    // ======================================================
    // CLIENT DETAIL MODAL
    // ======================================================
    const ClientDetailModal = {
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
            modal?.addEventListener('click', (e) => {
                if (e.target === modal) this.close();
            });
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
                        ${c.recent_orders.map(o => `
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
                        <div class="detail-item">
                            <span class="detail-item-label">Pedidos</span>
                            <span class="detail-item-value accent">${c.orders_count}</span>
                        </div>
                        <div class="detail-item">
                            <span class="detail-item-label">Total Gasto</span>
                            <span class="detail-item-value accent">${Utils.formatPrice(c.total_spent)}</span>
                        </div>
                        <div class="detail-item">
                            <span class="detail-item-label">Ticket Médio</span>
                            <span class="detail-item-value">${Utils.formatPrice(c.avg_ticket)}</span>
                        </div>
                        <div class="detail-item">
                            <span class="detail-item-label">Cancelados</span>
                            <span class="detail-item-value">${c.cancelled_count}</span>
                        </div>
                    </div>
                </div>

                <div class="detail-section">
                    <h3>👤 Dados Pessoais</h3>
                    <div class="detail-grid">
                        <div class="detail-item">
                            <span class="detail-item-label">CPF</span>
                            <span class="detail-item-value">${Utils.escapeHtml(c.cpf || '—')}</span>
                        </div>
                        <div class="detail-item">
                            <span class="detail-item-label">Telefone</span>
                            <span class="detail-item-value">${Utils.escapeHtml(c.phone || '—')}</span>
                        </div>
                        <div class="detail-item">
                            <span class="detail-item-label">Nascimento</span>
                            <span class="detail-item-value">${c.birth_date ? Utils.formatDate(c.birth_date) : '—'}</span>
                        </div>
                        <div class="detail-item">
                            <span class="detail-item-label">Gênero</span>
                            <span class="detail-item-value">${Utils.escapeHtml(c.gender || '—')}</span>
                        </div>
                        <div class="detail-item">
                            <span class="detail-item-label">Cadastro</span>
                            <span class="detail-item-value">${Utils.formatDate(c.created_at)}</span>
                        </div>
                        <div class="detail-item">
                            <span class="detail-item-label">Último Login</span>
                            <span class="detail-item-value">${c.last_login_at ? Utils.formatDate(c.last_login_at) : '—'}</span>
                        </div>
                    </div>
                </div>

                ${addressLines.length > 0 ? `
                    <div class="detail-section">
                        <h3>📍 Endereço</h3>
                        <div class="order-detail-address">
                            ${addressLines.map(l => `<div>${Utils.escapeHtml(l)}</div>`).join('')}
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
            ModalStack.remove('clientDetail');
            if (modal) modal.classList.remove('active');
            document.body.style.overflow = ModalStack.size() > 0 ? 'hidden' : '';
        },
    };

    // ======================================================
    // INICIALIZAÇÃO
    // ======================================================
    document.addEventListener('DOMContentLoaded', async () => {
        if (!AdminAuth.requireAuth()) return;

        document.getElementById('adminLogoutBtn')?.addEventListener('click', () => {
            if (confirm('Deseja realmente sair?')) {
                AdminAuth.logout();
            }
        });

        Toast.init();
        Navigation.init();
        DetailModal.init();
        ProductPicker.init();
        DashboardDetailModal.init();
        TopSellersModal.init();
        MovementsModal.init();
        MetricsPage.init();
        MetricsDetailModal.init();
        OrdersPage.init();
        OrderDetailModal.init();
        CouponModal.init();
        CouponUsagesModal.init();
        ReviewsPage.init();
        QnAPage.init();
        CouponsPage.init();
        BannersPage.init(); // Opcional: para carregar ao entrar na tela
        BannerModal.init();
        ClientsPage.init();
ClientDetailModal.init();

        await ProductForm.init();
        await MovementForm.init();

        const recentProductsTable = document.getElementById('recentProductsTable');
        if (recentProductsTable) {
            SortableTable.apply(recentProductsTable, ProductForm.sortState, () => {
                ProductForm.loadRecentProducts();
            });
        }

        const recentMovementsTable = document.getElementById('recentMovementsTable');
        if (recentMovementsTable) {
            SortableTable.apply(recentMovementsTable, MovementForm.sortState, () => {
                MovementForm.loadRecentMovements();
            });
        }

        EditProduct.onEnter();

        document.getElementById('refreshDashboard')?.addEventListener('click', async (e) => {
            const btn = e.currentTarget;
            btn.classList.add('loading');
            await Dashboard.loadAll();
            setTimeout(() => btn.classList.remove('loading'), 500);
            Toast.info('Dashboard atualizado');
        });

        Dashboard.loadAll();

        const flash = sessionStorage.getItem('luxury_admin_flash');
        if (flash) {
            Toast.warning(flash);
            sessionStorage.removeItem('luxury_admin_flash');
        }

        console.log('✅ Admin - Sistema carregado com sucesso!');
    });
})();