package game

import (
	"context"

	"github.com/jackc/pgx/v5"
)

type Hint struct {
	ID           string `json:"id"`
	Level        int    `json:"level"`
	CoinCost     int    `json:"coin_cost"`
	ScorePenalty int    `json:"score_penalty"`
	// Text is only populated for hints the participant has purchased.
	Text      string `json:"text,omitempty"`
	Purchased bool   `json:"purchased"`
}

// ListHints returns hint metadata for a problem, revealing text only for hints
// this user already purchased. Hidden text is never leaked otherwise.
func (s *Service) ListHints(ctx context.Context, userID, problemID string) ([]Hint, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT h.id, h.level, h.coin_cost, h.score_penalty, h.text,
		       (hp.id IS NOT NULL) AS purchased
		FROM hints h
		LEFT JOIN hint_purchases hp
		       ON hp.hint_id = h.id AND hp.user_id = $1
		WHERE h.problem_id = $2
		ORDER BY h.level`, userID, problemID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var out []Hint
	for rows.Next() {
		var h Hint
		var text string
		if err := rows.Scan(&h.ID, &h.Level, &h.CoinCost, &h.ScorePenalty, &text, &h.Purchased); err != nil {
			return nil, err
		}
		if h.Purchased {
			h.Text = text
		}
		out = append(out, h)
	}
	return out, nil
}

// PurchaseHint spends coins, records the purchase + penalty, and returns the
// revealed hint text. Idempotency is enforced by the unique (user, hint) index.
func (s *Service) PurchaseHint(ctx context.Context, userID, contestID, hintID string) (*Hint, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var h Hint
	var problemID, text string
	err = tx.QueryRow(ctx,
		`SELECT id, problem_id, level, coin_cost, score_penalty, text FROM hints WHERE id=$1`,
		hintID).Scan(&h.ID, &problemID, &h.Level, &h.CoinCost, &h.ScorePenalty, &text)
	if err == pgx.ErrNoRows {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}

	// Reject double purchase.
	var exists bool
	_ = tx.QueryRow(ctx,
		`SELECT EXISTS(SELECT 1 FROM hint_purchases WHERE user_id=$1 AND hint_id=$2)`,
		userID, hintID).Scan(&exists)
	if exists {
		return nil, ErrAlreadyPurchased
	}

	if err := s.spendCoins(ctx, tx, userID, contestID, h.CoinCost, "hint_purchase", hintID); err != nil {
		return nil, err
	}

	if _, err := tx.Exec(ctx,
		`INSERT INTO hint_purchases (user_id, problem_id, hint_id, coin_cost, score_penalty)
		 VALUES ($1,$2,$3,$4,$5)`,
		userID, problemID, hintID, h.CoinCost, h.ScorePenalty); err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	h.Text = text
	h.Purchased = true
	return &h, nil
}
