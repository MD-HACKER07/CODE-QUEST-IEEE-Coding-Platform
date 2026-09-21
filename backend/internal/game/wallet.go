package game

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Service holds all gamification logic. Every coin/score mutation is
// server-side and recorded as a transaction for auditability.
type Service struct{ pool *pgxpool.Pool }

func New(pool *pgxpool.Pool) *Service { return &Service{pool: pool} }

var (
	ErrInsufficientCoins = errors.New("insufficient coins")
	ErrAlreadyPurchased  = errors.New("hint already purchased")
	ErrNotFound          = errors.New("not found")
)

type Wallet struct {
	Coins        int           `json:"coins"`
	Transactions []Transaction `json:"transactions"`
}

type Transaction struct {
	Amount    int    `json:"amount"`
	Type      string `json:"type"`
	Reference string `json:"reference"`
	CreatedAt string `json:"created_at"`
}

func (s *Service) Wallet(ctx context.Context, userID, contestID string) (*Wallet, error) {
	w := &Wallet{}
	err := s.pool.QueryRow(ctx,
		`SELECT coins FROM contest_participants WHERE user_id=$1 AND contest_id=$2`,
		userID, contestID).Scan(&w.Coins)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}

	rows, err := s.pool.Query(ctx,
		`SELECT amount, type, COALESCE(reference,''), created_at
		 FROM wallet_transactions WHERE user_id=$1 AND contest_id=$2
		 ORDER BY created_at DESC LIMIT 100`, userID, contestID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var t Transaction
		var ts time.Time
		if err := rows.Scan(&t.Amount, &t.Type, &t.Reference, &ts); err != nil {
			return nil, err
		}
		t.CreatedAt = ts.Format(time.RFC3339)
		w.Transactions = append(w.Transactions, t)
	}
	return w, nil
}

// spendCoins deducts coins atomically inside a transaction, recording a
// wallet_transactions row. Fails if the balance is insufficient.
func (s *Service) spendCoins(ctx context.Context, tx pgx.Tx, userID, contestID string, amount int, txnType, ref string) error {
	var coins int
	err := tx.QueryRow(ctx,
		`SELECT coins FROM contest_participants WHERE user_id=$1 AND contest_id=$2 FOR UPDATE`,
		userID, contestID).Scan(&coins)
	if err != nil {
		return err
	}
	if coins < amount {
		return ErrInsufficientCoins
	}
	if _, err := tx.Exec(ctx,
		`UPDATE contest_participants SET coins=coins-$3 WHERE user_id=$1 AND contest_id=$2`,
		userID, contestID, amount); err != nil {
		return err
	}
	_, err = tx.Exec(ctx,
		`INSERT INTO wallet_transactions (user_id, contest_id, amount, type, reference)
		 VALUES ($1,$2,$3,$4,$5)`,
		userID, contestID, -amount, txnType, ref)
	return err
}
