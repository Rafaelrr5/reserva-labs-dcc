# IHC: o que foi medido do lado do usuário

Enquanto o capítulo de Qualidade trata de *conformidade* — que regras foram
violadas —, este trata de *interação*: a pessoa consegue fazer o que veio
fazer, e a que custo.

São perguntas diferentes, e a auditoria mostra que uma não responde a outra.

## Resultado

| Medida de IHC | v1 | v2 |
|---|---|---|
| Concluir uma reserva só com teclado | **impossível** | concluída |
| Paradas de foco até o acionador | 22 (e nunca chega) | 6 |
| Acionador recebe foco | não | sim |
| Campos com nome programático | 0 de 6 | 6 de 6 |
| Erro anunciado por leitor de tela | não | sim (`role="alert"`) |
| Texto auxiliar legível (contraste) | 2,2:1 | 7:1 |

## 1. A tarefa como unidade de medida

A auditoria não pergunta "quantas regras a página viola". Ela executa a tarefa
real — escolher laboratório, dia e horário, informar o responsável, confirmar —
usando **apenas o teclado**, e verifica se a reserva apareceu na lista.

```
v1: tarefa completa so com teclado: IMPOSSIVEL   (40 Tabs, 8 elementos diferentes com foco, nunca o botao)
v2: tarefa completa so com teclado: CONCLUIDA    (9 Tabs, 9 elementos diferentes com foco)
```

Os dois números dizem coisas distintas.

**"Impossível" é um resultado binário de eficácia.** Na v1 a pessoa que não usa
mouse simplesmente não reserva. Não é lentidão, é barreira: o acionador é uma
`<div>`, nunca recebe foco, e não há caminho de teclado até a ação.

**Os 40 Tabs são a prova de que não há caminho.** A página da v1 tem 8
elementos que recebem foco (os dois links do topo e os seis campos). Em 40 Tabs
o foco dá mais de quatro voltas por eles e nunca para no botão. Na v2, 9 Tabs
levam do topo até o botão.

Isto se conecta com a **teoria da ação de Norman**: a v1 quebra o estágio de
execução (não há como acionar) e, no golfo de avaliação, ainda dá sinal
contraditório — o contador anuncia dois horários indisponíveis enquanto a
lista mostra um só.

## 2. Affordance falsa

O elemento da v1 *parece* botão: fundo azul, texto branco, cursor de mão. A
aparência promete uma ação que a implementação não oferece a todos.

```jsx
<div className="v1-botao" onClick={confirmar}>Reservar</div>   // v1
<button type="submit">Reservar</button>                         // v2
```

Para quem usa mouse, a promessa se cumpre. Para quem usa teclado ou leitor de
tela, o elemento não existe como controle. É o caso clássico de **significante
enganoso**: o sinal visual não corresponde à ação disponível.

O elemento nativo traz foco, resposta a Enter e Espaço, papel anunciado e
participação no envio do formulário — tudo que a `div` teria de reconstruir à
mão com `tabIndex`, `role` e tratadores de tecla.

## 3. Rótulo visual não é rótulo

Na v1, cada campo tem um texto acima:

```jsx
<div className="v1-rotulo">Responsavel</div>
<input type="text" />
```

Visualmente rotulado; programaticamente anônimo. Um leitor de tela anuncia
"campo de edição" sem dizer de quê. Clicar no texto não move o foco para o
campo — um alvo de clique que a Lei de Fitts previa e que simplesmente não
existe.

A v2 usa `<label for>` através do componente `Campo`. O nome passa a existir
para todo mundo, e a área clicável do rótulo passa a funcionar.

Medido: `label` e `select-name` falhavam em 3 elementos cada na v1; zeraram na
v2.

## 4. Retorno de erro

Na v1 a mensagem de erro aparece em cinza claro (2,2:1) e **não é anunciada**:
quem usa leitor de tela aciona o botão e não recebe retorno nenhum.

Na v2 a mensagem tem `role="alert"` — o leitor a anuncia assim que aparece — e
contraste de 6,2:1. O retorno também ficou mais informativo: em vez de "conflito
de horário", diz com quem e a que hora.

Retorno imediato e específico é princípio básico de IHC; aqui ele é também o
que fecha o golfo de avaliação aberto no item 1.

## 5. Consistência interna

A v1 responde duas coisas diferentes para a mesma pergunta. Com uma reserva das
08:00 às 10:00, a lista de horários marca só 08:00 como ocupado e o envio aceita
uma reserva às 10:00 — corretamente. O contador, abaixo, diz "2 de 6 horários
indisponíveis": conta as 10:00, mas não diz isso em lugar nenhum.

Do ponto de vista de IHC, a pessoa vê um horário ocupado e lê que são dois. Não
há como descobrir qual é o segundo, nem em qual das duas informações confiar. A
inconsistência é pequena na tela e é exatamente por isso que passa: ninguém
conta as opções de uma lista para conferir um contador.

A causa é de manutenção, não de interface: a regra está copiada em três lugares
e uma cópia diverge. Detalhado em [`manutencao.md`](manutencao.md).

## 6. O que a automação de IHC não alcança

Esta auditoria mede **eficácia** (a tarefa se conclui?) e um proxy de
**esforço** (quantos Tabs até o botão). Não mede:

- satisfação, confiança ou frustração;
- se os rótulos fazem sentido no vocabulário de quem reserva laboratório;
- se a ordem dos campos corresponde à ordem em que a pessoa pensa;
- carga cognitiva.

Para isso seria preciso teste com usuários reais, que não fizemos. Quando a
tarefa por teclado for concluída na v2, isso significa que **a barreira caiu** —
não que a experiência seja boa.

Vale registrar a assimetria: a automação é boa para provar que algo é
impossível, e fraca para provar que algo é bom.
