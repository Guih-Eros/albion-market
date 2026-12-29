package main

import (
	"bufio"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
)

// PacketEngine inicia o albiondata-client local (na mesma pasta do coletor) apontado apenas ao localhost.
type PacketEngine struct {
	cmd *exec.Cmd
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

func findEngineBinary() (string, error) {
	binName := "albiondata-client"
	if runtime.GOOS == "windows" {
		binName = "albiondata-client.exe"
	}

	// 1. Procura na mesma pasta do executavel SilverMaker-Collector.exe
	if exePath, err := os.Executable(); err == nil {
		localPath := filepath.Join(filepath.Dir(exePath), binName)
		if info, err := os.Stat(localPath); err == nil && !info.IsDir() {
			return localPath, nil
		}
	}

	// 2. Procura na pasta atual
	if info, err := os.Stat(binName); err == nil && !info.IsDir() {
		abs, _ := filepath.Abs(binName)
		return abs, nil
	}

	// 3. Procura no PATH do sistema
	if found, err := exec.LookPath(binName); err == nil {
		return found, nil
	}

	return "", fmt.Errorf("arquivo %s nao encontrado na pasta do coletor (extraia o ZIP completo antes de abrir)", binName)
}

// Start inicia o motor passivo apontado EXCLUSIVAMENTE para http://127.0.0.1:47821.
func (e *PacketEngine) Start() error {
	if !CheckNpcap() {
		fmt.Println("------------------------------------------------------------------------")
		fmt.Println("[ATENCAO] Driver Npcap nao encontrado neste Windows!")
		fmt.Println("          Sem o Npcap, nenhum coletor consegue ler os precos do Albion.")
		fmt.Println("          1) Baixe e instale: https://npcap.com/#download")
		fmt.Println("          2) Marque 'Install Npcap in WinPcap API-compatible Mode'.")
		fmt.Println("          3) Depois abra este Coletor CMD novamente.")
		fmt.Println("------------------------------------------------------------------------")
	}

	binPath, err := findEngineBinary()
	if err != nil {
		return err
	}

	// -i aponta 100% para nossa ponte local (nada vai para servidor publico).
	// Deixar -p vazio desativa qualquer envio privado sem acionar bug de slice em "-p noop".
	cmd := exec.Command(binPath, "-minimize", "-i", BridgeURL)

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
