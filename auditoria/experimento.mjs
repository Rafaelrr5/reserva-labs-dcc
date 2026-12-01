// Experimento: a v1 corrigida so no que as ferramentas apontam.
//
// Mede #/v1-ajustada (src/v1-ajustada/ReservaV1Ajustada.jsx): os 8 ajustes que
// axe-core e Lighthouse pedem, com o "botao" ainda sendo uma <div onClick>.
//
// Hipotese: nota maxima e zero violacoes nao garantem que a tarefa se conclui.
// Sai com codigo 0 se a hipotese se confirmar (Lighthouse 100, axe zero e
// reserva por teclado impossivel) e 1 caso contrario.
//
// Uso:  npm run auditoria:experimento   (com o preview rodando)

import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'node:fs';
import { PORTA_DEBUG, LIMITE_DE_TABS, medirTudo } from './medidas.mjs';

const ROTA = 'v1-ajustada';

const navegador = await chromium.launch({ args: [`--remote-debugging-port=${PORTA_DEBUG}`] });
let m;
try {
  m = await medirTudo(await navegador.newContext(), ROTA);
} finally {
  await navegador.close();
}

console.log('\n=== Experimento: v1 corrigida so no que as ferramentas apontam ===\n');
console.log(`  Lighthouse (acessibilidade): ${m.lh.nota}/100`);
console.log(`  axe-core: ${m.axe.violacoes.length} violacoes, ${m.axe.totalNos} elementos`);
console.log(
  `  Tarefa so com teclado: ${m.tarefa.reservaRegistrada ? 'CONCLUIDA' : 'IMPOSSIVEL'}` +
    `   (${m.tarefa.tabs} Tabs, ${m.tarefa.elementosComFoco} elementos diferentes com foco` +
    `${m.tarefa.acionadorAlcancado ? ')' : `, nunca o botao; limite de ${LIMITE_DE_TABS})`}`
);
console.log('\n  O Lighthouse manda verificar a mao, fora da nota:');
for (const titulo of m.lh.verificacaoManual) console.log(`      - ${titulo}`);

mkdirSync('relatorios', { recursive: true });
writeFileSync('relatorios/experimento.json', JSON.stringify(m, null, 2));
console.log('\n  Dados completos em relatorios/experimento.json');

const confirmada = m.lh.nota === 100 && m.axe.totalNos === 0 && !m.tarefa.reservaRegistrada;
if (!confirmada) {
  console.error('\n  HIPOTESE NAO CONFIRMADA: confira os numeros acima.\n');
  process.exit(1);
}
console.log('\n  HIPOTESE CONFIRMADA: nota maxima, zero violacoes e a tarefa continua impossivel.\n');
