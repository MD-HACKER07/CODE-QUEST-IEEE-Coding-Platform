package api

import (
	"context"
	"errors"
	"net/http"
	"regexp"
	"strings"
	"time"

	"codequest/backend/internal/auth"
	"codequest/backend/internal/httpx"

	"github.com/jackc/pgx/v5"
)

// Allowed institutional email domains for self-registration.
var allowedEmailDomains = []string{"sanjivani.edu.in", "sanjivani.org.in"}

var emailRe = regexp.MustCompile(`^[^@\s]+@[^@\s]+\.[^@\s]+$`)

func emailAllowed(email string) bool {
	e := strings.ToLower(strings.TrimSpace(email))
	if !emailRe.MatchString(e) {
		return false
	}
	for _, d := range allowedEmailDomains {
		if strings.HasSuffix(e, "@"+d) {
			return true
		}
	}
	return false
}

// registerReq is the gated registration payload matching the participant form.
type registerReq struct {
	FirstName       string `json:"first_name"`
	LastName        string `json:"last_name"`
	Email           string `json:"email"`
	Department      string `json:"department"`
	YearOfStudy     string `json:"year_of_study"`
	Section         string `json:"section"`
	PRN             string `json:"prn"`
	Mobile          string `json:"mobile"`
	Password        string `json:"password"`
	ConfirmPassword string `json:"confirm_password"`
}

// handleRegister completes self-registration ONLY for participants whose PRN is
// on the admin-uploaded roster and whose email matches the roster + allowed
// domain. There is no open registration.
func (s *Server) handleRegister(w http.ResponseWriter, r *http.Request) {
	var req registerReq
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, http.StatusBadRequest, "invalid body")
		return
	}

	req.PRN = strings.ToUpper(strings.TrimSpace(req.PRN))
	req.Email = strings.ToLower(strings.TrimSpace(req.Email))

	// Field validation.
	switch {
	case req.FirstName == "" || req.LastName == "":
		httpx.Error(w, http.StatusBadRequest, "first and last name are required")
		return
	case !emailAllowed(req.Email):
		httpx.Error(w, http.StatusBadRequest, "only @sanjivani.edu.in or @sanjivani.org.in addresses are accepted")
		return
	case req.PRN == "":
		httpx.Error(w, http.StatusBadRequest, "PRN is required")
		return
	case req.Department == "" || req.YearOfStudy == "" || req.Section == "":
		httpx.Error(w, http.StatusBadRequest, "department, year and section are required")
		return
	case len(req.Password) < 8:
		httpx.Error(w, http.StatusBadRequest, "password must be at least 8 characters")
		return
	case req.Password != req.ConfirmPassword:
		httpx.Error(w, http.StatusBadRequest, "passwords do not match")
		return
	}

	// Roster gate: PRN must exist, email must match, and it must be unclaimed.
	var (
		rosterEmail string
		claimed     bool
	)
	err := s.DB.QueryRow(r.Context(),
		`SELECT lower(email), (registered_user_id IS NOT NULL) FROM roster WHERE prn=$1`,
		req.PRN).Scan(&rosterEmail, &claimed)
	if errors.Is(err, pgx.ErrNoRows) {
		httpx.Error(w, http.StatusForbidden, "this PRN is not on the approved participant list — contact the organizers")
		return
	}
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "roster check failed")
		return
	}
	if rosterEmail != req.Email {
		httpx.Error(w, http.StatusForbidden, "email does not match the PRN on record")
		return
	}
	if claimed {
		httpx.Error(w, http.StatusConflict, "this PRN has already been registered")
		return
	}

	hash, err := auth.HashPassword(req.Password)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "hash error")
		return
	}
	display := strings.TrimSpace(req.FirstName + " " + req.LastName)

	// Create the user and claim the roster row atomically.
	tx, err := s.DB.Begin(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "tx error")
		return
	}
	defer tx.Rollback(r.Context())

	var id string
	// Username = PRN (unique, stable). Email also unique.
	err = tx.QueryRow(r.Context(), `
		INSERT INTO users (username, email, password_hash, display_name, role,
		    first_name, last_name, prn, department, year_of_study, section, mobile)
		VALUES ($1,$2,$3,$4,'participant',$5,$6,$1,$7,$8,$9,$10) RETURNING id`,
		req.PRN, req.Email, hash, display,
		req.FirstName, req.LastName, req.Department, req.YearOfStudy, req.Section, req.Mobile).
		Scan(&id)
	if err != nil {
		httpx.Error(w, http.StatusConflict, "an account for this PRN or email already exists")
		return
	}
	if _, err := tx.Exec(r.Context(),
		`UPDATE roster SET registered_user_id=$2 WHERE prn=$1`, req.PRN, id); err != nil {
		httpx.Error(w, http.StatusInternalServerError, "could not claim roster entry")
		return
	}
	if err := tx.Commit(r.Context()); err != nil {
		httpx.Error(w, http.StatusInternalServerError, "commit error")
		return
	}

	httpx.JSON(w, http.StatusCreated, map[string]string{"id": id, "prn": req.PRN})
}

type loginReq struct {
	// Identifier accepts either PRN or email.
	Identifier string `json:"identifier"`
	Password   string `json:"password"`
	SessionID  string `json:"session_id"`
}

// handleLogin authenticates by PRN or email.
func (s *Server) handleLogin(w http.ResponseWriter, r *http.Request) {
	var req loginReq
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, http.StatusBadRequest, "invalid body")
		return
	}
	ident := strings.TrimSpace(req.Identifier)
	if ident == "" {
		httpx.Error(w, http.StatusBadRequest, "PRN or email required")
		return
	}

	// Match against PRN (case-insensitive upper), username, or email (lower).
	var id, role, hash, status string
	err := s.DB.QueryRow(r.Context(), `
		SELECT id, role, password_hash, status FROM users
		WHERE prn = upper($1) OR username = $1 OR email = lower($1)
		LIMIT 1`, ident).Scan(&id, &role, &hash, &status)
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

func (s *Server) enforceSingleSession(ctx context.Context, c *auth.Claims) bool {
	var active string
	err := s.DB.QueryRow(ctx, `SELECT COALESCE(active_session_id,'') FROM users WHERE id=$1`, c.UserID).Scan(&active)
	if err != nil {
		return false
	}
	return active == "" || active == c.SessionID
}
