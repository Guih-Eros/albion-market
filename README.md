# SilverMaker — Albion Online Market Flip (Servidor Americas)

Aplicação web Desktop (Dark Mode fixo) para análise de arbitragem (**Market Flip**) e monitoramento de catálogo do **Albion Online** no servidor **Americas** (West API).

---

## Estrutura do Repositório

```text
.
├── .github/workflows/       # Workflow automatizado (GitHub Actions - coleta a cada 30 min)
├── scripts/                 # Scripts de produção: seed do catálogo e coletor de preços AODP
├── src/
│   ├── app/
│   │   ├── globals.css      # Tokens Dark Mode fixos (#0B0F19, #111827, #1F2937) e tabular-nums
│   │   ├── layout.tsx       # Cabeçalho fixo Desktop da marca SilverMaker (Americas)
│   │   └── page.tsx         # Painel conectado ao Supabase (contagem total e ativos do catálogo)
│   ├── lib/
│   │   ├── formatters.ts    # Funções puras: prata, margem %, tempo relativo UTC e alerta (>2h / >6h)
│   │   └── supabase.ts      # Cliente Supabase tipado e consulta de métricas do items_catalog
│   └── types/
│       └── market.ts        # Contratos CatalogItem, MarketPrice, cidades, OrderSide e FlipOpportunity
├── .env.local.example       # Modelo de variáveis de ambiente públicas do Supabase
└── GEMINI.md                # Regras arquiteturais, visuais e de escopo da v1.0
```

---

## Configuração Local

1. Instale as dependências:

   ```bash
   npm install
   ```

2. Copie o modelo de variáveis de ambiente para `.env.local` e preencha os dados públicos do projeto Supabase:

   ```bash
   cp .env.local.example .env.local
   ```

   Variáveis necessárias:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`

3. Inicie o servidor de desenvolvimento:

   ```bash
   npm run dev
   ```

4. Valide o build de produção:

   ```bash
   npm run build
   ```

---

## Regras Principais da v1.0

- **Desktop PC Only**: Interface densa projetada para monitores Desktop (sem layout mobile na `v1.0`).
- **Dark Mode Fixo**: Fundo `#0B0F19`, cards `#111827`, bordas `#1F2937`, hover `#1E293B`, texto `#F8FAFC` / `#94A3B8`, destaque `#F59E0B` e lucro `#10B981`.
- **Tipografia Numérica**: Uso obrigatório de `tabular-nums` para prata, contagens, lucro e margem percentual.
- **Regra do Black Market**: O `Black Market` nunca é listado como origem de compra (`REAL_CITIES` = 7 cidades reais), operando exclusivamente como destino de venda (`ALL_SELL_CITIES`).
- **Escopo Enxuto v1.0**: Sem taxas de mercado, crafting/refino, login de usuário ou gráficos históricos.
