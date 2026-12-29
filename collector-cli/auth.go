package main

import (
	"bufio"
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

// AuthManager gerencia a sessao autenticada do usuario no SilverMaker.
type AuthManager struct {
	mu          sync.Mutex
	apiBase     string
	sessionPath string
	session     *Session
	client      *http.Client
}

func NewAuthManager(apiBase string) *AuthManager {
	cfgDir, err := os.UserConfigDir()
	if err != nil || cfgDir == "" {
		cfgDir = "."
	}
	dir := filepath.Join(cfgDir, "SilverMakerCollector")
	_ = os.MkdirAll(dir, 0o700)
	return &AuthManager{
		apiBase:     strings.TrimRight(apiBase, "/"),
		sessionPath: filepath.Join(dir, "session.json"),
		client:      &http.Client{Timeout: 15 * time.Second},
	}
}

func (a *AuthManager) loadSaved() bool {
	raw, err := os.ReadFile(a.sessionPath)
	if err != nil {
		return false
	}
	var s Session
	if err := json.Unmarshal(raw, &s); err != nil || s.AccessToken == "" {
		return false
	}
	a.session = &s
	return true
}

func (a *AuthManager) save() {
	if a.session == nil {
		return
	}
	raw, err := json.MarshalIndent(a.session, "", "  ")
	if err != nil {
		return
	}
	_ = os.WriteFile(a.sessionPath, raw, 0o600)
}

func (a *AuthManager) refreshLocked() error {
	if a.session == nil || a.session.RefreshToken == "" {
		return fmt.Errorf("sem refresh_token")
	}
	body, _ := json.Marshal(map[string]string{"refresh_token": a.session.RefreshToken})
	resp, err := a.client.Post(a.apiBase+"/api/collector/login", "application/json", bytes.NewReader(body))
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("sessao expirada (HTTP %d)", resp.StatusCode)
	}
	var next Session
	if err := json.NewDecoder(resp.Body).Decode(&next); err != nil || next.AccessToken == "" {
		return fmt.Errorf("resposta de sessao invalida")
	}
	a.session = &next
	a.save()
	return nil
}

// GetToken retorna um JWT valido, renovando automaticamente se estiver perto de vencer.
func (a *AuthManager) GetToken() string {
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.session == nil {
		return ""
	}
	now := time.Now().Unix()
	if a.session.ExpiresAt > 0 && now >= a.session.ExpiresAt-60 {
		_ = a.refreshLocked()
	}
	if a.session == nil {
		return ""
	}
	return a.session.AccessToken
}

// EnsureLogin carrega a sessao salva ou solicita login no CMD (permite Enter para Modo Local).
func (a *AuthManager) EnsureLogin(reader *bufio.Reader) {
	a.mu.Lock()
	hasSaved := a.loadSaved()
	if hasSaved {
		if err := a.refreshLocked(); err == nil {
			fmt.Printf("[1/4] Sessao carregada automaticamente (%s)\n", a.session.Email)
			a.mu.Unlock()
			return
		}
		a.session = nil
	}
	a.mu.Unlock()

	fmt.Println("[1/4] Login no SilverMaker (para salvar precos no seu banco de dados)")
	fmt.Println("      Dica: pressione ENTER em branco para rodar em MODO LOCAL (apenas listar no CMD).")

	for attempt := 1; attempt <= 3; attempt++ {
		fmt.Print("      Usuario ou E-mail: ")
		ident, _ := reader.ReadString('\n')
		ident = strings.TrimSpace(ident)
		if ident == "" {
			fmt.Println("      -> Modo LOCAL ativado (itens serao exibidos no CMD sem enviar ao banco).")
			return
		}

		fmt.Print("      Senha: ")
		pass, _ := reader.ReadString('\n')
		pass = strings.TrimSpace(pass)

		if err := a.login(ident, pass); err != nil {
			fmt.Printf("      [ERRO] %v (tentativa %d/3)\n", err, attempt)
			continue
		}
		fmt.Printf("      [OK] Conectado como %s (sessao salva para proximos usos)\n", a.session.Email)
		return
	}
	fmt.Println("      -> Continuando em MODO LOCAL apos 3 tentativas.")
}

func (a *AuthManager) login(identifier, password string) error {
	body, _ := json.Marshal(map[string]string{
		"identifier": identifier,
		"password":   password,
	})
	resp, err := a.client.Post(a.apiBase+"/api/collector/login", "application/json", bytes.NewReader(body))
	if err != nil {
		return fmt.Errorf("falha de rede: %w", err)
	}
	defer resp.Body.Close()

	var payload struct {
		AccessToken  string `json:"access_token"`
		RefreshToken string `json:"refresh_token"`
		Email        string `json:"email"`
		ExpiresAt    int64  `json:"expires_at"`
		Error        string `json:"error"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&payload); err != nil {
		return fmt.Errorf("resposta invalida do servidor")
	}
	if resp.StatusCode != http.StatusOK || payload.AccessToken == "" {
		if payload.Error != "" {
			return fmt.Errorf("%s", payload.Error)
		}
		return fmt.Errorf("credenciais invalidas (HTTP %d)", resp.StatusCode)
	}

	a.mu.Lock()
	a.session = &Session{
		AccessToken:  payload.AccessToken,
		RefreshToken: payload.RefreshToken,
		Email:        payload.Email,
		ExpiresAt:    payload.ExpiresAt,
	}
	a.save()
	a.mu.Unlock()
	return nil
}
