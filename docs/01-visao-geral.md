# 01 — Visão Geral do SilverMaker

## Em português claro (a grande figura)

Pense no **SilverMaker** como uma **central de inteligência de mercado** para o Albion Online (servidor **Americas**), dividida em **4 grandes engrenagens** que trabalham juntas:

1. **O Robô Coletor (trabalha nos bastidores)**: de tempos em tempos, um robô no GitHub vai até a API pública do Albion Online Data Project, coleta os preços das 7 cidades reais + Black Market e guarda tudo organizado no banco de dados.
2. **O Banco de Dados (a memória)**: é o **Supabase**. Ele guarda o catálogo de itens, os preços mais recentes, as contas dos usuários e a chave liga/desliga do Modo Manutenção.
3. **O Servidor do Site (o cérebro)**: quando alguém abre o site, o servidor busca um "retrato" (snapshot) rápido do banco, calcula quais itens dão lucro (Market Flip), remove preços falsos/anomalias e aplica os limites do plano daquela pessoa.
4. **A Interface (o que o jogador vê)**: páginas em Dark Mode fixo para desktop, tabela de ofertas, filtros avançados, janela flutuante (**Overlay**) por cima do jogo, painel da equipe e checkout de assinatura.

---

## Como está no nosso código (visão técnica)

O projeto fica em um único repositório (`albion-market`) dividido em duas grandes áreas:

| Pasta | Papel no sistema | Regra importante |
| :--- | :--- | :--- |
| `.github/` e `scripts/` | **Coletor automático** (GitHub Actions + Node.js) | **Intocável**: roda em produção; nunca remover ou quebrar |
| `src/app/` | **Páginas e APIs** do site (Next.js App Router) | Define as URLs (`/`, `/ofertas`, `/tabela`, `/planos`) e rotas de servidor (`/api/*`) |
| `src/components/` | **Peças visuais reutilizáveis** (React + Tailwind) | Cabeçalho, tabela, filtros, modais, overlay |
| `src/lib/` | **Regras de negócio e cálculos puros** | Cálculo de flip, filtro de anomalias, controle de planos, cache, Mercado Pago |
| `src/hooks/` | **Estado vivo de sessão** | `useAuthAndMaintenance.ts` (login, cargo e modo manutenção) |
| `src/types/` | **Contratos de dados (TypeScript)** | Descreve exatamente o formato de cada item, preço, usuário e plano |
| `src/config/` | **Configurações editáveis** | `plans.ts` (textos e preços dos planos comerciais em `/planos`) |

---

## Estado atual das páginas do site

| Rota | Status atual | Quem pode ver | Arquivo principal |
| :--- | :--- | :--- | :--- |
| `/` (Início) | Em construção (`UnderConstructionCard`) | Todos | `src/app/page.tsx` |
| `/ofertas` | **Principal tela ativa** (filtros, tabela, overlay, gerenciador de itens) | Todos (com trava de plano) | `src/app/ofertas/page.tsx` |
| `/tabela` | Em construção (`UnderConstructionCard`) | Todos | `src/app/tabela/page.tsx` |
| `/planos` | Prévia comercial (R$ 60 / R$ 100 / R$ 200) | **Somente Dono/Admin** | `src/app/planos/page.tsx` |

---

## Pontos de atenção descobertos no mapeamento atual

Estes são detalhes reais encontrados hoje no código — ótimos para irmos organizando aos poucos:

1. **Dois catálogos de planos diferentes**:
   - O modal de assinatura atual (`PricingModal` / `CheckoutModal` / `src/types/billing.ts`) usa **Mensal R$ 19,90** e **Trimestral R$ 49,90**.
   - A página nova `/planos` (`src/config/plans.ts`) usa **Plano Mensal R$ 60**, **Acesso às Aulas R$ 100** e **Aulas Plus R$ 200** (ainda em modo prévia).
2. **Webhook de pagamento**: `src/types/billing.ts` aponta para `https://silvermaker.com.br/api/webhooks/payment`, mas a rota `src/app/api/webhooks/payment/route.ts` ainda não existe no código atual (precisará ser criada/verificada antes de liberar cobranças automáticas em produção).
3. **Arquivo duplicado em `scripts/`**: existe `scripts/collector.mjs` (o oficial usado pelo GitHub Actions) e um arquivo antigo em `scripts/scripts/collector.mjs`.
4. **Telas `/` e `/tabela`**: hoje mostram apenas um cartão de "Em construção" — excelentes candidatas para seus primeiros esboços de layout!
