package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"
)

// CatalogStore mantem o catalogo de itens e precos da API para comparacao instantanea no CMD.
type CatalogStore struct {
	mu      sync.RWMutex
	apiBase string
	items   map[string]CatalogItem
	prices  map[string]PriceEntry
	client  *http.Client
}

func NewCatalogStore(apiBase string) *CatalogStore {
	return &CatalogStore{
		apiBase: strings.TrimRight(apiBase, "/"),
		items:   make(map[string]CatalogItem),
		prices:  make(map[string]PriceEntry),
		client:  &http.Client{Timeout: 20 * time.Second},
	}
}

// Load baixa o catalogo de itens e as cotacoes em cache no SilverMaker.
func (c *CatalogStore) Load() {
	fmt.Println("[1/3] Carregando catalogo de itens e precos da API SilverMaker...")
	resp, err := c.client.Get(c.apiBase + "/api/collector/catalog")
	if err != nil {
		fmt.Printf("      [AVISO] Nao foi possivel carregar catalogo agora: %v\n", err)
		return
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		fmt.Printf("      [AVISO] Catalogo respondeu HTTP %d (usando IDs brutos + API AODP).\n", resp.StatusCode)
		return
	}

	var payload CatalogPayload
	if err := json.NewDecoder(resp.Body).Decode(&payload); err != nil {
		fmt.Printf("      [AVISO] Erro ao decodificar catalogo: %v\n", err)
		return
	}

	c.mu.Lock()
	if payload.Items != nil {
		c.items = payload.Items
	}
	if payload.Prices != nil {
		c.prices = payload.Prices
	}
	c.mu.Unlock()

	fmt.Printf("      [OK] %d itens no catalogo | %d cotacoes disponiveis na API.\n",
		payload.ItemCount, payload.PriceCount)
}

// FormatItemLabel retorna "Nome PT (T6.1 | Bom) [T6_MAIN_AXE@1]" ou fallback com ID bruto.
func (c *CatalogStore) FormatItemLabel(itemID string, quality int) string {
	c.mu.RLock()
	meta, ok := c.items[itemID]
	c.mu.RUnlock()

	qName := QualityName(quality)
	if !ok {
		return fmt.Sprintf("%s (%s)", itemID, qName)
	}
	tierTag := fmt.Sprintf("T%d.%d", meta.T, meta.E)
	return fmt.Sprintf("%s (%s | %s) [%s]", meta.PT, tierTag, qName, itemID)
}

// LookupPrice busca a cotacao na API/cache local; se ausente, consulta a API AODP West sob demanda.
func (c *CatalogStore) LookupPrice(itemID, city string, quality int) (PriceEntry, string) {
	key := fmt.Sprintf("%s|%s|%d", itemID, city, quality)
	c.mu.RLock()
	entry, ok := c.prices[key]
	c.mu.RUnlock()
	if ok && (entry.Sell > 0 || entry.Buy > 0) {
		return entry, "SilverMaker API"
	}

	// Fallback leve para a API publica AODP (Americas/West) quando o item nao esta no cache
	aodpEntry, found := c.fetchAODPPrice(itemID, city, quality)
	if found {
		c.mu.Lock()
		c.prices[key] = aodpEntry
		c.mu.Unlock()
		return aodpEntry, "AODP West API"
	}
	return PriceEntry{}, "Sem preco previo"
}

// UpdateLocalPrice atualiza o cache local apos uma captura bem-sucedida.
func (c *CatalogStore) UpdateLocalPrice(row SilverMakerPriceRow) {
	key := fmt.Sprintf("%s|%s|%d", row.ItemID, row.City, row.Quality)
	c.mu.Lock()
	prev := c.prices[key]
	if row.SellPriceMin > 0 {
		prev.Sell = row.SellPriceMin
		prev.SellDate = row.SellPriceMinDate
	}
	if row.BuyPriceMax > 0 {
		prev.Buy = row.BuyPriceMax
		prev.BuyDate = row.BuyPriceMaxDate
	}
	c.prices[key] = prev
	c.mu.Unlock()
}

func (c *CatalogStore) fetchAODPPrice(itemID, city string, quality int) (PriceEntry, bool) {
	endpoint := fmt.Sprintf("%s/%s.json?locations=%s&qualities=%d",
		AODPWestAPI, url.PathEscape(itemID), url.QueryEscape(city), quality)
	client := &http.Client{Timeout: 4 * time.Second}
	resp, err := client.Get(endpoint)
	if err != nil {
		return PriceEntry{}, false
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return PriceEntry{}, false
	}

	var rows []struct {
		SellPriceMin     int    `json:"sell_price_min"`
		SellPriceMinDate string `json:"sell_price_min_date"`
		BuyPriceMax      int    `json:"buy_price_max"`
		BuyPriceMaxDate  string `json:"buy_price_max_date"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&rows); err != nil || len(rows) == 0 {
		return PriceEntry{}, false
	}
	r := rows[0]
	if r.SellPriceMin <= 0 && r.BuyPriceMax <= 0 {
		return PriceEntry{}, false
	}
	sd := r.SellPriceMinDate
	bd := r.BuyPriceMaxDate
	return PriceEntry{Sell: r.SellPriceMin, Buy: r.BuyPriceMax, SellDate: &sd, BuyDate: &bd}, true
}
