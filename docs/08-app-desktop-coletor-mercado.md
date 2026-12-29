# 08 — Projeto do App Desktop SilverMaker (Coletor Exclusivo de Mercado)

## Em português claro

O **App Desktop SilverMaker** será o programa instalado no PC (Windows) do jogador que une duas coisas:
1. A interface do **SilverMaker** (incluindo o **Overlay flutuante** sempre por cima do jogo).
2. Um **leitor passivo de mercado** que observa **apenas os preços do mercado** quando o jogador abre a casa de leilões no Albion Online e envia esses dados **diretamente para o nosso banco de dados** — criando uma base rápida e exclusiva do SilverMaker.

---

## Princípio de Escopo Estrito (Privacidade & Segurança)

Por decisão direta do projeto, o App Desktop **NÃO** coleta nada além do mínimo indispensável para atualizar os preços do mercado:

### O que o App **LÊ** (somente leitura passiva de rede local)
| Dado | Por que é estritamente necessário |
| :--- | :--- |
| **Servidor conectado (`Americas`)** | Garantir que apenas preços do servidor Americas entrem no banco (ignora Europa/Ásia) |
| **Cidade / Mapa atual** | Saber se os preços abertos no mercado pertencem a `Bridgewatch`, `Caerleon`, `Fort Sterling`, `Lymhurst`, `Martlock`, `Thetford`, `Brecilien` ou `Black Market` |
| **Ordens de Venda do Mercado** | Extrair o menor preço de venda (`sell_price_min`) por `item_id` + `quality` |
| **Ordens de Compra do Mercado** | Extrair o maior preço de compra (`buy_price_max`) por `item_id` + `quality` |
| **Data/hora da captura (UTC)** | Registrar o frescor exato da cotação (`sell_price_min_date` / `buy_price_max_date`) |

### O que o App **NUNCA** lê nem envia
- **Não** lê chat, mensagens privadas (whispers) ou guilda.
- **Não** lê inventário, banco pessoal, prata ou ouro do jogador.
- **Não** lê nome do personagem, localização de PvP, combates ou jogadores próximos.
- **Não** clica, não automatiza ações e não altera nenhum arquivo ou memória do jogo (100% passivo).

---

## Como o App funciona tecnicamente (arquitetura prevista)

```mermaid
flowchart LR
    GAME["Albion Online (PC do jogador)<br/>Jogador abre o Mercado"] -- "Pacotes UDP/Photon<br/>(somente leitura passiva)" --> FILTER["Filtro Estrito de Mercado<br/>Descarta tudo que nao for<br/>Cidade + Ordens de Mercado"]
    FILTER --> AGG["Agregador Local (Buffer 2s)<br/>Calcula sell_price_min e buy_price_max<br/>por item_id + cidade + qualidade"]
    AGG -- "HTTPS + Bearer JWT<br/>POST /api/ingest/prices" --> API["Servidor SilverMaker<br/>(Next.js API)"]
```

### Stack recomendada para o App Desktop
- **Casca Desktop**: **Tauri** (leve, baixo uso de RAM durante o jogo, cria instalador `.exe`/`.msi` pequeno para Windows) ou **Electron**.
- **Módulo de Captura Passiva**: binário auxiliar em **Go** ou **Rust** (usando `Npcap` no Windows, exatamente como o cliente open-source da comunidade), filtrado **exclusivamente** para:
  - Evento de mudança de mapa (apenas para identificar qual das 8 cidades de mercado está ativa).
  - Respostas das operações de busca de ordens de venda e compra do mercado (descartando todos os outros pacotes imediatamente na memória).
- **Autenticação**: o jogador entra no App com a **mesma conta do SilverMaker** (Supabase Auth). O token JWT vai no cabeçalho `Authorization: Bearer <token>` em cada envio para `POST /api/ingest/prices`.

---

## Contrato exato de envio (`POST /api/ingest/prices`)

A porta de entrada do servidor **já está implementada** em `src/app/api/ingest/prices/route.ts` esperando exatamente este formato enxuto:

```json
{
  "server": "americas",
  "items": [
    {
      "item_id": "T6_MAIN_SWORD@1",
      "city": "Bridgewatch",
      "quality": 2,
      "sell_price_min": 124500,
      "sell_price_min_date": "2026-12-29T18:00:00.000Z",
      "buy_price_max": 110000,
      "buy_price_max_date": "2026-12-29T18:00:00.000Z"
    }
  ]
}
```

### Validações aplicadas automaticamente no servidor
1. **Autenticação obrigatória**: rejeita envios sem token JWT válido do Supabase (`HTTP 401`).
2. **Servidor único**: aceita somente `"server": "americas"`.
3. **Cidades válidas**: aceita somente as 7 Cidades Reais + `Black Market` (`ALL_SELL_CITIES`).
4. **Qualidade válida**: inteiros de `1` a `5`.
5. **Regra Zero = Nulo**: ignora entradas onde compra e venda sejam `<= 0` para nunca apagar preços válidos anteriores.
6. **Limite de segurança por lote**: máximo de **500 registros** por requisição.

---

## Relação com o documento de Tempo Real

Assim que o App envia o JSON acima para `POST /api/ingest/prices`, entra em ação o fluxo de **atualização em tempo real no banco e no site**, documentado em detalhes em [09-atualizacao-tempo-real.md](./09-atualizacao-tempo-real.md).
