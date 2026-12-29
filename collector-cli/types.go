package main

import (
	"fmt"
	"strings"
)

const (
	AppVersion  = "1.0.0"
	DefaultAPI  = "https://silvermaker.com.br"
	BridgeHost  = "127.0.0.1"
	BridgePort  = 47821
	BridgeURL   = "http://127.0.0.1:47821"
	AODPWestAPI = "https://west.albion-online-data.com/api/v2/stats/prices"
)

// Session guarda o token JWT do SilverMaker localmente para evitar novo login.
type Session struct {
	AccessToken  string `json:"access_token"`
	RefreshToken string `json:"refresh_token"`
	Email        string `json:"email"`
	ExpiresAt    int64  `json:"expires_at"`
}

// CatalogItem representa os metadados basicos de um item do catalogo.
type CatalogItem struct {
	PT string `json:"pt"`
	EN string `json:"en"`
	T  int    `json:"t"`
	E  int    `json:"e"`
}

// PriceEntry guarda a cotacao atual conhecida pela API/banco do SilverMaker.
type PriceEntry struct {
	Sell     int     `json:"s"`
	Buy      int     `json:"b"`
	SellDate *string `json:"sd"`
	BuyDate  *string `json:"bd"`
}

// CatalogPayload e a resposta de GET /api/collector/catalog.
type CatalogPayload struct {
	FetchedAtIso string                 `json:"fetchedAtIso"`
	ItemCount    int                    `json:"itemCount"`
	PriceCount   int                    `json:"priceCount"`
	Items        map[string]CatalogItem `json:"items"`
	Prices       map[string]PriceEntry  `json:"prices"`
}

// RawMarketOrder espelha o JSON enviado pelo motor passivo para /marketorders.ingest.
type RawMarketOrder struct {
	ID               int64  `json:"Id"`
	ItemTypeID       string `json:"ItemTypeId"`
	LocationID       string `json:"LocationId"`
	City             string `json:"City"`
	QualityLevel     int    `json:"QualityLevel"`
	EnchantmentLevel int    `json:"EnchantmentLevel"`
	UnitPriceSilver  int64  `json:"UnitPriceSilver"`
	Amount           int    `json:"Amount"`
	AuctionType      string `json:"AuctionType"`
	Expires          string `json:"Expires"`
}

// MarketOrdersEnvelope e o envelope enviado pelo albiondata-client.
type MarketOrdersEnvelope struct {
	Orders []RawMarketOrder `json:"Orders"`
}

// SilverMakerPriceRow e o formato aceito por POST /api/ingest/prices.
type SilverMakerPriceRow struct {
	ItemID           string  `json:"item_id"`
	City             string  `json:"city"`
	Quality          int     `json:"quality"`
	SellPriceMin     int     `json:"sell_price_min"`
	SellPriceMinDate *string `json:"sell_price_min_date"`
	BuyPriceMax      int     `json:"buy_price_max"`
	BuyPriceMaxDate  *string `json:"buy_price_max_date"`
}

// CapturedItemSummary agrega as ordens capturadas de um mesmo item+cidade+qualidade.
type CapturedItemSummary struct {
	Row        SilverMakerPriceRow
	OrderCount int
	MinAmount  int
	MaxAmount  int
}

// Mapeamento oficial de LocationId do Albion Online (Americas) para as 8 cidades de mercado.
var locationIDToCity = map[string]string{
	"0007":         "Thetford",
	"7":            "Thetford",
	"1002":         "Lymhurst",
	"2004":         "Bridgewatch",
	"3003":         "Black Market",
	"3005":         "Caerleon",
	"3013-Auction2": "Caerleon",
	"3008":         "Martlock",
	"4002":         "Fort Sterling",
	"5003":         "Brecilien",
}

var validCities = map[string]bool{
	"Bridgewatch":   true,
	"Caerleon":      true,
	"Fort Sterling": true,
	"Lymhurst":      true,
	"Martlock":      true,
	"Thetford":      true,
	"Brecilien":     true,
	"Black Market":  true,
}

// ResolveCity converte LocationId ou nome da cidade para o nome oficial do SilverMaker.
func ResolveCity(rawCity, rawLocationID string) string {
	c := strings.TrimSpace(rawCity)
	if validCities[c] {
		return c
	}
	loc := strings.TrimSpace(rawLocationID)
	if mapped, ok := locationIDToCity[loc]; ok {
		return mapped
	}
	trimmed := strings.TrimLeft(loc, "0")
	if trimmed != "" {
		if mapped, ok := locationIDToCity[trimmed]; ok {
			return mapped
		}
	}
	return ""
}

// QualityName retorna o nome em portugues da qualidade (1 a 5).
func QualityName(q int) string {
	switch q {
	case 1:
		return "Normal"
	case 2:
		return "Bom"
	case 3:
		return "Excepcional"
	case 4:
		return "Excelente"
	case 5:
		return "Obra-prima"
	default:
		return fmt.Sprintf("Q%d", q)
	}
}

// FormatSilver formata prata no padrao pt-BR (ex.: 1.250.400).
func FormatSilver(v int) string {
	if v <= 0 {
		return "-"
	}
	neg := v < 0
	if neg {
		v = -v
	}
	s := fmt.Sprintf("%d", v)
	n := len(s)
	if n <= 3 {
		if neg {
			return "-" + s
		}
		return s
	}
	var b strings.Builder
	if neg {
		b.WriteByte('-')
	}
	rem := n % 3
	if rem > 0 {
		b.WriteString(s[:rem])
		if n > rem {
			b.WriteByte('.')
		}
	}
	for i := rem; i < n; i += 3 {
		if i > rem {
			b.WriteByte('.')
		}
		b.WriteString(s[i : i+3])
	}
	return b.String()
}

// FormatSignedDiff formata diferenca de prata com sinal explicito (ex.: -7.000 ou +12.500).
func FormatSignedDiff(diff int) string {
	if diff == 0 {
		return "0"
	}
	if diff > 0 {
		return "+" + FormatSilver(diff)
	}
	return "-" + FormatSilver(-diff)
}
