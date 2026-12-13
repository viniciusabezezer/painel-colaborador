/* Ler de novo na tela de conferência: a folha volta ao passo do gabarito com o
   mesmo QR, sem gravar nada e sem pedir o QR de novo. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const raiz = path.join(__dirname, '..', '..');
require(path.join(raiz, 'gabaritos', 'js', 'qrprova.js'));
const Id = require(path.join(raiz, 'gabaritos', 'js', 'identificar.js'));

const qr = 'MLSPROVA1|MLS-2026-B4-1D-01-LIN-DRYT|1D|01|JOSE+MARIA|AVALIACAO+BIMESTRAL';
const lido = { ok: true, respostas: { 1: { valor: 'A', status: 'marcada' }, 2: { valor: 'C', status: 'marcada' } } };

function quadros(fluxo, t, texto, n) {
    let r;
    for (let i = 0; i < n; i++) r = fluxo.quadro({ agora: t + i * 300, qrTexto: texto, ler: () => ({ lido, nitido: 40 }) });
    return r;
}

test('devolver: a mesma folha volta ao gabarito sem mostrar o QR de novo', () => {
    const fluxo = Id.criarFluxo({ aceitar: () => ({ ok: true }) });
    const lida = quadros(fluxo, 0, qr, 3);
    assert.equal(lida.acao, 'registrar');
    const quem = lida.identidade;
    assert.ok(quem);
    /* sem devolver, o mesmo QR é ignorado (folha já lida) */
    assert.equal(fluxo.identidade(), null);
    fluxo.devolver(quem, 5000);
    assert.equal(fluxo.identidade().texto, qr);
    const de_novo = quadros(fluxo, 5000, '', 3);
    assert.equal(de_novo.acao, 'registrar');
    assert.equal(de_novo.qrTexto, qr);
});

test('devolver sem identidade não faz nada', () => {
    const fluxo = Id.criarFluxo({});
    fluxo.devolver(null, 0);
    assert.equal(fluxo.identidade(), null);
});
