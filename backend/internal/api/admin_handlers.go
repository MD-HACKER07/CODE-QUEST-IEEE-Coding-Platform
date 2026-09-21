package api

import (
	"encoding/csv"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"

	"codequest/backend/internal/auth"
	"codequest/backend/internal/contest"
	"codequest/backend/internal/httpx"

	"github.com/go-chi/chi/v5"
)

func (s *Server) mountAdmin(r chi.Router) {
	r.Route("/admin", func(r chi.Router) {
		// Contest control
		r.Post("/contests", s.adminCreateContest)
		r.Post("/contests/{id}/state", s.adminSetState)
		r.Post("/contests/{id}/announcements", s.adminAnnounce)
		r.Post("/contests/{id}/finalize", s.adminFinalize)
		r.Get("/contests/{id}/monitor", s.adminMonitor)
		r.Get("/contests/{id}/integrity", s.adminIntegrity)
		r.Get("/contests/{id}/results.csv", s.adminExportCSV)
		r.Post("/contests/{id}/unlock", s.adminManualUnlock)

		// Problem / test / hint management
		r.Post("/problems", s.adminCreateProblem)
		r.Post("/problems/{id}/testcases", s.adminAddTestCase)
		r.Post("/problems/{id}/hints", s.adminAddHint)

		// Participant roster (registration whitelist)
		r.Post("/roster/upload", s.adminUploadRoster)
		r.Get("/roster", s.adminListRoster)

		// --- Dashboard data endpoints ---
		r.Get("/contests", s.adminListContests)
		r.Patch("/contests/{id}/config", s.adminUpdateConfig)
		r.Get("/contests/{id}/problems", s.adminListProblems)
		r.Get("/contests/{id}/participants", s.adminListParticipants)
		r.Get("/contests/{id}/submissions", s.adminListSubmissions)
		r.Get("/contests/{id}/stats", s.adminStats)
		r.Get("/contests/{id}/announcements", s.adminListAnnouncements)
		r.Get("/problems/{id}", s.adminGetProblem)
		r.Get("/problems/{id}/testcases", s.adminListTestCases)
		r.Get("/problems/{id}/hints", s.adminListHints)
		r.Post("/problems/{id}/status", s.adminSetProblemStatus)
		r.Delete("/problems/{id}", s.adminDeleteProblem)
		r.Delete("/testcases/{id}", s.adminDeleteTestCase)
		r.Post("/change-password", s.adminChangePassword)
		r.Post("/participants/{id}/status", s.adminSetParticipantStatus)

		// Live camera monitoring (in-memory frames; nothing stored).
		r.Get("/contests/{id}/monitor/frames", s.adminMonitorFrames)
		r.Get("/monitor/frame/{userId}", s.adminMonitorFrame)
	})
}

// adminUploadRoster ingests a CSV whitelist of allowed participants.
// Expected header (order-independent, case-insensitive):
//   prn,first_name,last_name,email,department,year,section,mobile
// Rows with a non-institutional email or missing PRN are skipped and reported.
// Re-uploading is idempotent: existing PRNs are updated (never un-claiming a
// participant who already registered).
func (s *Server) adminUploadRoster(w http.ResponseWriter, r *http.Request) {
	// Accept either raw text/csv body or multipart file field "file".
	var reader io.Reader = r.Body
	ct := r.Header.Get("Content-Type")
	if strings.HasPrefix(ct, "multipart/form-data") {
		if err := r.ParseMultipartForm(8 << 20); err != nil {
			httpx.Error(w, http.StatusBadRequest, "could not parse upload")
			return
		}
		f, _, err := r.FormFile("file")
		if err != nil {
			httpx.Error(w, http.StatusBadRequest, "missing file field")
			return
		}
		defer f.Close()
		reader = f
	}

	cr := csv.NewReader(reader)
	cr.TrimLeadingSpace = true
	cr.FieldsPerRecord = -1
	records, err := cr.ReadAll()
	if err != nil || len(records) < 1 {
		httpx.Error(w, http.StatusBadRequest, "invalid or empty CSV")
		return
	}

	// Map header names to column indexes.
	header := records[0]
	col := map[string]int{}
	for i, h := range header {
		col[strings.ToLower(strings.TrimSpace(h))] = i
	}
	need := func(row []string, keys ...string) string {
		for _, k := range keys {
			if idx, ok := col[k]; ok && idx < len(row) {
				return strings.TrimSpace(row[idx])
			}
		}
		return ""
	}
	if _, ok := col["prn"]; !ok {
		httpx.Error(w, http.StatusBadRequest, "CSV must include a 'prn' column")
		return
	}

	inserted, updated, skipped := 0, 0, 0
	var errorsOut []string
	for i, row := range records[1:] {
		prn := strings.ToUpper(need(row, "prn"))
		email := strings.ToLower(need(row, "email"))
		if prn == "" {
			skipped++
			continue
		}
		if email != "" && !emailAllowed(email) {
			skipped++
			errorsOut = append(errorsOut, "row "+itoa(i+2)+": email not an accepted institutional domain")
			continue
		}
		fn := need(row, "first_name", "firstname", "first name")
		ln := need(row, "last_name", "lastname", "last name")
		dept := need(row, "department", "dept")
		year := need(row, "year", "year_of_study", "year of study")
		sec := need(row, "section")
		mob := need(row, "mobile", "phone", "mobile number")

		tag, err := s.DB.Exec(r.Context(), `
			INSERT INTO roster (prn, email, first_name, last_name, department, year_of_study, section, mobile)
			VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
			ON CONFLICT (prn) DO UPDATE SET
			    email=EXCLUDED.email, first_name=EXCLUDED.first_name, last_name=EXCLUDED.last_name,
			    department=EXCLUDED.department, year_of_study=EXCLUDED.year_of_study,
			    section=EXCLUDED.section, mobile=EXCLUDED.mobile
			WHERE roster.registered_user_id IS NULL`,
			prn, email, fn, ln, dept, year, sec, mob)
		if err != nil {
			skipped++
			errorsOut = append(errorsOut, "row "+itoa(i+2)+": "+err.Error())
			continue
		}
		if tag.RowsAffected() == 0 {
			// Either already registered (protected) or no-op.
			updated++
		} else {
			inserted++
		}
	}

	s.audit(r, "roster_upload", "", map[string]interface{}{
		"inserted": inserted, "updated": updated, "skipped": skipped,
	})
	httpx.JSON(w, http.StatusOK, map[string]interface{}{
		"inserted": inserted, "updated_or_existing": updated, "skipped": skipped, "errors": errorsOut,
	})
}

func (s *Server) adminListRoster(w http.ResponseWriter, r *http.Request) {
	rows, err := s.DB.Query(r.Context(), `
		SELECT prn, email, first_name, last_name, department, year_of_study, section, mobile,
		       (registered_user_id IS NOT NULL) AS registered
		FROM roster ORDER BY prn LIMIT 2000`)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "roster query failed")
		return
	}
	defer rows.Close()
	type entry struct {
		PRN        string `json:"prn"`
		Email      string `json:"email"`
		FirstName  string `json:"first_name"`
		LastName   string `json:"last_name"`
		Department string `json:"department"`
		Year       string `json:"year_of_study"`
		Section    string `json:"section"`
		Mobile     string `json:"mobile"`
		Registered bool   `json:"registered"`
	}
	var out []entry
	for rows.Next() {
		var e entry
		_ = rows.Scan(&e.PRN, &e.Email, &e.FirstName, &e.LastName, &e.Department,
			&e.Year, &e.Section, &e.Mobile, &e.Registered)
		out = append(out, e)
	}
	httpx.JSON(w, http.StatusOK, out)
}

func itoa(n int) string { return strconv.Itoa(n) }

func (s *Server) audit(r *http.Request, action, target string, meta map[string]interface{}) {
	actor := ""
	if c := auth.FromContext(r.Context()); c != nil {
		actor = c.UserID
	}
	b, _ := json.Marshal(meta)
	_, _ = s.DB.Exec(r.Context(),
		`INSERT INTO audit_logs (actor, action, target, metadata) VALUES ($1,$2,$3,$4)`,
		actor, action, target, b)
}

type createContestReq struct {
	Title     string          `json:"title"`
	StartTime *string         `json:"start_time"`
	EndTime   *string         `json:"end_time"`
	Rules     string          `json:"rules"`
	Config    json.RawMessage `json:"config"`
}

func (s *Server) adminCreateContest(w http.ResponseWriter, r *http.Request) {
	var req createContestReq
	if err := httpx.Decode(r, &req); err != nil || req.Title == "" {
		httpx.Error(w, http.StatusBadRequest, "title required")
		return
	}
	cfg := req.Config
	if len(cfg) == 0 {
		cfg = json.RawMessage(`{"starting_coins":100,"penalty_per_wrong":0,"languages":["python","cpp","java"]}`)
	}
	var id string
	err := s.DB.QueryRow(r.Context(), `
		INSERT INTO contests (title, start_time, end_time, rules, config, state)
		VALUES ($1,$2,$3,$4,$5,'DRAFT') RETURNING id`,
		req.Title, req.StartTime, req.EndTime, req.Rules, cfg).Scan(&id)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "create failed: "+err.Error())
		return
	}
	s.audit(r, "contest_create", id, map[string]interface{}{"title": req.Title})
	httpx.JSON(w, http.StatusCreated, map[string]string{"id": id})
}

type setStateReq struct {
	State string `json:"state"`
}

func (s *Server) adminSetState(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	var req setStateReq
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, http.StatusBadRequest, "state required")
		return
	}
	if err := s.Contest.Transition(r.Context(), id, contest.State(req.State)); err != nil {
		httpx.Error(w, http.StatusBadRequest, err.Error())
		return
	}
	s.audit(r, "contest_state", id, map[string]interface{}{"state": req.State})
	httpx.JSON(w, http.StatusOK, map[string]string{"state": req.State})
}

type announceReq struct {
	Message  string `json:"message"`
	Severity string `json:"severity"`
}

func (s *Server) adminAnnounce(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	var req announceReq
	if err := httpx.Decode(r, &req); err != nil || req.Message == "" {
		httpx.Error(w, http.StatusBadRequest, "message required")
		return
	}
	if req.Severity == "" {
		req.Severity = "info"
	}
	_, err := s.DB.Exec(r.Context(),
		`INSERT INTO announcements (contest_id, message, severity) VALUES ($1,$2,$3)`,
		id, req.Message, req.Severity)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "announce failed")
		return
	}
	httpx.JSON(w, http.StatusCreated, map[string]string{"status": "published"})
}

// adminFinalize recomputes every participant's score and locks the contest.
func (s *Server) adminFinalize(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")

	rows, err := s.DB.Query(r.Context(), `
		SELECT DISTINCT s.user_id, s.problem_id
		FROM submissions s WHERE s.contest_id=$1`, id)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "finalize query failed")
		return
	}
	type pair struct{ uid, pid string }
	var pairs []pair
	for rows.Next() {
		var p pair
		_ = rows.Scan(&p.uid, &p.pid)
		pairs = append(pairs, p)
	}
	rows.Close()

	penalty := s.penaltyPerWrong(r, id)
	for _, p := range pairs {
		_ = s.Game.RecomputeScore(r.Context(), p.uid, id, p.pid, penalty)
	}
	_ = s.Contest.Transition(r.Context(), id, contest.Finalized)
	s.audit(r, "contest_finalize", id, map[string]interface{}{"recomputed": len(pairs)})
	httpx.JSON(w, http.StatusOK, map[string]interface{}{"status": "finalized", "recomputed": len(pairs)})
}

func (s *Server) adminMonitor(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	depth, _ := s.Queue.Depth(r.Context())

	var pending, running, total int
	_ = s.DB.QueryRow(r.Context(),
		`SELECT COUNT(*) FILTER (WHERE verdict='PENDING'),
		        COUNT(*) FILTER (WHERE verdict='RUNNING'),
		        COUNT(*) FROM submissions WHERE contest_id=$1`, id).
		Scan(&pending, &running, &total)

	var participants int
	_ = s.DB.QueryRow(r.Context(),
		`SELECT COUNT(*) FROM contest_participants WHERE contest_id=$1`, id).Scan(&participants)

	httpx.JSON(w, http.StatusOK, map[string]interface{}{
		"queue_depth":         depth,
		"pending_submissions": pending,
		"running_submissions": running,
		"total_submissions":   total,
		"participants":        participants,
	})
}

func (s *Server) adminIntegrity(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	rows, err := s.DB.Query(r.Context(), `
		SELECT ie.user_id, u.display_name, ie.type, ie.detail, ie.created_at
		FROM integrity_events ie JOIN users u ON u.id=ie.user_id
		WHERE ie.contest_id=$1 ORDER BY ie.created_at DESC LIMIT 500`, id)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "integrity query failed")
		return
	}
	defer rows.Close()
	type ev struct {
		UserID      string          `json:"user_id"`
		DisplayName string          `json:"display_name"`
		Type        string          `json:"type"`
		Detail      json.RawMessage `json:"detail"`
		CreatedAt   string          `json:"created_at"`
	}
	var out []ev
	for rows.Next() {
		var e ev
		var t time.Time
		_ = rows.Scan(&e.UserID, &e.DisplayName, &e.Type, &e.Detail, &t)
		e.CreatedAt = t.Format(time.RFC3339)
		out = append(out, e)
	}
	httpx.JSON(w, http.StatusOK, out)
}

func (s *Server) adminExportCSV(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	rows, err := s.Leaderboard.Compute(r.Context(), id, 1000)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "export failed")
		return
	}
	w.Header().Set("Content-Type", "text/csv")
	w.Header().Set("Content-Disposition", "attachment; filename=results.csv")
	fmt.Fprintln(w, "rank,user_id,display_name,total_score,solved")
	for _, row := range rows {
		fmt.Fprintf(w, "%d,%s,%q,%d,%d\n", row.Rank, row.UserID, row.DisplayName, row.TotalScore, row.Solved)
	}
}

type manualUnlockReq struct {
	UserID    string `json:"user_id"` // empty => all participants
	ProblemID string `json:"problem_id"`
}

func (s *Server) adminManualUnlock(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	var req manualUnlockReq
	if err := httpx.Decode(r, &req); err != nil || req.ProblemID == "" {
		httpx.Error(w, http.StatusBadRequest, "problem_id required")
		return
	}
	var err error
	if req.UserID != "" {
		_, err = s.DB.Exec(r.Context(), `
			INSERT INTO unlocks (user_id, problem_id, contest_id, state, unlocked_at)
			VALUES ($1,$2,$3,'AVAILABLE', now())
			ON CONFLICT (user_id, problem_id) DO UPDATE SET state='AVAILABLE', unlocked_at=now()`,
			req.UserID, req.ProblemID, id)
	} else {
		_, err = s.DB.Exec(r.Context(), `
			INSERT INTO unlocks (user_id, problem_id, contest_id, state, unlocked_at)
			SELECT cp.user_id, $2, $1, 'AVAILABLE', now() FROM contest_participants cp WHERE cp.contest_id=$1
			ON CONFLICT (user_id, problem_id) DO UPDATE SET state='AVAILABLE', unlocked_at=now()`,
			id, req.ProblemID)
	}
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "unlock failed")
		return
	}
	s.audit(r, "manual_unlock", req.ProblemID, map[string]interface{}{"user": req.UserID})
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "unlocked"})
}

type createProblemReq struct {
	ContestID     string          `json:"contest_id"`
	Title         string          `json:"title"`
	Statement     string          `json:"statement"`
	Difficulty    string          `json:"difficulty"`
	MaxScore      int             `json:"max_score"`
	TimeLimitMS   int             `json:"time_limit_ms"`
	MemoryLimitMB int             `json:"memory_limit_mb"`
	MissionOrder  int             `json:"mission_order"`
	IsFinalBoss   bool            `json:"is_final_boss"`
	UnlockRule    json.RawMessage `json:"unlock_rule"`
}

func (s *Server) adminCreateProblem(w http.ResponseWriter, r *http.Request) {
	var req createProblemReq
	if err := httpx.Decode(r, &req); err != nil || req.ContestID == "" || req.Title == "" {
		httpx.Error(w, http.StatusBadRequest, "contest_id and title required")
		return
	}
	if req.MaxScore == 0 {
		req.MaxScore = 50
	}
	if req.TimeLimitMS == 0 {
		req.TimeLimitMS = 2000
	}
	if req.MemoryLimitMB == 0 {
		req.MemoryLimitMB = 256
	}
	if req.Difficulty == "" {
		req.Difficulty = "easy"
	}
	rule := req.UnlockRule
	if len(rule) == 0 {
		rule = json.RawMessage(`{"type":"available"}`)
	}
	var id string
	err := s.DB.QueryRow(r.Context(), `
		INSERT INTO problems (contest_id, title, statement, difficulty, max_score,
		    time_limit_ms, memory_limit_mb, mission_order, is_final_boss, unlock_rule)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
		req.ContestID, req.Title, req.Statement, req.Difficulty, req.MaxScore,
		req.TimeLimitMS, req.MemoryLimitMB, req.MissionOrder, req.IsFinalBoss, rule).Scan(&id)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "create problem failed: "+err.Error())
		return
	}
	s.audit(r, "problem_create", id, map[string]interface{}{"title": req.Title})
	httpx.JSON(w, http.StatusCreated, map[string]string{"id": id})
}

type addTestReq struct {
	Input          string `json:"input"`
	ExpectedOutput string `json:"expected_output"`
	Hidden         bool   `json:"hidden"`
	Weight         int    `json:"weight"`
	Ordinal        int    `json:"ordinal"`
}

func (s *Server) adminAddTestCase(w http.ResponseWriter, r *http.Request) {
	pid := chi.URLParam(r, "id")
	var req addTestReq
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, http.StatusBadRequest, "invalid body")
		return
	}
	if req.Weight == 0 {
		req.Weight = 1
	}
	var id string
	err := s.DB.QueryRow(r.Context(), `
		INSERT INTO test_cases (problem_id, input, expected_output, hidden, weight, ordinal)
		VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
		pid, req.Input, req.ExpectedOutput, req.Hidden, req.Weight, req.Ordinal).Scan(&id)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "add test failed")
		return
	}
	httpx.JSON(w, http.StatusCreated, map[string]string{"id": id})
}

type addHintReq struct {
	Level        int    `json:"level"`
	Text         string `json:"text"`
	CoinCost     int    `json:"coin_cost"`
	ScorePenalty int    `json:"score_penalty"`
}

func (s *Server) adminAddHint(w http.ResponseWriter, r *http.Request) {
	pid := chi.URLParam(r, "id")
	var req addHintReq
	if err := httpx.Decode(r, &req); err != nil || req.Text == "" {
		httpx.Error(w, http.StatusBadRequest, "text required")
		return
	}
	var id string
	err := s.DB.QueryRow(r.Context(), `
		INSERT INTO hints (problem_id, level, text, coin_cost, score_penalty)
		VALUES ($1,$2,$3,$4,$5) RETURNING id`,
		pid, req.Level, req.Text, req.CoinCost, req.ScorePenalty).Scan(&id)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "add hint failed")
		return
	}
	httpx.JSON(w, http.StatusCreated, map[string]string{"id": id})
}
