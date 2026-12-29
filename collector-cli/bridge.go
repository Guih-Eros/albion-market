package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"sync"
	"time"
)

// MarketBridge recebe pacotes de mercado do motor local em 127.0.0.1:47821,
// imprime cada item capturado + comparacao com a API no CMD e envia ao SilverMaker.
type MarketBridge struct {
	apiBase   string
	auth      *AuthManager
	catalog   *CatalogStore
	client    *http.Client
	server    *http.Server
	mu        sync.Mutex
	buffer    map[string]SilverMakerPriceRow
	totalSent int
	totalSeen int
	stopCh    chan struct{}
}

func NewMarketBridge(apiBase string, auth *AuthManager, catalog *CatalogStore) *MarketBridge {
	return &MarketBridge{
		apiBase: strings.TrimRight(apiBase, "/"),
		auth:    auth,
		catalog: catalog,
		client:  &http.Client{Timeout: 15 * time.Second},
		buffer:  make(map[string]SilverMakerPriceRow),
		stopCh:  make(chan struct{}),
	}
}

func (b *MarketBridge) Start() error {
	mux := http.NewServeMux()
	mux.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"ok":true}`))
	})
	mux.HandleFunc("/", b.handleIngest)

	b.server = &http.Server{
		Addr:    fmt.Sprintf("%s:%d", BridgeHost, BridgePort),
		Handler: mux,
	}

	errCh := make(chan error, 1)
	go func() {
		if err := b.server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			errCh <- err
		}
	}()

	select {
	case err := <-errCh:
		return err
	case <-time.After(150 * time.Millisecond):
	}

	go b.flushLoop()
	fmt.Printf("[3/4] Ponte privada de mercado ativa em %s (escopo: somente ordens de mercado)\n", BridgeURL)
	return nil
}

func (b *MarketBridge) Stop() {
	close(b.stopCh)
	b.flushNow()
	if b.server != nil {
		_ = b.server.Close()
	}
}

func (b *MarketBridge) handleIngest(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		w.WriteHeader(http.StatusOK)
		return
	}

	// Escopo estrito: aceita apenas ordens de mercado. Descarta mapa, ouro, skills, chat etc.
	pathLower := strings.ToLower(r.URL.Path)
	if pathLower != "/" && !strings.Contains(pathLower, "marketorders") && !strings.Contains(pathLower, "prices") {
		w.WriteHeader(http.StatusOK)
		return
	}

	body, err := io.ReadAll(io.LimitReader(r.Body, 4*1024*1024))
	if err != nil {
		w.WriteHeader(http.StatusOK)
		return
	}

	summaries := extractCapturedOrders(body)
	if len(summaries) > 0 {
		b.processSummaries(summaries)
	}
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	_, _ = fmt.Fprintf(w, `{"ok":true,"captured":%d}`, len(summaries))
}

func extractCapturedOrders(raw []byte) []CapturedItemSummary {
	var env MarketOrdersEnvelope
	if err := json.Unmarshal(raw, &env); err != nil || len(env.Orders) == 0 {
		var list []RawMarketOrder
		if err2 := json.Unmarshal(raw, &list); err2 != nil || len(list) == 0 {
			return nil
		}
		env.Orders = list
	}

	nowIso := time.Now().UTC().Format(time.RFC3339)
	byKey := make(map[string]*CapturedItemSummary)
	orderKeys := make([]string, 0, len(env.Orders))

	for _, o := range env.Orders {
		city := ResolveCity(o.City, o.LocationID)
		itemID := strings.ToUpper(strings.TrimSpace(o.ItemTypeID))
		quality := o.QualityLevel
		if quality == 0 {
			quality = 1
		}
		if city == "" || itemID == "" || quality < 1 || quality > 5 || o.UnitPriceSilver <= 0 {
			continue
		}

		// Protocolo Photon do Albion envia UnitPriceSilver multiplicado por 10.000
		silver := int(o.UnitPriceSilver)
		if o.UnitPriceSilver >= 10000 {
			silver = int(o.UnitPriceSilver / 10000)
		}
		if silver <= 0 {
			continue
		}

		auctionType := strings.ToLower(strings.TrimSpace(o.AuctionType))
		key := fmt.Sprintf("%s|%s|%d", itemID, city, quality)
		entry, exists := byKey[key]
		if !exists {
			entry = &CapturedItemSummary{
				Row: SilverMakerPriceRow{
					ItemID:  itemID,
					City:    city,
					Quality: quality,
				},
			}
			byKey[key] = entry
			orderKeys = append(orderKeys, key)
		}

		entry.OrderCount++
		if auctionType == "offer" {
			if entry.Row.SellPriceMin == 0 || silver < entry.Row.SellPriceMin {
				entry.Row.SellPriceMin = silver
				ts := nowIso
				entry.Row.SellPriceMinDate = &ts
			}
		} else if auctionType == "request" {
			if silver > entry.Row.BuyPriceMax {
				entry.Row.BuyPriceMax = silver
				ts := nowIso
				entry.Row.BuyPriceMaxDate = &ts
			}
		}
	}

	result := make([]CapturedItemSummary, 0, len(orderKeys))
	for _, k := range orderKeys {
		item := byKey[k]
		if item.Row.SellPriceMin > 0 || item.Row.BuyPriceMax > 0 {
			result = append(result, *item)
		}
	}
	return result
}

func (b *MarketBridge) processSummaries(summaries []CapturedItemSummary) {
	nowClock := time.Now().Format("15:04:05")

	for _, s := range summaries {
		r := s.Row
		label := b.catalog.FormatItemLabel(r.ItemID, r.Quality)
		apiPrice, apiSource := b.catalog.LookupPrice(r.ItemID, r.City, r.Quality)

		diffParts := make([]string, 0, 2)
		if r.SellPriceMin > 0 && apiPrice.Sell > 0 {
			diffParts = append(diffParts, "Venda "+FormatSignedDiff(r.SellPriceMin-apiPrice.Sell))
		}
		if r.BuyPriceMax > 0 && apiPrice.Buy > 0 {
			diffParts = append(diffParts, "Compra "+FormatSignedDiff(r.BuyPriceMax-apiPrice.Buy))
		}
		diffText := ""
		if len(diffParts) > 0 {
			diffText = " | Dif: " + strings.Join(diffParts, ", ")
		}

		fmt.Printf("\n[%s] %-13s | %s\n", nowClock, r.City, label)
		fmt.Printf("           Tela/Jogo  -> Venda: %-10s | Compra: %-10s (%d ordens)\n",
			FormatSilver(r.SellPriceMin), FormatSilver(r.BuyPriceMax), s.OrderCount)
		fmt.Printf("           API (%-15s) -> Venda: %-10s | Compra: %-10s%s\n",
			apiSource, FormatSilver(apiPrice.Sell), FormatSilver(apiPrice.Buy), diffText)

		b.catalog.UpdateLocalPrice(r)

		b.mu.Lock()
		b.totalSeen++
		key := fmt.Sprintf("%s|%s|%d", r.ItemID, r.City, r.Quality)
		b.buffer[key] = r
		b.mu.Unlock()
	}
}

func (b *MarketBridge) flushLoop() {
	ticker := time.NewTicker(2 * time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-b.stopCh:
			return
		case <-ticker.C:
			b.flushNow()
		}
	}
}

func (b *MarketBridge) flushNow() {
	b.mu.Lock()
	if len(b.buffer) == 0 {
		b.mu.Unlock()
		return
	}
	rows := make([]SilverMakerPriceRow, 0, len(b.buffer))
	for _, r := range b.buffer {
		rows = append(rows, r)
	}
	b.buffer = make(map[string]SilverMakerPriceRow)
	b.mu.Unlock()

	token := b.auth.GetToken()
	if token == "" {
		fmt.Printf("           [MODO LOCAL] %d item(ns) lidos no CMD (faca login para salvar no banco).\n", len(rows))
		return
	}

	payload := map[string]any{
		"server": "americas",
		"source": "desktop_app",
		"items":  rows,
	}
	raw, _ := json.Marshal(payload)

	req, err := http.NewRequest(http.MethodPost, b.apiBase+"/api/ingest/prices", bytes.NewReader(raw))
	if err != nil {
		return
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+token)

	resp, err := b.client.Do(req)
	if err != nil {
		fmt.Printf("           [ERRO SYNC] Falha de rede ao enviar para SilverMaker: %v\n", err)
		return
	}
	defer resp.Body.Close()

	var result struct {
		UpdatedCount int    `json:"updatedCount"`
		Error        string `json:"error"`
	}
	_ = json.NewDecoder(resp.Body).Decode(&result)

	if resp.StatusCode != http.StatusOK {
		fmt.Printf("           [ERRO SYNC] HTTP %d: %s\n", resp.StatusCode, result.Error)
		return
	}

	b.mu.Lock()
	b.totalSent += result.UpdatedCount
	total := b.totalSent
	b.mu.Unlock()
	fmt.Printf("           [SYNC OK] +%d item(ns) gravados no SilverMaker (total da sessao: %d)\n",
		result.UpdatedCount, total)
}
