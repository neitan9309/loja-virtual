// ======================================================
// public/admin/js/modules/metrics.js
// Dashboard analítico com Chart.js
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado');

    const { API, Utils, Toast } = Admin;

    Admin.MetricsPage = {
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
                    chartRevenue:           'metrics-card-revenue',
                    chartOrdersStatus:      'metrics-card-orders-status',
                    chartPaymentMethods:    'metrics-card-payment-methods',
                    chartTopCategories:     'metrics-card-top-categories',
                    chartStockMovements:    'metrics-card-stock-movements',
                    chartNewCustomers:      'metrics-card-new-customers',
                    chartPriceDistribution: 'metrics-card-price-dist',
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

            const trigger = () => Admin.MetricsDetailModal.open(type, this.period);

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
})();