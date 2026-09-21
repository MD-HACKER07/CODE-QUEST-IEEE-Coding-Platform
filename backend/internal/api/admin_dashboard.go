package api

import (
	"encoding/json"
	"net/http"
	"time"

	"codequest/backend/internal/auth"
	"codequest/backend/internal/httpx"

	"github.com/go-chi/chi/v5"
	"golang.org/x/crypto/bcrypt"
)

// adminListContests returns all contests with quick counts.
func (s *Server) adminListContests(w http.ResponseWriter, r *http.Request) {
	rows, err := s.DB.Query(r.Context(), `
		SELECT c.id, c.title, c.state::text, c.start_time, c.end_time,
		       (SELECT COUNT(*) FROM problems p WHERE p.contest_id=c.id),
		       (SELECT COUNT(*) FROM contest_participants cp WHERE cp.contest_id=c.id)
		FROM contests c ORDER BY c.created_at DESC`)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "query failed")
		return
	}
	defer rows.Close()
	type row struct {
		ID           string     `json:"id"`
		Title        string     `json:"title"`
		State        string     `json:"state"`
		StartTime    *time.Time `json:"start_time"`
		EndTime      *time.Time `json:"end_time"`
		Problems     int        `json:"problems"`
		Participants int        `json:"participants"`
	}
	out := []row{}
	for rows.Next() {
		var x row
		if err := rows.Scan(&x.ID, &x.Title, &x.State, &x.StartTime, &x.EndTime, &x.Problems, &x.Participants); err != nil {
			continue
		}
		out = append(out, x)
	}
	httpx.JSON(w, http.StatusOK, out)
}

type updateConfigReq struct {
	Title  *string          `json:"title"`
	Rules  *string          `json:"rules"`
	Start  *string          `json:"start_time"`
	End    *string          `json:"end_time"`
	Config json.RawMessage  `json:"config"`
}

func (s *Server) adminUpdateConfig(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	var req updateConfigReq
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, http.StatusBadRequest, "invalid body")
		return
	}
	if req.Title != nil {
		_, _ = s.DB.Exec(r.Context(), `UPDATE contests SET title=$2 WHERE id=$1`, id, *req.Title)
	}
	if req.Rules != nil {
		_, _ = s.DB.Exec(r.Context(), `UPDATE contests SET rules=$2 WHERE id=$1`, id, *req.Rules)
	}
	if req.Start != nil {
		_, _ = s.DB.Exec(r.Context(), `UPDATE contests SET start_time=$2 WHERE id=$1`, id, *req.Start)
	}
	if req.End != nil {
		_, _ = s.DB.Exec(r.Context(), `UPDATE contests SET end_time=$2 WHERE id=$1`, id, *req.End)
	}
	if len(req.Config) > 0 {
		_, _ = s.DB.Exec(r.Context(), `UPDATE contests SET config=$2 WHERE id=$1`, id, req.Config)
	}
	s.audit(r, "contest_config_update", id, nil)
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "updated"})
}

// adminListProblems lists problems for a contest with test/hint counts.
func (s *Server) adminListProblems(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	rows, err := s.DB.Query(r.Context(), `
		SELECT p.id, p.title, p.difficulty::text, p.max_score, p.mission_order,
		       p.is_final_boss, p.status::text,
		       (SELECT COUNT(*) FROM test_cases t WHERE t.problem_id=p.id),
		       (SELECT COUNT(*) FROM test_cases t WHERE t.problem_id=p.id AND t.hidden),
		       (SELECT COUNT(*) FROM hints h WHERE h.problem_id=p.id)
		FROM problems p WHERE p.contest_id=$1 ORDER BY p.mission_order, p.title`, id)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "query failed")
		return
	}
	defer rows.Close()
	type row struct {
		ID          string `json:"id"`
		Title       string `json:"title"`
		Difficulty  string `json:"difficulty"`
		MaxScore    int    `json:"max_score"`
		Order       int    `json:"mission_order"`
		IsFinalBoss bool   `json:"is_final_boss"`
		Status      string `json:"status"`
		Tests       int    `json:"tests"`
		HiddenTests int    `json:"hidden_tests"`
		Hints       int    `json:"hints"`
	}
	out := []row{}
	for rows.Next() {
		var x row
		if err := rows.Scan(&x.ID, &x.Title, &x.Difficulty, &x.MaxScore, &x.Order,
			&x.IsFinalBoss, &x.Status, &x.Tests, &x.HiddenTests, &x.Hints); err != nil {
			continue
		}
		out = append(out, x)
	}
	httpx.JSON(w, http.StatusOK, out)
}

func (s *Server) adminGetProblem(w http.ResponseWriter, r *http.Request) {
	pid := chi.URLParam(r, "id")
	var (
		title, statement, difficulty, status string
		maxScore, timeLimit, memLimit, order int
		isBoss                               bool
		unlockRule                           []byte
		contestID                            string
	)
	err := s.DB.QueryRow(r.Context(), `
		SELECT title, statement, difficulty::text, status::text, max_score,
		       time_limit_ms, memory_limit_mb, mission_order, is_final_boss, unlock_rule, contest_id
		FROM problems WHERE id=$1`, pid).
		Scan(&title, &statement, &difficulty, &status, &maxScore, &timeLimit, &memLimit,
			&order, &isBoss, &unlockRule, &contestID)
	if err != nil {
		httpx.Error(w, http.StatusNotFound, "problem not found")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]interface{}{
		"id": pid, "title": title, "statement": statement, "difficulty": difficulty,
		"status": status, "max_score": maxScore, "time_limit_ms": timeLimit,
		"memory_limit_mb": memLimit, "mission_order": order, "is_final_boss": isBoss,
		"unlock_rule": json.RawMessage(unlockRule), "contest_id": contestID,
	})
}

// adminListTestCases returns test cases (admin sees hidden ones too).
func (s *Server) adminListTestCases(w http.ResponseWriter, r *http.Request) {
	pid := chi.URLParam(r, "id")
	rows, err := s.DB.Query(r.Context(),
		`SELECT id, input, expected_output, hidden, weight, ordinal
		 FROM test_cases WHERE problem_id=$1 ORDER BY ordinal`, pid)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "query failed")
		return
	}
	defer rows.Close()
	type row struct {
		ID       string `json:"id"`
		Input    string `json:"input"`
		Expected string `json:"expected_output"`
		Hidden   bool   `json:"hidden"`
		Weight   int    `json:"weight"`
		Ordinal  int    `json:"ordinal"`
	}
	out := []row{}
	for rows.Next() {
		var x row
		if err := rows.Scan(&x.ID, &x.Input, &x.Expected, &x.Hidden, &x.Weight, &x.Ordinal); err != nil {
			continue
		}
		out = append(out, x)
	}
	httpx.JSON(w, http.StatusOK, out)
}

func (s *Server) adminListHints(w http.ResponseWriter, r *http.Request) {
	pid := chi.URLParam(r, "id")
	rows, err := s.DB.Query(r.Context(),
		`SELECT id, level, text, coin_cost, score_penalty FROM hints
		 WHERE problem_id=$1 ORDER BY level`, pid)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "query failed")
		return
	}
	defer rows.Close()
	type row struct {
		ID       string `json:"id"`
		Level    int    `json:"level"`
		Text     string `json:"text"`
		CoinCost int    `json:"coin_cost"`
		Penalty  int    `json:"score_penalty"`
	}
	out := []row{}
	for rows.Next() {
		var x row
		if err := rows.Scan(&x.ID, &x.Level, &x.Text, &x.CoinCost, &x.Penalty); err != nil {
			continue
		}
		out = append(out, x)
	}
	httpx.JSON(w, http.StatusOK, out)
}

type problemStatusReq struct {
	Status string `json:"status"` // active | disabled
}

func (s *Server) adminSetProblemStatus(w http.ResponseWriter, r *http.Request) {
	pid := chi.URLParam(r, "id")
	var req problemStatusReq
	if err := httpx.Decode(r, &req); err != nil || (req.Status != "active" && req.Status != "disabled") {
		httpx.Error(w, http.StatusBadRequest, "status must be active or disabled")
		return
	}
	if _, err := s.DB.Exec(r.Context(),
		`UPDATE problems SET status=$2::problem_status WHERE id=$1`, pid, req.Status); err != nil {
		httpx.Error(w, http.StatusInternalServerError, "update failed")
		return
	}
	s.audit(r, "problem_status", pid, map[string]interface{}{"status": req.Status})
	httpx.JSON(w, http.StatusOK, map[string]string{"status": req.Status})
}

func (s *Server) adminDeleteProblem(w http.ResponseWriter, r *http.Request) {
	pid := chi.URLParam(r, "id")
	if _, err := s.DB.Exec(r.Context(), `DELETE FROM problems WHERE id=$1`, pid); err != nil {
		httpx.Error(w, http.StatusInternalServerError, "delete failed")
		return
	}
	s.audit(r, "problem_delete", pid, nil)
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "deleted"})
}

func (s *Server) adminDeleteTestCase(w http.ResponseWriter, r *http.Request) {
	tid := chi.URLParam(r, "id")
	if _, err := s.DB.Exec(r.Context(), `DELETE FROM test_cases WHERE id=$1`, tid); err != nil {
		httpx.Error(w, http.StatusInternalServerError, "delete failed")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "deleted"})
}

// adminListParticipants lists enrolled participants with score + status.
func (s *Server) adminListParticipants(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	rows, err := s.DB.Query(r.Context(), `
		SELECT u.id, u.display_name, COALESCE(u.prn,''), u.email, u.department, u.status::text,
		       cp.coins,
		       COALESCE((SELECT SUM(final_score) FROM scores sc WHERE sc.user_id=u.id AND sc.contest_id=$1),0),
		       COALESCE((SELECT COUNT(*) FROM scores sc WHERE sc.user_id=u.id AND sc.contest_id=$1 AND sc.solved_at IS NOT NULL),0),
		       COALESCE((SELECT COUNT(*) FROM integrity_events ie WHERE ie.user_id=u.id AND ie.contest_id=$1),0)
		FROM contest_participants cp JOIN users u ON u.id=cp.user_id
		WHERE cp.contest_id=$1 ORDER BY u.display_name`, id)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "query failed")
		return
	}
	defer rows.Close()
	type row struct {
		ID         string `json:"id"`
		Name       string `json:"display_name"`
		PRN        string `json:"prn"`
		Email      string `json:"email"`
		Department string `json:"department"`
		Status     string `json:"status"`
		Coins      int    `json:"coins"`
		Score      int    `json:"score"`
		Solved     int    `json:"solved"`
		Flags      int    `json:"flags"`
	}
	out := []row{}
	for rows.Next() {
		var x row
		if err := rows.Scan(&x.ID, &x.Name, &x.PRN, &x.Email, &x.Department, &x.Status,
			&x.Coins, &x.Score, &x.Solved, &x.Flags); err != nil {
			continue
		}
		out = append(out, x)
	}
	httpx.JSON(w, http.StatusOK, out)
}

type participantStatusReq struct {
	Status string `json:"status"` // active | disabled | flagged
}

func (s *Server) adminSetParticipantStatus(w http.ResponseWriter, r *http.Request) {
	uid := chi.URLParam(r, "id")
	var req participantStatusReq
	valid := map[string]bool{"active": true, "disabled": true, "flagged": true}
	if err := httpx.Decode(r, &req); err != nil || !valid[req.Status] {
		httpx.Error(w, http.StatusBadRequest, "status must be active, disabled or flagged")
		return
	}
	if _, err := s.DB.Exec(r.Context(),
		`UPDATE users SET status=$2::user_status WHERE id=$1`, uid, req.Status); err != nil {
		httpx.Error(w, http.StatusInternalServerError, "update failed")
		return
	}
	s.audit(r, "participant_status", uid, map[string]interface{}{"status": req.Status})
	httpx.JSON(w, http.StatusOK, map[string]string{"status": req.Status})
}

// adminListSubmissions returns the recent submissions feed for live monitoring.
func (s *Server) adminListSubmissions(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	rows, err := s.DB.Query(r.Context(), `
		SELECT s.id, u.display_name, p.title, s.language, s.verdict::text,
		       s.passed_tests, s.total_tests, s.created_at
		FROM submissions s
		JOIN users u ON u.id=s.user_id
		JOIN problems p ON p.id=s.problem_id
		WHERE s.contest_id=$1 ORDER BY s.created_at DESC LIMIT 60`, id)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "query failed")
		return
	}
	defer rows.Close()
	type row struct {
		ID       string    `json:"id"`
		User     string    `json:"user"`
		Problem  string    `json:"problem"`
		Language string    `json:"language"`
		Verdict  string    `json:"verdict"`
		Passed   int       `json:"passed"`
		Total    int       `json:"total"`
		At       time.Time `json:"created_at"`
	}
	out := []row{}
	for rows.Next() {
		var x row
		if err := rows.Scan(&x.ID, &x.User, &x.Problem, &x.Language, &x.Verdict, &x.Passed, &x.Total, &x.At); err != nil {
			continue
		}
		out = append(out, x)
	}
	httpx.JSON(w, http.StatusOK, out)
}

// adminStats returns aggregate stats for the overview: verdict breakdown,
// submissions in the last minute, active participants.
func (s *Server) adminStats(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	depth, _ := s.Queue.Depth(r.Context())

	verdicts := map[string]int{}
	vrows, err := s.DB.Query(r.Context(),
		`SELECT verdict::text, COUNT(*) FROM submissions WHERE contest_id=$1 GROUP BY verdict`, id)
	if err == nil {
		for vrows.Next() {
			var v string
			var n int
			_ = vrows.Scan(&v, &n)
			verdicts[v] = n
		}
		vrows.Close()
	}

	var total, lastMin, pending, running int
	_ = s.DB.QueryRow(r.Context(), `SELECT COUNT(*) FROM submissions WHERE contest_id=$1`, id).Scan(&total)
	_ = s.DB.QueryRow(r.Context(),
		`SELECT COUNT(*) FROM submissions WHERE contest_id=$1 AND created_at > now() - interval '1 minute'`, id).Scan(&lastMin)
	_ = s.DB.QueryRow(r.Context(),
		`SELECT COUNT(*) FILTER (WHERE verdict='PENDING'), COUNT(*) FILTER (WHERE verdict='RUNNING')
		 FROM submissions WHERE contest_id=$1`, id).Scan(&pending, &running)

	var participants, activeParticipants, flagged int
	_ = s.DB.QueryRow(r.Context(),
		`SELECT COUNT(*) FROM contest_participants WHERE contest_id=$1`, id).Scan(&participants)
	_ = s.DB.QueryRow(r.Context(),
		`SELECT COUNT(DISTINCT user_id) FROM submissions WHERE contest_id=$1 AND created_at > now() - interval '5 minutes'`, id).Scan(&activeParticipants)
	_ = s.DB.QueryRow(r.Context(),
		`SELECT COUNT(*) FROM integrity_events WHERE contest_id=$1`, id).Scan(&flagged)

	httpx.JSON(w, http.StatusOK, map[string]interface{}{
		"queue_depth":         depth,
		"total_submissions":   total,
		"submissions_last_min": lastMin,
		"pending":             pending,
		"running":             running,
		"participants":        participants,
		"active_participants": activeParticipants,
		"integrity_events":    flagged,
		"verdicts":            verdicts,
	})
}

func (s *Server) adminListAnnouncements(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	rows, err := s.DB.Query(r.Context(),
		`SELECT message, severity::text, publish_time FROM announcements
		 WHERE contest_id=$1 ORDER BY publish_time DESC LIMIT 100`, id)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "query failed")
		return
	}
	defer rows.Close()
	type row struct {
		Message  string    `json:"message"`
		Severity string    `json:"severity"`
		Time     time.Time `json:"publish_time"`
	}
	out := []row{}
	for rows.Next() {
		var x row
		_ = rows.Scan(&x.Message, &x.Severity, &x.Time)
		out = append(out, x)
	}
	httpx.JSON(w, http.StatusOK, out)
}

type changePwReq struct {
	CurrentPassword string `json:"current_password"`
	NewPassword     string `json:"new_password"`
}

// adminChangePassword lets the logged-in admin rotate their own password.
func (s *Server) adminChangePassword(w http.ResponseWriter, r *http.Request) {
	claims := auth.FromContext(r.Context())
	if claims == nil {
		httpx.Error(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	var req changePwReq
	if err := httpx.Decode(r, &req); err != nil || len(req.NewPassword) < 8 {
		httpx.Error(w, http.StatusBadRequest, "new password must be at least 8 characters")
		return
	}
	var hash string
	if err := s.DB.QueryRow(r.Context(), `SELECT password_hash FROM users WHERE id=$1`, claims.UserID).Scan(&hash); err != nil {
		httpx.Error(w, http.StatusInternalServerError, "lookup failed")
		return
	}
	if bcrypt.CompareHashAndPassword([]byte(hash), []byte(req.CurrentPassword)) != nil {
		httpx.Error(w, http.StatusForbidden, "current password is incorrect")
		return
	}
	newHash, err := auth.HashPassword(req.NewPassword)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "hash error")
		return
	}
	if _, err := s.DB.Exec(r.Context(), `UPDATE users SET password_hash=$2 WHERE id=$1`, claims.UserID, newHash); err != nil {
		httpx.Error(w, http.StatusInternalServerError, "update failed")
		return
	}
	s.audit(r, "admin_password_change", claims.UserID, nil)
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "changed"})
}
