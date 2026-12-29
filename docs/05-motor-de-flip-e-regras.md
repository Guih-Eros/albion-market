# 05 — Motor de Flip, Filtro de Anomalias e Overlay

## Em português claro

O trabalho principal do SilverMaker é responder uma pergunta simples, mas que exige cruzar milhares de números:

> *"Qual item eu posso comprar barato em uma cidade agora e vender mais caro em outra — sem cair em pegadinha de preço falso ou velho?"*

Essa inteligência vive em três arquivos principais: `src/lib/flipCalculator.ts`, `src/lib/outlierFilter.ts` e `src/components/OverlayLauncher.tsx`.

---

## 1. Regras das cidades e modalidades de ordem

- **7 Cidades Reais (`REAL_CITIES`)**: `Bridgewatch`, `Caerleon`, `Fort Sterling`, `Lymhurst`, `Martlock`, `Thetford`, `Brecilien`.
- **Regra estrita do Black Market**: o `Black Market` **nunca** pode ser cidade de compra — ele aparece **somente como destino de venda**.
- **Modo padrão ("Melhor Cidade → Black Market")**:
  - Por padrão (`DEFAULT_FLIP_FILTERS`), o sistema olha **todas as 7 Cidades Reais** como possível compra e escolhe automaticamente a **cidade mais barata** para cada item + qualidade (em empate de preço, vence a cotação mais recente).
- **Modalidades de ordem (`OrderSide`)**:
  - **Compra Direta (`direct`)**: usa `sell_price_min` (você compra na hora de quem já listou vendendo).
  - **Ordem de Compra (`order`)**: usa `buy_price_max` (você cria um pedido de compra e espera alguém vender).
  - **Venda Direta (`direct`)**: usa `buy_price_max` (você vende na hora para quem já tem ordem de compra).
  - **Ordem de Venda (`order`)**: usa `sell_price_min` (você lista o item para vender e espera alguém comprar).

> **Fórmula na v1.0 (sem taxas de mercado):**
> - `Lucro = Preço de Venda − Preço de Compra` (só entra se `Lucro > 0`)
> - `Margem (%) = (Lucro / Preço de Compra) × 100`
> - Ordenação final: **maior margem primeiro** (desempate por maior lucro em prata).

---

## 2. O Filtro de Anomalias (`src/lib/outlierFilter.ts`)

No Albion, às vezes um jogador lista um item comum por 50 milhões ou um preço bugado entra na API do AODP. Para evitar "falsos lucros absurdos", o motor aplica **3 travas de proteção**:

1. **Trava 1 — Teto de Margem Máxima (`maxMarginPercent`)**
   - Padrão: **200%** (configurável em 100%, 150%, 200%, 300% ou Sem limite).
   - Se a margem passar desse teto, a oferta é descartada.
2. **Trava 2 — Mediana das Cidades Reais (`≤ 3×`)**
   - Calcula a **mediana** (valor do meio, que ignora extremos) de `sell_price_min` daquele item+qualidade nas 7 Cidades Reais.
   - Se o preço de compra **ou** de venda passar de **3× (300%)** essa mediana, é bloqueado como anomalia.
3. **Trava 3 — Distorção de Qualidade Alta (`Q4`/`Q5` vs `Q1`–`Q3`, `≤ 2,5×`)**
   - Para itens **Excelente (Q4)** ou **Obra-prima (Q5)**, compara com o menor preço das qualidades normais (**Q1–Q3**) na mesma cidade.
   - Se o preço estiver acima de **2,5× (250%)** da base Q1–Q3, é bloqueado.
   - Além disso, o filtro padrão já vem em **`Q1–Q3` (`excludeHighQuality: true`)**, evitando itens Q4/Q5 de baixíssima liquidez.

---

## 3. Frescor das cotações (cores de idade)

Cada oportunidade tem duas datas: a da compra e a da venda. O sistema sempre avalia a **pior data (mais antiga)** das duas (`pickOldestQuoteDate`) para não enganar o jogador:

| Nível | Idade da cotação | Cor | Significado prático |
| :--- | :--- | :--- | :--- |
| `fresh` | Até **2 horas** | Verde (`#10B981`) | Preço confiável e recente |
| `warning` | Entre **2h e 6h** | Laranja (`#F97316`) | Vale conferir no mercado antes de comprar |
| `stale` | Mais de **6h** (ou sem data) | Vermelho (`#EF4444`) | Cotação defasada, alto risco de já ter mudado |

---

## 4. A Janela Flutuante / Overlay (`src/components/OverlayLauncher.tsx`)

O Overlay permite deixar a lista de flips **flutuando por cima do jogo** em uma janelinha compacta (`460×640`):
- **Como funciona tecnicamente**: usa a API moderna **Document Picture-in-Picture** do navegador (Chrome/Edge), que cria uma janela *Always-on-Top* (sempre no topo). Se o navegador não suportar, abre um popup comum (`window.open`) como plano B.
- **Clonagem visual**: copia os estilos Tailwind da página principal para a janela flutuante (`clonePageStyles`) e renderiza o `OverlayContent` dentro dela via **React Portal** — ou seja, os filtros e dados ficam 100% sincronizados em tempo real com a tela `/ofertas`.
- **Abinha `Config` (`OverlayConfigDrawer.tsx`)**: disponível para contas com acesso completo (`Premium`, `Staff`, `Dono`), permite trocar cidades, lados de ordem, margem máxima e filtro de anomalias sem sair do overlay.
