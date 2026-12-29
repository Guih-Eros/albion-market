# 02 — Banco de Dados (Supabase)

## Em português claro

Imagine um **armário de planilhas gigantes na nuvem** que responde em milissegundos. Esse é o **Supabase** (que por baixo dos panos usa **PostgreSQL**, um dos bancos de dados mais confiáveis do mundo).

No SilverMaker, o Supabase faz **dois papéis ao mesmo tempo**:
1. **Guarda os dados** em tabelas (como abas de uma planilha).
2. **Controla login e senhas** (Supabase Auth) — ou seja, ele mesmo gerencia quem está logado, sem precisarmos guardar senhas no nosso código.

---

## As 4 tabelas do sistema (`public.*`)

Todos os contratos dessas tabelas estão mapeados em `src/types/market.ts` e `src/types/auth.ts`.

### 1. `items_catalog` (O catálogo de itens do Albion)
Guarda **quais itens existem** no jogo (Tiers 1 a 8, encantamentos 0 a 4) e quais aparecem no site.

| Coluna | O que significa |
| :--- | :--- |
| `item_id` | Código único do item no Albion (ex.: `T4_MAIN_SWORD@1`) |
| `base_item_id` | Código base sem encantamento (ex.: `T4_MAIN_SWORD`) |
| `name_pt` / `name_en` | Nome do item em português e inglês (usado na busca e exibição) |
| `category` / `subcategory` | Categoria (Armas, Armaduras, Montarias, Consumíveis etc.) |
| `tier` / `enchantment` | Tier (`1`–`8`) e encantamento (`0`–`4`) |
| `has_quality` | Se o item possui qualidades (`1` Normal até `5` Obra-prima) |
| `is_active` | **Chave principal**: só itens com `is_active = true` entram no cálculo de flips e na coleta rápida de 30 min |
| `is_hidden` | Permite ocultar um item do site mesmo que exista no catálogo |

### 2. `market_prices` (Os preços coletados em cada cidade)
Guarda o preço mais recente de cada combinação **Item + Cidade + Qualidade**.

| Coluna | O que significa |
| :--- | :--- |
| `item_id` | Código do item (liga com `items_catalog`) |
| `city` | Uma das 7 Cidades Reais ou `Black Market` |
| `quality` | Qualidade de `1` (Normal) até `5` (Obra-prima) |
| `sell_price_min` | Menor preço de venda listado na cidade (quanto custa **comprar direto**) |
| `sell_price_min_date` | Data/hora (UTC) em que esse preço de venda foi visto pela última vez |
| `buy_price_max` | Maior ordem de compra na cidade (quanto recebe quem **vende direto**) |
| `buy_price_max_date` | Data/hora (UTC) em que essa ordem de compra foi vista |
| `updated_at` | Quando o nosso coletor atualizou essa linha no banco |

### 3. `profiles` (As contas e planos dos usuários)
Ligada à tabela interna de login (`auth.users`). Cada pessoa cadastrada tem uma linha aqui.

| Coluna | O que significa |
| :--- | :--- |
| `id` | ID único do usuário (mesmo ID do Supabase Auth) |
| `username` / `email` / `full_name` | Identificação da conta (permite entrar por usuário **ou** e-mail) |
| `role` | Cargo atual: `free`, `premium`, `moderator`, `admin` ou `dono` |
| `plan_expires_at` | Data em que o plano `premium` expira (se vazio ou cargo staff/dono, não expira) |
| `payment_provider` / `subscription_id` | Origem do pagamento (`mercadopago` ou `sandbox`) e código da assinatura |

### 4. `app_settings` (Configurações globais do site)
Possui uma única linha fixa (`id = 1`) usada para controlar o **Modo Manutenção**:
- `maintenance_mode` (`true` ou `false`): trava o site para visitantes/usuários comuns, deixando apenas a equipe (`staff` / `dono`) entrar.
- `maintenance_message`: texto exibido na tela de manutenção.

---

## Funções especiais no banco (RPCs)

**RPC** (*Remote Procedure Call*) é um "atalho de lógica" que roda **dentro do próprio banco de dados** — mais rápido e seguro do que fazer tudo no navegador. O SilverMaker usa 3 RPCs:

1. `upsert_market_prices(p_rows)` — Usada pelo coletor (`scripts/collector.mjs`). Atualiza milhares de preços de uma vez aplicando a **Regra Zero = Nulo**: se a API do Albion devolver `0` (sem oferta no momento), o banco **não apaga** o último preço válido anterior.
2. `resolve_login_email(login_input)` — Usada no login (`src/hooks/useAuthAndMaintenance.ts`). Permite que a pessoa digite apenas o nome de usuário (ex.: `leguihadm`) e o banco descubra qual e-mail corresponde àquela conta.
3. `check_is_owner()` — Confirma no lado do banco se o usuário logado é realmente a conta Dono, impedindo que alguém tente burlar o cargo pelo navegador.

---

## Chaves de acesso (Segurança)

No Supabase existem **duas chaves** com poderes bem diferentes (veja `.env.local.example`):
- **`NEXT_PUBLIC_SUPABASE_ANON_KEY`** (chave pública): pode ir para o navegador. Ela só consegue ler/alterar o que as regras de segurança do banco (**RLS — Row Level Security**) permitirem.
- **`SUPABASE_SERVICE_ROLE_KEY`** (chave mestra secreta): **nunca** vai para o navegador. Fica apenas no servidor (Vercel) e nos *Secrets* do GitHub Actions para o coletor gravar preços e o servidor validar perfis/pagamentos.
