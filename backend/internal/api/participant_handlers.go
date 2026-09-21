package api

import (
	"encoding/json"
	"net/http"
	"time"

	"codequest/backend/internal/auth"
	"codequest/backend/internal/game"
	"codequest/backend/internal/httpx"
	"codequest/backend/internal/queue"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
)

// handleActiveContest returns the contest a participant should join now:
// a LIVE/PAUSED/READY contest if one exists, else the most recent.
func (s *Server) handleActiveContest(w http.ResponseWriter, r *http.Request) {
	var id, title, state string
	err := s.DB.QueryRow(r.Context(), `
		SELECT id, title, state::text FROM contests
		ORDER BY (state='LIVE') DESC, (state='PAUSED') DESC, (state='READY') DESC, created_at DESC
		LIMIT 1`).Scan(&id, &title, &state)
	if err != nil {
		httpx.Error(w, http.StatusNotFound, "no contest configured")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]string{"id": id, "title": title, "state": state})
}

func (s *Server) handleGetContest(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	c, err := s.Contest.Get(r.Context(), id)
	if err != nil {
		httpx.Error(w, http.StatusNotFound, "contest not found")
		return
	}
	// Ensure participant is enrolled (auto-join on first access).
	uid := auth.FromContext(r.Context()).UserID
	_, _ = s.DB.Exec(r.Context(), `
		INSERT INTO contest_participants (contest_id, user_id, coins)
		VALUES ($1,$2, COALESCE((SELECT (config->>'starting_coins')::int FROM contests WHERE id=$1),100))
		ON CONFLICT DO NOTHING`, id, uid)

	httpx.JSON(w, http.StatusOK, map[string]interface{}{
		"id": c.ID, "title": c.Title, "state": c.State, "rules": c.Rules,
		"config": json.RawMessage(c.Config),
	})
}

func (s *Server) handleContestClock(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	c, err := s.Contest.Get(r.Context(), id)
	if err != nil {
		httpx.Error(w, http.StatusNotFound, "contest not found")
		return
	}
	uid := auth.FromContext(r.Context()).UserID
	var bonus int64
	_ = s.DB.QueryRow(r.Context(),
		`SELECT COALESCE(time_bonus_ms,0) FROM contest_participants WHERE contest_id=$1 AND user_id=$2`,
		id, uid).Scan(&bonus)
	httpx.JSON(w, http.StatusOK, s.Contest.ClockFor(r.Context(), c, bonus))
}

type missionDTO struct {
	ProblemID    string `json:"problem_id"`
	Title        string `json:"title"`
	Difficulty   string `json:"difficulty"`
	MaxScore     int    `json:"max_score"`
	MissionOrder int    `json:"mission_order"`
	IsFinalBoss  bool   `json:"is_final_boss"`
	State        string `json:"state"`
}

func (s *Server) handleMissions(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	uid := auth.FromContext(r.Context()).UserID

	c, err := s.Contest.Get(r.Context(), id)
	if err != nil {
		httpx.Error(w, http.StatusNotFound, "contest not found")
		return
	}
	// Recompute unlocks from server state before returning.
	clk := s.Contest.ClockFor(r.Context(), c, 0)
	elapsed := clk.ServerNow - clk.StartMS
	if elapsed < 0 {
		elapsed = 0
	}
	_ = s.Game.EvaluateUnlocks(r.Context(), uid, id, elapsed)

	rows, err := s.DB.Query(r.Context(), `
		SELECT p.id, p.title, p.difficulty, p.max_score, p.mission_order, p.is_final_boss,
		       COALESCE(u.state::text,'LOCKED')
		FROM problems p
		LEFT JOIN unlocks u ON u.problem_id=p.id AND u.user_id=$2
		WHERE p.contest_id=$1
		ORDER BY p.mission_order, p.title`, id, uid)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "query error")
		return
	}
	defer rows.Close()

	var out []missionDTO
	for rows.Next() {
		var m missionDTO
		if err := rows.Scan(&m.ProblemID, &m.Title, &m.Difficulty, &m.MaxScore,
			&m.MissionOrder, &m.IsFinalBoss, &m.State); err != nil {
			httpx.Error(w, http.StatusInternalServerError, "scan error")
			return
		}
		out = append(out, m)
	}
	httpx.JSON(w, http.StatusOK, out)
}

// ensureUnlocks recomputes a participant's mission states from server-side
// facts so unlock checks never depend on the client calling /missions first.
func (s *Server) ensureUnlocks(r *http.Request, contestID, uid string) {
	c, err := s.Contest.Get(r.Context(), contestID)
	if err != nil {
		return
	}
	clk := s.Contest.ClockFor(r.Context(), c, 0)
	elapsed := clk.ServerNow - clk.StartMS
	if elapsed < 0 {
		elapsed = 0
	}
	_ = s.Game.EvaluateUnlocks(r.Context(), uid, contestID, elapsed)
}

func (s *Server) handleGetProblem(w http.ResponseWriter, r *http.Request) {
	pid := chi.URLParam(r, "id")
	uid := auth.FromContext(r.Context()).UserID

	// Resolve the contest first, then (re)evaluate unlocks before the check.
	var contestID0 string
	if err := s.DB.QueryRow(r.Context(), `SELECT contest_id FROM problems WHERE id=$1`, pid).Scan(&contestID0); err != nil {
		httpx.Error(w, http.StatusNotFound, "problem not found")
		return
	}
	s.ensureUnlocks(r, contestID0, uid)

	// Enforce unlock: participant must have AVAILABLE/IN_PROGRESS/SOLVED.
	var state, contestID string
	err := s.DB.QueryRow(r.Context(), `
		SELECT COALESCE(u.state::text,'LOCKED'), p.contest_id
		FROM problems p
		LEFT JOIN unlocks u ON u.problem_id=p.id AND u.user_id=$2
		WHERE p.id=$1`, pid, uid).Scan(&state, &contestID)
	if err == pgx.ErrNoRows {
		httpx.Error(w, http.StatusNotFound, "problem not found")
		return
	}
	if state == "LOCKED" || state == "DISABLED" {
		httpx.Error(w, http.StatusForbidden, "mission locked")
		return
	}

	var title, statement, difficulty string
	var maxScore, timeLimit, memLimit int
	_ = s.DB.QueryRow(r.Context(), `
		SELECT title, statement, difficulty, max_score, time_limit_ms, memory_limit_mb
		FROM problems WHERE id=$1`, pid).
		Scan(&title, &statement, &difficulty, &maxScore, &timeLimit, &memLimit)

	// Sample (non-hidden) test cases only — hidden tests never leave the server.
	sampleRows, _ := s.DB.Query(r.Context(),
		`SELECT input, expected_output FROM test_cases
		 WHERE problem_id=$1 AND hidden=FALSE ORDER BY ordinal`, pid)
	type sample struct {
		Input  string `json:"input"`
		Output string `json:"output"`
	}
	var samples []sample
	if sampleRows != nil {
		for sampleRows.Next() {
			var sp sample
			_ = sampleRows.Scan(&sp.Input, &sp.Output)
			samples = append(samples, sp)
		}
		sampleRows.Close()
	}

	_ = s.Game.MarkInProgress(r.Context(), uid, pid)

	httpx.JSON(w, http.StatusOK, map[string]interface{}{
		"id": pid, "title": title, "statement": statement,
		"difficulty": difficulty, "max_score": maxScore,
		"time_limit_ms": timeLimit, "memory_limit_mb": memLimit,
		"samples": samples, "contest_id": contestID,
	})
}

type submitReq struct {
	Language string `json:"language"`
	Code     string `json:"code"`
}

func (s *Server) handleSubmit(w http.ResponseWriter, r *http.Request) {
	pid := chi.URLParam(r, "id")
	uid := auth.FromContext(r.Context()).UserID

	var req submitReq
	if err := httpx.Decode(r, &req); err != nil || req.Code == "" || req.Language == "" {
		httpx.Error(w, http.StatusBadRequest, "language and code required")
		return
	}

	// Resolve contest, evaluate unlocks, then verify submissions are open.
	var contestID0 string
	if err := s.DB.QueryRow(r.Context(), `SELECT contest_id FROM problems WHERE id=$1`, pid).Scan(&contestID0); err != nil {
		httpx.Error(w, http.StatusNotFound, "problem not found")
		return
	}
	s.ensureUnlocks(r, contestID0, uid)

	var contestID, state string
	err := s.DB.QueryRow(r.Context(), `
		SELECT p.contest_id, COALESCE(u.state::text,'LOCKED')
		FROM problems p
		LEFT JOIN unlocks u ON u.problem_id=p.id AND u.user_id=$2
		WHERE p.id=$1`, pid, uid).Scan(&contestID, &state)
	if err != nil {
		httpx.Error(w, http.StatusNotFound, "problem not found")
		return
	}
	if state == "LOCKED" || state == "DISABLED" {
		httpx.Error(w, http.StatusForbidden, "mission locked")
		return
	}
	c, err := s.Contest.Get(r.Context(), contestID)
	if err != nil || !s.Contest.IsSubmissionOpen(c) {
		httpx.Error(w, http.StatusForbidden, "submissions are closed")
		return
	}

	var total int
	_ = s.DB.QueryRow(r.Context(), `SELECT COUNT(*) FROM test_cases WHERE problem_id=$1`, pid).Scan(&total)

	var subID string
	err = s.DB.QueryRow(r.Context(), `
		INSERT INTO submissions (user_id, problem_id, contest_id, language, code, verdict, total_tests)
		VALUES ($1,$2,$3,$4,$5,'PENDING',$6) RETURNING id`,
		uid, pid, contestID, req.Language, req.Code, total).Scan(&subID)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "could not create submission")
		return
	}
	_ = s.Game.MarkInProgress(r.Context(), uid, pid)

	// Queue for the judge. If Redis is down, mark SYSTEM_ERROR rather than lose it.
	if err := s.Queue.Enqueue(r.Context(), queue.Job{SubmissionID: subID}); err != nil {
		_, _ = s.DB.Exec(r.Context(), `UPDATE submissions SET verdict='SYSTEM_ERROR' WHERE id=$1`, subID)
		httpx.Error(w, http.StatusServiceUnavailable, "judge queue unavailable")
		return
	}
	httpx.JSON(w, http.StatusAccepted, map[string]string{"submission_id": subID, "verdict": "PENDING"})
}

func (s *Server) handleGetSubmission(w http.ResponseWriter, r *http.Request) {
	sid := chi.URLParam(r, "id")
	uid := auth.FromContext(r.Context()).UserID

	var (
		owner, verdict, lang string
		passed, total        int
		runtime, memory      *int
		compileLog           *string
	)
	err := s.DB.QueryRow(r.Context(), `
		SELECT user_id, verdict, language, passed_tests, total_tests, runtime_ms, memory_kb, compile_log
		FROM submissions WHERE id=$1`, sid).
		Scan(&owner, &verdict, &lang, &passed, &total, &runtime, &memory, &compileLog)
	if err != nil {
		httpx.Error(w, http.StatusNotFound, "submission not found")
		return
	}
	if owner != uid {
		httpx.Error(w, http.StatusForbidden, "not your submission")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]interface{}{
		"id": sid, "verdict": verdict, "language": lang,
		"passed_tests": passed, "total_tests": total,
		"runtime_ms": runtime, "memory_kb": memory, "compile_log": compileLog,
	})
}

func (s *Server) handleListHints(w http.ResponseWriter, r *http.Request) {
	pid := chi.URLParam(r, "id")
	uid := auth.FromContext(r.Context()).UserID
	hints, err := s.Game.ListHints(r.Context(), uid, pid)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "hint error")
		return
	}
	httpx.JSON(w, http.StatusOK, hints)
}

func (s *Server) handlePurchaseHint(w http.ResponseWriter, r *http.Request) {
	hintID := chi.URLParam(r, "hintId")
	pid := chi.URLParam(r, "id")
	uid := auth.FromContext(r.Context()).UserID

	var contestID string
	if err := s.DB.QueryRow(r.Context(), `SELECT contest_id FROM problems WHERE id=$1`, pid).Scan(&contestID); err != nil {
		httpx.Error(w, http.StatusNotFound, "problem not found")
		return
	}

	h, err := s.Game.PurchaseHint(r.Context(), uid, contestID, hintID)
	switch err {
	case nil:
		// Recompute score to apply the hint penalty immediately.
		_ = s.Game.RecomputeScore(r.Context(), uid, contestID, pid, s.penaltyPerWrong(r, contestID))
		httpx.JSON(w, http.StatusOK, h)
	case game.ErrInsufficientCoins:
		httpx.Error(w, http.StatusPaymentRequired, "insufficient coins")
	case game.ErrAlreadyPurchased:
		httpx.Error(w, http.StatusConflict, "hint already purchased")
	default:
		httpx.Error(w, http.StatusInternalServerError, "purchase failed")
	}
}

func (s *Server) handleWallet(w http.ResponseWriter, r *http.Request) {
	uid := auth.FromContext(r.Context()).UserID
	contestID := r.URL.Query().Get("contest_id")
	wl, err := s.Game.Wallet(r.Context(), uid, contestID)
	if err != nil {
		httpx.Error(w, http.StatusNotFound, "wallet not found (join contest first)")
		return
	}
	httpx.JSON(w, http.StatusOK, wl)
}

func (s *Server) handlePowerups(w http.ResponseWriter, r *http.Request) {
	uid := auth.FromContext(r.Context()).UserID
	contestID := r.URL.Query().Get("contest_id")
	ps, err := s.Game.ListPowerUps(r.Context(), uid, contestID)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "powerup error")
		return
	}
	httpx.JSON(w, http.StatusOK, ps)
}

func (s *Server) handleUsePowerup(w http.ResponseWriter, r *http.Request) {
	powerupID := chi.URLParam(r, "id")
	uid := auth.FromContext(r.Context()).UserID
	contestID := r.URL.Query().Get("contest_id")
	problemID := r.URL.Query().Get("problem_id")

	err := s.Game.UsePowerUp(r.Context(), uid, contestID, powerupID, problemID)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, err.Error())
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "applied"})
}

func (s *Server) handleLeaderboard(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	rows, err := s.Leaderboard.Compute(r.Context(), id, 500)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "leaderboard error")
		return
	}
	httpx.JSON(w, http.StatusOK, rows)
}

func (s *Server) handleAnnouncements(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	rows, err := s.DB.Query(r.Context(),
		`SELECT message, severity, publish_time FROM announcements
		 WHERE contest_id=$1 ORDER BY publish_time DESC LIMIT 50`, id)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "announcement error")
		return
	}
	defer rows.Close()
	type ann struct {
		Message  string `json:"message"`
		Severity string `json:"severity"`
		Time     string `json:"publish_time"`
	}
	var out []ann
	for rows.Next() {
		var a ann
		var t time.Time
		_ = rows.Scan(&a.Message, &a.Severity, &t)
		a.Time = t.Format(time.RFC3339)
		out = append(out, a)
	}
	httpx.JSON(w, http.StatusOK, out)
}

// penaltyPerWrong reads the configured submission penalty from contest config.
func (s *Server) penaltyPerWrong(r *http.Request, contestID string) int {
	var cfg []byte
	_ = s.DB.QueryRow(r.Context(), `SELECT config FROM contests WHERE id=$1`, contestID).Scan(&cfg)
	var parsed struct {
		PenaltyPerWrong int `json:"penalty_per_wrong"`
	}
	_ = json.Unmarshal(cfg, &parsed)
	return parsed.PenaltyPerWrong
}
