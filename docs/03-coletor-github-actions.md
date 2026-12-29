# 03 — O Robô Coletor (GitHub Actions)

## Em português claro

O Albion Online não tem uma API oficial aberta de mercado. Em vez disso, a comunidade usa o **Albion Online Data Project (AODP)** — um projeto colaborativo onde jogadores rodam um cliente que envia os preços das cidades para um servidor público.

Se o nosso site consultasse a API do AODP toda vez que alguém abrisse a página, o site ficaria lento e seria bloqueado por excesso de requisições.

Por isso existe o **Robô Coletor**: um script automático que roda **de graça nos servidores do GitHub (GitHub Actions)**, busca os preços em lotes organizados e salva tudo no nosso Supabase. Assim, quando o jogador abre o SilverMaker, os dados já estão prontos!

---

## Como está configurado no código

O coletor é formado por 3 arquivos principais (que **nunca** devem ser removidos ou quebrados):

| Arquivo | Função |
| :--- | :--- |
| `.github/workflows/collect-prices.yml` | O "despertador" que agenda quando e como o robô roda |
| `scripts/collector.mjs` | O robô que busca os preços na API do AODP e grava no Supabase |
| `scripts/seed-catalog.mjs` | Script auxiliar (rodado manualmente) para popular o catálogo inicial `items_catalog` |

---

## Os 2 ritmos de coleta automática

No arquivo `.github/workflows/collect-prices.yml`, há dois agendamentos (`cron` em horário UTC):

1. **Coleta Rápida — a cada 30 minutos (`7,37 * * * *`)**
   - Roda `node scripts/collector.mjs --active-only`.
   - Atualiza **somente os itens ativos** (`is_active = true`), que são os itens que aparecem nas buscas de flip.
   - Mantém os preços principais sempre frescos (~48 execuções por dia).

2. **Coleta Completa — a cada 2 horas (`23 */2 * * *`)**
   - Roda `node scripts/collector.mjs` (sem `--active-only`).
   - Atualiza **100% do catálogo** (ativos, inativos e ocultos), priorizando os ativos primeiro.
   - Garante que, se você ativar um item novo no Gerenciador de Itens, ele já terá histórico recente (~12 execuções por dia).

3. **Execução Manual (`workflow_dispatch`)**
   - Você pode disparar o robô manualmente na aba **Actions** do GitHub escolhendo se quer modo rápido (`active_only`) e/ou popular o catálogo (`seed_catalog`).

> **Proteção contra atropelamento (`concurrency`)**: se uma coleta demorar mais do que o normal, o GitHub Actions coloca a próxima na fila (`cancel-in-progress: false`) em vez de rodar duas ao mesmo tempo.

---

## Passo a passo do que `scripts/collector.mjs` faz por dentro

1. **Lê o catálogo no Supabase**: busca os `item_id` em páginas de 1.000 itens, ordenando os `is_active = true` primeiro.
2. **Monta lotes seguros**: agrupa até **160 itens por chamada**, garantindo que o tamanho da URL nunca ultrapasse **4.000 caracteres** (o limite da API do AODP é 4.096).
3. **Consulta a API West (Americas)**: chama `https://west.albion-online-data.com/api/v2/stats/prices/...` pedindo as **8 localidades** (7 Cidades Reais + Black Market) e as **5 qualidades** (`1,2,3,4,5`).
4. **Respeita o ritmo da API**: espera `400ms` entre lotes; se receber erro `429` (muitas requisições), aguarda `15 segundos` e tenta novamente.
5. **Filtra zeros ("Regra Zero = Nulo")**: descarta registros onde compra e venda vieram zerados e remove duplicatas.
6. **Grava em blocos (Flush)**: acumula até **1.500 registros** na memória (ou descarrega imediatamente ao terminar os itens ativos) e envia para a RPC `upsert_market_prices` no Supabase.

---

## Nuance anotada
- Existe um arquivo extra em `scripts/scripts/collector.mjs` (provavelmente sobra de uma reorganização antiga). O GitHub Actions **não usa** esse arquivo — ele sempre executa `scripts/collector.mjs`.
