package main

import (
	"bufio"
	"fmt"
	"os"
	"os/signal"
	"strings"
	"syscall"
)

func waitAndExit(reader *bufio.Reader, code int) {
	fmt.Println("\nPressione ENTER para fechar esta janela...")
	_, _ = reader.ReadString('\n')
	os.Exit(code)
}

func main() {
	reader := bufio.NewReader(os.Stdin)
	apiBase := strings.TrimSpace(os.Getenv("SILVERMAKER_API_URL"))
	if apiBase == "" {
		apiBase = DefaultAPI
	}

	fmt.Println("========================================================================")
	fmt.Printf("  SILVERMAKER COLETOR CMD v%s  |  SERVIDOR: AMERICAS\n", AppVersion)
	fmt.Println("  Escopo estrito: SOMENTE ordens de mercado (7 cidades + Black Market)")
	fmt.Println("========================================================================")
	fmt.Println()

	auth := NewAuthManager(apiBase)
	auth.EnsureLogin(reader)

	catalog := NewCatalogStore(apiBase)
	catalog.Load()

	bridge := NewMarketBridge(apiBase, auth, catalog)
	if err := bridge.Start(); err != nil {
		fmt.Printf("[ERRO FATAL] Nao foi possivel abrir a porta local %d: %v\n", BridgePort, err)
		fmt.Println("             Verifique se outro Coletor ou App SilverMaker ja esta aberto.")
		waitAndExit(reader, 1)
	}
	defer bridge.Stop()

	engine := &PacketEngine{}
	if err := engine.Start(); err != nil {
		fmt.Printf("[AVISO] Motor automatico nao iniciou: %v\n", err)
		fmt.Printf("        A ponte local continua ativa em %s.\n", BridgeURL)
	}
	defer engine.Stop()

	fmt.Println()
	fmt.Println("========================================================================")
	fmt.Println("  ESCUTANDO O MERCADO DO ALBION ONLINE (AMERICAS)...")
	fmt.Println("  1) Se voce ja estava na cidade, entre/saia do Mercado ou Banco 1 vez.")
	fmt.Println("  2) Abra o Mercado no jogo e navegue pelos itens.")
	fmt.Println("  3) Cada item lido aparecera abaixo comparado com os dados da API.")
	fmt.Println("  Pressione CTRL+C para encerrar.")
	fmt.Println("========================================================================")

	sigCh := make(chan os.Signal, 1)
	signal.Notify(sigCh, os.Interrupt, syscall.SIGTERM)
	<-sigCh

	fmt.Println("\nEncerrando SilverMaker Coletor CMD e salvando ultimos itens...")
}
