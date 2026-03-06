/**
 * parser.js - Parseia arquivos OFX e CSV no navegador
 */

function parseOFX(conteudo) {
    const transacoes = [];
    const blocos = conteudo.match(/<STMTTRN>([\s\S]*?)<\/STMTTRN>/gi) || [];

    for (const bloco of blocos) {
        const get = (tag) => {
            const match = bloco.match(new RegExp(`<${tag}>([^<\r\n]+)`, 'i'));
            return match ? match[1].trim() : '';
        };

        const trntype = get('TRNTYPE');
        const dtposted = get('DTPOSTED');
        const valor = parseFloat(get('TRNAMT') || '0');
        const memo = get('MEMO') || get('NAME') || 'Transação';
        const fitid = get('FITID') || Math.random().toString(36).substr(2, 9);

        let dataEntrada = '';
        const dtMatch = dtposted.match(/(\d{4})(\d{2})(\d{2})/);
        if (dtMatch) {
            dataEntrada = `${dtMatch[1]}-${dtMatch[2]}-${dtMatch[3]}`;
        }

        if (!dataEntrada) continue;

        const isCredito = valor > 0 || trntype === 'CREDIT';

        transacoes.push({
            id: fitid,
            dataEntrada,
            tipoTransacao: isCredito ? 'CREDITO' : 'DEBITO',
            tipo: trntype || (isCredito ? 'CREDITO' : 'DEBITO'),
            titulo: memo,
            descricao: memo,
            valor: Math.abs(valor),
            categoria: isCredito ? 'RECEBIMENTO' : 'PAGAMENTO',
        });
    }

    return transacoes;
}

function parseCSV(conteudo) {
    const transacoes = [];
    const sep = conteudo.includes(';') ? ';' : ',';
    const linhas = conteudo.split('\n').map(l => l.trim()).filter(l => l.length > 0);
    if (linhas.length < 2) return [];

    const header = linhas[0].toLowerCase().split(sep).map(h => h.trim().replace(/"/g, ''));
    const idxData = header.findIndex(h => h.includes('data'));
    const idxDesc = header.findIndex(h => h.includes('descri') || h.includes('lançamento') || h.includes('lancamento') || h.includes('histórico') || h.includes('historico') || h.includes('memo'));
    const idxValor = header.findIndex(h => h.includes('valor'));

    if (idxData === -1 || idxValor === -1) {
        throw new Error('Formato de CSV não reconhecido. Certifique-se de exportar do Inter.');
    }

    for (let i = 1; i < linhas.length; i++) {
        const cols = linhas[i].split(sep).map(c => c.trim().replace(/"/g, ''));
        if (cols.length < 2) continue;

        const dataRaw = cols[idxData] || '';
        let dataEntrada = '';
        const dmatch1 = dataRaw.match(/(\d{2})[\/\-](\d{2})[\/\-](\d{4})/);
        const dmatch2 = dataRaw.match(/(\d{4})[\/\-](\d{2})[\/\-](\d{2})/);
        if (dmatch1) dataEntrada = `${dmatch1[3]}-${dmatch1[2]}-${dmatch1[1]}`;
        else if (dmatch2) dataEntrada = `${dmatch2[1]}-${dmatch2[2]}-${dmatch2[3]}`;

        if (!dataEntrada) continue;

        let valorRaw = (cols[idxValor] || '0').replace('R$', '').trim();
        if (valorRaw.match(/\d+\.\d{3},\d+/)) {
            valorRaw = valorRaw.replace(/\./g, '').replace(',', '.');
        } else {
            valorRaw = valorRaw.replace(',', '.');
        }
        const valor = parseFloat(valorRaw) || 0;
        const desc = idxDesc >= 0 ? (cols[idxDesc] || 'Transação') : 'Transação';
        const isCredito = valor >= 0;

        transacoes.push({
            id: `csv_${dataEntrada}_${valor}_${desc}`.replace(/\s+/g, ''),
            dataEntrada,
            tipoTransacao: isCredito ? 'CREDITO' : 'DEBITO',
            tipo: 'Importado',
            titulo: desc,
            descricao: desc,
            valor: Math.abs(valor),
            categoria: isCredito ? 'RECEBIMENTO' : 'PAGAMENTO',
        });
    }

    return transacoes;
}

window.parsearExtrato = function (conteudo, nomeArquivo) {
    const ext = (nomeArquivo || '').toLowerCase().split('.').pop();
    const preview = conteudo.substring(0, 500).toLowerCase();

    let txs = [];
    let formato = '';

    if (ext === 'ofx' || ext === 'qbo' || preview.includes('<ofx>') || preview.includes('ofxheader')) {
        txs = parseOFX(conteudo);
        formato = 'OFX';
    } else if (ext === 'csv' || preview.includes(',') || preview.includes(';')) {
        txs = parseCSV(conteudo);
        formato = 'CSV';
    } else {
        throw new Error('Formato de arquivo não reconhecido. Use OFX ou CSV do Inter.');
    }

    return { transacoes: txs, formato, total: txs.length };
};
