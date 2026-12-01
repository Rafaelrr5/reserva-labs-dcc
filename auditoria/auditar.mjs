// Auditoria comparativa das duas versoes.
//
// Mede a MESMA pagina com dois instrumentos diferentes e imprime os dois lado
// a lado, porque os numeros nao batem — e nao baterem e informacao, nao erro.
// A explicacao esta em docs/qualidade.md.
//
// Uso:  npm run auditoria
// Sai com codigo 1 se a v2 nao superar a v1 na nota, nas violacoes do axe e na
// tarefa por teclado.

import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'node:fs';
import { PORTA_DEBUG, LIMITE_DE_TABS, medirTudo } from './medidas.mjs';

const VERSOES = ['v1', 'v2'];

function imprimirComparativo(medidas) {
  const [v1, v2] = VERSOES.map((v) => medidas[v]);

  console.log('\n=== Nota do Lighthouse (acessibilidade) ===\n');
  console.log(`  v1: ${v1.lh.nota}/100      v2: ${v2.lh.nota}/100`);
  console.log(`  Peso aplicavel: v1=${v1.lh.pesoAplicavel}  v2=${v2.lh.pesoAplicavel}`);
  console.log('  (o denominador e por pagina: auditorias nao aplicaveis saem da conta)');

  console.log('\n=== Violacoes do axe-core (viewport desktop) ===\n');
  for (const versao of VERSOES) {
    const a = medidas[versao].axe;
    console.log(`  ${versao}: ${a.violacoes.length} violacoes, ${a.totalNos} elementos`);
    for (const v of a.violacoes) {
      console.log(`      ${v.regra.padEnd(28)} ${String(v.nos).padStart(2)} elem  [${v.impacto}]`);
    }
    if (!a.violacoes.length) console.log('      nenhuma');
  }

  console.log('\n=== Operacao por teclado (nenhuma ferramenta detecta) ===\n');
  for (const versao of VERSOES) {
    const t = medidas[versao].teclado;
    const tf = medidas[versao].tarefa;
    console.log(
      `  ${versao}: recebe foco=${t.recebeFoco}   alcancavel por Tab=${t.alcancavelPorTab}`
    );
    console.log(
      `      tarefa completa so com teclado: ${tf.reservaRegistrada ? 'CONCLUIDA' : 'IMPOSSIVEL'}` +
        `   (${tf.tabs} Tabs, ${tf.elementosComFoco} elementos diferentes com foco` +
        `${tf.acionadorAlcancado ? ')' : `, nunca o botao; limite de ${LIMITE_DE_TABS})`}`
    );
  }
  console.log('  O acionador da v1 e uma <div>: nao ha regra violada, so funcao ausente.');

  console.log('\n=== Por que os dois numeros nao batem ===\n');
  const regrasAxe = new Set(v1.axe.violacoes.map((v) => v.regra));
  const regrasLh = new Set(v1.lh.reprovadas.map((r) => r.regra));
  const soAxe = [...regrasAxe].filter((r) => !regrasLh.has(r));
  const soLh = [...regrasLh].filter((r) => !regrasAxe.has(r));

  console.log(`  axe-core ${v1.axe.versaoAxe}  x  Lighthouse ${v1.lh.versaoLighthouse}`);
  console.log(`  Detectado so pelo axe:        ${soAxe.join(', ') || '(nenhum)'}`);
  console.log(`  Reprovado so pelo Lighthouse: ${soLh.join(', ') || '(nenhum)'}`);
  console.log(`  Indecisos do axe na v1 (exigem verificacao humana): ${v1.axe.incompletos}`);

  console.log('\n  Custo em pontos na v1 (a mesma regra pesa diferente):');
  for (const r of v1.lh.reprovadas) {
    console.log(
      `      ${r.regra.padEnd(28)} ${String(r.nos).padStart(2)} elem  -${r.pontosPerdidos} pts`
    );
  }
}

const navegador = await chromium.launch({ args: [`--remote-debugging-port=${PORTA_DEBUG}`] });
const contexto = await navegador.newContext();
const medidas = {};

try {
  for (const versao of VERSOES) {
    medidas[versao] = await medirTudo(contexto, versao);
  }
} finally {
  await navegador.close();
}

imprimirComparativo(medidas);

mkdirSync('relatorios', { recursive: true });
writeFileSync('relatorios/auditoria.json', JSON.stringify(medidas, null, 2));
console.log('\n  Dados completos em relatorios/auditoria.json');

// Porta de qualidade: a v2 precisa ser melhor nos tres instrumentos.
const notaSubiu = medidas.v2.lh.nota > medidas.v1.lh.nota;
const violacoesCairam = medidas.v2.axe.totalNos < medidas.v1.axe.totalNos;
const tarefaConcluivel = medidas.v2.tarefa.reservaRegistrada;

console.log(
  `\n  Porta de qualidade: nota subiu=${notaSubiu}, elementos com violacao cairam=${violacoesCairam}, ` +
    `tarefa concluivel so com teclado=${tarefaConcluivel}`
);

if (!notaSubiu || !violacoesCairam || !tarefaConcluivel) {
  console.error('\n  REPROVADO: a v2 nao superou a v1 em todos os instrumentos.\n');
  process.exit(1);
}
console.log('  APROVADO\n');
