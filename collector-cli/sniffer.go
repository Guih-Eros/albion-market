package main

import (
	"bufio"
	"compress/gzip"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"time"
)

const (
	aodpLatestReleaseAPI = "https://api.github.com/repos/ao-data/albiondata-client/releases/latest"
	aodpFallbackAssetURL = "https://github.com/ao-data/albiondata-client/releases/download/0.1.62/update-windows-amd64.exe.gz"
)

// PacketEngine gerencia o motor passivo de leitura de pacotes do Albion (direcionado apenas ao localhost).
type PacketEngine struct {
	cmd *exec.Cmd
}

func engineBinaryPath() string {
	base, err := os.UserCacheDir()
	if err != nil || base == "" {
		base = "."
	}
	dir := filepath.Join(base, "SilverMakerCollector", "engine")
	_ = os.MkdirAll(dir, 0o755)
	if runtime.GOOS == "windows" {
		return filepath.Join(dir, "albiondata-client.exe")
	}
	return filepath.Join(dir, "albiondata-client")
}

// CheckNpcap verifica no Windows se o driver Npcap esta instalado.
func CheckNpcap() bool {
	if runtime.GOOS != "windows" {
		return true
	}
	candidates := []string{
		`C:\Windows\System32\Npcap\wpcap.dll`,
		`C:\Windows\System32\wpcap.dll`,
	}
	for _, p := range candidates {
		if _, err := os.Stat(p); err == nil {
			return true
		}
	}
	return false
}

func resolveDownloadURL() string {
	client := &http.Client{Timeout: 10 * time.Second}
	req, _ := http.NewRequest(http.MethodGet, aodpLatestReleaseAPI, nil)
	req.Header.Set("User-Agent", "SilverMaker-Collector/"+AppVersion)
	resp, err := client.Do(req)
	if err != nil || resp.StatusCode != http.StatusOK {
		if resp != nil {
			_ = resp.Body.Close()
		}
		return aodpFallbackAssetURL
	}
	defer resp.Body.Close()

	var release struct {
		Assets []struct {
			Name               string `json:"name"`
			BrowserDownloadURL string `json:"browser_download_url"`
		} `json:"assets"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&release); err != nil {
		return aodpFallbackAssetURL
	}
	for _, asset := range release.Assets {
		if strings.EqualFold(asset.Name, "update-windows-amd64.exe.gz") && asset.BrowserDownloadURL != "" {
			return asset.BrowserDownloadURL
		}
	}
	return aodpFallbackAssetURL
}

func ensureEngineBinary() (string, error) {
	binPath := engineBinaryPath()
	if info, err := os.Stat(binPath); err == nil && info.Size() > 1024*1024 {
		return binPath, nil
	}

	if runtime.GOOS != "windows" {
		return "", fmt.Errorf("download automatico do motor esta configurado para Windows (.exe)")
	}

	downloadURL := resolveDownloadURL()
	fmt.Println("[3/3] Baixando motor passivo de leitura do Albion (apenas na 1a execucao)...")

	client := &http.Client{Timeout: 120 * time.Second}
	resp, err := client.Get(downloadURL)
	if err != nil {
		return "", fmt.Errorf("falha ao baixar motor de captura: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return "", fmt.Errorf("falha ao baixar motor de captura (HTTP %d)", resp.StatusCode)
	}

	gz, err := gzip.NewReader(resp.Body)
	if err != nil {
		return "", fmt.Errorf("falha ao abrir arquivo compactado do motor: %w", err)
	}
	defer gz.Close()

	tmpPath := binPath + ".tmp"
	out, err := os.Create(tmpPath)
	if err != nil {
		return "", fmt.Errorf("falha ao criar arquivo do motor: %w", err)
	}
	if _, err := io.Copy(out, gz); err != nil {
		_ = out.Close()
		_ = os.Remove(tmpPath)
		return "", fmt.Errorf("falha ao extrair motor de captura: %w", err)
	}
	_ = out.Close()

	if err := os.Rename(tmpPath, binPath); err != nil {
		return "", fmt.Errorf("falha ao finalizar motor de captura: %w", err)
	}
	fmt.Println("      [OK] Motor de captura pronto.")
	return binPath, nil
}

// Start inicia o motor passivo apontado EXCLUSIVAMENTE para http://127.0.0.1:47821.
func (e *PacketEngine) Start() error {
	if !CheckNpcap() {
		fmt.Println("------------------------------------------------------------------------")
		fmt.Println("[ATENCAO] Driver Npcap nao encontrado neste Windows!")
		fmt.Println("          Sem o Npcap, nenhum coletor consegue ler os precos do Albion.")
		fmt.Println("          1) Baixe e instale: https://npcap.com/#download")
		fmt.Println("          2) Durante a instalacao, marque 'Install Npcap in WinPcap API-compatible Mode'.")
		fmt.Println("          3) Depois abra este Coletor CMD novamente.")
		fmt.Println("------------------------------------------------------------------------")
	}

	binPath, err := ensureEngineBinary()
	if err != nil {
		return err
	}

	// -i aponta 100% para nossa ponte local (nada vai para servidor publico)
	// -p noop desativa qualquer envio de dados privados
	cmd := exec.Command(binPath, "-minimize", "-i", BridgeURL, "-p", "noop")
	configureHiddenProcess(cmd)

	stdout, _ := cmd.StdoutPipe()
	stderr, _ := cmd.StderrPipe()

	if err := cmd.Start(); err != nil {
		return fmt.Errorf("falha ao iniciar motor de captura: %w", err)
	}
	e.cmd = cmd

	go streamEngineLogs(stdout)
	go streamEngineLogs(stderr)

	fmt.Println("[3/3] Motor passivo iniciado (100% privado -> somente 127.0.0.1:47821).")
	return nil
}

func streamEngineLogs(r io.Reader) {
	if r == nil {
		return
	}
	scanner := bufio.NewScanner(r)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		lower := strings.ToLower(line)
		switch {
		case strings.Contains(lower, "updating player location"):
			fmt.Printf("[ZONA] %s\n", line)
		case strings.Contains(lower, "location has not yet been set"):
			fmt.Println("[DICA] Cidade ainda nao identificada! Entre/saia do Mercado ou Banco 1 vez no Albion.")
		case strings.Contains(lower, "npcap") || strings.Contains(lower, "winpcap"):
			fmt.Printf("[DRIVER] %s\n", line)
		case strings.Contains(lower, "error") && !strings.Contains(lower, "bad response"):
			fmt.Printf("[MOTOR] %s\n", line)
		}
	}
}

func (e *PacketEngine) Stop() {
	if e.cmd != nil && e.cmd.Process != nil {
		_ = e.cmd.Process.Kill()
	}
}
