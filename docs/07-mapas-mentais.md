# 07 — Mapas Mentais Ilustrados do SilverMaker

Este arquivo reúne os **mapas visuais completos** de toda a estrutura atual do SilverMaker. No GitHub (ou em editores compatíveis com Mermaid), cada bloco abaixo é renderizado automaticamente como um diagrama visual.

---

## Mapa 1 — Ecossistema Completo (Visão de Alto Nível)

```mermaid
flowchart TB
    subgraph EXT["Fontes Externas"]
        AODP["Albion Online Data Project<br/>West API (Americas)"]
        MP["Mercado Pago API<br/>Pix & Cartao"]
    end

    subgraph AUTO["Automacao 24h (.github + scripts)"]
        GHA["GitHub Actions<br/>collect-prices.yml"]
        COL["scripts/collector.mjs<br/>30min ativos | 2h completo"]
        SEED["scripts/seed-catalog.mjs<br/>Carga inicial do catalogo"]
    end

    subgraph DB["Banco de Dados & Auth (Supabase)"]
        CAT[("items_catalog<br/>Itens T1-T8 + is_active")]
        PRC[("market_prices<br/>8 cidades x 5 qualidades")]
        PRF[("profiles<br/>Contas, cargos e expiracao")]
        SET[("app_settings<br/>Modo Manutencao id=1")]
        RPC["RPCs do Banco<br/>upsert_market_prices<br/>resolve_login_email<br/>check_is_owner"]
    end

    subgraph APP["Aplicacao Web (Next.js App Router)"]
        API_OPP["POST /api/opportunities<br/>Cache SWR 3min + Flip + Planos"]
        API_CHK["POST /api/checkout<br/>Gera Pix / Link Cartao"]
        UI["Interface Desktop Dark Mode<br/>/ | /ofertas | /tabela | /planos"]
        OVL["Janela Flutuante Overlay<br/>Document PiP 460x640"]
    end

    GHA --> COL
    GHA -. manual .-> SEED
    AODP --> COL
    COL --> RPC --> PRC
    SEED --> CAT

    CAT --> API_OPP
    PRC --> API_OPP
    PRF --> API_OPP
    API_OPP --> UI
    UI --> OVL

    UI --> API_CHK
    API_CHK --> MP
    PRF --> UI
    SET --> UI
```

---

## Mapa 2 — Estrutura de Telas, Porteiro e Modais

```mermaid
flowchart LR
    ROOT["RootLayout<br/>src/app/layout.tsx"] --> GATE{"MaintenanceGate<br/>Modo Manutencao ativo?"}

    GATE -- "Sim (nao-staff)" --> MAINT["MaintenanceScreen<br/>+ MaintenanceAuthForm"]
    GATE -- "Nao (ou Staff/Dono)" --> HEADER["SiteHeader<br/>Navegacao + Conta + Ferramentas"]

    HEADER --> R_HOME["/ (Inicio)<br/>Em construcao"]
    HEADER --> R_TAB["/tabela (Tabela)<br/>Em construcao"]
    HEADER --> R_PLAN["/planos (Planos)<br/>Previa exclusiva Dono"]
    HEADER --> R_OFE["/ofertas (Principal)<br/>Motor de Market Flip"]

    HEADER -. abre .-> M_AUTH["AuthModal<br/>Login / Cadastro"]
    HEADER -. abre .-> M_PRICE["PricingModal<br/>Comparativo + Planos"]
    M_PRICE -. seleciona .-> M_CHK["CheckoutModal<br/>Pix / Cartao"]
    HEADER -. Staff/Dono .-> M_STAFF["StaffPanelModal<br/>Manutencao e equipe"]

    R_OFE --> C_FILT["FlipFilterBar<br/>Cidades, Lados, Filtros"]
    R_OFE --> C_TAB["FlipTable + TablePagination<br/>Lista de oportunidades"]
    R_OFE --> C_OVL["OverlayLauncher<br/>OverlayContent + ConfigDrawer"]
    R_OFE -. Exclusivo Dono .-> M_ITEM["ItemManagerModal<br/>Ativar/ocultar itens"]

    R_PLAN -. clica card .-> M_PREV["PlanPreviewModal<br/>Modo previa sem cobranca"]
```

---

## Mapa 3 — Fluxo do Motor de Flip & Filtro de Anomalias

```mermaid
flowchart TD
    IN["Pedido do usuario em /ofertas<br/>(Filtros + Token JWT opcional)"] --> AUTH["resolveServerFullAccess<br/>Valida JWT + profiles + check_is_owner"]
    AUTH --> SNAP["getServerMarketSnapshot<br/>Cache em memoria 3min (SWR)"]
    SNAP --> FILT["resolveEffectiveFilters<br/>Trava filtros se for Free/Visitante"]
    FILT --> CALC["calculateFlips<br/>Cruza items_catalog ativos x market_prices"]

    CALC --> CITY{"Origem = Melhor Cidade?"}
    CITY -- "Sim" --> BEST["Testa as 7 Cidades Reais<br/>(exclui Black Market e destino)<br/>escolhe menor preco"]
    CITY -- "Nao" --> FIXED["Usa cidade fixa escolhida<br/>(nunca Black Market)"]

    BEST --> OUT{"Filtro de Anomalias<br/>(outlierFilter.ts)"}
    FIXED --> OUT

    OUT --> T1["Trava 1: Margem <= Teto<br/>(padrao 200%)"]
    T1 --> T2["Trava 2: Preco <= 3x<br/>Mediana das Cidades Reais"]
    T2 --> T3["Trava 3: Q4/Q5 <= 2.5x<br/>Menor preco Q1-Q3 da cidade"]

    T3 --> AGE["Calcula pior data (compra vs venda)<br/>Verde <=2h | Laranja 2-6h | Vermelho >6h"]
    AGE --> SORT["Ordena por maior Margem %<br/>(desempate por maior Lucro)"]
    SORT --> PLAN{"enforcePlanAccess<br/>Tem acesso completo?"}

    PLAN -- "Sim (Premium/Staff/Dono)" --> FULL["Devolve lista completa"]
    PLAN -- "Nao (Free/Visitante)" --> FREE["Filtra 30% <= margem <= 50%<br/>e corta nos primeiros 5 itens"]
```

---

## Mapa 4 — Relacionamento das Tabelas no Banco (Supabase)

```mermaid
erDiagram
    ITEMS_CATALOG ||--o{ MARKET_PRICES : "tem precos por cidade e qualidade"
    AUTH_USERS ||--|| PROFILES : "1 para 1 (id)"

    ITEMS_CATALOG {
        string item_id PK
        string base_item_id
        string name_pt
        string name_en
        string category
        int tier
        int enchantment
        boolean is_active
        boolean is_hidden
    }

    MARKET_PRICES {
        string item_id FK
        string city
        int quality
        int sell_price_min
        timestamp sell_price_min_date
        int buy_price_max
        timestamp buy_price_max_date
        timestamp updated_at
    }

    PROFILES {
        uuid id PK
        string username
        string email
        string role
        timestamp plan_expires_at
        string payment_provider
        string subscription_id
    }

    APP_SETTINGS {
        int id PK
        boolean maintenance_mode
        string maintenance_message
        timestamp updated_at
    }
```

---

## Mapa 5 — Sequência de Pagamento (Checkout Atual)

```mermaid
sequenceDiagram
    actor User as Jogador
    participant Modal as CheckoutModal
    participant API as POST /api/checkout
    participant Supa as Supabase Auth
    participant MP as Mercado Pago API

    User->>Modal: Escolhe plano + Pix ou Cartao
    Modal->>API: Envia planId, paymentMethod + Bearer JWT
    API->>Supa: auth.getUser(JWT)
    Supa-->>API: Usuario validado

    alt Metodo = Pix
        API->>MP: POST /v1/payments
        MP-->>API: qr_code + qr_code_base64
        API-->>Modal: Exibe QR Code e Copia-e-Cola
    else Metodo = Cartao de Credito
        API->>MP: POST /checkout/preferences
        MP-->>API: init_point (link seguro)
        API-->>Modal: Abre pagina de pagamento MP
    end

    Note over MP,Supa: Ponto pendente: criar /api/webhooks/payment<br/>para receber confirmacao do MP e atualizar profiles.role = premium
```
