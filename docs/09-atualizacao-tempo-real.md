# 09 — Atualização em Tempo Real (App → Banco → Site)

## Em português claro

Este documento explica como funciona o nosso **"NATS particular"**: o caminho que um preço percorre desde o momento em que o **App Desktop SilverMaker** captura uma cotação no mercado até a tela do **site (`/ofertas`) e do Overlay** se atualizar sozinha — **em poucos segundos e sem precisar clicar em "Atualizar"**.

A grande vantagem é que não precisamos pagar nem manter um servidor NATS separado: usamos o **Supabase Realtime** (que já vem incluso no nosso Supabase) combinado com invalidação instantânea do cache do servidor.

---

## Fluxo ponta a ponta (em ~1 a 3 segundos)

```mermaid
sequenceDiagram
    participant App as App Desktop SilverMaker
    participant API as POST /api/ingest/prices
    participant Cache as serverMarketSnapshot (Cache)
    participant DB as Supabase (market_prices)
    participant RT as Supabase Realtime (Broadcast)
    participant Web as Site /ofertas & Overlay

    App->>API: Envia lote de preços (Bearer JWT + server: americas)
    API->>DB: Valida usuário (Supabase Auth)
    API->>DB: RPC upsert_market_prices (Regra Zero = Nulo)
    API->>Cache: invalidateServerMarketSnapshot()
    API->>RT: Dispara evento "prices_updated" no canal silvermaker:market-live
    RT-->>Web: Avisa clientes conectados (Premium / Staff / Dono)
    Note over Web: Buffer de 2,5s (evita travar a tela se vários envios chegarem juntos)
    Web->>API: Recarrega /api/opportunities silenciosamente
    Web-->>Web: Atualiza tabela e Overlay ao vivo!
```

---

## Como está implementado no código real

Cada peça desse fluxo já foi estruturada de forma modular no repositório:

| Arquivo | Responsabilidade |
| :--- | :--- |
| `src/app/api/ingest/prices/route.ts` | Porta de entrada segura (`POST /api/ingest/prices`) que recebe dados do App, valida JWT + cidades + qualidades, grava na RPC `upsert_market_prices`, limpa o cache do servidor e dispara o aviso no Supabase Realtime |
| `src/lib/serverMarketSnapshot.ts` | Mantém o cache rápido de 3 min em memória e expõe `invalidateServerMarketSnapshot()`, garantindo que o próximo pedido após uma ingestão já leia os dados novos do banco |
| `src/hooks/useRealtimeMarket.ts` | Hook React que conecta o navegador ao canal `silvermaker:market-live` no Supabase Realtime e agrupa eventos com **throttle de 2,5 segundos** para não sobrecarregar a interface |
| `src/app/ofertas/page.tsx` | Usa `useRealtimeMarket` (habilitado para contas com acesso completo: `Dono`, `Staff` e `Premium`) para atualizar a tabela e o Overlay automaticamente sem piscar a tela |

---

## Regras de segurança e proteção contra sobrecarga

1. **Blindagem de planos (Free vs. Premium)**:
   - O evento enviado pelo canal `silvermaker:market-live` carrega **apenas metadados de aviso** (`updatedCount`, `cities`, `fetchedAtIso`) — **nunca** envia preços ou lucros abertos pelo canal.
   - Somente usuários com `hasFullAccessUser === true` (`Dono`, `Admin`, `Moderador`, `Premium`) assinam o canal ao vivo e disparam o recarregamento automático via `/api/opportunities` (que sempre revalida o token no servidor).
2. **Proteção contra tempestade de atualizações (Buffer de 2,5s)**:
   - Se vários usuários olharem o mercado ao mesmo tempo, o hook `useRealtimeMarket` agrupa os avisos e faz no máximo **1 recarga silenciosa a cada 2,5 segundos**.
3. **Convivência pacífica com o coletor do GitHub Actions**:
   - O coletor automático em `.github/` e `scripts/` continua rodando intacto a cada 30 min / 2h como base de cobertura geral.
   - Os dados enviados pelo App Desktop entram na mesma tabela `market_prices` via `upsert_market_prices`, sobrescrevendo imediatamente qualquer cotação mais antiga com a nova data UTC.

---

## Variáveis de ambiente necessárias no servidor

Para que `POST /api/ingest/prices` grave no Supabase e dispare o Broadcast em produção, o servidor (Vercel / `.env.local`) precisa ter:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` *(usada apenas no servidor para executar `upsert_market_prices` com segurança)*
