# 04 — Como o Site é Construído (Next.js, React e Tailwind)

## Em português claro

Pense em construir um site moderno como montar uma casa com **peças de Lego inteligentes**:

- **React**: permite criar cada pedaço da tela como uma "peça" independente (chamada **componente**). Por exemplo: o cabeçalho é uma peça, a barra de filtros é outra, a tabela de preços é outra, o modal de login é outra.
- **Next.js (App Router)**: é a estrutura que organiza essas peças em **páginas** (cada pasta dentro de `src/app/` vira um endereço URL) e também nos dá um **mini-servidor embutido** (`src/app/api/`) para rodar regras secretas e rápidas fora do navegador do usuário.
- **TypeScript**: é um "corretor ortográfico para lógica" — garante que um preço seja sempre número, uma cidade seja sempre uma das 8 válidas, evitando erros bobos antes mesmo do site ir ao ar.
- **Tailwind CSS**: é o sistema de estilo que aplica cores, tamanhos e espaçamentos direto nas peças, seguindo a paleta fixa Dark Mode do SilverMaker (`#0B0F19`, `#111827`, `#F59E0B`, `#10B981`).

---

## A moldura global (`src/app/layout.tsx`)

Toda página do SilverMaker nasce embrulhada na mesma moldura:

1. **`MaintenanceGate`** (`src/components/MaintenanceGate.tsx`): porteiro global. Se o Modo Manutenção estiver ligado no Supabase e a pessoa não for da equipe (`staff` / `dono`), ela vê a tela de manutenção (com opção de login/cadastro) em vez do site.
2. **`SiteHeader`** (`src/components/SiteHeader.tsx`): cabeçalho fixo no topo com logo **SilverMaker**, tag **Americas**, links de navegação (`Início`, `Ofertas`, `Tabela`, e `Planos` para o Dono), botões de conta/planos e espaço (`portal`) para ferramentas da página (como o botão *Gerenciar Itens Ativos*).
3. **Área principal (`<main>`)**: onde cada rota renderiza o seu conteúdo (desktop-only, largura mínima `1120px`).

---

## As 2 APIs internas do servidor (`src/app/api/`)

Uma **API Route** é um endereço que **não mostra tela** — ela recebe um pedido em JSON, faz o trabalho pesado no servidor e devolve apenas a resposta em JSON.

### 1. `POST /api/opportunities` (`src/app/api/opportunities/route.ts`)
É o coração da tela `/ofertas`. Por que o cálculo roda no servidor e não no navegador?
- **Segurança**: um visitante gratuito não consegue "abrir o inspecionar elemento" do navegador para ver as ofertas bloqueadas — o servidor já corta os dados (`enforcePlanAccess`) antes de enviá-los pela rede.
- **Velocidade (Cache SWR)**: usa `src/lib/serverMarketSnapshot.ts`, que guarda os itens ativos e preços na memória do servidor por **3 minutos** (`SNAPSHOT_TTL_MS = 180s`).
  - Se o cache vencer, o servidor **responde imediatamente** com o snapshot anterior enquanto carrega o novo em segundo plano (*stale-while-revalidate*).
  - Também memoriza o resultado calculado de até 200 combinações de filtros (`memoizeInSnapshot`) — filtros repetidos respondem quase instantaneamente.
  - O botão "Atualizar" só força recarga real no banco após **30 segundos** da última carga (`FORCE_REFRESH_MIN_MS`), protegendo o Supabase.

### 2. `POST /api/checkout` (`src/app/api/checkout/route.ts`)
Recebe o pedido de assinatura do `CheckoutModal`, valida o token do usuário logado no Supabase e cria uma cobrança real no **Mercado Pago** (QR Code Pix ou link de Cartão de Crédito), usando `src/lib/mercadoPago.ts`.

---

## Segurança e blindagem (`next.config.ts`)

O arquivo `next.config.ts` aplica cabeçalhos de proteção em todas as rotas (`/:path*`):
- **`X-Frame-Options: DENY`** e **`frame-ancestors 'none'`**: impede que outro site "clone" o SilverMaker dentro de um `<iframe>`.
- **`productionBrowserSourceMaps: false`**: evita expor o código-fonte original legível em produção.
- **`Strict-Transport-Security` (HSTS)** e **`X-Content-Type-Options: nosniff`**: reforçam HTTPS e integridade dos arquivos.
- **`Permissions-Policy`**: bloqueia câmera, microfone e geolocalização por padrão (importante lembrar disso se um dia você quiser adicionar ditado por voz!).

---

## Mapa rápido dos componentes (`src/components/`)

- **Navegação e moldura**: `SiteHeader.tsx`, `Header.tsx`, `MaintenanceGate.tsx`, `MaintenanceScreen.tsx`, `MaintenanceAuthForm.tsx`, `UnderConstructionCard.tsx`.
- **Mercado e tabela (`/ofertas`)**: `FlipFilterBar.tsx`, `FlipTable.tsx`, `TablePagination.tsx`, `CopyItemButton.tsx`.
- **Janela flutuante (Overlay)**: `OverlayLauncher.tsx`, `OverlayContent.tsx`, `OverlayConfigDrawer.tsx`.
- **Contas e equipe**: `AuthModal.tsx`, `StaffPanelModal.tsx`, `ItemManagerModal.tsx`, `ItemManagerTable.tsx`, `ItemManagerPagination.tsx`.
- **Planos e pagamento**: `PricingModal.tsx`, `CheckoutModal.tsx`, `PlanCard.tsx`, `PlanPreviewModal.tsx`.
