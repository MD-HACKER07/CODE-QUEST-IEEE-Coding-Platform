package game

import (
	"context"
	"encoding/json"
)

// UnlockRule is the configurable per-problem rule (requirements §7).
type UnlockRule struct {
	Type string `json:"type"` // available | time | progress | score | manual
	// time: available once contest elapsed >= AtMS
	AtMS int64 `json:"at_ms,omitempty"`
	// progress: solve SolveCount of the listed prerequisite problem ids
	SolveCount int      `json:"solve_count,omitempty"`
	Of         []string `json:"of,omitempty"`
	// score: reach MinScore total
	MinScore int `json:"min_score,omitempty"`
}

// EvaluateUnlocks recomputes every mission's state for a participant based on
// server-side facts. Never trusts client-reported unlock state.
func (s *Service) EvaluateUnlocks(ctx context.Context, userID, contestID string, elapsedMS int64) error {
	rows, err := s.pool.Query(ctx,
		`SELECT id, unlock_rule, status FROM problems WHERE contest_id=$1`, contestID)
	if err != nil {
		return err
	}
	type prob struct {
		id     string
		rule   UnlockRule
		status string
	}
	var probs []prob
	for rows.Next() {
		var id, status string
		var raw []byte
		if err := rows.Scan(&id, &raw, &status); err != nil {
			rows.Close()
			return err
		}
		var rule UnlockRule
		_ = json.Unmarshal(raw, &rule)
		probs = append(probs, prob{id, rule, status})
	}
	rows.Close()

	// Gather solved set + total score once.
	solved := map[string]bool{}
	sr, err := s.pool.Query(ctx,
		`SELECT problem_id FROM scores WHERE user_id=$1 AND contest_id=$2 AND solved_at IS NOT NULL`,
		userID, contestID)
	if err != nil {
		return err
	}
	for sr.Next() {
		var pid string
		_ = sr.Scan(&pid)
		solved[pid] = true
	}
	sr.Close()

	var totalScore int
	_ = s.pool.QueryRow(ctx,
		`SELECT COALESCE(SUM(final_score),0) FROM scores WHERE user_id=$1 AND contest_id=$2`,
		userID, contestID).Scan(&totalScore)

	for _, p := range probs {
		state := "LOCKED"
		if p.status == "disabled" {
			state = "DISABLED"
		} else if solved[p.id] {
			state = "SOLVED"
		} else if s.ruleSatisfied(p.rule, solved, totalScore, elapsedMS) {
			state = "AVAILABLE"
		}
		// Manual unlocks are handled by admin writing AVAILABLE directly; don't
		// downgrade an already-manual/available/in-progress state to LOCKED.
		if _, err := s.pool.Exec(ctx, `
			INSERT INTO unlocks (user_id, problem_id, contest_id, state, unlocked_at)
			VALUES ($1,$2,$3,$4::unlock_state,
			        CASE WHEN $4='AVAILABLE' THEN now() ELSE NULL END)
			ON CONFLICT (user_id, problem_id) DO UPDATE
			SET state = CASE
			      WHEN unlocks.state IN ('IN_PROGRESS','SOLVED') THEN unlocks.state
			      WHEN unlocks.state='AVAILABLE' AND $4='LOCKED' THEN 'AVAILABLE'::unlock_state
			      ELSE $4::unlock_state END,
			    unlocked_at = COALESCE(unlocks.unlocked_at,
			      CASE WHEN $4='AVAILABLE' THEN now() ELSE NULL END)`,
			userID, p.id, contestID, state); err != nil {
			return err
		}
	}
	return nil
}

func (s *Service) ruleSatisfied(r UnlockRule, solved map[string]bool, totalScore int, elapsedMS int64) bool {
	switch r.Type {
	case "available", "":
		return true
	case "time":
		return elapsedMS >= r.AtMS
	case "score":
		return totalScore >= r.MinScore
	case "progress":
		count := 0
		for _, id := range r.Of {
			if solved[id] {
				count++
			}
		}
		return count >= r.SolveCount
	case "manual":
		return false // only admin can flip to AVAILABLE
	}
	return false
}

// MarkInProgress moves an AVAILABLE mission to IN_PROGRESS when opened/submitted.
func (s *Service) MarkInProgress(ctx context.Context, userID, problemID string) error {
	_, err := s.pool.Exec(ctx, `
		UPDATE unlocks SET state='IN_PROGRESS'
		WHERE user_id=$1 AND problem_id=$2 AND state='AVAILABLE'`, userID, problemID)
	return err
}
