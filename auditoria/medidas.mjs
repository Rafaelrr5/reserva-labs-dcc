// Medicoes usadas por auditar.mjs e experimento.mjs.
//
// Cada funcao abre a pagina do zero, mede uma coisa e fecha. O endereco base
// vem de BASE_URL (padrao: o `npm run preview`).

import { AxeBuilder } from '@axe-core/playwright';
import lighthouse from 'lighthouse';

export const BASE = process.env.BASE_URL ?? 'http://localhost:4173';
export const PORTA_DEBUG = 9222;

// Quantas vezes as medicoes de teclado apertam Tab antes de desistir.
export const LIMITE_DE_TABS = 40;

async function abrir(contexto, rota) {
  const pagina = await contexto.newPage();
  await pagina.goto(`${BASE}/#/${rota}`, { waitUntil: 'load' });
  await pagina.waitForSelector('[data-testid="form-reserva"]');
  return pagina;
}

export async function medirAxe(contexto, rota) {
  const pagina = await abrir(contexto, rota);

  const resultado = await new AxeBuilder({ page: pagina })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();

  await pagina.close();

  return {
    versaoAxe: resultado.testEngine.version,
    violacoes: resultado.violations.map((v) => ({
      regra: v.id,
      impacto: v.impact,
      nos: v.nodes.length,
      descricao: v.help,
    })),
    totalNos: resultado.violations.reduce((s, v) => s + v.nodes.length, 0),
    incompletos: resultado.incomplete.length,
  };
}

// Verificacao por teclado: o que nenhuma das duas ferramentas detecta.
//
// Na v1 o acionador da reserva e uma <div onClick>. Nao existe regra violada:
// para o motor de acessibilidade aquilo e uma div comum, e div nao precisa ser
// focavel. A falha so aparece quando alguem tenta usar o teclado.
export async function medirTeclado(contexto, rota) {
  const pagina = await abrir(contexto, rota);

  const acionador = pagina.locator('[data-testid="botao-reservar"]');
  await acionador.focus().catch(() => {});

  const recebeFoco = await acionador.evaluate((el) => el === document.activeElement);

  // Tenta chegar la so com Tab, a partir do inicio do documento.
  await pagina.evaluate(() => document.body.focus());
  let alcancavelPorTab = false;
  for (let i = 0; i < LIMITE_DE_TABS && !alcancavelPorTab; i++) {
    await pagina.keyboard.press('Tab');
    alcancavelPorTab = await acionador.evaluate((el) => el === document.activeElement);
  }

  await pagina.close();
  return { recebeFoco, alcancavelPorTab };
}

// Tarefa completa usando SOMENTE o teclado.
//
// Medida de IHC, nao de conformidade: nao pergunta "que regra foi violada",
// pergunta "a pessoa consegue concluir o que veio fazer". O roteiro percorre
// a pagina com Tab desde o topo, preenche, aciona com Enter e confere se a
// reserva realmente entrou na lista.
//
// Devolve quantos Tabs foram apertados e quantos elementos diferentes
// receberam foco. Na v1 o foco gira pelos mesmos elementos ate o limite; na v2
// o numero de Tabs e o caminho do topo ate o botao.
export async function medirTarefaPorTeclado(contexto, rota) {
  const pagina = await abrir(contexto, rota);

  const linhas = () => pagina.locator('[data-testid="lista-reservas"] tbody tr').count();
  const antes = await linhas();

  // Marca cada elemento na primeira vez que recebe foco, para contar os
  // distintos. Foco no body significa que saiu da pagina (barra do navegador).
  const focoAtual = () =>
    pagina.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      window.__vistos ??= new Set();
      window.__vistos.add(el);
      return { testid: el.getAttribute('data-testid'), distintos: window.__vistos.size };
    });

  await pagina.evaluate(() => document.body.focus());

  let tabs = 0;
  let distintos = 0;
  let acionou = false;

  while (tabs < LIMITE_DE_TABS && !acionou) {
    await pagina.keyboard.press('Tab');
    tabs++;
    const atual = await focoAtual();
    if (!atual) continue;
    distintos = atual.distintos;

    if (atual.testid === 'campo-horario') {
      // 08:00 conflita com a reserva existente; desce duas opcoes ate 13:00.
      await pagina.keyboard.press('ArrowDown');
      await pagina.keyboard.press('ArrowDown');
    }
    if (atual.testid === 'campo-responsavel') {
      await pagina.keyboard.type('Teste por teclado');
    }
    if (atual.testid === 'botao-reservar') {
      await pagina.keyboard.press('Enter');
      acionou = true;
    }
  }

  await pagina.waitForTimeout(300);
  const depois = await linhas();
  await pagina.close();

  return {
    tabs,
    elementosComFoco: distintos,
    acionadorAlcancado: acionou,
    reservaRegistrada: depois > antes,
  };
}

// Precisa de um Chromium aberto com --remote-debugging-port=PORTA_DEBUG.
export async function medirLighthouse(rota) {
  const { lhr } = await lighthouse(`${BASE}/#/${rota}`, {
    port: PORTA_DEBUG,
    output: 'json',
    logLevel: 'error',
    onlyCategories: ['accessibility'],
  });

  const auditorias = lhr.categories.accessibility.auditRefs
    .filter((ref) => ref.weight > 0)
    .map((ref) => ({ ...ref, audit: lhr.audits[ref.id] }))
    .filter(({ audit }) => audit.score !== null);

  const pesoAplicavel = auditorias.reduce((s, a) => s + a.weight, 0);

  return {
    versaoLighthouse: lhr.lighthouseVersion,
    nota: Math.round(lhr.categories.accessibility.score * 100),
    pesoAplicavel,
    reprovadas: auditorias
      .filter(({ audit }) => audit.score === 0)
      .map((a) => ({
        regra: a.id,
        peso: a.weight,
        pontosPerdidos: Number(((a.weight / pesoAplicavel) * 100).toFixed(1)),
        nos: a.audit.details?.items?.length ?? 0,
      }))
      .sort((a, b) => b.pontosPerdidos - a.pontosPerdidos),
    // Itens que o proprio Lighthouse manda verificar a mao: ficam fora da nota.
    verificacaoManual: lhr.categories.accessibility.auditRefs
      .filter((ref) => ref.group === 'a11y-manual' || lhr.audits[ref.id]?.scoreDisplayMode === 'manual')
      .map((ref) => lhr.audits[ref.id].title),
  };
}

export async function medirTudo(contexto, rota) {
  return {
    axe: await medirAxe(contexto, rota),
    teclado: await medirTeclado(contexto, rota),
    tarefa: await medirTarefaPorTeclado(contexto, rota),
    lh: await medirLighthouse(rota),
  };
}
