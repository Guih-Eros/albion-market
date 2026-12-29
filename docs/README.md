# Documentação SilverMaker — Guia Didático e Técnico

Bem-vindo ao centro de conhecimento do **SilverMaker** (`albion-market`).

Esta pasta foi criada para você **enxergar o projeto inteiro com clareza**, mesmo sem ter formação técnica em programação. Cada documento segue sempre a mesma estrutura em **duas camadas**:

1. **Em português claro**: explicação simples, com analogias do dia a dia, para entender *o que é* e *por que existe*.
2. **Como está no nosso código**: os arquivos reais, nomes de tabelas e regras técnicas — servindo como ponte para você ir dominando a parte técnica aos poucos.

---

## Ordem recomendada de leitura

| # | Documento | O que você vai entender |
| :---: | :--- | :--- |
| 01 | [Visão Geral do Projeto](./01-visao-geral.md) | Como todas as peças do SilverMaker conversam entre si e o estado atual das telas |
| 02 | [Banco de Dados (Supabase)](./02-banco-de-dados.md) | Onde os dados vivem, as 4 tabelas do sistema e as funções especiais (RPCs) |
| 03 | [O Robô Coletor (GitHub Actions)](./03-coletor-github-actions.md) | Como os preços do Albion Online são buscados automaticamente 24h por dia |
| 04 | [Como o Site é Construído](./04-como-o-site-e-construido.md) | Páginas, componentes, APIs, cache de velocidade e segurança |
| 05 | [Motor de Flip, Anomalias e Overlay](./05-motor-de-flip-e-regras.md) | Como o lucro é calculado, Black Market, filtro anti-anomalia e janela flutuante |
| 06 | [Contas, Cargos e Pagamentos](./06-contas-planos-e-pagamentos.md) | Hierarquia (`Dono` até `Gratuito`), modo manutenção, Mercado Pago e pontos de atenção |
| 07 | [Mapas Mentais Ilustrados](./07-mapas-mentais.md) | Diagramas visuais completos de toda a estrutura e fluxos do sistema |
| 08 | [App Desktop Coletor de Mercado](./08-app-desktop-coletor-mercado.md) | Projeto do app próprio com escopo estrito de mercado e contrato da API |
| 09 | [Atualização em Tempo Real](./09-atualizacao-tempo-real.md) | Nosso "NATS particular": App → API → Supabase Realtime → Site & Overlay |
| 🎨 | [Acervo de Referências de Design](./referencias-design/README.md) | Biblioteca do seu gosto visual + roteiro de alinhamento para novas ideias |

---

## Como vamos evoluir esta documentação

- Conforme você explorar um documento e quiser **mudar, corrigir ou expandir** alguma parte, vamos ajustar o código e atualizar o guia correspondente.
- Sempre que você trouxer uma **nova página ou nova interação**, faremos um breve questionário de alinhamento antes de programar, consultando também o seu [Acervo de Design](./referencias-design/README.md).
