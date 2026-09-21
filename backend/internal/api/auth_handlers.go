package api

import (
	"context"
	"errors"
	"net/http"
	"time"

	"codequest/backend/internal/auth"
	"codequest/backend/internal/httpx"

	"github.com/jackc/pgx/v5"
)

type registerReq struct {
	Username    string `json:"username"`
	Email       string `json:"email"`
	Password    string `json:"password"`
	DisplayName string `json:"display_name"`
}

func (s *Server) handleRegister(w http.ResponseWriter, r *http.Request) {
	var req registerReq
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, http.StatusBadRequest, "invalid body")
		return
	}
	if len(req.Username) < 3 || len(req.Password) < 8 || req.Email == "" {
		httpx.Error(w, http.StatusBadRequest, "username>=3, password>=8, email required")
		return
	}
	hash, err := auth.HashPassword(req.Password)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "hash error")
		return
	}
	display := req.DisplayName
	if display == "" {
		display = req.Username
	}

	var id string
	err = s.DB.QueryRow(r.Context(), `
		INSERT INTO users (username, email, password_hash, display_name, role)
		VALUES ($1,$2,$3,$4,'participant') RETURNING id`,
		req.Username, req.Email, hash, display).Scan(&id)
	if err != nil {
		// Unique violation => duplicate account (one account per participant).
		httpx.Error(w, http.StatusConflict, "username or email already registered")
		return
	}
	httpx.JSON(w, http.StatusCreated, map[string]string{"id": id})
}

type loginReq struct {
	Username string `json:"username"`
	Password string `json:"password"`
	// Client-generated device/session fingerprint for one-session enforcement.
	SessionID string `json:"session_id"`
}

func (s *Server) handleLogin(w http.ResponseWriter, r *http.Request) {
	var req loginReq
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, http.StatusBadRequest, "invalid body")
		return
	}

	var id, role, hash, status string
	err := s.DB.QueryRow(r.Context(),
		`SELECT id, role, password_hash, status FROM users WHERE username=$1`,
		req.Username).Scan(&id, &role, &hash, &status)
	if errors.Is(err, pgx.ErrNoRows) || !auth.CheckPassword(hash, req.Password) {
		httpx.Error(w, http.StatusUnauthorized, "invalid credentials")
		return
	}
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "login error")
		return
	}
	if status == "disabled" {
		httpx.Error(w, http.StatusForbidden, "account disabled")
		return
	}

	sid := req.SessionID
	if sid == "" {
		sid = time.Now().Format("20060102150405.000000000")
	}
	// Bind the active session; a new login supersedes older ones.
	_, _ = s.DB.Exec(r.Context(),
		`UPDATE users SET active_session_id=$2 WHERE id=$1`, id, sid)

	token, err := s.Auth.Issue(id, role, sid, 12*time.Hour)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "token error")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]string{
		"token": token, "role": role, "user_id": id,
	})
}

// enforceSingleSession rejects tokens whose session id no longer matches the
// user's active session (helps enforce one active login per account).
func (s *Server) enforceSingleSession(ctx context.Context, c *auth.Claims) bool {
	var active string
	err := s.DB.QueryRow(ctx, `SELECT COALESCE(active_session_id,'') FROM users WHERE id=$1`, c.UserID).Scan(&active)
	if err != nil {
		return false
	}
	return active == "" || active == c.SessionID
}
