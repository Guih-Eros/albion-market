package main

import "testing"

func TestResolveCity(t *testing.T) {
	cases := map[string]string{
		"0007":          "Thetford",
		"7":             "Thetford",
		"1002":          "Lymhurst",
		"2004":          "Bridgewatch",
		"3003":          "Black Market",
		"3005":          "Caerleon",
		"3013-Auction2": "Caerleon",
		"3008":          "Martlock",
		"4002":          "Fort Sterling",
		"5003":          "Brecilien",
		"9999":          "",
	}
	for id, want := range cases {
		if got := ResolveCity("", id); got != want {
			t.Fatalf("ResolveCity(%q) = %q, want %q", id, got, want)
		}
	}
}

func TestExtractCapturedOrders(t *testing.T) {
	sample := []byte(`{
		"Orders": [
			{"Id":1,"ItemTypeId":"T6_MAIN_AXE@1","LocationId":"2004","QualityLevel":2,"UnitPriceSilver":1450000000,"Amount":1,"AuctionType":"offer"},
			{"Id":2,"ItemTypeId":"T6_MAIN_AXE@1","LocationId":"2004","QualityLevel":2,"UnitPriceSilver":1520000000,"Amount":2,"AuctionType":"offer"},
			{"Id":3,"ItemTypeId":"T6_MAIN_AXE@1","LocationId":"2004","QualityLevel":2,"UnitPriceSilver":1205000000,"Amount":1,"AuctionType":"request"}
		]
	}`)
	out := extractCapturedOrders(sample)
	if len(out) != 1 {
		t.Fatalf("expected 1 aggregated item, got %d", len(out))
	}
	got := out[0]
	if got.Row.City != "Bridgewatch" || got.Row.SellPriceMin != 145000 || got.Row.BuyPriceMax != 120500 || got.OrderCount != 3 {
		t.Fatalf("unexpected summary: %+v", got)
	}
}

func TestFormatSilver(t *testing.T) {
	if got := FormatSilver(1250400); got != "1.250.400" {
		t.Fatalf("FormatSilver(1250400) = %q", got)
	}
	if got := FormatSignedDiff(-7000); got != "-7.000" {
		t.Fatalf("FormatSignedDiff(-7000) = %q", got)
	}
}
