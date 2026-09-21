package leaderboard

import (
	"context"

	"github.com/jackc/pgx/v5/pgxpool"
)

// Service computes ranks from authoritative server-side scores.
// Tie-break: total score desc, then latest solve time asc (earlier wins).
type Service struct{ pool *pgxpool.Pool }

func New(pool *pgxpool.Pool) *Service { return &Service{pool: pool} }

type Row struct {
	Rank        int    `json:"rank"`
	UserID      string `json:"user_id"`
	DisplayName string `json:"display_name"`
	TotalScore  int    `json:"total_score"`
	Solved      int    `json:"solved"`
}

func (s *Service) Compute(ctx context.Context, contestID string, limit int) ([]Row, error) {
	if limit <= 0 || limit > 1000 {
		limit = 500
	}
	rows, err := s.pool.Query(ctx, `
		SELECT u.id, u.display_name,
		       COALESCE(SUM(sc.final_score),0) AS total,
		       COUNT(sc.solved_at) AS solved,
		       COALESCE(MAX(sc.solved_at), 'epoch'::timestamptz) AS last_solve
		FROM contest_participants cp
		JOIN users u ON u.id = cp.user_id
		LEFT JOIN scores sc ON sc.user_id = u.id AND sc.contest_id = cp.contest_id
		WHERE cp.contest_id = $1
		GROUP BY u.id, u.display_name
		ORDER BY total DESC, last_solve ASC, u.display_name ASC
		LIMIT $2`, contestID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var out []Row
	rank := 0
	for rows.Next() {
		rank++
		var r Row
		var lastSolve interface{}
		if err := rows.Scan(&r.UserID, &r.DisplayName, &r.TotalScore, &r.Solved, &lastSolve); err != nil {
			return nil, err
		}
		r.Rank = rank
		out = append(out, r)
	}
	return out, nil
}

// RankOf returns a single participant's current rank and total.
func (s *Service) RankOf(ctx context.Context, contestID, userID string) (rank, total, participants int, err error) {
	rows, e := s.Compute(ctx, contestID, 1000)
	if e != nil {
		return 0, 0, 0, e
	}
	participants = len(rows)
	for _, r := range rows {
		if r.UserID == userID {
			return r.Rank, r.TotalScore, participants, nil
		}
	}
	return 0, 0, participants, nil
}
