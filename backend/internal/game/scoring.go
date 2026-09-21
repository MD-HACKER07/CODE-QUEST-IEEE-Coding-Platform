package game

import (
	"context"
	"time"
)

// RecomputeScore recalculates a participant's score for one problem entirely
// from server-side records: judge results + hint penalties + submission
// penalties. This is the single source of truth (requirements §13).
//
// Rule set (configurable defaults):
//   base            = problem.max_score if best submission ACCEPTED, else partial by tests
//   hint penalty    = sum of score_penalty over purchased hints for this problem
//   submission pen  = penaltyPerWrong * (rejected submissions before first AC)
//   final           = max(0, base - hintPenalty - submissionPenalty)
func (s *Service) RecomputeScore(ctx context.Context, userID, contestID, problemID string, penaltyPerWrong int) error {
	var maxScore int
	if err := s.pool.QueryRow(ctx,
		`SELECT max_score FROM problems WHERE id=$1`, problemID).Scan(&maxScore); err != nil {
		return err
	}

	// Best verdict: prefer an ACCEPTED submission (earliest), else best partial.
	var (
		accepted     bool
		solvedAt     *time.Time
		bestPassed   int
		bestTotal    int
		wrongBeforeAC int
	)
	// Earliest AC (if any).
	err := s.pool.QueryRow(ctx, `
		SELECT created_at FROM submissions
		WHERE user_id=$1 AND problem_id=$2 AND verdict='ACCEPTED'
		ORDER BY created_at ASC LIMIT 1`, userID, problemID).Scan(&solvedAt)
	if err == nil {
		accepted = true
	}

	// Best partial ratio across all submissions (for partial credit display).
	_ = s.pool.QueryRow(ctx, `
		SELECT COALESCE(MAX(passed_tests),0), COALESCE(MAX(total_tests),0)
		FROM submissions WHERE user_id=$1 AND problem_id=$2`,
		userID, problemID).Scan(&bestPassed, &bestTotal)

	// Count wrong/failed submissions strictly before the first AC (penalty).
	if accepted && solvedAt != nil {
		_ = s.pool.QueryRow(ctx, `
			SELECT COUNT(*) FROM submissions
			WHERE user_id=$1 AND problem_id=$2 AND created_at < $3
			  AND verdict IN ('WRONG_ANSWER','TLE','MLE','RUNTIME_ERROR')`,
			userID, problemID, *solvedAt).Scan(&wrongBeforeAC)
	}

	// Base score.
	base := 0
	if accepted {
		base = maxScore
	} else if bestTotal > 0 {
		base = maxScore * bestPassed / bestTotal
	}

	// Hint penalty for this problem.
	var hintPenalty int
	_ = s.pool.QueryRow(ctx,
		`SELECT COALESCE(SUM(score_penalty),0) FROM hint_purchases
		 WHERE user_id=$1 AND problem_id=$2`, userID, problemID).Scan(&hintPenalty)

	submissionPenalty := penaltyPerWrong * wrongBeforeAC
	penalties := hintPenalty + submissionPenalty
	final := base - penalties
	if final < 0 {
		final = 0
	}

	_, err = s.pool.Exec(ctx, `
		INSERT INTO scores (user_id, problem_id, contest_id, raw_score, penalties, final_score, solved_at, updated_at)
		VALUES ($1,$2,$3,$4,$5,$6,$7, now())
		ON CONFLICT (user_id, problem_id) DO UPDATE
		SET raw_score=$4, penalties=$5, final_score=$6, solved_at=$7, updated_at=now()`,
		userID, problemID, contestID, base, penalties, final, solvedAt)
	return err
}
