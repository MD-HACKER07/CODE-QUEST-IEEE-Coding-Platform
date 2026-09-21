package api

import (
	"encoding/json"
	"fmt"
	"net/http"
	"time"

	"codequest/backend/internal/auth"
	"codequest/backend/internal/httpx"

	"github.com/go-chi/chi/v5"
)

// handleStream is a Server-Sent Events endpoint pushing authoritative clock,
// leaderboard top slice and latest announcement id on a fixed interval.
// Controlled server-side polling fan-out keeps 500 clients cheap.
func (s *Server) handleStream(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	uid := auth.FromContext(r.Context()).UserID

	flusher, ok := w.(http.Flusher)
	if !ok {
		httpx.Error(w, http.StatusInternalServerError, "streaming unsupported")
		return
	}
	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")

	ticker := time.NewTicker(3 * time.Second)
	defer ticker.Stop()

	send := func(event string, v interface{}) {
		b, _ := json.Marshal(v)
		fmt.Fprintf(w, "event: %s\ndata: %s\n\n", event, b)
		flusher.Flush()
	}

	// Immediate first push.
	s.pushSnapshot(r, id, uid, send)

	for {
		select {
		case <-r.Context().Done():
			return
		case <-ticker.C:
			s.pushSnapshot(r, id, uid, send)
		}
	}
}

func (s *Server) pushSnapshot(r *http.Request, contestID, uid string, send func(string, interface{})) {
	c, err := s.Contest.Get(r.Context(), contestID)
	if err != nil {
		return
	}
	var bonus int64
	_ = s.DB.QueryRow(r.Context(),
		`SELECT COALESCE(time_bonus_ms,0) FROM contest_participants WHERE contest_id=$1 AND user_id=$2`,
		contestID, uid).Scan(&bonus)
	send("clock", s.Contest.ClockFor(r.Context(), c, bonus))

	if top, err := s.Leaderboard.Compute(r.Context(), contestID, 20); err == nil {
		send("leaderboard", top)
	}
	if rank, total, participants, err := s.Leaderboard.RankOf(r.Context(), contestID, uid); err == nil {
		send("me", map[string]int{"rank": rank, "total_score": total, "participants": participants})
	}
}

// ---- Anti-cheat / integrity event intake ----

type integrityReq struct {
	Type      string          `json:"type"`
	ProblemID string          `json:"problem_id"`
	Detail    json.RawMessage `json:"detail"`
}

// handleIntegrityEvent records a client-reported proctoring signal. The client
// is untrusted, so these are logged as review signals — never auto-punished.
func (s *Server) handleIntegrityEvent(w http.ResponseWriter, r *http.Request) {
	contestID := chi.URLParam(r, "id")
	uid := auth.FromContext(r.Context()).UserID

	var req integrityReq
	if err := httpx.Decode(r, &req); err != nil || req.Type == "" {
		httpx.Error(w, http.StatusBadRequest, "type required")
		return
	}
	if !validIntegrityType(req.Type) {
		httpx.Error(w, http.StatusBadRequest, "unknown event type")
		return
	}
	detail := req.Detail
	if len(detail) == 0 {
		detail = json.RawMessage("{}")
	}
	var pid interface{}
	if req.ProblemID != "" {
		pid = req.ProblemID
	}
	_, err := s.DB.Exec(r.Context(), `
		INSERT INTO integrity_events (user_id, contest_id, problem_id, type, detail)
		VALUES ($1,$2,$3,$4,$5)`, uid, contestID, pid, req.Type, detail)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "could not record event")
		return
	}
	httpx.JSON(w, http.StatusAccepted, map[string]string{"status": "logged"})
}

func validIntegrityType(t string) bool {
	switch t {
	case "tab_blur", "window_hidden", "fullscreen_exit", "copy", "paste",
		"large_paste", "devtools_suspected", "rapid_submission",
		"multi_session", "similarity_flag":
		return true
	}
	return false
}
