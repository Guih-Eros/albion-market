# SilverMaker — Diretrizes e Regras do Projeto (v1.0)

## 1. Visão Geral

**SilverMaker** é uma ferramenta web de análise de arbitragem (**Market Flip**) para o jogo **Albion Online**, focada exclusivamente no servidor **Americas** (West API do Albion Online Data Project).

O sistema consome dados armazenados no **Supabase** (`items_catalog` e `market_prices`), alimentados continuamente pelo coletor automatizado em `.github/` e `scripts/`.

---

## 2. Regras Críticas de Arquitetura e Preservação

- **Preservação Intacta do Coletor**: As pastas `.github/` e `scripts/` rodam o coletor automático de preços em produção via GitHub Actions e **jamais devem ser removidas, renomeadas ou quebradas**.
- **Stack Oficial**:
  - Next.js (App Router) na raiz do repositório.
  - TypeScript em modo estrito (`strict: true`).
  - Tailwind CSS para estilização utilitária alinhada aos tokens oficiais.
  - `@supabase/supabase-js` para leitura de dados no Supabase via variáveis públicas `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- **Modularidade de Código**:
  - Cada arquivo do código-fonte deve manter **responsabilidade única** e tamanho enxuto e modular (entre **80 e 200 linhas** para módulos de aplicação).
  - Separar claramente contratos de tipos (`src/types/`), clientes e funções puras (`src/lib/`), e interface/rotas (`src/app/` e `src/components/`).

---

## 3. Plataforma e Layout (Desktop-Only)

- **Foco Exclusivo em Desktop PC**: A versão `v1.0` é projetada exclusivamente para monitores Desktop PC (resoluções widescreen de alta densidade de dados, ex.: `1280px` a `1920px+`).
- **Sem Layout Mobile na v1.0**: Não adicionar menus hambúrguer, bottom-sheets, cards colapsáveis para celular ou breakpoints mobile que comprometam a leitura tabular de mercado.
- **Cabeçalho Fixo**: Topo fixo exibindo claramente a marca **SilverMaker** e a identificação explícita do servidor **Americas**.

---

## 4. Sistema Visual e Paleta Dark Mode Fixa

O tema do SilverMaker é **Dark Mode fixo** (sem alternância para Light Mode). Todas as telas e componentes devem respeitar rigorosamente os seguintes tokens hexadecimais:

| Token Semântico | Hexadecimal | Aplicação Principal |
| :--- | :--- | :--- |
| **Fundo Principal** | `#0B0F19` | Background global da página (`body`) |
| **Superfície / Cards** | `#111827` | Painéis, cabeçalho, cartões de métricas e tabelas |
| **Bordas** | `#1F2937` | Divisórias estruturais, contornos de cards e linhas |
| **Hover** | `#1E293B` | Estado hover de linhas de tabela, filtros e controles |
| **Texto Principal** | `#F8FAFC` | Títulos, nomes de itens e valores principais |
| **Texto Secundário** | `#94A3B8` | Rótulos auxiliares, subtítulos, metadados e timestamps |
| **Destaque Âmbar** | `#F59E0B` | Identidade da marca SilverMaker, servidor e foco ativo |
| **Lucro / Frescor** | `#10B981` | Valores de lucro líquido positivo, margem positiva e cotação recente |
| **Alerta (> 2h)** | `#F97316` | Indicador visual de cotação com mais de 2 horas (`warning`) |
| **Alerta Crítico (> 6h)** | `#EF4444` | Indicador visual de cotação defasada com mais de 6 horas (`stale`) |

---

## 5. Tipografia Numérica e Formatação de Dados

- **Alinhamento Tabular Obrigatório**: Aplicar `tabular-nums` (`font-variant-numeric: tabular-nums`) em **todos** os números de prata, preços de compra/venda, contagens operacionais, lucro e margem percentual.
- **Padrão de Formatação (`pt-BR`)**:
  - **Prata**: Inteiro separado por ponto de milhar, sem casas decimais (ex.: `1.250.400`).
  - **Margem Percentual**: Sinal explícito e uma casa decimal com vírgula (ex.: `+24,5%`).
  - **Tempo Relativo (ISO UTC)**: Exibição enxuta a partir de timestamps UTC (ex.: `há 12 min`, `há 3 h`).
- **Níveis de Alerta de Cotação**:
  - `fresh`: cotação atualizada há **2 horas ou menos** (`#10B981`).
  - `warning`: cotação com idade **superior a 2 horas** e até 6 horas (`#F97316`).
  - `stale`: cotação com idade **superior a 6 horas** ou data ausente (`#EF4444`).

---

## 6. Regras de Negócio e Cidades do Albion Online

- **Cidades Reais (`REAL_CITIES` — 7 cidades)**:
  1. `Bridgewatch`
  2. `Caerleon`
  3. `Fort Sterling`
  4. `Lymhurst`
  5. `Martlock`
  6. `Thetford`
  7. `Brecilien`
- **Regra Estrita do Black Market**:
  - O **`Black Market`** **NÃO** aparece como cidade de origem/compra em nenhum filtro, cálculo ou rota.
  - O **`Black Market`** aparece **exclusivamente como destino de venda** (`ALL_SELL_CITIES` = 7 cidades reais + `Black Market`), pois no Albion Online jogadores apenas vendem equipamentos para o Mercado Negro em Caerleon.
- **Modalidades de Ordem (`OrderSide`)**:
  - `direct`: execução imediata na ordem existente do livro.
  - `order`: posicionamento de ordem de compra ou pedido de venda no livro.

---

## 7. Fora de Escopo na v1.0 (Não Implementar)

Para manter foco absoluto em velocidade e clareza operacional na `v1.0`, estão explicitamente **fora de escopo**:

1. **Taxas de mercado** (taxa de configuração de ordem e imposto com/sem Premium).
2. **Crafting e Refino** (cálculo de retorno de recursos, foco ou diários).
3. **Login / Autenticação de usuário** (perfis, contas ou favoritos persistidos por usuário).
4. **Gráficos históricos** (séries temporais, candles ou volume diário).
