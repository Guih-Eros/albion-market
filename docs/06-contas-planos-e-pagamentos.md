# 06 — Contas, Cargos, Manutenção e Pagamentos

## Em português claro

O SilverMaker controla **quem pode ver o quê** em dois lugares ao mesmo tempo:
1. **Na interface (navegador)**: esconde botões e mostra avisos de upgrade para contas gratuitas.
2. **No servidor (`/api/opportunities` e `/api/checkout`)**: valida de verdade quem é o usuário consultando o Supabase antes de liberar dados ou gerar cobranças.

Assim, mesmo que alguém tente manipular o navegador, o servidor nunca entrega dados Premium para quem não tem acesso.

---

## 1. Hierarquia de cargos (`src/types/auth.ts`)

Ordem de autoridade: **`dono` > `admin` > `moderator` > `premium` > `free` > Visitante (sem login)**.

A conta **Dono** (`leguihadm` / `leguihadm@silvermaker.com.br`) possui reconhecimento triplo (cargo no perfil, usuário/e-mail e função `check_is_owner` no banco), garantindo acesso total vitalício mesmo se algum campo demorar para carregar.

### Matriz Cargo × Recurso

| Recurso | Visitante / `free` | `premium` | `moderator` | `dono` / `admin` |
| :--- | :---: | :---: | :---: | :---: |
| **Ofertas na tabela (`/ofertas`)** | Até **5 itens** | Ilimitadas | Ilimitadas | Ilimitadas |
| **Faixa de margem visível** | Travada em **+30% a +50%** | Todas | Todas | Todas |
| **Filtros avançados** (Tier, Qualidade, Anomalias, Margem Máx, Idade) | Bloqueados | Liberados | Liberados | Liberados |
| **Overlay Flutuante** | Até **5 itens** (sem Config) | Até **60 itens** + Config | Até **60 itens** + Config | **Todos** (sem corte) + Config |
| **Atravessar Modo Manutenção** | Bloqueado | Bloqueado | Liberado | Liberado |
| **Painel Staff & ligar/desligar Manutenção** | Não | Não | Sim | Sim |
| **Gerenciar Itens Ativos (`items_catalog`)** | Não | Não | Não | **Exclusivo Dono/Admin** |
| **Prévia da página `/planos`** | Indisponível | Indisponível | Indisponível | **Exclusivo Dono/Admin** |

> **Regra de expiração do `premium`**: `hasFullAccess` em `src/types/auth.ts` verifica `plan_expires_at`. Se a data já passou, a conta volta automaticamente para os limites de `free`. Para `moderator`, `admin` e `dono`, a expiração nunca bloqueia.

---

## 2. Modo Manutenção (`app_settings` + `MaintenanceGate`)

- Gerenciado pelo hook `src/hooks/useAuthAndMaintenance.ts` e aplicado pelo componente `src/components/MaintenanceGate.tsx`.
- Quando `app_settings.maintenance_mode = true` (na linha `id = 1` do Supabase):
  - Visitantes, `free` e `premium` veem a tela `MaintenanceScreen` com a mensagem configurada e um formulário (`MaintenanceAuthForm`) para fazer login ou criar conta.
  - Membros da equipe (`moderator`, `admin`, `dono`) entram normalmente no site e podem ativar/desativar o modo manutenção pelo `StaffPanelModal`.

---

## 3. Fluxo de Pagamento (Mercado Pago)

Hoje o pagamento funciona da seguinte forma (`PricingModal` → `CheckoutModal` → `POST /api/checkout` → `src/lib/mercadoPago.ts`):

1. O usuário clica em assinar no `PricingModal` e escolhe o plano (`premium_monthly` ou `premium_quarterly`).
2. No `CheckoutModal`, escolhe **Pix** ou **Cartão de Crédito** e envia o pedido para `POST /api/checkout` com seu token JWT do Supabase.
3. O servidor valida a sessão e conversa com a API do **Mercado Pago**:
   - **Pix**: cria um pagamento em `/v1/payments` e devolve `qr_code` (copia e cola) + `qr_code_base64` (imagem do QR).
   - **Cartão**: cria uma preferência em `/checkout/preferences` e devolve `init_point` (link da página segura do Mercado Pago).
4. **Modo Sandbox (testes)**: se `NEXT_PUBLIC_PAYMENT_SANDBOX=true` no servidor, existe um caminho de simulação que ativa `role = 'premium'` direto no Supabase sem cobrar de verdade.

---

## Pontos de atenção importantes (para organizarmos juntos)

1. **Unificar os 2 catálogos de planos**:
   - `src/types/billing.ts` tem **Mensal R$ 19,90** e **Trimestral R$ 49,90** (usado no checkout real).
   - `src/config/plans.ts` tem **Plano Mensal R$ 60**, **Acesso às Aulas R$ 100** e **Aulas Plus R$ 200** (usado apenas na prévia `/planos`).
   - Quando você definir o modelo comercial final, unificaremos esses dois arquivos em uma única fonte da verdade.
2. **Rota de Webhook (`/api/webhooks/payment`)**:
   - O `src/types/billing.ts` informa ao Mercado Pago a URL `https://silvermaker.com.br/api/webhooks/payment` para confirmar pagamentos automaticamente.
   - Hoje essa rota ainda não existe em `src/app/api/` — precisamos criá-la (com validação de `PAYMENT_WEBHOOK_SECRET` / assinatura do Mercado Pago) antes de aceitar pagamentos reais em produção.
