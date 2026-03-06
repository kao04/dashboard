/**
 * app.js - GestãoBanco Dashboard (100% Client-Side)
 * Salva extratos no LocalStorage do navegador
 */

// ─── Estado Local ─────────────────────────────────────────────────────────────
let transacoesGlobais = [];
let filtroAtual = 'all';

// Charts
let chartBars = null;
let chartPie = null;
let chartLine = null;
let chartLocais = null;

// ─── Utilitários ─────────────────────────────────────────────────────────────
const fmt = (v) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v || 0);
const fmtData = (d) => {
    if (!d) return '--';
    return new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' });
};
const fmtHora = (iso) => iso ? new Date(iso).toLocaleTimeString('pt-BR').substring(0, 5) : '--:--';

function showToast(msg, type = 'success') {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.className = `toast ${type} show`;
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.remove('show'), 3500);
}

function pulseCard(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove('updated');
    void el.offsetWidth;
    el.classList.add('updated');
}

// ─── Lógica de Dados (Calculado no Frontend) ─────────────────────────────────
function calcularDados(transacoes) {
    const agora = new Date();
    const mesAtual = agora.getMonth();
    const anoAtual = agora.getFullYear();
    const inicioMes = new Date(anoAtual, mesAtual, 1);

    const transacoesMes = transacoes.filter(tx => {
        const d = new Date(tx.dataEntrada + 'T12:00:00');
        return d >= inicioMes && d <= agora;
    });

    const totalEntradas = transacoesMes.filter(tx => tx.tipoTransacao === 'CREDITO').reduce((a, t) => a + t.valor, 0);
    const totalSaidas = transacoesMes.filter(tx => tx.tipoTransacao === 'DEBITO').reduce((a, t) => a + t.valor, 0);
    const quantoGuardar = totalEntradas * 0.20;
    const dizimo = totalEntradas * 0.10;
    const livreParaGastar = totalEntradas - totalSaidas - quantoGuardar - dizimo;

    // Resumo mensal (últimos 6 meses)
    const mesesNomes = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    const resumoPorMes = {};
    transacoes.forEach(tx => {
        const d = new Date(tx.dataEntrada + 'T12:00:00');
        const key = `${d.getFullYear()}-${String(d.getMonth()).padStart(2, '0')}`;
        if (!resumoPorMes[key]) resumoPorMes[key] = { mes: mesesNomes[d.getMonth()], entradas: 0, saidas: 0 };
        if (tx.tipoTransacao === 'CREDITO') resumoPorMes[key].entradas += tx.valor;
        else resumoPorMes[key].saidas += tx.valor;
    });
    const resumoMensal = Object.keys(resumoPorMes).sort().slice(-6).map(k => ({
        mes: resumoPorMes[k].mes,
        entradas: parseFloat(resumoPorMes[k].entradas.toFixed(2)),
        saidas: parseFloat(resumoPorMes[k].saidas.toFixed(2)),
    }));

    // Top locais
    const locaisGasto = {};
    transacoesMes.filter(tx => tx.tipoTransacao === 'DEBITO').forEach(tx => {
        const nome = (tx.titulo || tx.descricao || 'Outros').substring(0, 30).trim();
        locaisGasto[nome] = (locaisGasto[nome] || 0) + tx.valor;
    });
    const topLocais = Object.entries(locaisGasto)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([nome, valor]) => ({ nome, valor }));

    return {
        totaisMes: {
            entradas: totalEntradas,
            saidas: totalSaidas,
            quantoGuardar,
            dizimo,
            livreParaGastar,
        },
        resumoMensal,
        topLocais,
        saldo: { disponivel: totalEntradas - totalSaidas, saldoTotal: totalEntradas - totalSaidas },
        extrato: transacoes.slice(0, 100),
        ultimaAtualizacao: new Date().toISOString()
    };
}

// ─── Cards ───────────────────────────────────────────────────────────────────
function renderCards(dados) {
    const { saldo, totaisMes } = dados;
    document.getElementById('val-saldo').textContent = fmt(saldo?.disponivel);
    document.getElementById('val-entradas').textContent = fmt(totaisMes?.entradas);
    document.getElementById('val-saidas').textContent = fmt(totaisMes?.saidas);
    document.getElementById('val-guardar').textContent = fmt(totaisMes?.quantoGuardar);
    document.getElementById('val-dizimo').textContent = fmt(totaisMes?.dizimo);
    document.getElementById('val-livre').textContent = fmt(totaisMes?.livreParaGastar);

    const hoje = new Date();
    const diasRestantes = 30 - hoje.getDate();
    document.getElementById('sub-dizimo').textContent = diasRestantes > 0 ? `10% — reseta em ${diasRestantes} dia(s)` : `10% — reseta amanhã`;

    ['card-saldo', 'card-entradas', 'card-saidas', 'card-guardar', 'card-dizimo', 'card-livre'].forEach(pulseCard);
}

// ─── Gráficos ─────────────────────────────────────────────────────────────────
function renderChartBars(resumoMensal) {
    const ctx = document.getElementById('chart-bars').getContext('2d');
    const data = {
        labels: resumoMensal.map(m => m.mes),
        datasets: [
            { label: 'Entradas', data: resumoMensal.map(m => m.entradas), backgroundColor: 'rgba(0,200,150,0.75)', borderColor: 'rgba(0,200,150,1)', borderWidth: 1, borderRadius: 6 },
            { label: 'Saídas', data: resumoMensal.map(m => m.saidas), backgroundColor: 'rgba(255,77,109,0.65)', borderColor: 'rgba(255,77,109,1)', borderWidth: 1, borderRadius: 6 },
        ],
    };
    const opts = {
        responsive: true, maintainAspectRatio: false,
        plugins: {
            legend: { labels: { color: '#8892a4', font: { family: 'Inter', size: 12 } } },
            tooltip: { backgroundColor: '#161922', bodyColor: '#8892a4', callbacks: { label: c => ` ${fmt(c.parsed.y)}` } },
        },
        scales: {
            x: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#8892a4', font: { family: 'Inter' } } },
            y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#8892a4', font: { family: 'Inter' }, callback: v => `R$ ${v}` } },
        },
    };
    if (chartBars) { chartBars.data = data; chartBars.update(); }
    else chartBars = new Chart(ctx, { type: 'bar', data, options: opts });
}

function renderChartPie(extrato) {
    const ctx = document.getElementById('chart-pie').getContext('2d');
    const entradas = extrato.filter(tx => tx.tipoTransacao === 'CREDITO');
    const grupos = {};
    entradas.forEach(tx => {
        const key = (tx.descricao || tx.titulo || 'Outros').substring(0, 20);
        grupos[key] = (grupos[key] || 0) + tx.valor;
    });
    const cores = ['#ff6b00', '#00c896', '#4d9fff', '#a855f7', '#ffd166', '#ff4d6d', '#06d6a0', '#118ab2'];
    const data = {
        labels: Object.keys(grupos),
        datasets: [{ data: Object.values(grupos), backgroundColor: cores.slice(0, Object.keys(grupos).length), borderColor: '#161922', borderWidth: 2 }],
    };
    const opts = {
        responsive: true, maintainAspectRatio: false, cutout: '65%',
        plugins: { legend: { position: 'bottom', labels: { color: '#8892a4', font: { family: 'Inter' } } } },
    };
    if (chartPie) { chartPie.data = data; chartPie.update(); }
    else chartPie = new Chart(ctx, { type: 'doughnut', data, options: opts });
}

function renderChartLine(resumoMensal) {
    const ctx = document.getElementById('chart-line').getContext('2d');
    const saldos = resumoMensal.map((m, i) => parseFloat(resumoMensal.slice(0, i + 1).reduce((a, x) => a + x.entradas - x.saidas, 0).toFixed(2)));
    const data = {
        labels: resumoMensal.map(m => m.mes),
        datasets: [{ label: 'Saldo Acumulado', data: saldos, borderColor: '#ff6b00', backgroundColor: 'rgba(255,107,0,0.08)', borderWidth: 2.5, fill: true }],
    };
    const opts = {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
            x: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#8892a4' } },
            y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#8892a4', callback: v => `R$ ${v}` } },
        },
    };
    if (chartLine) { chartLine.data = data; chartLine.update(); }
    else chartLine = new Chart(ctx, { type: 'line', data, options: opts });
}

function renderChartLocais(topLocais) {
    const ctx = document.getElementById('chart-locais').getContext('2d');
    if (!topLocais || topLocais.length === 0) return;

    const nomes = topLocais.map(l => l.nome);
    const valores = topLocais.map(l => l.valor);
    const maxVal = Math.max(...valores);

    const cores = valores.map(v => {
        const ratio = v / maxVal;
        if (ratio > 0.7) return 'rgba(255, 77, 109, 0.85)';
        if (ratio > 0.4) return 'rgba(255, 140, 66, 0.85)';
        return 'rgba(255, 209, 102, 0.85)';
    });

    const data = {
        labels: nomes,
        datasets: [{ data: valores, backgroundColor: cores, borderRadius: 6 }],
    };
    const opts = {
        indexAxis: 'y', responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
            x: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#8892a4' } },
            y: { grid: { display: false }, ticks: { color: '#f0f4ff' } },
        },
    };
    if (chartLocais) { chartLocais.data = data; chartLocais.update(); }
    else chartLocais = new Chart(ctx, { type: 'bar', data, options: opts });
}

// ─── Tabela ───────────────────────────────────────────────────────────────────
let txCacheTabela = [];
function renderTabela(extrato) {
    txCacheTabela = extrato;
    const tbody = document.getElementById('table-body');
    const wrapper = document.getElementById('table-wrapper');
    const emptyState = document.getElementById('empty-state');

    if (!extrato || extrato.length === 0) {
        wrapper.style.display = 'none';
        emptyState.style.display = 'flex';
        return;
    }
    wrapper.style.display = '';
    emptyState.style.display = 'none';

    const filtradas = extrato.filter(tx => filtroAtual === 'all' || tx.tipoTransacao === filtroAtual);

    if (filtradas.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" style="text-align:center;padding:32px;color:gray">Nenhuma transação</td></tr>`;
        return;
    }

    tbody.innerHTML = filtradas.slice(0, 50).map(tx => {
        const entrada = tx.tipoTransacao === 'CREDITO';
        return `<tr>
          <td class="tx-date">${fmtData(tx.dataEntrada)}</td>
          <td class="tx-desc">${tx.titulo || tx.descricao || '—'}</td>
          <td><span class="tx-type-badge ${entrada ? 'entrada' : 'saida'}">${entrada ? '↑ Entrada' : '↓ Saída'}</span></td>
          <td class="text-right tx-value ${entrada ? 'entrada' : 'saida'}">${entrada ? '+' : '-'} ${fmt(tx.valor)}</td>
        </tr>`;
    }).join('');
}

document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        filtroAtual = btn.dataset.filter;
        renderTabela(txCacheTabela);
    });
});

function renderMonthPills(resumoMensal) {
    const container = document.getElementById('month-pills');
    const meses = resumoMensal.map(m => m.mes);
    container.innerHTML = meses.map((mes, i) => `<button class="month-pill ${i === meses.length - 1 ? 'active' : ''}">${mes}</button>`).join('');
}

// ─── Agenda / Alarmes ─────────────────────────────────────────────────────────
function renderAgenda() {
    const container = document.getElementById('agenda-cards');
    const hoje = new Date();

    // Próximo domingo
    let diasAte = (7 - hoje.getDay()) % 7 || 7;
    let domingo = new Date(hoje); domingo.setDate(hoje.getDate() + diasAte);

    // Dia 21
    let dia21 = new Date(hoje.getFullYear(), hoje.getMonth(), 21);
    if (hoje.getDate() >= 21) dia21.setMonth(dia21.getMonth() + 1);

    const formatar = (d) => d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' });
    const diasRes = (d) => {
        const diff = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000);
        return diff === 0 ? 'Hoje!' : diff === 1 ? 'Amanhã' : `em ${diff} dias`;
    };

    container.innerHTML = `
      <div class="agenda-card">
        <div class="agenda-icon">📤</div>
        <div class="agenda-info"><span class="agenda-titulo">Enviar Extrato</span><span class="agenda-data">${formatar(domingo)}</span><span class="agenda-countdown">${diasRes(domingo)}</span></div>
        <div class="agenda-actions">
           <a href="https://calendar.google.com/calendar/render?action=TEMPLATE&text=Enviar+Extrato+GestãoBanco&dates=${domingo.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z'}/${domingo.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z'}&details=Importar+extrato+na+plataforma&recur=RRULE:FREQ=WEEKLY;BYDAY=SU" target="_blank" class="agenda-btn gcal">📅 Google Agenda</a>
           <button class="agenda-btn notif" onclick="window.agendarNotif('Domingo Extrato', 'Hora de exportar o extrato!', ${domingo.getTime()})">🔔 Notificar</button>
        </div>
      </div>
      <div class="agenda-card">
        <div class="agenda-icon">🙏</div>
        <div class="agenda-info"><span class="agenda-titulo">Pagar Dízimo</span><span class="agenda-data">Dia ${dia21.getDate()} — todo dia 21</span><span class="agenda-countdown">${diasRes(dia21)}</span></div>
        <div class="agenda-actions">
           <a href="https://calendar.google.com/calendar/render?action=TEMPLATE&text=Pagar+Dízimo&dates=${dia21.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z'}/${dia21.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z'}&details=Pagar+10%25+do+mês&recur=RRULE:FREQ=MONTHLY;BYMONTHDAY=21" target="_blank" class="agenda-btn gcal">📅 Google Agenda</a>
           <button class="agenda-btn notif" onclick="window.agendarNotif('Dízimo 10%', 'Lembrete: pagar dízimo do mês!', ${dia21.getTime()})">🔔 Notificar</button>
        </div>
      </div>`;
}

window.agendarNotif = async (titulo, corpo, ts) => {
    if (!('Notification' in window)) return showToast('⚠️ Sem suporte', 'warn');
    if (await Notification.requestPermission() !== 'granted') return showToast('❌ Negado', 'error');
    const delay = ts - Date.now();
    if (delay <= 0) new Notification(titulo, { body: corpo });
    else setTimeout(() => new Notification(titulo, { body: corpo }), delay);
    showToast(`🔔 Agendado: ${titulo}`, 'success');
};

// ─── Atualização Principal ────────────────────────────────────────────────────
function renderDashboard(dados) {
    document.getElementById('last-update-time').textContent = fmtHora(dados.ultimaAtualizacao);
    if (dados.arquivoImportado) document.getElementById('arquivo-importado').textContent = `✅ ${dados.arquivoImportado}`;

    renderCards(dados);
    renderMonthPills(dados.resumoMensal || []);
    renderAgenda();

    if (dados.resumoMensal?.length) { renderChartBars(dados.resumoMensal); renderChartLine(dados.resumoMensal); }
    if (dados.extrato?.length) { renderChartPie(dados.extrato); renderTabela(dados.extrato); } else renderTabela([]);
    if (dados.topLocais?.length) renderChartLocais(dados.topLocais);
}

// ─── Persistência (LocalStorage) ──────────────────────────────────────────────
function carregarDadosSalvos() {
    try {
        const ls = localStorage.getItem('gestaobanco_txs');
        if (ls) transacoesGlobais = JSON.parse(ls);

        // Verifica se há dados e re-renderiza
        if (transacoesGlobais.length > 0) {
            const dados = calcularDados(transacoesGlobais);
            renderDashboard(dados);
        } else {
            renderAgenda();
        }
        document.querySelector('.live-badge .live-dot').style.background = 'var(--green)';
        document.querySelector('.live-badge span:last-child').textContent = 'Online';
    } catch (e) {
        console.error('Erro ao ler localStorage', e);
        renderAgenda();
    }
}

// ─── Import OFX/CSV (Client-Side) ────────────────────────────────────────────
const inputExtrato = document.getElementById('input-extrato');
const importStatus = document.getElementById('import-status');

if (inputExtrato) {
    inputExtrato.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        importStatus.className = 'import-status loading';
        importStatus.querySelector('span') ? '' : (importStatus.textContent = '⏳ Processando...');

        const reader = new FileReader();
        reader.onload = (evt) => {
            try {
                const conteudo = evt.target.result;
                const { transacoes, formato, total } = window.parsearExtrato(conteudo, file.name);

                if (total === 0) throw new Error('Nenhuma transação encontrada');

                // Mescla com transacoes existentes evitando duplicados pelo ID
                const txExistentesIds = new Set(transacoesGlobais.map(t => t.id));
                const novasTx = transacoes.filter(t => !txExistentesIds.has(t.id));

                transacoesGlobais = [...transacoesGlobais, ...novasTx];

                // Ordena por data decrescente
                transacoesGlobais.sort((a, b) => new Date(b.dataEntrada) - new Date(a.dataEntrada));

                // Salva no navegador!
                localStorage.setItem('gestaobanco_txs', JSON.stringify(transacoesGlobais));

                // Re-calcula tudo
                const dados = calcularDados(transacoesGlobais);
                dados.arquivoImportado = file.name;

                renderDashboard(dados);

                showToast(`✅ ${novasTx.length} novas de ${total} totais (${formato})`, 'success');
                importStatus.className = 'import-status';
                importStatus.innerHTML = `<span id="arquivo-importado">✅ ${file.name}</span>`;
            } catch (err) {
                console.error(err);
                showToast(`❌ ${err.message}`, 'error');
                importStatus.className = 'import-status error';
                importStatus.textContent = `❌ Falha ao importar`;
            }
            inputExtrato.value = '';
        };
        reader.readAsText(file, 'utf-8');
    });
}

document.getElementById('btn-refresh').addEventListener('click', () => carregarDadosSalvos());

// Init
carregarDadosSalvos();
